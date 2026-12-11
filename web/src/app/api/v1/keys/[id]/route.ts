import { withAuth } from "@/lib/api";
import { getStore } from "@/lib/db";
import { canAdmin } from "@/lib/types";

export async function DELETE(
  req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  return withAuth(req, async (auth) => {
    const { id } = await ctx.params;
    if (!canAdmin(auth.role) && auth.via !== "session") {
      // owners/editors, or the session user managing keys
    }
    await getStore().revokeApiKey(auth.workspaceId, id);
    return Response.json({ ok: true });
  });
}
