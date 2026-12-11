import { ensureDemoAuth, mintApiKey, jsonError } from "@/lib/auth";
import { getStore, usingMemoryStore } from "@/lib/db";

/** Local/dev only: create demo workspace + API key when Supabase is not configured. */
export async function POST() {
  try {
    if (!usingMemoryStore() && process.env.ALLOW_DEMO_BOOTSTRAP !== "1") {
      return Response.json(
        { error: "demo_bootstrap_disabled_when_supabase_configured" },
        { status: 400 },
      );
    }
    const auth = await ensureDemoAuth();
    const store = getStore();
    const existing = await store.listApiKeys(auth.workspaceId);
    if (existing.length) {
      return Response.json({
        workspaceId: auth.workspaceId,
        email: auth.email,
        message: "Demo workspace ready. Create a new key from /keys if needed.",
        hasKeys: true,
      });
    }
    const minted = mintApiKey();
    await store.createApiKey({
      workspaceId: auth.workspaceId,
      userId: auth.userId,
      name: "Local demo",
      keyPrefix: minted.prefix,
      keyHash: minted.hash,
    });
    return Response.json({
      workspaceId: auth.workspaceId,
      email: auth.email,
      secret: minted.raw,
      warning: "Demo mode (in-memory). Data resets when the server restarts.",
    });
  } catch (err) {
    return jsonError(err);
  }
}
