import { z } from "zod";
import { bookThroughAgentLink } from "@/lib/booking/agent-links";
import { dateString, timeString } from "@/lib/booking/schemas";
import { publicRoute } from "@/lib/http/route";
import { limitPublic } from "@/lib/http/public-limit";

const schema = z.strictObject({
  token: z.string().min(10).max(100),
  date: dateString,
  time: timeString,
  name: z.string().trim().regex(/^[\p{L}\p{M}][\p{L}\p{M} '"׳״.-]{1,79}$/u),
  phone: z
    .string()
    .transform((value) => value.replace(/[\s()-]/g, ""))
    .pipe(z.string().regex(/^\+?\d{9,15}$/)),
  email: z.string().trim().toLowerCase().max(254).email(),
});

export const POST = publicRoute({ schema, trace: "link.book" }, async ({ body, request }) => {
  await limitPublic(request, body.token, "book", 5, 30, 3600);
  const row = await bookThroughAgentLink(body.token, body.date, body.time, { fullName: body.name, phone: body.phone, email: body.email });
  return { agentName: row.agent_name, start: row.start_at, end: row.end_at };
});
