import { withAuth, readJson } from "@/lib/api";
import type { LeadSummary } from "@/lib/types";

export async function GET(
  req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  return withAuth(req, async (auth, crm) => {
    const { id } = await ctx.params;
    return Response.json(await crm.get(auth, id));
  });
}

export async function PATCH(
  req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  return withAuth(req, async (auth, crm) => {
    const { id } = await ctx.params;
    const body = await readJson<{ stage?: LeadSummary["stage"] } & Record<string, unknown>>(req);
    if (body.stage && Object.keys(body).length === 1) {
      return Response.json(await crm.setStage(auth, id, body.stage));
    }
    return Response.json(await crm.addOrUpdateLead(auth, { ...body, id }));
  });
}
