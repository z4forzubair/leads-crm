import { withAuth, readJson } from "@/lib/api";

export async function GET(req: Request) {
  return withAuth(req, async (auth, crm) => {
    const url = new URL(req.url);
    return Response.json(
      await crm.list(auth, {
        pipeline: url.searchParams.get("pipeline"),
        stage: url.searchParams.get("stage"),
        sender: url.searchParams.get("sender"),
        q: url.searchParams.get("q"),
        limit: Number(url.searchParams.get("limit") || 100),
      }),
    );
  });
}

export async function POST(req: Request) {
  return withAuth(req, async (auth, crm) => {
    const body = await readJson(req);
    return Response.json(await crm.addOrUpdateLead(auth, body));
  });
}
