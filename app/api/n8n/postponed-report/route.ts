import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { moveReportedMeeting } from "@/lib/booking/actions";
import { bookingSystem } from "@/lib/env/mode";
import { serverEnv } from "@/lib/env/server";
import { ApiError } from "@/lib/http/route";
import { verifySignature } from "@/lib/integrations/n8n/live";
import { withTrace } from "@/lib/trace";

const schema = z.strictObject({ leadId: z.string().uuid(), start: z.string().datetime({ offset: true }) });

export async function POST(request: NextRequest) {
  if (bookingSystem() !== "engine") return new NextResponse(null, { status: 404 });
  const env = serverEnv();
  const secret = env.N8N_MODE === "live" ? env.N8N_GATEWAY_SECRET : env.N8N_INBOUND_TEST_SECRET;
  const body = await request.text();
  const signed =
    !!secret &&
    verifySignature(secret, request.headers.get("x-booking-timestamp"), request.headers.get("x-booking-signature"), body, Math.floor(Date.now() / 1000));
  if (!signed) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  let parsed: z.infer<typeof schema>;
  try {
    parsed = schema.parse(JSON.parse(body));
  } catch {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }
  if (new Date(parsed.start).getTime() <= Date.now()) return NextResponse.json({ error: "past_time" }, { status: 400 });

  try {
    const moved = await withTrace("report.postponed", "system", () => moveReportedMeeting(parsed.leadId, parsed.start));
    return NextResponse.json({ handled: !!moved });
  } catch (error) {
    const status = error instanceof ApiError ? error.status : 500;
    return NextResponse.json({ error: error instanceof ApiError ? error.code : "server_error" }, { status });
  }
}
