import { withAuth, readJson } from "@/lib/api";
import { getStore } from "@/lib/db";
import { canAdmin, type MemberRole } from "@/lib/types";

export async function GET(req: Request) {
  return withAuth(req, async (auth) => {
    const store = getStore();
    const [members, invites] = await Promise.all([
      store.listMembers(auth.workspaceId),
      canAdmin(auth.role) ? store.listInvites(auth.workspaceId) : Promise.resolve([]),
    ]);
    return Response.json({ members, invites, role: auth.role });
  });
}

export async function POST(req: Request) {
  return withAuth(req, async (auth) => {
    if (!canAdmin(auth.role)) {
      return Response.json({ error: "forbidden" }, { status: 403 });
    }
    const body = await readJson<{ email?: string; role?: MemberRole }>(req);
    if (!body.email) {
      return Response.json({ error: "email_required" }, { status: 400 });
    }
    const invite = await getStore().inviteMember(
      auth.workspaceId,
      body.email,
      body.role || "contributor",
      auth.userId,
    );
    return Response.json({
      invite: {
        id: invite.id,
        email: invite.email,
        role: invite.role,
        token: invite.token,
        createdAt: invite.createdAt,
      },
      acceptPath: `/invite/${invite.token}`,
    });
  });
}
