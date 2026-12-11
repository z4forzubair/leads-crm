import type {
  AuthContext,
  LeadDetails,
  LeadSummary,
  MemberRole,
  TimelineItem,
  WorkspaceSettings,
} from "./types";

export interface LeadFilters {
  pipeline?: string | null;
  stage?: string | null;
  sender?: string | null;
  q?: string | null;
  needsAnswer?: boolean;
  dueOnOrBefore?: string | null;
  limit?: number;
}

export interface FindQuery {
  email?: string | null;
  linkedin?: string | null;
  phone?: string | null;
  ref?: string | null;
  q?: string | null;
  pipeline?: string | null;
  limit?: number;
}

export interface MemberRow {
  id: string;
  userId: string;
  email: string;
  displayName: string | null;
  role: MemberRole;
  createdAt: string;
}

export interface InviteRow {
  id: string;
  email: string;
  role: MemberRole;
  token: string;
  createdAt: string;
  acceptedAt: string | null;
}

export interface ApiKeyRow {
  id: string;
  name: string;
  keyPrefix: string;
  createdAt: string;
  lastUsedAt: string | null;
  revokedAt: string | null;
}

export interface CrmStore {
  ensureUserWorkspace(input: {
    userId: string;
    email: string;
    displayName?: string | null;
    timezone?: string;
  }): Promise<{ settings: WorkspaceSettings; role: MemberRole; created: boolean }>;

  getSettings(workspaceId: string): Promise<WorkspaceSettings | null>;
  updateSettings(
    workspaceId: string,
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
  ): Promise<WorkspaceSettings>;

  listMembers(workspaceId: string): Promise<MemberRow[]>;
  inviteMember(
    workspaceId: string,
    email: string,
    role: MemberRole,
    invitedBy: string,
  ): Promise<InviteRow>;
  listInvites(workspaceId: string): Promise<InviteRow[]>;
  acceptInvite(token: string, userId: string, email: string): Promise<WorkspaceSettings>;
  updateMemberRole(workspaceId: string, memberId: string, role: MemberRole): Promise<void>;
  removeMember(workspaceId: string, memberId: string): Promise<void>;

  createApiKey(input: {
    workspaceId: string;
    userId: string;
    name: string;
    keyPrefix: string;
    keyHash: string;
  }): Promise<ApiKeyRow>;
  listApiKeys(workspaceId: string): Promise<ApiKeyRow[]>;
  revokeApiKey(workspaceId: string, keyId: string): Promise<void>;
  findApiKeyByHash(
    keyHash: string,
  ): Promise<{ workspaceId: string; userId: string; keyId: string; role: MemberRole; email: string } | null>;
  touchApiKey(keyId: string): Promise<void>;

  authFromSession(
    userId: string,
    workspaceId?: string | null,
  ): Promise<AuthContext | null>;

  listLeads(workspaceId: string, filters?: LeadFilters): Promise<LeadSummary[]>;
  findLeads(workspaceId: string, query: FindQuery): Promise<LeadSummary[]>;
  getLead(
    workspaceId: string,
    id: string,
  ): Promise<{ lead: LeadSummary; details: LeadDetails } | null>;
  nextLeadId(workspaceId: string): Promise<{ id: string; n: number }>;
  upsertLead(
    workspaceId: string,
    lead: LeadSummary,
    details: LeadDetails,
  ): Promise<{ lead: LeadSummary; details: LeadDetails }>;
  deleteLead(workspaceId: string, id: string): Promise<void>;
  replaceTimeline(
    workspaceId: string,
    id: string,
    timeline: TimelineItem[],
    leadPatch: Partial<LeadSummary>,
  ): Promise<{ lead: LeadSummary; details: LeadDetails }>;
}
