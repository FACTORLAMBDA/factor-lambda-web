-- Add an internal calendar without changing existing appointments or payment data.
begin;
do $$ declare definition text; updated text;begin
 definition:=pg_get_functiondef('public.fl_private_calendar_save(uuid,text,jsonb,text,jsonb,text,text,text,text,text,text)'::regprocedure);
 if position('''unassigned''' in definition)=0 then
   updated:=regexp_replace(definition,'(p_resource[[:space:]]+not[[:space:]]+in[[:space:]]*\([^)]*)\)',E'\\1,''unassigned'')','i');
   if updated=definition then raise exception 'Unexpected calendar resource validation';end if;
   execute updated;
 end if;
end;$$;
notify pgrst,'reload schema';
commit;
