import { randomBytes } from "node:crypto";
import { summarize, skipPendingTimeline, itemName } from "./derive";
import { computeKeys, emailKey, linkedinKey, phoneKey } from "./keys";
import type { CrmStore, FindQuery } from "./store";
import type {
  AuthContext,
  ContextBlock,
  LeadDetails,
  LeadSummary,
  TimelineItem,
  TouchKind,
  TouchStatus,
  WorkspaceSettings,
} from "./types";
import { canWrite, compactLead } from "./types";

function nowIso() {
  return new Date().toISOString();
}

function todayInTz(timezone: string) {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone || "UTC",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

function tid() {
  return `t_${randomBytes(4).toString("hex")}`;
}

function emptyTouches(): LeadSummary["touches"] {
  return { invite: null, inmail: null, email: null, dm: null, message: null, call: null };
}

function assertWrite(auth: AuthContext) {
  if (!canWrite(auth.role)) {
    const err = new Error("forbidden");
    (err as Error & { status: number }).status = 403;
    throw err;
  }
}

export class CrmService {
  constructor(private store: CrmStore) {}

  async getSettings(auth: AuthContext) {
    const settings = await this.store.getSettings(auth.workspaceId);
    if (!settings) throw Object.assign(new Error("workspace_not_found"), { status: 404 });
    return {
      ...settings,
      role: auth.role,
      via: auth.via,
    };
  }

  async updateSettings(
    auth: AuthContext,
    patch: Partial<
      Pick<
        WorkspaceSettings,
        | "name"
        | "you"
        | "senders"
        | "defaultSender"
        | "pipelines"
        | "brands"
        | "timezone"
        | "noteLimit"
        | "rules"
      >
    >,
  ) {
    if (auth.role !== "owner" && auth.role !== "editor") {
      throw Object.assign(new Error("forbidden"), { status: 403 });
    }
    return this.store.updateSettings(auth.workspaceId, patch);
  }

  async whatsDue(auth: AuthContext, pipeline?: string | null) {
    const settings = await this.store.getSettings(auth.workspaceId);
    const today = todayInTz(settings?.timezone || "UTC");
    const [due, waiting] = await Promise.all([
      this.store.listLeads(auth.workspaceId, {
        pipeline,
        dueOnOrBefore: today,
        limit: 50,
      }),
      this.store.listLeads(auth.workspaceId, {
        pipeline,
        needsAnswer: true,
        limit: 50,
      }),
    ]);
    return {
      today,
      timezone: settings?.timezone || "UTC",
      due: due.map(compactLead),
      needsAnswer: waiting.map(compactLead),
    };
  }

  async find(auth: AuthContext, query: FindQuery) {
    const leads = await this.store.findLeads(auth.workspaceId, {
      ...query,
      limit: query.limit || 8,
    });
    return { matches: leads.map(compactLead) };
  }

  async get(auth: AuthContext, id: string) {
    const got = await this.store.getLead(auth.workspaceId, id);
    if (!got) throw Object.assign(new Error("lead_not_found"), { status: 404 });
    return {
      lead: compactLead(got.lead),
      details: {
        angle: got.details.angle,
        project: got.details.project,
        context: got.details.context,
        timeline: got.details.timeline,
      },
      full: got.lead,
    };
  }

  async list(auth: AuthContext, filters: {
    pipeline?: string | null;
    stage?: string | null;
    sender?: string | null;
    q?: string | null;
    limit?: number;
  } = {}) {
    const leads = await this.store.listLeads(auth.workspaceId, {
      ...filters,
      limit: filters.limit || 100,
    });
    return { leads: leads.map(compactLead) };
  }

  private async findDuplicate(
    workspaceId: string,
    input: Partial<LeadSummary>,
    pipeline?: string | null,
  ) {
    const q: FindQuery = { pipeline, limit: 5 };
    if (linkedinKey(input.linkedin)) q.linkedin = input.linkedin;
    else if (emailKey(input.email)) q.email = input.email;
    else if (phoneKey(input.phone)) q.phone = input.phone;
    else return null;
    const hits = await this.store.findLeads(workspaceId, q);
    return hits[0] || null;
  }

  async addOrUpdateLead(
    auth: AuthContext,
    input: {
      id?: string;
      name?: string | null;
      title?: string | null;
      company?: string | null;
      location?: string | null;
      website?: string | null;
      linkedin?: string | null;
      email?: string | null;
      phone?: string | null;
      sender?: string | null;
      brand?: string | null;
      pipeline?: string | null;
      campaign?: string | null;
      chatUrl?: string | null;
      tags?: string[];
      refs?: string[];
      angle?: string | null;
      project?: string | null;
      context?: ContextBlock[];
      stage?: LeadSummary["stage"];
    },
  ) {
    assertWrite(auth);
    const settings = await this.store.getSettings(auth.workspaceId);
    const ts = nowIso();

    let existing: { lead: LeadSummary; details: LeadDetails } | null = null;
    if (input.id) {
      existing = await this.store.getLead(auth.workspaceId, input.id);
      // Missing id is OK on import/create-with-id; only PATCH of unknown ids 404s via setStage.
    } else {
      const dupe = await this.findDuplicate(auth.workspaceId, input, input.pipeline);
      if (dupe) existing = await this.store.getLead(auth.workspaceId, dupe.id);
    }

    if (existing) {
      const lead: LeadSummary = {
        ...existing.lead,
        name: input.name ?? existing.lead.name,
        title: input.title ?? existing.lead.title,
        company: input.company ?? existing.lead.company,
        location: input.location ?? existing.lead.location,
        website: input.website ?? existing.lead.website,
        linkedin: input.linkedin ?? existing.lead.linkedin,
        email: input.email ?? existing.lead.email,
        phone: input.phone ?? existing.lead.phone,
        sender: input.sender ?? existing.lead.sender,
        brand: input.brand ?? existing.lead.brand,
        pipeline: input.pipeline ?? existing.lead.pipeline,
        campaign: input.campaign ?? existing.lead.campaign,
        chatUrl: input.chatUrl ?? existing.lead.chatUrl,
        tags: input.tags ?? existing.lead.tags,
        refs: input.refs ?? existing.lead.refs,
        stage: input.stage ?? existing.lead.stage,
        updatedAt: ts,
      };
      Object.assign(lead, computeKeys(lead));
      const details: LeadDetails = {
        ...existing.details,
        angle: input.angle ?? existing.details.angle,
        project: input.project ?? existing.details.project,
        context: input.context ?? existing.details.context,
        updatedAt: ts,
      };
      Object.assign(lead, summarize(details, lead));
      const saved = await this.store.upsertLead(auth.workspaceId, lead, details);
      return { action: "updated" as const, lead: compactLead(saved.lead) };
    }

    const next = await this.store.nextLeadId(auth.workspaceId);
    const id = input.id || next.id;
    const idMatch = input.id?.match(/^L(\d+)$/i);
    const n = idMatch ? Number(idMatch[1]) || next.n : next.n;
    const sender =
      input.sender ??
      (settings?.senders?.length ? settings.defaultSender || settings.senders[0] : null);
    let lead: LeadSummary = {
      id,
      n,
      demo: false,
      name: input.name ?? null,
      title: input.title ?? null,
      company: input.company ?? null,
      location: input.location ?? null,
      website: input.website ?? null,
      linkedin: input.linkedin ?? null,
      email: input.email ?? null,
      phone: input.phone ?? null,
      sender,
      brand: input.brand ?? null,
      pipeline: input.pipeline ?? null,
      campaign: input.campaign ?? null,
      chatUrl: input.chatUrl ?? null,
      stage: input.stage || "New",
      tags: input.tags || [],
      refs: input.refs || [],
      linkedinKey: null,
      emailKey: null,
      phoneKey: null,
      search: [],
      touches: emptyTouches(),
      connected: false,
      nextDue: null,
      nextDueWhat: null,
      lastIn: null,
      lastOut: null,
      needsAnswer: false,
      firstContact: null,
      createdAt: ts,
      updatedAt: ts,
    };
    Object.assign(lead, computeKeys(lead));
    const details: LeadDetails = {
      id,
      angle: input.angle ?? null,
      project: input.project ?? null,
      context: input.context || [],
      timeline: [],
      updatedAt: ts,
    };
    Object.assign(lead, summarize(details, lead));
    const saved = await this.store.upsertLead(auth.workspaceId, lead, details);
    return { action: "created" as const, lead: compactLead(saved.lead) };
  }

  async planOutreach(
    auth: AuthContext,
    input: {
      id: string;
      items: Array<{
        kind: TouchKind;
        channel?: string | null;
        subject?: string | null;
        body?: string | null;
        label?: string | null;
        planned?: string | null;
        round?: "first" | "follow-up" | null;
        status?: "draft" | "scheduled";
      }>;
    },
  ) {
    assertWrite(auth);
    const got = await this.store.getLead(auth.workspaceId, input.id);
    if (!got) throw Object.assign(new Error("lead_not_found"), { status: 404 });
    const settings = await this.store.getSettings(auth.workspaceId);
    const timeline = [...got.details.timeline];
    for (const item of input.items) {
      if (item.kind === "invite" && item.body && settings) {
        if (item.body.length > settings.noteLimit) {
          throw Object.assign(
            new Error(`connection_note_too_long:${item.body.length}>${settings.noteLimit}`),
            { status: 400 },
          );
        }
      }
      const hasFirst = timeline.some(
        (t) => t.kind === item.kind && t.round === "first" && t.channel === (item.channel || defaultChannel(item.kind)),
      );
      const round =
        item.round ??
        (["invite", "inmail", "email", "dm", "message", "call"].includes(item.kind)
          ? hasFirst
            ? "follow-up"
            : "first"
          : null);
      const followupCount =
        round === "follow-up"
          ? timeline.filter((t) => t.kind === item.kind && t.round === "follow-up").length + 1
          : 0;
      timeline.push({
        id: tid(),
        kind: item.kind,
        round,
        label:
          item.label ||
          (round === "follow-up" ? `Follow-up ${followupCount}` : null),
        channel: item.channel || defaultChannel(item.kind),
        subject: item.subject ?? null,
        body: item.body ?? null,
        planned: item.planned ?? null,
        date: null,
        status: item.planned ? item.status || "scheduled" : item.status || "draft",
      });
    }
    const derived = summarize({ timeline }, got.lead);
    const saved = await this.store.replaceTimeline(auth.workspaceId, input.id, timeline, derived);
    return {
      lead: compactLead(saved.lead),
      planned: saved.details.timeline.slice(-input.items.length).map((t) => ({
        id: t.id,
        kind: t.kind,
        label: t.label || itemName(t),
        status: t.status,
        planned: t.planned,
      })),
    };
  }

  async markSent(
    auth: AuthContext,
    input: {
      id: string;
      items: Array<{ kind?: TouchKind; id?: string; date?: string | null }>;
      date?: string | null;
    },
  ) {
    assertWrite(auth);
    const got = await this.store.getLead(auth.workspaceId, input.id);
    if (!got) throw Object.assign(new Error("lead_not_found"), { status: 404 });
    const settings = await this.store.getSettings(auth.workspaceId);
    const date = input.date || todayInTz(settings?.timezone || "UTC");
    const timeline = got.details.timeline.map((t) => ({ ...t }));
    for (const spec of input.items) {
      let item: TimelineItem | undefined;
      if (spec.id) item = timeline.find((t) => t.id === spec.id);
      else if (spec.kind) {
        item = [...timeline]
          .reverse()
          .find(
            (t) =>
              t.kind === spec.kind &&
              (t.status === "draft" || t.status === "scheduled"),
          );
      }
      if (!item) continue;
      item.status = "sent";
      item.date = spec.date || date;
    }
    const derived = summarize({ timeline }, got.lead);
    const saved = await this.store.replaceTimeline(auth.workspaceId, input.id, timeline, derived);
    return { lead: compactLead(saved.lead) };
  }

  async logEvent(
    auth: AuthContext,
    input: {
      id: string;
      kind: TouchKind;
      channel?: string | null;
      subject?: string | null;
      body?: string | null;
      label?: string | null;
      date?: string | null;
      status?: TouchStatus;
      stage?: LeadSummary["stage"];
    },
  ) {
    assertWrite(auth);
    const got = await this.store.getLead(auth.workspaceId, input.id);
    if (!got) throw Object.assign(new Error("lead_not_found"), { status: 404 });
    const settings = await this.store.getSettings(auth.workspaceId);
    const date = input.date || todayInTz(settings?.timezone || "UTC");
    let timeline = [...got.details.timeline];
    const status: TouchStatus =
      input.status ||
      (input.kind === "reply"
        ? "received"
        : input.kind === "note" || input.kind === "event"
          ? "done"
          : "sent");
    timeline.push({
      id: tid(),
      kind: input.kind,
      round: null,
      label: input.label || (input.kind === "event" ? "Connected on LinkedIn" : null),
      channel: input.channel || defaultChannel(input.kind),
      subject: input.subject ?? null,
      body: input.body ?? null,
      planned: null,
      date,
      status,
    });

    let lead = { ...got.lead };
    if (input.stage) lead.stage = input.stage;
    if (input.stage === "Client" || input.stage === "Lost" || input.stage === "Not interested") {
      timeline = skipPendingTimeline(timeline);
    }
    Object.assign(lead, summarize({ timeline }, lead));
    if (input.stage && !["New", "Initiated", "Contacted"].includes(input.stage)) {
      lead.stage = input.stage;
      if (input.stage === "Client" || input.stage === "Lost" || input.stage === "Not interested") {
        lead.nextDue = null;
        lead.nextDueWhat = null;
        lead.needsAnswer = false;
      }
    }
    const saved = await this.store.replaceTimeline(auth.workspaceId, input.id, timeline, lead);
    return { lead: compactLead(saved.lead) };
  }

  async setStage(auth: AuthContext, id: string, stage: LeadSummary["stage"]) {
    assertWrite(auth);
    const got = await this.store.getLead(auth.workspaceId, id);
    if (!got) throw Object.assign(new Error("lead_not_found"), { status: 404 });
    let timeline = [...got.details.timeline];
    let lead = { ...got.lead, stage };
    if (stage === "Client" || stage === "Lost" || stage === "Not interested") {
      timeline = skipPendingTimeline(timeline);
    }
    Object.assign(lead, summarize({ timeline }, lead));
    lead.stage = stage;
    if (stage === "Client" || stage === "Lost" || stage === "Not interested") {
      lead.nextDue = null;
      lead.nextDueWhat = null;
      lead.needsAnswer = false;
    }
    const saved = await this.store.replaceTimeline(auth.workspaceId, id, timeline, lead);
    return { lead: compactLead(saved.lead) };
  }

  async importCsv(
    auth: AuthContext,
    rows: Array<Record<string, string>>,
  ) {
    assertWrite(auth);
    let added = 0;
    let updated = 0;
    let skipped = 0;
    const ids: string[] = [];
    for (const row of rows) {
      const mapped = mapCsvRow(row);
      if (!mapped.name && !mapped.email && !mapped.linkedin && !mapped.phone) {
        skipped += 1;
        continue;
      }
      const result = await this.addOrUpdateLead(auth, mapped);
      if (result.action === "created") added += 1;
      else updated += 1;
      ids.push(result.lead.id);
    }
    return { added, updated, skipped, ids };
  }

  async importBackup(
    auth: AuthContext,
    backup: {
      settings?: Partial<WorkspaceSettings>;
      leads?: LeadSummary[];
      details?: LeadDetails[];
    },
  ) {
    assertWrite(auth);
    if (backup.settings && (auth.role === "owner" || auth.role === "editor")) {
      const {
        name,
        you,
        senders,
        defaultSender,
        pipelines,
        brands,
        timezone,
        noteLimit,
        rules,
      } = backup.settings;
      await this.store.updateSettings(auth.workspaceId, {
        ...(name != null ? { name } : {}),
        ...(you != null ? { you } : {}),
        ...(senders != null ? { senders } : {}),
        ...(defaultSender != null ? { defaultSender } : {}),
        ...(pipelines != null ? { pipelines } : {}),
        ...(brands != null ? { brands } : {}),
        ...(timezone != null ? { timezone } : {}),
        ...(noteLimit != null ? { noteLimit } : {}),
        ...(rules != null ? { rules } : {}),
      });
    }
    const detailsById = new Map((backup.details || []).map((d) => [d.id, d]));
    let added = 0;
    let updated = 0;
    for (const raw of backup.leads || []) {
      const existing = await this.store.getLead(auth.workspaceId, raw.id);
      const details = detailsById.get(raw.id) || {
        id: raw.id,
        angle: null,
        project: null,
        context: [],
        timeline: [],
        updatedAt: nowIso(),
      };
      const lead: LeadSummary = {
        ...raw,
        ...computeKeys(raw),
        ...summarize(details, raw),
        updatedAt: nowIso(),
        createdAt: raw.createdAt || nowIso(),
      };
      if (!existing) {
        // Keep original IDs from Claude CRM where possible; fix n for new L# ids.
        if (!lead.n) {
          const next = await this.store.nextLeadId(auth.workspaceId);
          if (!raw.id.startsWith("L") && !raw.id.startsWith("D")) {
            lead.id = next.id;
            lead.n = next.n;
            details.id = lead.id;
          } else {
            lead.n = next.n;
          }
        }
        added += 1;
      } else {
        updated += 1;
      }
      await this.store.upsertLead(auth.workspaceId, lead, {
        ...details,
        id: lead.id,
        updatedAt: nowIso(),
      });
    }
    return { added, updated };
  }
}

function defaultChannel(kind: TouchKind): string | null {
  switch (kind) {
    case "invite":
    case "inmail":
    case "dm":
      return "LinkedIn";
    case "email":
      return "Email";
    case "call":
      return "Phone";
    default:
      return null;
  }
}

export function mapCsvRow(row: Record<string, string>) {
  const get = (...keys: string[]) => {
    for (const k of keys) {
      const hit = Object.entries(row).find(
        ([rk]) => rk.trim().toLowerCase() === k.toLowerCase(),
      );
      if (hit && hit[1]?.trim()) return hit[1].trim();
    }
    return null;
  };
  const tags = (get("tags") || "")
    .split(/[;|]/)
    .map((t) => t.trim())
    .filter(Boolean);
  const refs = (get("refs") || "")
    .split(/[;|]/)
    .map((t) => t.trim())
    .filter(Boolean);
  return {
    id: get("id") || undefined,
    name: get("name"),
    title: get("title"),
    company: get("company"),
    location: get("location"),
    email: get("email"),
    phone: get("phone"),
    linkedin: get("linkedin"),
    website: get("website"),
    sender: get("sender"),
    brand: get("brand"),
    pipeline: get("pipeline"),
    campaign: get("campaign"),
    chatUrl: get("chatUrl", "chat_url"),
    stage: (get("stage") as LeadSummary["stage"] | null) || undefined,
    tags,
    refs,
  };
}

export function parseCsv(text: string): Array<Record<string, string>> {
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/).filter((l) => l.trim());
  if (!lines.length) return [];
  const headers = splitCsvLine(lines[0]);
  return lines.slice(1).map((line) => {
    const cells = splitCsvLine(line);
    const row: Record<string, string> = {};
    headers.forEach((h, i) => {
      row[h] = cells[i] ?? "";
    });
    return row;
  });
}

function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else if (ch === '"') inQuotes = false;
      else cur += ch;
    } else if (ch === '"') inQuotes = true;
    else if (ch === ",") {
      out.push(cur);
      cur = "";
    } else cur += ch;
  }
  out.push(cur);
  return out;
}
