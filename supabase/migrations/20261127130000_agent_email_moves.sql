create table public.agent_email_moves (
  id bigint generated always as identity primary key,
  previous_email text not null check (previous_email = lower(previous_email)),
  new_email text not null check (new_email = lower(new_email)),
  agent_name text not null,
  booking_ids uuid[] not null default '{}',
  requested_by uuid,
  created_at timestamptz not null default now(),
  moved_at timestamptz,
  failed_at timestamptz
);

create unique index agent_email_moves_one_open on public.agent_email_moves (new_email) where moved_at is null and failed_at is null;

alter table public.agent_email_moves enable row level security;
grant all on public.agent_email_moves to service_role;
