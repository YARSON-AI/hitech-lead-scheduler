import { AgentLinksScreen } from "@/components/screens/AgentLinksScreen";
import { requirePage } from "@/lib/auth/actor";
import { STAFF } from "@/lib/auth/types";
import { agentLinks, pageOrigin } from "@/lib/booking/agent-links";
import { agentDirectory } from "@/lib/integrations/airtable";

export default async function AgentLinksPage() {
  const actor = await requirePage(STAFF);
  const roster = await agentDirectory();
  const links = await agentLinks(actor, roster.map((agent) => agent.email), await pageOrigin());
  const rows = roster
    .filter((agent) => links[agent.email])
    .map((agent) => ({ email: agent.email, name: agent.name, url: links[agent.email] }))
    .sort((a, b) => a.name.localeCompare(b.name, "he"));
  return <AgentLinksScreen rows={rows} />;
}
