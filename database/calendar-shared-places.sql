-- Run after online-calendar-capacity.sql. Manual work consumes places, not a full closure.
begin;
create or replace function public.fl_calendar_full_intervals(p_mode text)
returns table(starts_at timestamptz,ends_at timestamptz)
language sql security definer set search_path=public,pg_temp as $$
 with active as (
 select b.starts_at,b.ends_at from fl_repro_bookings b join fl_quote_requests q on q.id=b.quote_id
 where b.stripe_mode=p_mode and b.state in ('held','creating','confirmed')
 and coalesce(q.config->>'adminCancelled','false')<>'true'
 and coalesce(q.config->>'adminArchived','false')<>'true'
 and not fl_calendar_is_holiday(q.config->>'title')
 ), changes as (
 select starts_at as point,1 as delta from active union all select ends_at,-1 from active
 ), grouped as (select point,sum(delta) as delta from changes group by point),
 spans as (select point,lead(point) over(order by point) as until,
 sum(delta) over(order by point) as occupied from grouped)
 select point,until from spans where occupied>=3 and until>point;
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
 select date_trunc('day',b.starts_at at time zone 'Europe/Madrid') at time zone 'Europe/Madrid',
 (date_trunc('day',(b.ends_at-interval '1 microsecond') at time zone 'Europe/Madrid')+interval '1 day') at time zone 'Europe/Madrid'
 from fl_repro_bookings b join fl_quote_requests q on q.id=b.quote_id
 where b.stripe_mode=p_mode and b.state='confirmed'
 and coalesce(q.config->>'manualAppointment','false')='true'
 and fl_calendar_is_holiday(q.config->>'title')
 and coalesce(q.config->>'adminCancelled','false')<>'true'
 and coalesce(q.config->>'adminArchived','false')<>'true'
 union all select * from fl_calendar_full_intervals(p_mode);
$$;
-- Consultation resources now share the three-place capacity. Keep repro exclusive.
alter table public.fl_repro_bookings drop constraint if exists fl_booking_resource_overlap;
alter table public.fl_repro_bookings add constraint fl_booking_resource_overlap
 exclude using gist(stripe_mode with =,resource with =,tstzrange(starts_at,ends_at,'[)') with &&)
 where(state in ('held','creating','confirmed') and resource='repro');
revoke all on function public.fl_calendar_full_intervals(text) from public,anon,authenticated;
notify pgrst,'reload schema';
commit;
