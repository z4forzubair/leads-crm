import { withAuth } from "@/lib/api";

export async function GET(req: Request) {
  return withAuth(req, async (auth, crm) => {
    const url = new URL(req.url);
    const pipeline = url.searchParams.get("pipeline");
    return Response.json(await crm.whatsDue(auth, pipeline));
  });
}
