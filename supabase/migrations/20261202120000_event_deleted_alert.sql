alter table public.alerts drop constraint alerts_kind_check;
alter table public.alerts add constraint alerts_kind_check
  check (kind in ('calendar_unreadable', 'no_outlook_event', 'no_teams_link', 'handoff_failed', 'event_deleted'));

drop policy alerts_read on public.alerts;
create policy alerts_read on public.alerts for select to authenticated
  using (private.is_manager() or (private.is_staff() and kind not in ('calendar_unreadable', 'handoff_failed', 'event_deleted')));
