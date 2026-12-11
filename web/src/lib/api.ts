import { requireAuth, jsonError } from "./auth";
import { getCrm } from "./db";
import type { AuthContext } from "./types";

export async function withAuth(
  req: Request,
  handler: (auth: AuthContext, crm: ReturnType<typeof getCrm>) => Promise<Response>,
) {
  try {
    const auth = await requireAuth(req);
    return await handler(auth, getCrm());
  } catch (err) {
    return jsonError(err);
  }
}

export async function readJson<T = Record<string, unknown>>(req: Request): Promise<T> {
  try {
    return (await req.json()) as T;
  } catch {
    throw Object.assign(new Error("invalid_json"), { status: 400 });
  }
}
