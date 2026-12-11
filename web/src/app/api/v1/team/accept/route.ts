import { readJson } from "@/lib/api";
import { ensureDemoAuth, jsonError, requireAuth } from "@/lib/auth";
import { getStore, usingMemoryStore } from "@/lib/db";

export async function POST(req: Request) {
  try {
    const body = await readJson<{ token?: string; email?: string }>(req);
    if (!body.token) {
      return Response.json({ error: "token_required" }, { status: 400 });
    }

    if (usingMemoryStore()) {
      if (!body.email) {
        return Response.json({ error: "email_required" }, { status: 400 });
      }
      const auth = await ensureDemoAuth(body.email);
      const settings = await getStore().acceptInvite(body.token, auth.userId, body.email);
      return Response.json({ ok: true, workspaceId: settings.id });
    }

    const auth = await requireAuth(req);
    const settings = await getStore().acceptInvite(body.token, auth.userId, auth.email);
    return Response.json({ ok: true, workspaceId: settings.id });
  } catch (err) {
    return jsonError(err);
  }
}
