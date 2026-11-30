import { z } from "zod";
import { STAFF } from "@/lib/auth/types";
import { notFound, route } from "@/lib/http/route";
import { MANAGER_ALERTS } from "@/lib/booking/alerts";
import { adminClient } from "@/lib/supabase/admin";

export const POST = route({ roles: STAFF }, async ({ actor, params }) => {
  let query = adminClient()
    .from("alerts")
    .update({ resolved_at: new Date().toISOString(), resolved_by: actor.id })
    .eq("id", z.string().uuid().parse(params.id))
    .is("resolved_at", null);
  if (actor.role !== "manager") query = query.not("kind", "in", `(${MANAGER_ALERTS.join(",")})`);
  const { data, error } = await query.select("id");
  if (error) throw error;
  if (!data?.length) throw notFound();
});
