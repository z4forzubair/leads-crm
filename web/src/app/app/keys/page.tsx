"use client";

import { useEffect, useState } from "react";
import { api, setStoredKey } from "@/lib/client-api";

type KeyRow = {
  id: string;
  name: string;
  keyPrefix: string;
  createdAt: string;
  lastUsedAt: string | null;
};

export default function KeysPage() {
  const [keys, setKeys] = useState<KeyRow[]>([]);
  const [name, setName] = useState("Claude / Grok");
  const [secret, setSecret] = useState<string | null>(null);
  const [msg, setMsg] = useState("");

  async function refresh() {
    const data = await api<{ keys: KeyRow[] }>("/api/v1/keys");
    setKeys(data.keys);
  }

  useEffect(() => {
    refresh().catch((err) => setMsg(err instanceof Error ? err.message : "failed"));
  }, []);

  async function createKey() {
    setMsg("");
    setSecret(null);
    const data = await api<{ secret: string; key: KeyRow }>("/api/v1/keys", {
      method: "POST",
      body: JSON.stringify({ name }),
    });
    setSecret(data.secret);
    setStoredKey(data.secret);
    await refresh();
  }

  async function revoke(id: string) {
    await api(`/api/v1/keys/${id}`, { method: "DELETE" });
    await refresh();
  }

  return (
    <section className="stack" style={{ maxWidth: 720 }}>
      <div className="card-form" style={{ maxWidth: "100%" }}>
        <h2>AI API keys</h2>
        <p className="muted">
          Create a key for Claude, Grok/Cursor, or ChatGPT. Paste it as{" "}
          <span className="mono">Authorization: Bearer lcrm_…</span> on the MCP or REST API.
        </p>
        <div className="row">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Key name"
          />
          <button className="btn primary" type="button" onClick={() => void createKey()}>
            Create key
          </button>
        </div>
        {secret ? (
          <div className="banner info">
            Copy now: <span className="mono">{secret}</span>
          </div>
        ) : null}
        {msg ? <p className="muted">{msg}</p> : null}
      </div>

      <div className="panel">
        <div className="tablebox">
          <table>
            <thead>
              <tr>
                <th>Name</th>
                <th>Prefix</th>
                <th>Last used</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {keys.map((k) => (
                <tr key={k.id}>
                  <td>{k.name}</td>
                  <td className="mono">{k.keyPrefix}…</td>
                  <td className="muted">{k.lastUsedAt || "—"}</td>
                  <td>
                    <button className="btn danger" type="button" onClick={() => void revoke(k.id)}>
                      Revoke
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!keys.length ? <div className="empty">No keys yet.</div> : null}
        </div>
      </div>
    </section>
  );
}
