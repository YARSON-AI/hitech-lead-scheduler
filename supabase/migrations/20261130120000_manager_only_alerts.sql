drop policy alerts_read on public.alerts;
create policy alerts_read on public.alerts for select to authenticated
  using (private.is_manager() or (private.is_staff() and kind not in ('calendar_unreadable', 'handoff_failed')));
