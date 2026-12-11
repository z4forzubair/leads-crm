"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { api } from "@/lib/client-api";

export default function InviteCompletePage() {
  const params = useParams<{ token: string }>();
  const [msg, setMsg] = useState("Accepting invite…");

  useEffect(() => {
    api("/api/v1/team/accept", {
      method: "POST",
      body: JSON.stringify({ token: params.token }),
    })
      .then(() => setMsg("You're in. Open the CRM to work leads."))
      .catch((err) => setMsg(err instanceof Error ? err.message : "failed"));
  }, [params.token]);

  return (
    <main className="hero-land">
      <section className="panel">
        <h1>Invite</h1>
        <p className="muted">{msg}</p>
        <Link className="btn primary" href="/app">
          Open CRM
        </Link>
      </section>
    </main>
  );
}
