import { requireAuth, jsonError } from "@/lib/auth";
import { MCP_TOOLS, callMcpTool } from "@/lib/mcp-tools";

export const runtime = "nodejs";

/**
 * Streamable-HTTP-ish MCP endpoint for Claude / Cursor / Grok.
 * Auth: Authorization: Bearer lcrm_...
 *
 * Supports JSON-RPC methods: initialize, tools/list, tools/call, ping.
 */
async function handleRpc(req: Request) {
  const auth = await requireAuth(req);
  const body = await req.json();
  const { id, method, params } = body as {
    id?: string | number | null;
    method?: string;
    params?: Record<string, unknown>;
  };

  const ok = (result: unknown) =>
    Response.json({ jsonrpc: "2.0", id: id ?? null, result });

  switch (method) {
    case "initialize":
      return ok({
        protocolVersion: "2024-11-05",
        capabilities: { tools: {} },
        serverInfo: { name: "leads-crm", version: "1.0.0" },
      });
    case "notifications/initialized":
      return new Response(null, { status: 204 });
    case "ping":
      return ok({});
    case "tools/list":
      return ok({ tools: MCP_TOOLS });
    case "tools/call": {
      const name = String(params?.name || "");
      const args = (params?.arguments || {}) as Record<string, unknown>;
      try {
        const result = await callMcpTool(auth, name, args);
        return ok({
          content: [{ type: "text", text: JSON.stringify(result) }],
          structuredContent: result,
        });
      } catch (err) {
        const message = err instanceof Error ? err.message : "tool_error";
        return ok({
          content: [{ type: "text", text: message }],
          isError: true,
        });
      }
    }
    default:
      return Response.json(
        {
          jsonrpc: "2.0",
          id: id ?? null,
          error: { code: -32601, message: `Method not found: ${method}` },
        },
        { status: 400 },
      );
  }
}

export async function POST(req: Request) {
  try {
    return await handleRpc(req);
  } catch (err) {
    return jsonError(err);
  }
}

export async function GET(req: Request) {
  try {
    await requireAuth(req);
    return Response.json({
      name: "leads-crm",
      transport: "json-rpc",
      tools: MCP_TOOLS.map((t) => t.name),
      auth: "Authorization: Bearer lcrm_...",
    });
  } catch (err) {
    return jsonError(err);
  }
}
