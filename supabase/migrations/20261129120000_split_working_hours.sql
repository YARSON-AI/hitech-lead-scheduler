alter table public.working_hours add column slot int not null default 0 check (slot between 0 and 5);
alter table public.working_hours drop constraint working_hours_pkey;
alter table public.working_hours add primary key (agent_email, weekday, slot);

create function public.save_working_hours(p_agent text, p_rows jsonb)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  delete from public.working_hours where agent_email = p_agent;
  insert into public.working_hours (agent_email, weekday, slot, enabled, start_time, end_time)
  select p_agent, r.weekday, r.slot, r.enabled, r.start_time, r.end_time
  from jsonb_to_recordset(p_rows) as r(weekday int, slot int, enabled boolean, start_time time, end_time time);
end;
$$;

revoke all on function public.save_working_hours(text, jsonb) from public, anon;
grant execute on function public.save_working_hours(text, jsonb) to authenticated, service_role;
