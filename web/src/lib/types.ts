export const STAGES = [
  "New",
  "Initiated",
  "Contacted",
  "Replied",
  "Meeting",
  "Proposal",
  "Client",
  "Lost",
  "Not interested",
] as const;

export type Stage = (typeof STAGES)[number];
export type MemberRole = "owner" | "editor" | "contributor" | "viewer";

export type TouchKind =
  | "invite"
  | "inmail"
  | "email"
  | "dm"
  | "message"
  | "call"
  | "reply"
  | "note"
  | "event";

export type TouchStatus =
  | "draft"
  | "scheduled"
  | "sent"
  | "skipped"
  | "received"
  | "done";

export type TouchRound = "first" | "follow-up" | null;

export interface TimelineItem {
  id: string;
  kind: TouchKind;
  round: TouchRound;
  label: string | null;
  channel: string | null;
  subject: string | null;
  body: string | null;
  planned: string | null;
  date: string | null;
  status: TouchStatus;
}

export interface ContextBlock {
  heading: string;
  link: string | null;
  text: string;
}

export interface LeadDetails {
  id: string;
  angle: string | null;
  project: string | null;
  context: ContextBlock[];
  timeline: TimelineItem[];
  updatedAt: string;
}

export type TouchState = "sent" | "planned" | "skipped" | null;

export interface LeadSummary {
  id: string;
  n: number;
  demo?: boolean;
  name: string | null;
  title: string | null;
  company: string | null;
  location: string | null;
  website: string | null;
  linkedin: string | null;
  email: string | null;
  phone: string | null;
  sender: string | null;
  brand: string | null;
  pipeline: string | null;
  campaign: string | null;
  chatUrl: string | null;
  stage: Stage;
  tags: string[];
  refs: string[];
  linkedinKey: string | null;
  emailKey: string | null;
  phoneKey: string | null;
  search: string[];
  touches: Record<"invite" | "inmail" | "email" | "dm" | "message" | "call", TouchState>;
  connected: boolean;
  nextDue: string | null;
  nextDueWhat: string | null;
  lastIn: string | null;
  lastOut: string | null;
  needsAnswer: boolean;
  firstContact: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface WorkspaceSettings {
  id: string;
  slug: string;
  name: string;
  you: string | null;
  senders: string[];
  defaultSender: string;
  pipelines: string[];
  brands: string[];
  timezone: string;
  noteLimit: number;
  rules: string;
  createdAt: string;
  updatedAt: string;
}

export interface AuthContext {
  workspaceId: string;
  userId: string;
  email: string;
  role: MemberRole;
  via: "session" | "api_key";
  apiKeyId?: string;
}

export function canWrite(role: MemberRole): boolean {
  return role === "owner" || role === "editor" || role === "contributor";
}

export function canAdmin(role: MemberRole): boolean {
  return role === "owner" || role === "editor";
}

/** Compact lead for list / due / find responses. */
export function compactLead(lead: LeadSummary) {
  return {
    id: lead.id,
    name: lead.name,
    title: lead.title,
    company: lead.company,
    stage: lead.stage,
    sender: lead.sender,
    pipeline: lead.pipeline,
    nextDue: lead.nextDue,
    nextDueWhat: lead.nextDueWhat,
    needsAnswer: lead.needsAnswer,
    lastIn: lead.lastIn,
    lastOut: lead.lastOut,
    email: lead.email,
    linkedin: lead.linkedin,
    tags: lead.tags,
  };
}
