create table public.agent_links (
  agent_email text primary key check (agent_email = lower(agent_email)),
  token_hash text not null unique,
  token_sealed text not null,
  created_by uuid,
  created_at timestamptz not null default now()
);

alter table public.agent_links enable row level security;
grant all on public.agent_links to service_role;

alter table public.bookings alter column lead_number drop not null;
alter table public.bookings drop constraint bookings_source_check;
alter table public.bookings add constraint bookings_source_check check (source in ('staff', 'agent_link'));
alter table public.bookings add constraint bookings_lead_number_check check (lead_number is not null or source = 'agent_link');

drop table public.booking_links;
alter table public.bookings drop column link_id;
alter table public.booking_events drop column link_id;
alter table public.booking_traces drop column link_id;
alter table public.agency_settings drop column booking_link_validity_days;

create or replace function private.run_retention()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  anonymised int;
begin
  with due as (
    update public.bookings
    set customer_name = '—',
        customer_email = null,
        customer_phone = null,
        additional_customer_name = null,
        additional_customer_email = null,
        additional_customer_phone = null,
        in_person_address = null,
        notes = null,
        teams_join_url = null,
        anonymised_at = now()
    where anonymised_at is null
      and end_at < now() - interval '12 months'
    returning id
  ), events as (
    update public.booking_events
    set before = null, after = null
    where booking_id in (select id from due)
  )
  select count(*) into anonymised from due;

  return jsonb_build_object('anonymised', anonymised);
end;
$$;

create or replace function public.change_agent_email(p_old text, p_new text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.profiles set agent_email = p_new, email = p_new where agent_email = p_old;
  update public.working_hours set agent_email = p_new where agent_email = p_old;
  update public.date_overrides set agent_email = p_new where agent_email = p_old;
  update public.bookings set agent_email = p_new, updated_at = now() where agent_email = p_old;
  update public.agent_links set agent_email = p_new where agent_email = p_old;
  update public.alerts set agent_email = p_new where agent_email = p_old;
  delete from public.calendar_connections where agent_email = p_old;
  insert into public.calendar_connections (agent_email, connected, disconnected_at)
  values (p_new, false, now())
  on conflict (agent_email) do update set connected = false, disconnected_at = now();
end;
$$;
