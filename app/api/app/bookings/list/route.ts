import { STAFF } from "@/lib/auth/types";
import { listBookings } from "@/lib/booking/list";
import { listSchema } from "@/lib/booking/list-query";
import { route } from "@/lib/http/route";

export const POST = route({ roles: STAFF, schema: listSchema }, async ({ body }) => listBookings(body));
