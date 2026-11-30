import { BookingsScreen } from "@/components/screens/StaffBookingScreens";
import { requirePage } from "@/lib/auth/actor";
import { STAFF } from "@/lib/auth/types";
import { listBookings } from "@/lib/booking/list";
import { DEFAULT_LIST } from "@/lib/booking/list-query";
import { agentDirectory } from "@/lib/integrations/airtable";
import { adminClient } from "@/lib/supabase/admin";

export default async function BookingsPage() {
  await requirePage(STAFF);
  const [initial, roster, { data: staff }] = await Promise.all([
    listBookings(DEFAULT_LIST),
    agentDirectory(),
    adminClient().from("profiles").select("id, full_name").in("role", ["coordinator", "manager"]),
  ]);

  return (
    <BookingsScreen
      initial={initial}
      agentOptions={roster.map((agent) => ({ value: agent.email, label: agent.name })).sort((a, b) => a.label.localeCompare(b.label, "he"))}
      staffOptions={(staff ?? []).map((row) => ({ value: row.id as string, label: row.full_name as string })).sort((a, b) => a.label.localeCompare(b.label, "he"))}
    />
  );
}
