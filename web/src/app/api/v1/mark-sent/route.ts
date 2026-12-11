import { withAuth, readJson } from "@/lib/api";

export async function POST(req: Request) {
  return withAuth(req, async (auth, crm) => {
    const body = await readJson(req);
    return Response.json(
      await crm.markSent(auth, body as Parameters<typeof crm.markSent>[1]),
    );
  });
}
