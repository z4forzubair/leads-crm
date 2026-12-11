"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/app", label: "Leads" },
  { href: "/app/import", label: "Import" },
  { href: "/app/team", label: "Team" },
  { href: "/app/keys", label: "AI keys" },
  { href: "/app/settings", label: "Settings" },
  { href: "/app/connect", label: "Connect" },
];

export function AppNav({ title }: { title?: string }) {
  const path = usePathname();
  return (
    <header className="app-head">
      <div>
        <h1>{title || "Leads CRM"}</h1>
        <div className="sub">Shared across Claude, Grok, and your team</div>
      </div>
      <nav className="nav">
        {LINKS.map((l) => (
          <Link
            key={l.href}
            href={l.href}
            className="btn"
            style={
              path === l.href || (l.href !== "/app" && path?.startsWith(l.href))
                ? { borderColor: "var(--accent)", color: "var(--accent)" }
                : undefined
            }
          >
            {l.label}
          </Link>
        ))}
      </nav>
    </header>
  );
}
