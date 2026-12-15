import { z } from "zod";
import { MANAGER } from "@/lib/auth/types";
import { sendCalendarLink } from "@/lib/booking/agents-admin";
import { route } from "@/lib/http/route";

export const POST = route({ roles: MANAGER }, async ({ actor, params }) => {
  await sendCalendarLink(actor, z.string().min(1).max(64).parse(params.id));
});
