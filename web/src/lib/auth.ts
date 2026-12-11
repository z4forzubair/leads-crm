import { createHash } from "node:crypto";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { getStore, usingMemoryStore } from "./db";
import type { AuthContext } from "./types";
import { hashApiKey, mintApiKey } from "./api-key";

export { hashApiKey, mintApiKey };

async function authFromBearer(req: Request): Promise<AuthContext | null> {
  const header = req.headers.get("authorization") || "";
  const match = header.match(/^Bearer\s+(.+)$/i);
  if (!match) return null;
  const token = match[1].trim();
  if (!token.startsWith("lcrm_")) return null;
  const store = getStore();
  const hit = await store.findApiKeyByHash(hashApiKey(token));
  if (!hit) return null;
  await store.touchApiKey(hit.keyId);
  return {
    workspaceId: hit.workspaceId,
    userId: hit.userId,
    email: hit.email,
    role: hit.role,
    via: "api_key",
    apiKeyId: hit.keyId,
  };
}

async function authFromSession(workspaceId?: string | null): Promise<AuthContext | null> {
  if (usingMemoryStore()) {
    // Dev/demo: a synthetic session via cookie header is not available; API keys only
    // unless DEMO_USER is set for UI routes that call ensure.
    return null;
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
  const cookieStore = await cookies();
  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options),
          );
        } catch {
          /* called from a Server Component */
        }
      },
    },
  });
  const { data } = await supabase.auth.getUser();
  if (!data.user) return null;
  return getStore().authFromSession(data.user.id, workspaceId);
}

export async function requireAuth(
  req: Request,
  opts?: { workspaceId?: string | null },
): Promise<AuthContext> {
  const viaKey = await authFromBearer(req);
  if (viaKey) {
    if (opts?.workspaceId && opts.workspaceId !== viaKey.workspaceId) {
      throw Object.assign(new Error("workspace_mismatch"), { status: 403 });
    }
    return viaKey;
  }
  const viaSession = await authFromSession(opts?.workspaceId);
  if (viaSession) return viaSession;
  throw Object.assign(new Error("unauthorized"), { status: 401 });
}

export function jsonError(err: unknown) {
  const status =
    typeof err === "object" && err && "status" in err
      ? Number((err as { status: number }).status) || 500
      : 500;
  const message = err instanceof Error ? err.message : "error";
  return Response.json({ error: message }, { status });
}

/** Deterministic demo identity for memory-mode local UI / tests. */
export async function ensureDemoAuth(email = "demo@localhost"): Promise<AuthContext> {
  const store = getStore();
  const userId = createHash("sha256").update(`demo:${email}`).digest("hex").slice(0, 32);
  const { settings, role } = await store.ensureUserWorkspace({
    userId,
    email,
    displayName: "Demo User",
    timezone: "Asia/Karachi",
  });
  return {
    workspaceId: settings.id,
    userId,
    email,
    role,
    via: "session",
  };
}
