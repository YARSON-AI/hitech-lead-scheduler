import { z } from "zod";
import { agentLinkSlots } from "@/lib/booking/agent-links";
import { publicRoute } from "@/lib/http/route";
import { limitPublic } from "@/lib/http/public-limit";

const schema = z.strictObject({ token: z.string().min(10).max(100) });

export const POST = publicRoute({ schema, trace: "link.slots" }, async ({ body, request }) => {
  await limitPublic(request, body.token, "slots", 60, 120);
  return { slots: await agentLinkSlots(body.token) };
});
