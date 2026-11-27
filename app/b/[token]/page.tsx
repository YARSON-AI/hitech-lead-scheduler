import type { Metadata } from "next";
import { CustomerScreen } from "@/components/screens/CustomerScreen";
import { viewAgentLink } from "@/lib/booking/agent-links";

export const metadata: Metadata = { robots: "noindex, nofollow", referrer: "no-referrer" };

export default async function CustomerBookingPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const view = await viewAgentLink(token);
  return <CustomerScreen token={token} agent={view.state === "open" ? { name: view.agentName, durationMin: view.durationMin } : null} />;
}
