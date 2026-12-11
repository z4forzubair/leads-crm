import type { SupabaseClient } from "@supabase/supabase-js";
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

function mapSettings(row: Record<string, unknown>): WorkspaceSettings {
  return {
    id: String(row.id),
    slug: String(row.slug),
    name: String(row.name),
    you: (row.you_name as string) || null,
    senders: (row.senders as string[]) || [],
    defaultSender: String(row.default_sender || ""),
    pipelines: (row.pipelines as string[]) || [],
    brands: (row.brands as string[]) || [],
    timezone: String(row.timezone || "UTC"),
    noteLimit: Number(row.note_limit || 300),
    rules: String(row.rules || ""),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function mapLead(row: Record<string, unknown>): LeadSummary {
  return {
    id: String(row.id),
    n: Number(row.n || 0),
    demo: Boolean(row.demo),
    name: (row.name as string) || null,
    title: (row.title as string) || null,
    company: (row.company as string) || null,
    location: (row.location as string) || null,
    website: (row.website as string) || null,
    linkedin: (row.linkedin as string) || null,
    email: (row.email as string) || null,
    phone: (row.phone as string) || null,
    sender: (row.sender as string) || null,
    brand: (row.brand as string) || null,
    pipeline: (row.pipeline as string) || null,
    campaign: (row.campaign as string) || null,
    chatUrl: (row.chat_url as string) || null,
    stage: (row.stage as LeadSummary["stage"]) || "New",
    tags: (row.tags as string[]) || [],
    refs: (row.refs as string[]) || [],
    linkedinKey: (row.linkedin_key as string) || null,
    emailKey: (row.email_key as string) || null,
    phoneKey: (row.phone_key as string) || null,
    search: (row.search as string[]) || [],
    touches: (row.touches as LeadSummary["touches"]) || {
      invite: null,
      inmail: null,
      email: null,
      dm: null,
      message: null,
      call: null,
    },
    connected: Boolean(row.connected),
    nextDue: (row.next_due as string) || null,
    nextDueWhat: (row.next_due_what as string) || null,
    lastIn: (row.last_in as string) || null,
    lastOut: (row.last_out as string) || null,
    needsAnswer: Boolean(row.needs_answer),
    firstContact: (row.first_contact as string) || null,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function mapDetails(row: Record<string, unknown>): LeadDetails {
  return {
    id: String(row.id),
    angle: (row.angle as string) || null,
    project: (row.project as string) || null,
    context: (row.context as LeadDetails["context"]) || [],
    timeline: (row.timeline as TimelineItem[]) || [],
    updatedAt: String(row.updated_at),
  };
}

function leadToRow(workspaceId: string, lead: LeadSummary) {
  return {
    workspace_id: workspaceId,
    id: lead.id,
    n: lead.n,
    demo: Boolean(lead.demo),
    name: lead.name,
    title: lead.title,
    company: lead.company,
    location: lead.location,
    website: lead.website,
    linkedin: lead.linkedin,
    email: lead.email,
    phone: lead.phone,
    sender: lead.sender,
    brand: lead.brand,
    pipeline: lead.pipeline,
    campaign: lead.campaign,
    chat_url: lead.chatUrl,
    stage: lead.stage,
    tags: lead.tags,
    refs: lead.refs,
    linkedin_key: lead.linkedinKey,
    email_key: lead.emailKey,
    phone_key: lead.phoneKey,
    search: lead.search,
    touches: lead.touches,
    connected: lead.connected,
    next_due: lead.nextDue,
    next_due_what: lead.nextDueWhat,
    last_in: lead.lastIn,
    last_out: lead.lastOut,
    needs_answer: lead.needsAnswer,
    first_contact: lead.firstContact,
    created_at: lead.createdAt,
    updated_at: lead.updatedAt,
  };
}

function detailsToRow(workspaceId: string, details: LeadDetails) {
  return {
    workspace_id: workspaceId,
    id: details.id,
    angle: details.angle,
    project: details.project,
    context: details.context,
    timeline: details.timeline,
    updated_at: details.updatedAt,
  };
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

export class SupabaseStore implements CrmStore {
  constructor(private db: SupabaseClient) {}

  async ensureUserWorkspace(input: {
    userId: string;
    email: string;
    displayName?: string | null;
    timezone?: string;
  }) {
    const { data: memberships } = await this.db
      .from("workspace_members")
      .select("workspace_id, role")
      .eq("user_id", input.userId)
      .order("created_at", { ascending: true })
      .limit(1);
    if (memberships?.length) {
      const settings = await this.getSettings(memberships[0].workspace_id);
      return {
        settings: settings!,
        role: memberships[0].role as MemberRole,
        created: false,
      };
    }

    const base = slugify(input.email.split("@")[0] || "team");
    let slug = base;
    for (let i = 0; i < 20; i++) {
      const trySlug = i === 0 ? base : `${base}-${i + 1}`;
      const { data: clash } = await this.db
        .from("workspaces")
        .select("id")
        .eq("slug", trySlug)
        .maybeSingle();
      if (!clash) {
        slug = trySlug;
        break;
      }
    }

    const { data: ws, error } = await this.db
      .from("workspaces")
      .insert({
        slug,
        name: "Leads CRM",
        you_name: input.displayName || input.email.split("@")[0] || null,
        timezone: input.timezone || "UTC",
      })
      .select("*")
      .single();
    if (error) throw error;

    const { error: memErr } = await this.db.from("workspace_members").insert({
      workspace_id: ws.id,
      user_id: input.userId,
      email: input.email,
      display_name: input.displayName || null,
      role: "owner",
    });
    if (memErr) throw memErr;
    return { settings: mapSettings(ws), role: "owner" as MemberRole, created: true };
  }

  async getSettings(workspaceId: string) {
    const { data, error } = await this.db
      .from("workspaces")
      .select("*")
      .eq("id", workspaceId)
      .maybeSingle();
    if (error) throw error;
    return data ? mapSettings(data) : null;
  }

  async updateSettings(workspaceId: string, patch: Partial<WorkspaceSettings>) {
    const row: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (patch.name != null) row.name = patch.name;
    if (patch.you != null) row.you_name = patch.you;
    if (patch.senders != null) row.senders = patch.senders;
    if (patch.defaultSender != null) row.default_sender = patch.defaultSender;
    if (patch.pipelines != null) row.pipelines = patch.pipelines;
    if (patch.brands != null) row.brands = patch.brands;
    if (patch.timezone != null) row.timezone = patch.timezone;
    if (patch.noteLimit != null) row.note_limit = patch.noteLimit;
    if (patch.rules != null) row.rules = patch.rules;
    const { data, error } = await this.db
      .from("workspaces")
      .update(row)
      .eq("id", workspaceId)
      .select("*")
      .single();
    if (error) throw error;
    return mapSettings(data);
  }

  async listMembers(workspaceId: string) {
    const { data, error } = await this.db
      .from("workspace_members")
      .select("*")
      .eq("workspace_id", workspaceId)
      .order("created_at");
    if (error) throw error;
    return (data || []).map(
      (m): MemberRow => ({
        id: m.id,
        userId: m.user_id,
        email: m.email,
        displayName: m.display_name,
        role: m.role,
        createdAt: m.created_at,
      }),
    );
  }

  async inviteMember(
    workspaceId: string,
    email: string,
    role: MemberRole,
    invitedBy: string,
  ) {
    const { data, error } = await this.db
      .from("workspace_invites")
      .upsert(
        {
          workspace_id: workspaceId,
          email: email.toLowerCase(),
          role,
          invited_by: invitedBy,
          accepted_at: null,
        },
        { onConflict: "workspace_id,email" },
      )
      .select("*")
      .single();
    if (error) throw error;
    return {
      id: data.id,
      email: data.email,
      role: data.role,
      token: data.token,
      createdAt: data.created_at,
      acceptedAt: data.accepted_at,
    } satisfies InviteRow;
  }

  async listInvites(workspaceId: string) {
    const { data, error } = await this.db
      .from("workspace_invites")
      .select("*")
      .eq("workspace_id", workspaceId)
      .is("accepted_at", null)
      .order("created_at", { ascending: false });
    if (error) throw error;
    return (data || []).map(
      (i): InviteRow => ({
        id: i.id,
        email: i.email,
        role: i.role,
        token: i.token,
        createdAt: i.created_at,
        acceptedAt: i.accepted_at,
      }),
    );
  }

  async acceptInvite(token: string, userId: string, email: string) {
    const { data: invite, error } = await this.db
      .from("workspace_invites")
      .select("*")
      .eq("token", token)
      .is("accepted_at", null)
      .maybeSingle();
    if (error) throw error;
    if (!invite) throw new Error("invite_not_found");
    if (invite.email.toLowerCase() !== email.toLowerCase()) {
      throw new Error("invite_email_mismatch");
    }
    const { error: memErr } = await this.db.from("workspace_members").upsert(
      {
        workspace_id: invite.workspace_id,
        user_id: userId,
        email,
        role: invite.role,
      },
      { onConflict: "workspace_id,user_id" },
    );
    if (memErr) throw memErr;
    await this.db
      .from("workspace_invites")
      .update({ accepted_at: new Date().toISOString() })
      .eq("id", invite.id);
    const settings = await this.getSettings(invite.workspace_id);
    if (!settings) throw new Error("workspace_not_found");
    return settings;
  }

  async updateMemberRole(workspaceId: string, memberId: string, role: MemberRole) {
    const { error } = await this.db
      .from("workspace_members")
      .update({ role })
      .eq("workspace_id", workspaceId)
      .eq("id", memberId);
    if (error) throw error;
  }

  async removeMember(workspaceId: string, memberId: string) {
    const { error } = await this.db
      .from("workspace_members")
      .delete()
      .eq("workspace_id", workspaceId)
      .eq("id", memberId);
    if (error) throw error;
  }

  async createApiKey(input: {
    workspaceId: string;
    userId: string;
    name: string;
    keyPrefix: string;
    keyHash: string;
  }) {
    const { data, error } = await this.db
      .from("api_keys")
      .insert({
        workspace_id: input.workspaceId,
        user_id: input.userId,
        name: input.name,
        key_prefix: input.keyPrefix,
        key_hash: input.keyHash,
      })
      .select("*")
      .single();
    if (error) throw error;
    return {
      id: data.id,
      name: data.name,
      keyPrefix: data.key_prefix,
      createdAt: data.created_at,
      lastUsedAt: data.last_used_at,
      revokedAt: data.revoked_at,
    } satisfies ApiKeyRow;
  }

  async listApiKeys(workspaceId: string) {
    const { data, error } = await this.db
      .from("api_keys")
      .select("id, name, key_prefix, created_at, last_used_at, revoked_at")
      .eq("workspace_id", workspaceId)
      .is("revoked_at", null)
      .order("created_at", { ascending: false });
    if (error) throw error;
    return (data || []).map(
      (k): ApiKeyRow => ({
        id: k.id,
        name: k.name,
        keyPrefix: k.key_prefix,
        createdAt: k.created_at,
        lastUsedAt: k.last_used_at,
        revokedAt: k.revoked_at,
      }),
    );
  }

  async revokeApiKey(workspaceId: string, keyId: string) {
    const { error } = await this.db
      .from("api_keys")
      .update({ revoked_at: new Date().toISOString() })
      .eq("workspace_id", workspaceId)
      .eq("id", keyId);
    if (error) throw error;
  }

  async findApiKeyByHash(keyHash: string) {
    const { data: key, error } = await this.db
      .from("api_keys")
      .select("id, workspace_id, user_id")
      .eq("key_hash", keyHash)
      .is("revoked_at", null)
      .maybeSingle();
    if (error) throw error;
    if (!key) return null;
    const { data: member } = await this.db
      .from("workspace_members")
      .select("role, email")
      .eq("workspace_id", key.workspace_id)
      .eq("user_id", key.user_id)
      .maybeSingle();
    if (!member) return null;
    return {
      workspaceId: key.workspace_id,
      userId: key.user_id,
      keyId: key.id,
      role: member.role as MemberRole,
      email: member.email as string,
    };
  }

  async touchApiKey(keyId: string) {
    await this.db
      .from("api_keys")
      .update({ last_used_at: new Date().toISOString() })
      .eq("id", keyId);
  }

  async authFromSession(userId: string, workspaceId?: string | null) {
    let query = this.db
      .from("workspace_members")
      .select("workspace_id, role, email")
      .eq("user_id", userId);
    if (workspaceId) query = query.eq("workspace_id", workspaceId);
    const { data, error } = await query.order("created_at", { ascending: true }).limit(1);
    if (error) throw error;
    if (!data?.length) return null;
    return {
      workspaceId: data[0].workspace_id,
      userId,
      email: data[0].email,
      role: data[0].role as MemberRole,
      via: "session",
    } satisfies AuthContext;
  }

  async listLeads(workspaceId: string, filters: LeadFilters = {}) {
    let q = this.db.from("leads").select("*").eq("workspace_id", workspaceId);
    if (filters.pipeline) q = q.eq("pipeline", filters.pipeline);
    if (filters.stage) q = q.eq("stage", filters.stage);
    if (filters.sender) q = q.eq("sender", filters.sender);
    if (filters.needsAnswer) q = q.eq("needs_answer", true);
    if (filters.dueOnOrBefore) q = q.lte("next_due", filters.dueOnOrBefore);
    if (filters.q) q = q.contains("search", [filters.q.trim().toLowerCase()]);
    q = q.order("n", { ascending: false }).limit(filters.limit || 200);
    const { data, error } = await q;
    if (error) throw error;
    return (data || []).map(mapLead);
  }

  async findLeads(workspaceId: string, query: FindQuery) {
    let q = this.db.from("leads").select("*").eq("workspace_id", workspaceId);
    if (query.pipeline) q = q.eq("pipeline", query.pipeline);
    const ek = emailKey(query.email);
    const lk = linkedinKey(query.linkedin);
    const pk = phoneKey(query.phone);
    if (ek) q = q.eq("email_key", ek);
    else if (lk) q = q.eq("linkedin_key", lk);
    else if (pk) q = q.eq("phone_key", pk);
    else if (query.ref) q = q.contains("search", [query.ref.toLowerCase()]);
    else if (query.q) q = q.contains("search", [query.q.trim().toLowerCase()]);
    else return [];
    const { data, error } = await q.limit(query.limit || 10);
    if (error) throw error;
    return (data || []).map(mapLead);
  }

  async getLead(workspaceId: string, id: string) {
    const [{ data: lead, error: e1 }, { data: details, error: e2 }] = await Promise.all([
      this.db
        .from("leads")
        .select("*")
        .eq("workspace_id", workspaceId)
        .eq("id", id)
        .maybeSingle(),
      this.db
        .from("lead_details")
        .select("*")
        .eq("workspace_id", workspaceId)
        .eq("id", id)
        .maybeSingle(),
    ]);
    if (e1) throw e1;
    if (e2) throw e2;
    if (!lead || !details) return null;
    return { lead: mapLead(lead), details: mapDetails(details) };
  }

  async nextLeadId(workspaceId: string) {
    const { data, error } = await this.db
      .from("leads")
      .select("n")
      .eq("workspace_id", workspaceId)
      .eq("demo", false)
      .order("n", { ascending: false })
      .limit(1);
    if (error) throw error;
    const n = (data?.[0]?.n || 0) + 1;
    return { id: `L${n}`, n };
  }

  async upsertLead(workspaceId: string, lead: LeadSummary, details: LeadDetails) {
    const { error: e1 } = await this.db.from("leads").upsert(leadToRow(workspaceId, lead));
    if (e1) throw e1;
    const { error: e2 } = await this.db
      .from("lead_details")
      .upsert(detailsToRow(workspaceId, details));
    if (e2) throw e2;
    return { lead, details };
  }

  async deleteLead(workspaceId: string, id: string) {
    const { error } = await this.db
      .from("leads")
      .delete()
      .eq("workspace_id", workspaceId)
      .eq("id", id);
    if (error) throw error;
  }

  async replaceTimeline(
    workspaceId: string,
    id: string,
    timeline: TimelineItem[],
    leadPatch: Partial<LeadSummary>,
  ) {
    const got = await this.getLead(workspaceId, id);
    if (!got) throw new Error("lead_not_found");
    const details = {
      ...got.details,
      timeline,
      updatedAt: new Date().toISOString(),
    };
    const lead = {
      ...got.lead,
      ...leadPatch,
      updatedAt: new Date().toISOString(),
    };
    return this.upsertLead(workspaceId, lead, details);
  }
}
