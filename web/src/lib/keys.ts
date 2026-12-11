import type { LeadSummary } from "./types";

export function linkedinKey(url: string | null | undefined): string | null {
  const m = String(url || "").match(/linkedin\.com\/in\/([^/?#]+)/i);
  if (!m) return null;
  try {
    return decodeURIComponent(m[1]).toLowerCase();
  } catch {
    return m[1].toLowerCase();
  }
}

export function emailKey(email: string | null | undefined): string | null {
  const s = String(email || "").trim().toLowerCase();
  return s.includes("@") && !s.startsWith("@") ? s : null;
}

export function phoneKey(phone: string | null | undefined): string | null {
  const d = String(phone || "").replace(/\D+/g, "");
  return d.length >= 6 ? d : null;
}

function websiteHost(u: string | null | undefined): string | null {
  const m = String(u || "")
    .trim()
    .toLowerCase()
    .match(/^(?:[a-z][a-z0-9+.\-]*:\/\/)?(?:www\.)?([^/?#:\s]+)/);
  return m && m[1].includes(".") ? m[1] : null;
}

export function searchTokens(lead: Partial<LeadSummary>): string[] {
  const out = new Set<string>();
  const add = (w: unknown) => {
    const s = String(w || "")
      .trim()
      .toLowerCase();
    if (s.length >= 2) out.add(s);
  };

  for (const chunk of `${lead.name || ""} ${lead.company || ""}`.split(/\s+/)) {
    const w = chunk.replace(/^[\W_]+|[\W_]+$/g, "");
    if (/[-.'’]/.test(w)) add(w);
    for (const part of w.split(/[\W_]+/)) add(part);
  }

  const ek = emailKey(lead.email);
  if (ek) {
    add(ek);
    add(ek.split("@", 2)[1]);
  }
  add(websiteHost(lead.website));
  add(linkedinKey(lead.linkedin));
  add(phoneKey(lead.phone));
  for (const t of lead.tags || []) add(t);
  for (const r of lead.refs || []) add(r);
  return [...out];
}

export function computeKeys(lead: Partial<LeadSummary>) {
  return {
    linkedinKey: linkedinKey(lead.linkedin),
    emailKey: emailKey(lead.email),
    phoneKey: phoneKey(lead.phone),
    search: searchTokens(lead),
  };
}
