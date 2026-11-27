import { runEmailMoves } from "@/lib/booking/agents-admin";
import { runBookingChecks } from "@/lib/booking/alerts";
import { cronRoute } from "@/lib/http/cron";

export const GET = cronRoute(async () => ({ ...(await runBookingChecks()), emailMoves: await runEmailMoves() }));
