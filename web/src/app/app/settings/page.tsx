"use client";

import { FormEvent, useEffect, useState } from "react";
import { api } from "@/lib/client-api";

type Settings = {
  name: string;
  you: string | null;
  senders: string[];
  defaultSender: string;
  pipelines: string[];
  brands: string[];
  timezone: string;
  noteLimit: number;
  rules: string;
};

function listToText(v: string[] | string) {
  return Array.isArray(v) ? v.join(", ") : String(v || "");
}

function textToList(v: string) {
  return v
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

export default function SettingsPage() {
  const [form, setForm] = useState<Settings | null>(null);
  const [sendersText, setSendersText] = useState("");
  const [pipelinesText, setPipelinesText] = useState("");
  const [brandsText, setBrandsText] = useState("");
  const [msg, setMsg] = useState("");

  useEffect(() => {
    api<Settings>("/api/v1/settings")
      .then((s) => {
        setForm(s);
        setSendersText(listToText(s.senders));
        setPipelinesText(listToText(s.pipelines));
        setBrandsText(listToText(s.brands));
      })
      .catch((err) => setMsg(err instanceof Error ? err.message : "failed"));
  }, []);

  async function onSave(e: FormEvent) {
    e.preventDefault();
    if (!form) return;
    setMsg("");
    const saved = await api<Settings>("/api/v1/settings", {
      method: "PATCH",
      body: JSON.stringify({
        ...form,
        senders: textToList(sendersText),
        pipelines: textToList(pipelinesText),
        brands: textToList(brandsText),
      }),
    });
    setForm(saved);
    setSendersText(listToText(saved.senders));
    setPipelinesText(listToText(saved.pipelines));
    setBrandsText(listToText(saved.brands));
    setMsg("Saved");
  }

  if (!form) return <p className="muted">{msg || "Loading…"}</p>;

  return (
    <form className="card-form" style={{ maxWidth: 640 }} onSubmit={onSave}>
      <h2>Settings</h2>
      <label className="field">
        CRM name
        <input
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
        />
      </label>
      <label className="field">
        Your name
        <input
          value={form.you || ""}
          onChange={(e) => setForm({ ...form, you: e.target.value })}
        />
      </label>
      <label className="field">
        Time zone (IANA)
        <input
          value={form.timezone}
          onChange={(e) => setForm({ ...form, timezone: e.target.value })}
          placeholder="Asia/Karachi"
        />
      </label>
      <label className="field">
        Senders (comma-separated)
        <input value={sendersText} onChange={(e) => setSendersText(e.target.value)} />
      </label>
      <label className="field">
        Default sender
        <input
          value={form.defaultSender}
          onChange={(e) => setForm({ ...form, defaultSender: e.target.value })}
        />
      </label>
      <label className="field">
        Pipelines (comma-separated)
        <input value={pipelinesText} onChange={(e) => setPipelinesText(e.target.value)} />
      </label>
      <label className="field">
        Brands (comma-separated)
        <input value={brandsText} onChange={(e) => setBrandsText(e.target.value)} />
      </label>
      <label className="field">
        LinkedIn note limit
        <input
          type="number"
          value={form.noteLimit}
          onChange={(e) => setForm({ ...form, noteLimit: Number(e.target.value) })}
        />
      </label>
      <label className="field">
        Rules for AI (free text)
        <textarea
          value={form.rules}
          onChange={(e) => setForm({ ...form, rules: e.target.value })}
          placeholder="e.g. Mark emails sent only when I say so"
        />
      </label>
      <button className="btn primary" type="submit">
        Save
      </button>
      {msg ? <p className="muted">{msg}</p> : null}
    </form>
  );
}
