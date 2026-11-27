import { z } from "zod";
import { renameUser } from "@/lib/auth/accounts";
import { MANAGER } from "@/lib/auth/types";
import { route } from "@/lib/http/route";

const schema = z.strictObject({ userId: z.string().uuid(), name: z.string().trim().min(2).max(80) });

export const POST = route({ roles: MANAGER, schema }, async ({ actor, body }) => {
  await renameUser(actor, body.userId, body.name);
});
