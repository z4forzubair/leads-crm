import { withAuth, readJson } from "@/lib/api";
import { parseCsv } from "@/lib/crm";

export async function POST(req: Request) {
  return withAuth(req, async (auth, crm) => {
    const contentType = req.headers.get("content-type") || "";
    if (contentType.includes("text/csv") || contentType.includes("application/csv")) {
      const text = await req.text();
      return Response.json(await crm.importCsv(auth, parseCsv(text)));
    }
    const body = await readJson<{
      format?: string;
      csv?: string;
      backup?: {
        settings?: Record<string, unknown>;
        leads?: unknown[];
        details?: unknown[];
      };
    }>(req);
    if (body.csv || body.format === "csv") {
      return Response.json(await crm.importCsv(auth, parseCsv(body.csv || "")));
    }
    if (body.backup || body.format === "backup") {
      return Response.json(
        await crm.importBackup(
          auth,
          (body.backup || body) as Parameters<typeof crm.importBackup>[1],
        ),
      );
    }
    return Response.json({ error: "csv_or_backup_required" }, { status: 400 });
  });
}
