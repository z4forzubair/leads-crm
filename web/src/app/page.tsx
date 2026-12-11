import Link from "next/link";

export default function HomePage() {
  return (
    <main className="hero-land">
      <section className="panel">
        <h1>Leads CRM</h1>
        <p className="muted">
          One lead memory for Claude, Grok, ChatGPT, and your teammates. Intent-shaped
          API and MCP tools — not a HubSpot-sized tool tax.
        </p>
        <div className="row">
          <Link className="btn primary" href="/login">
            Sign in
          </Link>
          <Link className="btn" href="/app">
            Open CRM
          </Link>
        </div>
        <p className="muted">
          Local/dev without Supabase uses an in-memory demo workspace. Production uses
          Vercel + Supabase.
        </p>
      </section>
    </main>
  );
}
