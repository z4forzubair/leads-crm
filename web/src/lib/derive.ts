import type { LeadDetails, LeadSummary, Stage, TimelineItem, TouchState } from "./types";

const AUTO = new Set(["New", "Initiated", "Contacted"]);
const CLOSED = new Set(["Client", "Lost", "Not interested"]);
const FIRST_KINDS = ["invite", "inmail", "email", "dm", "message", "call"] as const;
const PENDING = new Set(["draft", "scheduled"]);

const KIND_NAME: Record<string, string> = {
  invite: "Connection note",
  inmail: "InMail",
  email: "Email",
  dm: "LinkedIn message",
  message: "Message",
  call: "Call",
  reply: "Their reply",
  note: "Note",
  event: "Event",
};

export function itemName(t: TimelineItem): string {
  return t.label || KIND_NAME[t.kind] || t.kind || "Item";
}

export function summarize(
  details: Pick<LeadDetails, "timeline"> | null | undefined,
  lead: Partial<LeadSummary> = {},
): Pick<
  LeadSummary,
  | "touches"
  | "connected"
  | "nextDue"
  | "nextDueWhat"
  | "lastIn"
  | "lastOut"
  | "needsAnswer"
  | "firstContact"
  | "stage"
> {
  const tl = (details?.timeline || []).filter((t) => t && typeof t === "object");
  const touches = {} as LeadSummary["touches"];
  for (const k of FIRST_KINDS) {
    const its = tl.filter((t) => t.kind === k && t.round === "first");
    let state: TouchState = null;
    if (!its.length) state = null;
    else if (its.some((t) => t.status === "sent")) state = "sent";
    else if (its.some((t) => PENDING.has(t.status))) state = "planned";
    else state = "skipped";
    touches[k] = state;
  }

  const firstSent = tl.some((t) => t.round === "first" && t.status === "sent");
  const firstPending = tl.some((t) => t.round === "first" && PENDING.has(t.status));
  const pending = tl
    .filter((t) => PENDING.has(t.status) && t.planned)
    .sort((a, b) => String(a.planned).localeCompare(String(b.planned)));
  const comm = tl
    .map((t, i) => [i, t] as const)
    .filter(([, t]) => (t.status === "sent" || t.status === "received") && t.date)
    .sort((a, b) => {
      const d = String(a[1].date).localeCompare(String(b[1].date));
      return d !== 0 ? d : a[0] - b[0];
    });
  const ins = comm.filter(([, t]) => t.status === "received").map(([, t]) => t);
  const outs = comm.filter(([, t]) => t.status === "sent").map(([, t]) => t);

  let stage: Stage = (lead.stage as Stage) || "New";
  if (AUTO.has(stage)) {
    if (ins.length) stage = "Replied";
    else if (firstSent && firstPending) stage = "Initiated";
    else if (outs.length) stage = "Contacted";
    else stage = "New";
  }

  const closed = CLOSED.has(stage);
  const connected =
    tl.some(
      (t) =>
        t.kind === "event" &&
        /connected/i.test(String(t.label || t.body || "")),
    ) || Boolean(lead.connected);

  return {
    touches,
    connected,
    nextDue: closed || !pending.length ? null : pending[0].planned,
    nextDueWhat: closed || !pending.length ? null : itemName(pending[0]),
    lastIn: ins.length ? ins[ins.length - 1].date : null,
    lastOut: outs.length ? outs[outs.length - 1].date : null,
    needsAnswer: !closed && comm.length > 0 && comm[comm.length - 1][1].status === "received",
    firstContact: outs.length ? outs[0].date : null,
    stage,
  };
}

export function skipPendingTimeline(timeline: TimelineItem[]): TimelineItem[] {
  return timeline.map((t) =>
    t.status === "draft" || t.status === "scheduled" ? { ...t, status: "skipped" } : t,
  );
}
