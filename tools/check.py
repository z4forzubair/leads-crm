#!/usr/bin/env python3
"""Consistency checks for this repository. Run from anywhere: python3 tools/check.py

- SKILL.md has a valid name and description, and every file it points to exists.
- The page, the skill, the setup guide and the helper agree on the page version, the stages and the kinds.
- The page is written for the Artifact tool (no document skeleton of its own) and is titled "Leads CRM",
  which is how the skill finds a user's CRM.
- The capabilities in the setup guide are valid JSON and hide leads from view-only viewers.
"""
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SKILL_DIR = os.path.join(ROOT, "skills", "leads-crm")
errors = []


def read(*parts):
    with open(os.path.join(*parts), encoding="utf-8") as f:
        return f.read()


def err(msg):
    errors.append(msg)


def js_array(src, name):
    m = re.search(r"var %s = (\[[^\]]*\]);" % name, src)
    return json.loads(m.group(1)) if m else None


def py_list(src, name):
    m = re.search(r"^%s = (\[[^\]]*\])" % name, src, re.M)
    return json.loads(m.group(1)) if m else None


def main():
    skill = read(SKILL_DIR, "SKILL.md")
    page = read(SKILL_DIR, "assets", "leads-crm.html")
    setup = read(SKILL_DIR, "references", "setup.md")
    crm = read(SKILL_DIR, "scripts", "crm.py")

    m = re.match(r"---\n(.*?)\n---\n", skill, re.S)
    if not m:
        err("SKILL.md: no frontmatter")
    else:
        fm = m.group(1)
        name = re.search(r"^name:\s*(\S+)\s*$", fm, re.M)
        if not name or name.group(1).strip('"') != "leads-crm":
            err("SKILL.md: name must be leads-crm")
        desc = re.search(r'^description:\s*"(.*)"\s*$', fm, re.M)
        if not desc:
            err("SKILL.md: description must be one double-quoted line (it contains colons)")
        elif len(desc.group(1)) > 200 or '"' in desc.group(1):
            # The Claude Help Center caps uploaded skill descriptions at 200 characters; the
            # Agent Skills spec allows 1024. Staying under 200 keeps the zip valid for both.
            err("SKILL.md: description over 200 characters (%d) or contains a double quote" % len(desc.group(1)))
        if "disable-model-invocation" in fm:
            err("SKILL.md: the skill should start on its own when leads come up")
    for ref in sorted(set(re.findall(r"<skill folder>/([\w./-]+)", skill + setup))):
        if not os.path.exists(os.path.join(SKILL_DIR, ref.rstrip("."))):
            err("points to <skill folder>/%s, which doesn't exist" % ref)

    pv = re.search(r"var PAGE_VERSION = (\d+);", page)
    meta = re.search(r'<meta name="leads-crm-page-version" content="(\d+)">', page)
    setup_v = re.search(r'"pageVersion": (\d+)', setup)
    # Hosted skill talks to the shared API/MCP; legacy Claude artifact page still ships.
    hosted = "hosted" in skill.split("---", 2)[-1][:400].lower() or "/api/v1/" in skill
    if hosted:
        legacy = {"page script": pv, "page meta": meta, "setup.md": setup_v}
        found = {k: v.group(1) if v else None for k, v in legacy.items()}
        if None in found.values() or len(set(found.values())) != 1:
            err("legacy page version differs or is missing: %s" % found)
        if "whats_due" not in skill or "get_lead" not in skill:
            err("SKILL.md (hosted) must document the slim MCP/API tools")
    else:
        ships = re.search(r"This skill ships page version (\d+)", skill)
        sets = re.search(r"set `pageVersion` to (\d+)", skill)
        versions = {"page script": pv, "page meta": meta, "SKILL.md ships": ships, "SKILL.md sets": sets, "setup.md": setup_v}
        found = {k: v.group(1) if v else None for k, v in versions.items()}
        if None in found.values() or len(set(found.values())) != 1:
            err("page version differs or is missing: %s" % found)

    for name in ("STAGES", "FIRST_KINDS"):
        a, b = js_array(page, name), py_list(crm, name)
        if a is None or a != b:
            err("%s differs between the page and crm.py: %s vs %s" % (name, a, b))
    for kind in js_array(page, "FIRST_KINDS") or []:
        if "`%s`" % kind not in skill:
            err("SKILL.md doesn't mention the kind %s" % kind)
    for stage in js_array(page, "STAGES") or []:
        if stage not in skill:
            err("SKILL.md doesn't mention the stage %s" % stage)

    if re.search(r"<!doctype|<html|<head>|<body", page, re.I):
        err("the page must not carry its own doctype, html, head or body: the Artifact tool adds them")
    if not page.lstrip().startswith("<title>Leads CRM</title>"):
        err('the page must start with <title>Leads CRM</title>: the skill finds the CRM by that title')

    cm = re.search(r"```json\n(\{\s*\"db\".*?)\n```", setup, re.S)
    try:
        caps = json.loads(cm.group(1)) if cm else None
    except ValueError as e:
        caps = None
        err("setup.md: capabilities are not valid JSON (%s)" % e)
    if caps:
        rules = {r["path"]: r for r in caps["db"]["rules"]}
        if rules.get("", {}).get("read") not in ("interact", "admin"):
            err("setup.md: the root rule must hide leads from view-only viewers")
        if rules.get("settings", {}).get("write") != "admin":
            err("setup.md: only editors should write settings")
        for cap in ("user", "downloads"):
            if cap not in caps:
                err("setup.md: the page uses the %s capability; declare it" % cap)
    elif cm is None:
        err("setup.md: no capabilities block")

    for path in (os.path.join(SKILL_DIR, "scripts", "crm.py"), os.path.join(ROOT, "tools", "build.py"), __file__):
        try:
            compile(read(path), path, "exec")
        except SyntaxError as e:
            err("%s: %s" % (os.path.relpath(path, ROOT), e))
    manifest = json.loads(read(ROOT, ".claude-plugin", "plugin.json"))
    market = json.loads(read(ROOT, ".claude-plugin", "marketplace.json"))
    if manifest.get("name") != "leads-crm" or [p.get("name") for p in market.get("plugins", [])] != ["leads-crm"]:
        err("plugin manifests must name leads-crm")

    if errors:
        print("problems:")
        for e in errors:
            print("  " + e)
        return 1
    print("ok")
    return 0


if __name__ == "__main__":
    sys.exit(main())
