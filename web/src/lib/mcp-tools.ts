import { getCrm } from "./db";
import type { AuthContext } from "./types";

/** Slim MCP / tool catalog — keep descriptors short to stay token-cheap. */
export const MCP_TOOLS = [
  {
    name: "whats_due",
    description:
      "List follow-ups due/late and leads waiting for your reply. Compact summaries only.",
    inputSchema: {
      type: "object",
      properties: {
        pipeline: { type: "string", description: "Optional pipeline filter" },
      },
    },
  },
  {
    name: "find_lead",
    description:
      "Find leads by email, LinkedIn URL, phone, external ref, or a search token. Returns short matches.",
    inputSchema: {
      type: "object",
      properties: {
        email: { type: "string" },
        linkedin: { type: "string" },
        phone: { type: "string" },
        ref: { type: "string" },
        q: { type: "string" },
        pipeline: { type: "string" },
      },
    },
  },
  {
    name: "get_lead",
    description:
      "Load one lead's summary plus details (context + timeline). Use only for the lead in focus.",
    inputSchema: {
      type: "object",
      properties: { id: { type: "string" } },
      required: ["id"],
    },
  },
  {
    name: "add_or_update_lead",
    description:
      "Add a lead or update an existing one (dedupes by LinkedIn/email/phone). Returns compact lead.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string" },
        name: { type: "string" },
        title: { type: "string" },
        company: { type: "string" },
        location: { type: "string" },
        website: { type: "string" },
        linkedin: { type: "string" },
        email: { type: "string" },
        phone: { type: "string" },
        sender: { type: "string" },
        brand: { type: "string" },
        pipeline: { type: "string" },
        campaign: { type: "string" },
        tags: { type: "array", items: { type: "string" } },
        refs: { type: "array", items: { type: "string" } },
        angle: { type: "string" },
        project: { type: "string" },
        context: {
          type: "array",
          items: {
            type: "object",
            properties: {
              heading: { type: "string" },
              link: { type: ["string", "null"] },
              text: { type: "string" },
            },
            required: ["heading", "text"],
          },
        },
      },
    },
  },
  {
    name: "plan_outreach",
    description: "Add draft/scheduled messages to a lead's timeline (connection note, email, etc).",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string" },
        items: {
          type: "array",
          items: {
            type: "object",
            properties: {
              kind: {
                type: "string",
                enum: ["invite", "inmail", "email", "dm", "message", "call"],
              },
              channel: { type: "string" },
              subject: { type: "string" },
              body: { type: "string" },
              label: { type: "string" },
              planned: { type: "string", description: "YYYY-MM-DD" },
              status: { type: "string", enum: ["draft", "scheduled"] },
            },
            required: ["kind"],
          },
        },
      },
      required: ["id", "items"],
    },
  },
  {
    name: "mark_sent",
    description: "Mark planned messages as sent.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string" },
        items: {
          type: "array",
          items: {
            type: "object",
            properties: {
              id: { type: "string" },
              kind: { type: "string" },
              date: { type: "string" },
            },
          },
        },
        date: { type: "string" },
      },
      required: ["id", "items"],
    },
  },
  {
    name: "log_event",
    description:
      "Log a reply, sent message, call, note, or LinkedIn connect. Use kind=reply for their reply.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string" },
        kind: {
          type: "string",
          enum: ["reply", "email", "dm", "message", "call", "note", "event", "invite", "inmail"],
        },
        channel: { type: "string" },
        subject: { type: "string" },
        body: { type: "string" },
        label: { type: "string" },
        date: { type: "string" },
        stage: { type: "string" },
      },
      required: ["id", "kind"],
    },
  },
  {
    name: "get_settings",
    description: "Load workspace settings once per conversation (senders, pipelines, rules, timezone).",
    inputSchema: { type: "object", properties: {} },
  },
] as const;

export async function callMcpTool(
  auth: AuthContext,
  name: string,
  args: Record<string, unknown>,
) {
  const crm = getCrm();
  switch (name) {
    case "whats_due":
      return crm.whatsDue(auth, (args.pipeline as string) || null);
    case "find_lead":
      return crm.find(auth, args);
    case "get_lead":
      return crm.get(auth, String(args.id));
    case "add_or_update_lead":
      return crm.addOrUpdateLead(auth, args);
    case "plan_outreach":
      return crm.planOutreach(auth, args as Parameters<typeof crm.planOutreach>[1]);
    case "mark_sent":
      return crm.markSent(auth, args as Parameters<typeof crm.markSent>[1]);
    case "log_event":
      return crm.logEvent(auth, args as Parameters<typeof crm.logEvent>[1]);
    case "get_settings":
      return crm.getSettings(auth);
    default:
      throw Object.assign(new Error(`unknown_tool:${name}`), { status: 400 });
  }
}
