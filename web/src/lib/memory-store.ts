import { randomBytes } from "node:crypto";
import type {
  AuthContext,
  LeadDetails,
  LeadSummary,
  MemberRole,
  TimelineItem,
  WorkspaceSettings,
} from "./types";
import type {
  ApiKeyRow,
  CrmStore,
  FindQuery,
  InviteRow,
  LeadFilters,
  MemberRow,
} from "./store";
import { emailKey, linkedinKey, phoneKey } from "./keys";

function nowIso() {
  return new Date().toISOString();
}

function slugify(s: string) {
  return (
    s
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 40) || "workspace"
  );
}

type MemWorkspace = WorkspaceSettings & {
  members: MemberRow[];
  invites: InviteRow[];
  keys: (ApiKeyRow & { keyHash: string; userId: string })[];
  leads: Map<string, LeadSummary>;
  details: Map<string, LeadDetails>;
};

/** In-memory store for local/dev/tests when Supabase env is not set. */
export class MemoryStore implements CrmStore {
  private workspaces = new Map<string, MemWorkspace>();
  private userDefault = new Map<string, string>();
  private keyHashIndex = new Map<
    string,
    { workspaceId: string; userId: string; keyId: string }
  >();

  async ensureUserWorkspace(input: {
    userId: string;
    email: string;
    displayName?: string | null;
    timezone?: string;
  }) {
    const existingId = this.userDefault.get(input.userId);
    if (existingId) {
      const ws = this.workspaces.get(existingId)!;
      const member = ws.members.find((m) => m.userId === input.userId)!;
      return { settings: this.settingsOf(ws), role: member.role, created: false };
    }
    const id = randomBytes(8).toString("hex");
    const slugBase = slugify(input.email.split("@")[0] || "team");
    let slug = slugBase;
    let n = 1;
    while ([...this.workspaces.values()].some((w) => w.slug === slug)) {
      slug = `${slugBase}-${++n}`;
    }
    const ts = nowIso();
    const ws: MemWorkspace = {
      id,
      slug,
      name: "Leads CRM",
      you: input.displayName || input.email.split("@")[0] || null,
      senders: [],
      defaultSender: "",
      pipelines: [],
      brands: [],
      timezone: input.timezone || "UTC",
      noteLimit: 300,
      rules: "",
      createdAt: ts,
      updatedAt: ts,
      members: [
        {
          id: randomBytes(6).toString("hex"),
          userId: input.userId,
          email: input.email,
          displayName: input.displayName || null,
          role: "owner",
          createdAt: ts,
        },
      ],
      invites: [],
      keys: [],
      leads: new Map(),
      details: new Map(),
    };
    this.workspaces.set(id, ws);
    this.userDefault.set(input.userId, id);
    return { settings: this.settingsOf(ws), role: "owner" as MemberRole, created: true };
  }

  private settingsOf(ws: MemWorkspace): WorkspaceSettings {
    const {
      members: _m,
      invites: _i,
      keys: _k,
      leads: _l,
      details: _d,
      ...settings
    } = ws;
    return settings;
  }

  private ws(id: string) {
    const w = this.workspaces.get(id);
    if (!w) throw new Error("workspace_not_found");
    return w;
  }

  async getSettings(workspaceId: string) {
    const w = this.workspaces.get(workspaceId);
    return w ? this.settingsOf(w) : null;
  }

  async updateSettings(workspaceId: string, patch: Partial<WorkspaceSettings>) {
    const w = this.ws(workspaceId);
    Object.assign(w, patch, { updatedAt: nowIso() });
    return this.settingsOf(w);
  }

  async listMembers(workspaceId: string) {
    return [...this.ws(workspaceId).members];
  }

  async inviteMember(
    workspaceId: string,
    email: string,
    role: MemberRole,
    _invitedBy: string,
  ) {
    const w = this.ws(workspaceId);
    const existing = w.invites.find((i) => i.email.toLowerCase() === email.toLowerCase());
    if (existing && !existing.acceptedAt) return existing;
    const invite: InviteRow = {
      id: randomBytes(6).toString("hex"),
      email: email.toLowerCase(),
      role,
      token: randomBytes(16).toString("hex"),
      createdAt: nowIso(),
      acceptedAt: null,
    };
    w.invites.push(invite);
    return invite;
  }

  async listInvites(workspaceId: string) {
    return this.ws(workspaceId).invites.filter((i) => !i.acceptedAt);
  }

  async acceptInvite(token: string, userId: string, email: string) {
    for (const w of this.workspaces.values()) {
      const invite = w.invites.find((i) => i.token === token && !i.acceptedAt);
      if (!invite) continue;
      if (invite.email.toLowerCase() !== email.toLowerCase()) {
        throw new Error("invite_email_mismatch");
      }
      invite.acceptedAt = nowIso();
      if (!w.members.some((m) => m.userId === userId)) {
        w.members.push({
          id: randomBytes(6).toString("hex"),
          userId,
          email,
          displayName: null,
          role: invite.role,
          createdAt: nowIso(),
        });
      }
      if (!this.userDefault.has(userId)) this.userDefault.set(userId, w.id);
      return this.settingsOf(w);
    }
    throw new Error("invite_not_found");
  }

  async updateMemberRole(workspaceId: string, memberId: string, role: MemberRole) {
    const m = this.ws(workspaceId).members.find((x) => x.id === memberId);
    if (!m) throw new Error("member_not_found");
    m.role = role;
  }

  async removeMember(workspaceId: string, memberId: string) {
    const w = this.ws(workspaceId);
    w.members = w.members.filter((m) => m.id !== memberId);
  }

  async createApiKey(input: {
    workspaceId: string;
    userId: string;
    name: string;
    keyPrefix: string;
    keyHash: string;
  }) {
    const w = this.ws(input.workspaceId);
    const row: ApiKeyRow & { keyHash: string; userId: string } = {
      id: randomBytes(6).toString("hex"),
      name: input.name,
      keyPrefix: input.keyPrefix,
      createdAt: nowIso(),
      lastUsedAt: null,
      revokedAt: null,
      keyHash: input.keyHash,
      userId: input.userId,
    };
    w.keys.push(row);
    this.keyHashIndex.set(input.keyHash, {
      workspaceId: input.workspaceId,
      userId: input.userId,
      keyId: row.id,
    });
    return row;
  }

  async listApiKeys(workspaceId: string) {
    return this.ws(workspaceId).keys
      .filter((k) => !k.revokedAt)
      .map(({ keyHash: _h, userId: _u, ...row }) => row);
  }

  async revokeApiKey(workspaceId: string, keyId: string) {
    const k = this.ws(workspaceId).keys.find((x) => x.id === keyId);
    if (!k) throw new Error("key_not_found");
    k.revokedAt = nowIso();
    this.keyHashIndex.delete(k.keyHash);
  }

  async findApiKeyByHash(keyHash: string) {
    const hit = this.keyHashIndex.get(keyHash);
    if (!hit) return null;
    const w = this.workspaces.get(hit.workspaceId);
    if (!w) return null;
    const key = w.keys.find((k) => k.id === hit.keyId && !k.revokedAt);
    const member = w.members.find((m) => m.userId === hit.userId);
    if (!key || !member) return null;
    return {
      workspaceId: hit.workspaceId,
      userId: hit.userId,
      keyId: hit.keyId,
      role: member.role,
      email: member.email,
    };
  }

  async touchApiKey(keyId: string) {
    for (const w of this.workspaces.values()) {
      const k = w.keys.find((x) => x.id === keyId);
      if (k) {
        k.lastUsedAt = nowIso();
        return;
      }
    }
  }

  async authFromSession(userId: string, workspaceId?: string | null) {
    const id = workspaceId || this.userDefault.get(userId);
    if (!id) return null;
    const w = this.workspaces.get(id);
    if (!w) return null;
    const member = w.members.find((m) => m.userId === userId);
    if (!member) return null;
    return {
      workspaceId: id,
      userId,
      email: member.email,
      role: member.role,
      via: "session",
    } satisfies AuthContext;
  }

  private filterLeads(leads: LeadSummary[], filters: LeadFilters = {}) {
    let out = leads;
    if (filters.pipeline) out = out.filter((l) => l.pipeline === filters.pipeline);
    if (filters.stage) out = out.filter((l) => l.stage === filters.stage);
    if (filters.sender) out = out.filter((l) => l.sender === filters.sender);
    if (filters.needsAnswer) out = out.filter((l) => l.needsAnswer);
    if (filters.dueOnOrBefore) {
      out = out.filter(
        (l) => l.nextDue && l.nextDue <= filters.dueOnOrBefore!,
      );
    }
    if (filters.q) {
      const token = filters.q.trim().toLowerCase();
      out = out.filter((l) => l.search.includes(token) || l.id.toLowerCase() === token);
    }
    out.sort((a, b) => b.n - a.n || a.id.localeCompare(b.id));
    if (filters.limit) out = out.slice(0, filters.limit);
    return out;
  }

  async listLeads(workspaceId: string, filters?: LeadFilters) {
    return this.filterLeads([...this.ws(workspaceId).leads.values()], filters);
  }

  async findLeads(workspaceId: string, query: FindQuery) {
    const leads = [...this.ws(workspaceId).leads.values()].filter((l) =>
      query.pipeline ? l.pipeline === query.pipeline : true,
    );
    const ek = emailKey(query.email);
    if (ek) return leads.filter((l) => l.emailKey === ek).slice(0, query.limit || 10);
    const lk = linkedinKey(query.linkedin);
    if (lk) return leads.filter((l) => l.linkedinKey === lk).slice(0, query.limit || 10);
    const pk = phoneKey(query.phone);
    if (pk) return leads.filter((l) => l.phoneKey === pk).slice(0, query.limit || 10);
    if (query.ref) {
      const r = query.ref.toLowerCase();
      return leads
        .filter((l) => l.search.includes(r) || l.refs.map((x) => x.toLowerCase()).includes(r))
        .slice(0, query.limit || 10);
    }
    if (query.q) {
      const token = query.q.trim().toLowerCase();
      return leads
        .filter((l) => l.search.includes(token) || l.id.toLowerCase() === token)
        .slice(0, query.limit || 10);
    }
    return [];
  }

  async getLead(workspaceId: string, id: string) {
    const w = this.ws(workspaceId);
    const lead = w.leads.get(id);
    const details = w.details.get(id);
    if (!lead || !details) return null;
    return { lead, details };
  }

  async nextLeadId(workspaceId: string) {
    const leads = [...this.ws(workspaceId).leads.values()].filter((l) => !l.demo);
    const maxN = leads.reduce((m, l) => Math.max(m, l.n), 0);
    const n = maxN + 1;
    return { id: `L${n}`, n };
  }

  async upsertLead(workspaceId: string, lead: LeadSummary, details: LeadDetails) {
    const w = this.ws(workspaceId);
    w.leads.set(lead.id, lead);
    w.details.set(details.id, details);
    return { lead, details };
  }

  async deleteLead(workspaceId: string, id: string) {
    const w = this.ws(workspaceId);
    w.leads.delete(id);
    w.details.delete(id);
  }

  async replaceTimeline(
    workspaceId: string,
    id: string,
    timeline: TimelineItem[],
    leadPatch: Partial<LeadSummary>,
  ) {
    const got = await this.getLead(workspaceId, id);
    if (!got) throw new Error("lead_not_found");
    const details = { ...got.details, timeline, updatedAt: nowIso() };
    const lead = { ...got.lead, ...leadPatch, updatedAt: nowIso() };
    return this.upsertLead(workspaceId, lead, details);
  }
}

