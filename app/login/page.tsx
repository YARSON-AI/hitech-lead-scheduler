import { redirect } from "next/navigation";
import { LoginScreen } from "@/components/screens/LoginScreen";
import { currentActor } from "@/lib/auth/actor";
import { returnPath, twoStepPath } from "@/lib/auth/types";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const actor = await currentActor();
  if (actor) {
    const target = returnPath(next, actor.role);
    redirect(actor.role === "manager" && actor.aal !== "aal2" ? twoStepPath(target) : target);
  }
  return <LoginScreen next={typeof next === "string" ? next : undefined} />;
}
