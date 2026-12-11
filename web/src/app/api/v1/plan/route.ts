import { withAuth, readJson } from "@/lib/api";

export async function POST(req: Request) {
  return withAuth(req, async (auth, crm) => {
    const body = await readJson<{
      id: string;
      items: Array<Record<string, unknown>>;
    }>(req);
    if (!body.id || !Array.isArray(body.items)) {
      return Response.json({ error: "id_and_items_required" }, { status: 400 });
    }
    return Response.json(
      await crm.planOutreach(auth, body as Parameters<typeof crm.planOutreach>[1]),
    );
  });
}
