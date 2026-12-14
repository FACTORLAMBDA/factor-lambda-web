-- Install after calendar-closures.sql. Does not alter existing bookings or payments.
begin;
create or replace function public.fl_calendar_is_holiday(p_title text)
returns boolean language sql immutable set search_path=public,pg_temp as $$
 select translate(lower(coalesce(p_title,'')),'áéíóúü','aeiouu')
 ~ '(^|[^[:alnum:]_])(festivo(s)?|vacaciones)([^[:alnum:]_]|$)';
$$;

create or replace function public.fl_online_calendar_blocks(p_mode text)
returns table(starts_at timestamptz,ends_at timestamptz)
language sql security definer set search_path=public,pg_temp as $$
 select case when fl_calendar_is_holiday(c.title) then
   date_trunc('day',c.starts_at at time zone 'Europe/Madrid') at time zone 'Europe/Madrid' else c.starts_at end,
 case when fl_calendar_is_holiday(c.title) then
   (date_trunc('day',(c.ends_at-interval '1 microsecond') at time zone 'Europe/Madrid')+interval '1 day') at time zone 'Europe/Madrid' else c.ends_at end
 from fl_calendar_closures c
 union all
 select case when fl_calendar_is_holiday(q.config->>'title') then
   date_trunc('day',b.starts_at at time zone 'Europe/Madrid') at time zone 'Europe/Madrid' else b.starts_at end,
 case when fl_calendar_is_holiday(q.config->>'title') then
   (date_trunc('day',(b.ends_at-interval '1 microsecond') at time zone 'Europe/Madrid')+interval '1 day') at time zone 'Europe/Madrid' else b.ends_at end
 from fl_repro_bookings b join fl_quote_requests q on q.id=b.quote_id
 where b.stripe_mode=p_mode and b.state='confirmed'
 and coalesce(q.config->>'manualAppointment','false')='true'
 and coalesce(q.config->>'adminCancelled','false')<>'true'
 and coalesce(q.config->>'adminArchived','false')<>'true';
$$;

create or replace function public.fl_online_calendar_rules(p_day date,p_mode text)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if p_day is null or p_mode is null or p_mode not in ('test','live') then raise exception 'Invalid calendar request';end if;
 return jsonb_build_object('hourlyLimit',3,'blocks',coalesce((
 select jsonb_agg(x) from fl_online_calendar_blocks(p_mode) x
 where x.starts_at<((p_day+1)::timestamp at time zone 'Europe/Madrid')
 and x.ends_at>(p_day::timestamp at time zone 'Europe/Madrid')),'[]'::jsonb),
 'hours',coalesce((select jsonb_agg(h) from (
 select to_char(b.starts_at at time zone 'Europe/Madrid','HH24') as hour,count(*) as booked
 from fl_repro_bookings b join fl_quote_requests q on q.id=b.quote_id
 where b.stripe_mode=p_mode and b.state in ('held','creating','confirmed')
 and (b.starts_at at time zone 'Europe/Madrid')::date=p_day
 and coalesce(q.config->>'manualAppointment','false')<>'true'
 and coalesce(q.config->>'adminCancelled','false')<>'true'
 and coalesce(q.config->>'adminArchived','false')<>'true'
 group by 1) h),'[]'::jsonb));
end;$$;

create or replace function public.fl_online_calendar_guard()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
declare config jsonb; bucket timestamptz; total integer;
begin
 -- Serialize manual additions and website holds, including two concurrent checkouts.
 perform pg_advisory_xact_lock(hashtextextended('factor-lambda-online-calendar',0));
 select q.config into config from fl_quote_requests q where q.id=new.quote_id;
 if coalesce(config->>'manualAppointment','false')='true' or new.state not in ('held','creating','confirmed') then return new;end if;
 if tg_op='UPDATE' then
   -- Confirmation of an existing hold must not fail after Stripe has collected payment.
   -- Staff retain freedom to move already confirmed appointments.
   if old.state='confirmed' or (old.state in ('held','creating') and old.starts_at=new.starts_at and old.ends_at=new.ends_at and old.stripe_mode=new.stripe_mode) then return new;end if;
 end if;
 if exists(select 1 from fl_online_calendar_blocks(new.stripe_mode) x
 where x.starts_at<new.ends_at and x.ends_at>new.starts_at)
 then raise exception 'Calendar time occupied or workshop closed' using errcode='23P01';end if;
 bucket:=date_trunc('hour',new.starts_at at time zone 'Europe/Madrid') at time zone 'Europe/Madrid';
 select count(*) into total from fl_repro_bookings b join fl_quote_requests q on q.id=b.quote_id
 where b.quote_id<>new.quote_id and b.stripe_mode=new.stripe_mode and b.state in ('held','creating','confirmed')
 and b.starts_at>=bucket and b.starts_at<bucket+interval '1 hour'
 and coalesce(q.config->>'manualAppointment','false')<>'true'
 and coalesce(q.config->>'adminCancelled','false')<>'true'
 and coalesce(q.config->>'adminArchived','false')<>'true';
 if total>=3 then raise exception 'Online hourly capacity reached' using errcode='23P01';end if;
 return new;
end;$$;
drop trigger if exists fl_online_calendar_guard on public.fl_repro_bookings;
create trigger fl_online_calendar_guard before insert or update on public.fl_repro_bookings
 for each row execute function public.fl_online_calendar_guard();
revoke all on function public.fl_calendar_is_holiday(text),public.fl_online_calendar_blocks(text),public.fl_online_calendar_rules(date,text),public.fl_online_calendar_guard() from public,anon,authenticated;
grant execute on function public.fl_online_calendar_rules(date,text) to service_role;
notify pgrst,'reload schema';
commit;
