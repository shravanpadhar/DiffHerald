import { route } from "@/lib/errors";
import { clearCookie, requireSameOrigin } from "@/lib/auth/session";

export const POST = route(async (req: Request) => {
  requireSameOrigin(req);
  return Response.json({ ok: true }, { headers: { "Set-Cookie": clearCookie } });
});
