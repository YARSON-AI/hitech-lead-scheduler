import { z } from "zod";
import { requestReset } from "@/lib/auth/accounts";
import { pageOrigin } from "@/lib/booking/agent-links";
import { ApiError, clientIp, hitRateLimit, publicRoute } from "@/lib/http/route";

const schema = z.strictObject({ email: z.string().trim().toLowerCase().email().max(254) });

export const POST = publicRoute({ schema }, async ({ body, request }) => {
  if (!(await hitRateLimit(`forgot-ip:${clientIp(request)}`, 10, 900))) {
    throw new ApiError(429, "rate_limited", "יותר מדי ניסיונות. נסה/י שוב בעוד מספר דקות.");
  }
  if (!(await hitRateLimit(`forgot:${body.email}`, 3, 3600))) return;
  await requestReset(body.email, await pageOrigin());
});
