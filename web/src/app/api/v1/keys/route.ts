import { withAuth, readJson } from "@/lib/api";
import { mintApiKey } from "@/lib/auth";
import { getStore } from "@/lib/db";
import { canWrite } from "@/lib/types";

export async function GET(req: Request) {
  return withAuth(req, async (auth) => {
    const keys = await getStore().listApiKeys(auth.workspaceId);
    return Response.json({ keys });
  });
}

export async function POST(req: Request) {
  return withAuth(req, async (auth) => {
    if (!canWrite(auth.role)) {
      return Response.json({ error: "forbidden" }, { status: 403 });
    }
    const body = await readJson<{ name?: string }>(req);
    const minted = mintApiKey();
    const row = await getStore().createApiKey({
      workspaceId: auth.workspaceId,
      userId: auth.userId,
      name: body.name || "AI connector",
      keyPrefix: minted.prefix,
      keyHash: minted.hash,
    });
    return Response.json({
      key: {
        id: row.id,
        name: row.name,
        keyPrefix: row.keyPrefix,
        createdAt: row.createdAt,
      },
      secret: minted.raw,
      warning: "Copy this key now. It will not be shown again.",
    });
  });
}
