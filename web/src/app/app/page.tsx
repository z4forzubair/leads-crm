"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { api, getStoredKey, setStoredKey } from "@/lib/client-api";

type CompactLead = {
  id: string;
  name: string | null;
  title: string | null;
  company: string | null;
  stage: string;
  sender: string | null;
  pipeline: string | null;
  nextDue: string | null;
  nextDueWhat: string | null;
  needsAnswer: boolean;
  lastIn: string | null;
  lastOut: string | null;
  email: string | null;
  linkedin: string | null;
  tags: string[];
};

type LeadDetail = {
  lead: CompactLead;
  details: {
    angle: string | null;
    project: string | null;
    context: Array<{ heading: string; link: string | null; text: string }>;
    timeline: Array<{
      id: string;
      kind: string;
      label: string | null;
      channel: string | null;
      subject: string | null;
      body: string | null;
      planned: string | null;
      date: string | null;
      status: string;
    }>;
  };
};

type Filter = "all" | "answer" | "due" | "active";

export default function LeadsPage() {
  const [leads, setLeads] = useState<CompactLead[]>([]);
  const [due, setDue] = useState<CompactLead[]>([]);
  const [needsAnswer, setNeedsAnswer] = useState<CompactLead[]>([]);
  const [q, setQ] = useState("");
  const [stage, setStage] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [selected, setSelected] = useState<string | null>(null);
  const [detail, setDetail] = useState<LeadDetail | null>(null);
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);
  const [title, setTitle] = useState("Leads CRM");

  const ensureAuth = useCallback(async () => {
    if (getStoredKey()) return true;
    try {
      // Prefer session cookie (Supabase). Probe settings without a key.
      await api("/api/v1/settings");
      return true;
    } catch {
      // Bootstrap demo when no Supabase session / key.
      try {
        const data = await api<{ secret?: string }>("/api/v1/demo/bootstrap", {
          method: "POST",
        });
        if (data.secret) setStoredKey(data.secret);
        return Boolean(data.secret || getStoredKey());
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Not signed in. Open /login or configure an API key.",
        );
        return false;
      }
    }
  }, []);

  const refresh = useCallback(async () => {
    const ok = await ensureAuth();
    if (!ok) return;
    const [list, dueRes, settings] = await Promise.all([
      api<{ leads: CompactLead[] }>("/api/v1/leads?limit=200"),
      api<{ due: CompactLead[]; needsAnswer: CompactLead[] }>("/api/v1/due"),
      api<{ name?: string }>("/api/v1/settings"),
    ]);
    setLeads(list.leads);
    setDue(dueRes.due);
    setNeedsAnswer(dueRes.needsAnswer);
    if (settings.name) setTitle(settings.name);
    setReady(true);
  }, [ensureAuth]);

  useEffect(() => {
    refresh().catch((err) => setError(err instanceof Error ? err.message : "load_failed"));
  }, [refresh]);

  useEffect(() => {
    document.title = title;
  }, [title]);

  useEffect(() => {
    if (!selected) {
      setDetail(null);
      return;
    }
    api<LeadDetail>(`/api/v1/leads/${selected}`)
      .then(setDetail)
      .catch((err) => setError(err instanceof Error ? err.message : "detail_failed"));
  }, [selected]);

  const visible = useMemo(() => {
    let rows = leads;
    if (filter === "answer") rows = needsAnswer;
    else if (filter === "due") rows = due;
    else if (filter === "active") {
      rows = leads.filter(
        (l) => !["Client", "Lost", "Not interested"].includes(l.stage),
      );
    }
    if (stage) rows = rows.filter((l) => l.stage === stage);
    if (q.trim()) {
      const t = q.trim().toLowerCase();
      rows = rows.filter(
        (l) =>
          l.id.toLowerCase().includes(t) ||
          (l.name || "").toLowerCase().includes(t) ||
          (l.company || "").toLowerCase().includes(t) ||
          (l.email || "").toLowerCase().includes(t) ||
          l.tags.some((x) => x.toLowerCase().includes(t)),
      );
    }
    return rows;
  }, [leads, due, needsAnswer, filter, stage, q]);

  return (
    <>
      {error ? <div className="banner">{error}</div> : null}
      {!ready && !error ? <div className="muted">Loading leads…</div> : null}

      <div className="tiles" role="group" aria-label="Quick filters">
        <button
          className="tile answer"
          aria-pressed={filter === "answer"}
          onClick={() => setFilter("answer")}
          type="button"
        >
          <b>{needsAnswer.length}</b>
          <span>Replied, needs your answer</span>
        </button>
        <button
          className="tile due"
          aria-pressed={filter === "due"}
          onClick={() => setFilter("due")}
          type="button"
        >
          <b>{due.length}</b>
          <span>Follow-ups due or late</span>
        </button>
        <button
          className="tile"
          aria-pressed={filter === "active"}
          onClick={() => setFilter("active")}
          type="button"
        >
          <b>
            {
              leads.filter(
                (l) => !["Client", "Lost", "Not interested"].includes(l.stage),
              ).length
            }
          </b>
          <span>Active leads</span>
        </button>
        <button
          className="tile"
          aria-pressed={filter === "all"}
          onClick={() => setFilter("all")}
          type="button"
        >
          <b>{leads.length}</b>
          <span>All leads</span>
        </button>
      </div>

      <div className="main">
        <section className="panel" aria-label="Leads">
          <div className="toolbar">
            <input
              type="search"
              placeholder="Search name, company, email, tag"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              aria-label="Search leads"
            />
            <select
              aria-label="Stage"
              value={stage}
              onChange={(e) => setStage(e.target.value)}
            >
              <option value="">All stages</option>
              {[
                "New",
                "Initiated",
                "Contacted",
                "Replied",
                "Meeting",
                "Proposal",
                "Client",
                "Lost",
                "Not interested",
              ].map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
            <button className="btn" type="button" onClick={() => refresh()}>
              Refresh
            </button>
          </div>
          <div className="tablebox">
            <table>
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Lead</th>
                  <th>Stage</th>
                  <th>Next</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((l) => (
                  <tr
                    key={l.id}
                    aria-selected={selected === l.id}
                    onClick={() => setSelected(l.id)}
                  >
                    <td className="id">{l.id}</td>
                    <td className="who">
                      <b>{l.name || "Unnamed"}</b>
                      <span>
                        {[l.title, l.company].filter(Boolean).join(" · ")}
                      </span>
                    </td>
                    <td>
                      <span
                        className={`pill ${l.stage.replace(/\s+/g, "-")}`}
                      >
                        {l.stage}
                      </span>
                    </td>
                    <td className="muted">
                      {l.needsAnswer
                        ? "Needs your answer"
                        : l.nextDue
                          ? `${l.nextDueWhat || "Follow-up"} · ${l.nextDue}`
                          : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!visible.length && ready ? (
              <div className="empty">
                <p>
                  No leads yet. Import a CSV/JSON backup, or ask Claude/Grok to add
                  one through MCP.
                </p>
              </div>
            ) : null}
          </div>
        </section>

        <section className="panel detail" aria-label="Lead detail">
          {!detail ? (
            <div className="empty">Select a lead to see context and timeline.</div>
          ) : (
            <>
              <div className="detail-head">
                <h3>{detail.lead.name || detail.lead.id}</h3>
                <div className="meta">
                  <span className="id">{detail.lead.id}</span>
                  <span className={`pill ${detail.lead.stage.replace(/\s+/g, "-")}`}>
                    {detail.lead.stage}
                  </span>
                  {detail.lead.company ? <span>{detail.lead.company}</span> : null}
                  {detail.lead.email ? <span>{detail.lead.email}</span> : null}
                  {detail.lead.linkedin ? (
                    <a href={detail.lead.linkedin} target="_blank" rel="noreferrer">
                      LinkedIn
                    </a>
                  ) : null}
                </div>
              </div>
              {detail.details.angle ? (
                <section className="stack">
                  <h2>Angle</h2>
                  <p>{detail.details.angle}</p>
                </section>
              ) : null}
              {detail.details.context?.length ? (
                <section className="stack">
                  <h2>Context</h2>
                  {detail.details.context.map((c, i) => (
                    <div key={`${c.heading}-${i}`}>
                      <strong>{c.heading}</strong>
                      {c.link ? (
                        <div>
                          <a href={c.link} target="_blank" rel="noreferrer">
                            {c.link}
                          </a>
                        </div>
                      ) : null}
                      <p className="muted" style={{ whiteSpace: "pre-wrap" }}>
                        {c.text}
                      </p>
                    </div>
                  ))}
                </section>
              ) : null}
              <section className="stack">
                <h2>Timeline</h2>
                {!detail.details.timeline.length ? (
                  <p className="muted">No messages yet.</p>
                ) : (
                  detail.details.timeline.map((t) => (
                    <div
                      key={t.id}
                      className={`item ${t.status === "received" ? "received" : ""} ${
                        t.status === "draft" || t.status === "scheduled" ? "planned" : ""
                      }`}
                    >
                      <div className="top">
                        <b>
                          {t.label || t.kind}
                          {t.channel ? ` · ${t.channel}` : ""}
                        </b>
                        <span>
                          {t.status}
                          {t.date ? ` · ${t.date}` : t.planned ? ` · planned ${t.planned}` : ""}
                        </span>
                      </div>
                      {t.subject ? <div>{t.subject}</div> : null}
                      {t.body ? <p>{t.body}</p> : null}
                    </div>
                  ))
                )}
              </section>
            </>
          )}
        </section>
      </div>
    </>
  );
}
