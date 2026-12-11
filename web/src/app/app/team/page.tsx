"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/client-api";

type Member = {
  id: string;
  email: string;
  displayName: string | null;
  role: string;
};
type Invite = {
  id: string;
  email: string;
  role: string;
  token: string;
  createdAt: string;
};

export default function TeamPage() {
  const [members, setMembers] = useState<Member[]>([]);
  const [invites, setInvites] = useState<Invite[]>([]);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("contributor");
  const [msg, setMsg] = useState("");
  const [lastLink, setLastLink] = useState("");

  async function refresh() {
    const data = await api<{ members: Member[]; invites: Invite[] }>("/api/v1/team");
    setMembers(data.members);
    setInvites(data.invites);
  }

  useEffect(() => {
    refresh().catch((err) => setMsg(err instanceof Error ? err.message : "failed"));
  }, []);

  async function invite() {
    setMsg("");
    const data = await api<{ invite: Invite; acceptPath: string }>("/api/v1/team", {
      method: "POST",
      body: JSON.stringify({ email, role }),
    });
    setLastLink(`${window.location.origin}${data.acceptPath}`);
    setEmail("");
    await refresh();
  }

  return (
    <section className="stack" style={{ maxWidth: 720 }}>
      <div className="card-form" style={{ maxWidth: "100%" }}>
        <h2>Teammates</h2>
        <p className="muted">
          Owners and editors can invite people. Contributors can work leads; viewers are
          read-only via the web UI policies.
        </p>
        <div className="row">
          <input
            type="email"
            placeholder="teammate@company.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <select value={role} onChange={(e) => setRole(e.target.value)}>
            <option value="contributor">Contributor</option>
            <option value="editor">Editor</option>
            <option value="viewer">Viewer</option>
            <option value="owner">Owner</option>
          </select>
          <button className="btn primary" type="button" onClick={() => void invite()}>
            Invite
          </button>
        </div>
        {lastLink ? (
          <div className="banner info">
            Invite link: <span className="mono">{lastLink}</span>
          </div>
        ) : null}
        {msg ? <p className="muted">{msg}</p> : null}
      </div>

      <div className="panel">
        <div className="tablebox">
          <table>
            <thead>
              <tr>
                <th>Member</th>
                <th>Role</th>
              </tr>
            </thead>
            <tbody>
              {members.map((m) => (
                <tr key={m.id}>
                  <td>
                    <b>{m.displayName || m.email}</b>
                    <div className="muted">{m.email}</div>
                  </td>
                  <td>{m.role}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {invites.length ? (
        <div className="panel">
          <div className="tablebox">
            <table>
              <thead>
                <tr>
                  <th>Pending invite</th>
                  <th>Role</th>
                </tr>
              </thead>
              <tbody>
                {invites.map((i) => (
                  <tr key={i.id}>
                    <td>{i.email}</td>
                    <td>{i.role}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}
    </section>
  );
}
