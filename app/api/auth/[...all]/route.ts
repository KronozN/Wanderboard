import { apiRoute } from "@/lib/http";
import { getAuth } from "@/lib/server/auth";

/** Better Auth adds stricter limits of its own to signing in. */
const LIMIT = { perClient: 120, total: 3000 };

const handle = apiRoute(LIMIT, (req) => getAuth().handler(req));
export { handle as GET, handle as POST };
