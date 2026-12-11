import { withAuth, readJson } from "@/lib/api";

export async function GET(req: Request) {
  return withAuth(req, async (auth, crm) => {
    const url = new URL(req.url);
    return Response.json(
      await crm.find(auth, {
        email: url.searchParams.get("email"),
        linkedin: url.searchParams.get("linkedin"),
        phone: url.searchParams.get("phone"),
        ref: url.searchParams.get("ref"),
        q: url.searchParams.get("q"),
        pipeline: url.searchParams.get("pipeline"),
        limit: Number(url.searchParams.get("limit") || 8),
      }),
    );
  });
}

export async function POST(req: Request) {
  return withAuth(req, async (auth, crm) => {
    const body = await readJson(req);
    return Response.json(await crm.find(auth, body));
  });
}
