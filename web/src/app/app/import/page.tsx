"use client";

import { useState } from "react";
import { api } from "@/lib/client-api";

export default function ImportPage() {
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  async function onFile(file: File) {
    setBusy(true);
    setMsg("");
    try {
      const text = await file.text();
      if (file.name.endsWith(".json") || text.trim().startsWith("{")) {
        const backup = JSON.parse(text);
        const res = await api<{ added: number; updated: number }>("/api/v1/import", {
          method: "POST",
          body: JSON.stringify({ format: "backup", backup }),
        });
        setMsg(`Backup imported: ${res.added} added, ${res.updated} updated. Prefer JSON backup over CSV to keep timelines.`);
      } else {
        const res = await api<{ added: number; updated: number; skipped: number }>(
          "/api/v1/import",
          {
            method: "POST",
            body: JSON.stringify({ format: "csv", csv: text }),
          },
        );
        setMsg(
          `CSV imported: ${res.added} added, ${res.updated} updated, ${res.skipped} skipped. CSV is summary-only — use Export backup (JSON) from Claude CRM if you need message history.`,
        );
      }
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "import_failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card-form" style={{ maxWidth: 640 }}>
      <h2>Import</h2>
      <p className="muted">
        From the Claude CRM page: <strong>Export backup</strong> (JSON) keeps full
        timelines and context. <strong>Export CSV</strong> brings lead summaries only.
      </p>
      <label className="field">
        CSV or JSON backup
        <input
          type="file"
          accept=".csv,.json,text/csv,application/json"
          disabled={busy}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void onFile(f);
          }}
        />
      </label>
      {msg ? <p className="muted">{msg}</p> : null}
    </section>
  );
}
