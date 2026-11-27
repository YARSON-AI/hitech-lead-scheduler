export type Role = "agent" | "coordinator" | "manager";

export interface Actor {
  id: string;
  email: string;
  name: string;
  role: Role;
  agentEmail: string | null;
  aal: "aal1" | "aal2";
}

export const STAFF: Role[] = ["coordinator", "manager"];
export const MANAGER: Role[] = ["manager"];
export const AGENT: Role[] = ["agent"];

export function homeFor(role: Role): string {
  return role === "agent" ? "/agent" : "/admin";
}

export function returnPath(next: string | null | undefined, role: Role): string {
  const home = homeFor(role);
  if (!next || !/^\/[A-Za-z0-9\-._~/?=&%]*$/.test(next)) return home;
  return next === home || next.startsWith(`${home}/`) || next.startsWith(`${home}?`) ? next : home;
}

export function twoStepPath(next?: string | null): string {
  return next && next !== homeFor("manager") ? `/login/two-step?next=${encodeURIComponent(next)}` : "/login/two-step";
}

export const PASSWORD_RULE = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{10,}$/;
