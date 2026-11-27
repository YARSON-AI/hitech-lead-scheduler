import "server-only";
import type { NextRequest } from "next/server";
import { hashLinkToken } from "@/lib/booking/link-token";
import { ApiError, clientIp, hitRateLimit } from "./route";

export async function limitPublic(request: NextRequest, token: string, scope: string, perIp: number, perToken: number, windowSeconds = 60): Promise<void> {
  const okIp = await hitRateLimit(`link-${scope}-ip:${clientIp(request)}`, perIp, windowSeconds);
  const okToken = await hitRateLimit(`link-${scope}-token:${hashLinkToken(token).slice(0, 32)}`, perToken, windowSeconds);
  if (!okIp || !okToken) throw new ApiError(429, "rate_limited", "יותר מדי בקשות. נסה/י שוב מאוחר יותר.");
}
