#!/usr/bin/env python3
"""leads-crm helper. Standard library only; Python 3.8+.

    python3 -I crm.py derive DETAILS.json [LEAD.json]          the lead's derived fields, as JSON
    python3 -I crm.py keys LEAD.json                           linkedinKey, emailKey, phoneKey and search
    python3 -I crm.py examples OUT_DIR [--today YYYY-MM-DD]    the two example leads, as documents to write

`derive` applies the same rules as the CRM page (summarize() in assets/leads-crm.html). Pass the
details document (with its timeline) and the lead's summary document (for its stage and connected
flag); a missing lead means stage New. `examples` writes leads-D1.json, details-D1.json,
leads-D2.json and details-D2.json, ready for one database batch with file_path entries.
"""
import json
import os
import re
import sys
from datetime import date, timedelta

STAGES = ["New", "Initiated", "Contacted", "Replied", "Meeting", "Proposal", "Client", "Lost", "Not interested"]
AUTO = {"New", "Initiated", "Contacted"}
CLOSED = {"Client", "Lost", "Not interested"}
FIRST_KINDS = ["invite", "inmail", "email", "dm", "message", "call"]
KIND_NAME = {"invite": "Connection note", "inmail": "InMail", "email": "Email", "dm": "LinkedIn message",
             "message": "Message", "call": "Call", "reply": "Their reply", "note": "Note", "event": "Event"}
PENDING = ("draft", "scheduled")


def item_name(t):
    return t.get("label") or KIND_NAME.get(t.get("kind")) or t.get("kind") or "Item"


def summarize(det, lead=None):
    lead = lead or {}
    tl = [t for t in (det or {}).get("timeline") or [] if isinstance(t, dict)]
    touches = {}
    for k in FIRST_KINDS:
        its = [t for t in tl if t.get("kind") == k and t.get("round") == "first"]
        if not its:
            touches[k] = None
        elif any(t.get("status") == "sent" for t in its):
            touches[k] = "sent"
        elif any(t.get("status") in PENDING for t in its):
            touches[k] = "planned"
        else:
            touches[k] = "skipped"
    first_sent = any(t.get("round") == "first" and t.get("status") == "sent" for t in tl)
    first_pending = any(t.get("round") == "first" and t.get("status") in PENDING for t in tl)
    pending = sorted((t for t in tl if t.get("status") in PENDING and t.get("planned")), key=lambda t: t["planned"])
    comm = sorted(((i, t) for i, t in enumerate(tl) if t.get("status") in ("sent", "received") and t.get("date")),
                  key=lambda it: (it[1]["date"], it[0]))
    ins = [t for _, t in comm if t.get("status") == "received"]
    outs = [t for _, t in comm if t.get("status") == "sent"]
    stage = lead.get("stage") or "New"
    if stage in AUTO:
        if ins:
            stage = "Replied"
        elif first_sent and first_pending:
            stage = "Initiated"
        elif outs:
            stage = "Contacted"
        else:
            stage = "New"
    closed = stage in CLOSED
    connected = any(t.get("kind") == "event" and re.search("connected", t.get("label") or t.get("body") or "", re.I)
                    for t in tl) or bool(lead.get("connected"))
    return {
        "touches": touches,
        "connected": connected,
        "nextDue": None if closed or not pending else pending[0]["planned"],
        "nextDueWhat": None if closed or not pending else item_name(pending[0]),
        "lastIn": ins[-1]["date"] if ins else None,
        "lastOut": outs[-1]["date"] if outs else None,
        "needsAnswer": (not closed) and bool(comm) and comm[-1][1].get("status") == "received",
        "firstContact": outs[0]["date"] if outs else None,
        "stage": stage,
    }


def linkedin_key(url):
    m = re.search(r"linkedin\.com/in/([^/?#]+)", str(url or ""), re.I)
    if not m:
        return None
    try:
        from urllib.parse import unquote
        return unquote(m.group(1)).lower()
    except Exception:
        return m.group(1).lower()


def email_key(e):
    s = str(e or "").strip().lower()
    return s if "@" in s and not s.startswith("@") else None


def phone_key(p):
    d = re.sub(r"\D+", "", str(p or ""))
    return d if len(d) >= 6 else None


def website_host(u):
    m = re.match(r"(?:[a-z][a-z0-9+.\-]*://)?(?:www\.)?([^/?#:\s]+)", str(u or "").strip().lower())
    return m.group(1) if m and m.group(1).find(".") > 0 else None


def _strings(v):
    return [x for x in v if isinstance(x, str) and x.strip()] if isinstance(v, list) else []


def search_tokens(lead):
    out = {}

    def add(w):
        w = str(w or "").strip().lower()
        if len(w) >= 2:
            out[w] = 1
    for chunk in re.split(r"\s+", "%s %s" % (lead.get("name") or "", lead.get("company") or "")):
        w = re.sub(r"^[\W_]+|[\W_]+$", "", chunk)
        if re.search(r"[-.'’]", w):  # pop-up, fixai.tech, o'brien: whole, and in parts below
            add(w)
        for part in re.split(r"[\W_]+", w):
            add(part)
    ek = email_key(lead.get("email"))
    if ek:
        add(ek)
        add(ek.split("@", 1)[1])
    add(website_host(lead.get("website")))
    add(linkedin_key(lead.get("linkedin")))
    add(phone_key(lead.get("phone")))
    for t in _strings(lead.get("tags")):
        add(t)
    for r in _strings(lead.get("refs")):
        add(r)
    return list(out)


def keys(lead):
    return {"linkedinKey": linkedin_key(lead.get("linkedin")), "emailKey": email_key(lead.get("email")),
            "phoneKey": phone_key(lead.get("phone")), "search": search_tokens(lead)}


def examples(today):
    def d(n):
        return (today + timedelta(days=n)).isoformat()
    now = today.isoformat() + "T09:00:00Z"
    leads, details = [], []
    d1 = {"id": "D1", "angle": "Example: they posted about hiring their first salesperson, so outreach offers a lighter way to fill the pipeline.",
          "project": "Example offer: a two-week outbound pilot",
          "context": [{"heading": "Profile notes (example)", "link": None,
                       "text": "Made-up lead to show how the CRM works. Founder of a 12-person analytics studio; posts weekly about growing without a sales team."}],
          "timeline": [
              {"id": "t1", "kind": "invite", "round": "first", "label": "Connection note", "channel": "LinkedIn", "subject": None,
               "body": "Hi Jordan, enjoyed your post on growing without a sales team. Would be glad to connect.", "planned": d(-3), "date": d(-3), "status": "sent"},
              {"id": "t2", "kind": "email", "round": "first", "label": "Email", "channel": "Email", "subject": "A lighter way to fill your pipeline",
               "body": "Hi Jordan,\n\nSaw your post about hiring your first salesperson...\n\n(Example email.)", "planned": d(0), "date": None, "status": "scheduled"},
              {"id": "t3", "kind": "email", "round": "follow-up", "label": "Follow-up 1", "channel": "Email", "subject": "Re: A lighter way to fill your pipeline",
               "body": "Hi Jordan, following up on my note from last week. (Example.)", "planned": d(4), "date": None, "status": "scheduled"}]}
    l1 = {"id": "D1", "n": 0, "demo": True, "name": "Jordan Example", "title": "Founder", "company": "Example Analytics Studio",
          "location": "Example City", "website": None, "linkedin": None, "email": None, "phone": None,
          "sender": None, "brand": None, "pipeline": None, "campaign": "Example leads", "chatUrl": None,
          "stage": "New", "tags": ["Example"], "refs": []}
    d2 = {"id": "D2", "angle": "Example: replied to a cold email and asked for a call.", "project": None,
          "context": [{"heading": "Notes (example)", "link": None, "text": "Made-up lead. Runs a family bakery with two shops and wants online orders."}],
          "timeline": [
              {"id": "t1", "kind": "email", "round": "first", "label": "Email", "channel": "Email", "subject": "Online orders for your bakery",
               "body": "Hi Sam, I build simple online ordering for local shops... (Example email.)", "planned": d(-6), "date": d(-6), "status": "sent"},
              {"id": "t2", "kind": "reply", "round": None, "label": None, "channel": "Email", "subject": None,
               "body": "Hi, this sounds useful. Can we talk on Thursday? (Example reply.)", "planned": None, "date": d(-1), "status": "received"}]}
    l2 = {"id": "D2", "n": 0, "demo": True, "name": "Sam Sample", "title": "Owner", "company": "Sample Bakery",
          "location": "Example Town", "website": None, "linkedin": None, "email": None, "phone": None,
          "sender": None, "brand": None, "pipeline": None, "campaign": "Example leads", "chatUrl": None,
          "stage": "New", "tags": ["Example"], "refs": []}
    for lead, det in ((l1, d1), (l2, d2)):
        lead.update(keys(lead))
        lead.update(summarize(det, lead))
        lead["createdAt"] = lead["updatedAt"] = now
        det["updatedAt"] = now
        leads.append(lead)
        details.append(det)
    return leads, details


def load(path):
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def main(argv):
    if not argv or argv[0] in ("-h", "--help"):
        print(__doc__.strip())
        return 0
    cmd = argv[0]
    if cmd == "derive" and len(argv) >= 2:
        det = load(argv[1])
        lead = load(argv[2]) if len(argv) >= 3 else {}
        print(json.dumps(summarize(det, lead), indent=2))
        return 0
    if cmd == "keys" and len(argv) >= 2:
        print(json.dumps(keys(load(argv[1])), indent=2))
        return 0
    if cmd == "examples" and len(argv) >= 2:
        out = argv[1]
        today = date.today()
        if "--today" in argv:
            today = date.fromisoformat(argv[argv.index("--today") + 1])
        os.makedirs(out, exist_ok=True)
        leads, details = examples(today)
        written = []
        for lead, det in zip(leads, details):
            for name, doc in (("leads-%s.json" % lead["id"], lead), ("details-%s.json" % det["id"], det)):
                p = os.path.join(out, name)
                with open(p, "w", encoding="utf-8") as f:
                    json.dump(doc, f, indent=2)
                written.append(p)
        print("\n".join(written))
        return 0
    print(__doc__.strip())
    return 2


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
