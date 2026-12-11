"use client";

import { useParams } from "next/navigation";
import { useState } from "react";
import Link from "next/link";
import { createAnonClient } from "@/lib/supabase";

export default function InvitePage() {
  const params = useParams<{ token: string }>();
  const [email, setEmail] = useState("");
  const [msg, setMsg] = useState("");
  const supabaseConfigured = Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  );

  async function accept() {
    setMsg("");
    try {
      if (!supabaseConfigured) {
        const res = await fetch("/api/v1/team/accept", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token: params.token, email }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "failed");
        setMsg("Invite accepted. Open the CRM.");
        return;
      }
      const supabase = createAnonClient();
      const { error } = await supabase.auth.signInWithOtp({
        email,
        options: {
          emailRedirectTo: `${window.location.origin}/api/auth/callback?next=/invite/${params.token}/complete`,
        },
      });
      if (error) throw error;
      setMsg("Check your email to finish joining.");
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "failed");
    }
  }

  return (
    <main className="hero-land">
      <section className="panel">
        <h1>Join workspace</h1>
        <label className="field">
          Your email (must match the invite)
          <input value={email} onChange={(e) => setEmail(e.target.value)} type="email" />
        </label>
        <button className="btn primary" type="button" onClick={() => void accept()}>
          Accept invite
        </button>
        {msg ? <p className="muted">{msg}</p> : null}
        <Link href="/app">Open CRM</Link>
      </section>
    </main>
  );
}
