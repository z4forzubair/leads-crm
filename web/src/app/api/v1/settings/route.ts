import { withAuth, readJson } from "@/lib/api";

export async function GET(req: Request) {
  return withAuth(req, async (auth, crm) => {
    const settings = await crm.getSettings(auth);
    return Response.json(settings);
  });
}

export async function PATCH(req: Request) {
  return withAuth(req, async (auth, crm) => {
    const body = await readJson(req);
    const settings = await crm.updateSettings(auth, body);
    return Response.json(settings);
  });
}
