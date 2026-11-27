import { z } from "zod";
import { MANAGER } from "@/lib/auth/types";
import { renewAgentLink } from "@/lib/booking/agent-links";
import { route } from "@/lib/http/route";

const schema = z.strictObject({ agentEmail: z.string().trim().toLowerCase().max(254) });

export const POST = route({ roles: MANAGER, schema, trace: "link.renew" }, async ({ actor, body, request }) => {
  return { url: await renewAgentLink(actor, body.agentEmail, request.nextUrl.origin) };
});
