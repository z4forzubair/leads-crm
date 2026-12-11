"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { createAnonClient } from "@/lib/supabase";
import { api, setStoredKey } from "@/lib/client-api";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const supabaseConfigured = Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  );

  async function onMagicLink(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg("");
    try {
      const supabase = createAnonClient();
      const origin = window.location.origin;
      const { error } = await supabase.auth.signInWithOtp({
        email,
        options: { emailRedirectTo: `${origin}/api/auth/callback` },
      });
      if (error) throw error;
      setMsg("Check your email for the sign-in link.");
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Sign-in failed");
    } finally {
      setBusy(false);
    }
  }

  async function onDemo() {
    setBusy(true);
    setMsg("");
    try {
      const data = await api<{ secret?: string; message?: string }>(
        "/api/v1/demo/bootstrap",
        { method: "POST" },
      );
      if (data.secret) setStoredKey(data.secret);
      window.location.href = "/app";
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Demo bootstrap failed");
      setBusy(false);
    }
  }

  return (
    <main className="hero-land">
      <section className="panel">
        <h1>Sign in</h1>
        {supabaseConfigured ? (
          <form className="stack" onSubmit={onMagicLink}>
            <label className="field">
              Work email
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@company.com"
              />
            </label>
            <button className="btn primary" disabled={busy} type="submit">
              Email me a link
            </button>
          </form>
        ) : (
          <div className="stack">
            <p className="muted">
              Supabase is not configured in this environment. Use the local demo
              workspace (in-memory).
            </p>
            <button className="btn primary" disabled={busy} onClick={onDemo} type="button">
              Enter demo CRM
            </button>
          </div>
        )}
        {msg ? <p className="muted">{msg}</p> : null}
        <Link className="muted" href="/">
          Back
        </Link>
      </section>
    </main>
  );
}
