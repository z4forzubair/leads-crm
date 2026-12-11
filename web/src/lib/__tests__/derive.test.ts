import { describe, expect, it } from "vitest";
import { summarize } from "../derive";
import { computeKeys } from "../keys";
import { CrmService, parseCsv } from "../crm";
import { MemoryStore } from "../memory-store";
import { mintApiKey, hashApiKey } from "../api-key";
import type { LeadDetails, LeadSummary } from "../types";

describe("derive + keys", () => {
  it("marks needsAnswer when latest touch is a reply", () => {
    const details: LeadDetails = {
      id: "L1",
      angle: null,
      project: null,
      context: [],
      timeline: [
        {
          id: "t1",
          kind: "email",
          round: "first",
          label: "Email",
          channel: "Email",
          subject: "Hi",
          body: "Hello",
          planned: "2026-03-01",
          date: "2026-03-01",
          status: "sent",
        },
        {
          id: "t2",
          kind: "reply",
          round: null,
          label: null,
          channel: "Email",
          subject: null,
          body: "Sure",
          planned: null,
          date: "2026-03-02",
          status: "received",
        },
      ],
      updatedAt: new Date().toISOString(),
    };
    const out = summarize(details, { stage: "New" });
    expect(out.stage).toBe("Replied");
    expect(out.needsAnswer).toBe(true);
    expect(out.lastIn).toBe("2026-03-02");
  });

  it("builds search keys", () => {
    const keys = computeKeys({
      name: "Ada O'Brien",
      company: "FixAI.tech",
      email: "Ada@FixAI.tech",
      linkedin: "https://www.linkedin.com/in/AdaObrien/",
      phone: "+92 300 1234567",
      tags: ["Hot"],
      refs: ["ROW-9"],
    });
    expect(keys.emailKey).toBe("ada@fixai.tech");
    expect(keys.linkedinKey).toBe("adaobrien");
    expect(keys.phoneKey).toBe("923001234567");
    expect(keys.search).toContain("o'brien");
    expect(keys.search).toContain("fixai.tech");
    expect(keys.search).toContain("row-9");
  });
});

describe("crm service", () => {
  it("adds, plans, marks sent, logs reply, and answers whats_due", async () => {
    const store = new MemoryStore();
    const crm = new CrmService(store);
    const { settings } = await store.ensureUserWorkspace({
      userId: "u1",
      email: "owner@example.com",
      timezone: "Asia/Karachi",
    });
    const auth = {
      workspaceId: settings.id,
      userId: "u1",
      email: "owner@example.com",
      role: "owner" as const,
      via: "api_key" as const,
    };

    const created = await crm.addOrUpdateLead(auth, {
      name: "Jordan Example",
      company: "Example Analytics",
      email: "jordan@example.com",
      context: [{ heading: "Notes", link: null, text: "Found on LinkedIn" }],
    });
    expect(created.action).toBe("created");
    expect(created.lead.id).toBe("L1");

    await crm.planOutreach(auth, {
      id: "L1",
      items: [
        {
          kind: "email",
          subject: "Hello",
          body: "Hi Jordan",
          planned: "2020-01-01",
        },
      ],
    });
    await crm.markSent(auth, { id: "L1", items: [{ kind: "email" }], date: "2020-01-01" });
    await crm.logEvent(auth, {
      id: "L1",
      kind: "reply",
      body: "Interested",
      date: "2020-01-02",
    });

    const due = await crm.whatsDue(auth);
    expect(due.needsAnswer.some((l) => l.id === "L1")).toBe(true);

    const got = await crm.get(auth, "L1");
    expect(got.details.timeline).toHaveLength(2);
    expect(got.lead.stage).toBe("Replied");
  });

  it("imports Claude CSV summaries", async () => {
    const store = new MemoryStore();
    const crm = new CrmService(store);
    const { settings } = await store.ensureUserWorkspace({
      userId: "u1",
      email: "owner@example.com",
    });
    const auth = {
      workspaceId: settings.id,
      userId: "u1",
      email: "owner@example.com",
      role: "owner" as const,
      via: "session" as const,
    };
    const csv = `id,pipeline,name,title,company,location,email,phone,linkedin,website,sender,brand,campaign,stage,tags,refs,connected,nextDue,nextDueWhat,lastOut,lastIn,firstContact,chatUrl
L12,,Maya Chen,CEO,Acme,,maya@acme.com,,,https://linkedin.com/in/mayachen,,,,Contacted,Hot;West,SHEET-1,,,,,,,,,`;
    const rows = parseCsv(csv);
    const res = await crm.importCsv(auth, rows);
    expect(res.added).toBe(1);
    const found = await crm.find(auth, { email: "maya@acme.com" });
    expect(found.matches[0]?.name).toBe("Maya Chen");
  });

  it("mints and authenticates API keys", async () => {
    const store = new MemoryStore();
    const { settings } = await store.ensureUserWorkspace({
      userId: "u1",
      email: "owner@example.com",
    });
    const minted = mintApiKey();
    await store.createApiKey({
      workspaceId: settings.id,
      userId: "u1",
      name: "test",
      keyPrefix: minted.prefix,
      keyHash: minted.hash,
    });
    const hit = await store.findApiKeyByHash(hashApiKey(minted.raw));
    expect(hit?.workspaceId).toBe(settings.id);
    expect(hit?.email).toBe("owner@example.com");
  });
});

// typecheck helper — LeadSummary import used for clarity in editors
export type _Lead = LeadSummary;
