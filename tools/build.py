#!/usr/bin/env python3
"""Build dist/leads-crm.zip, the file people upload to Claude (Customize > Skills).

    python3 tools/build.py

The zip holds one folder, leads-crm/, with SKILL.md at its top. Entries are sorted and
dated 2026-01-01 so the same sources always give the same zip.
"""
import os
import sys
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "skills", "leads-crm")
OUT = os.path.join(ROOT, "dist", "leads-crm.zip")


def main():
    files = []
    for d, dirs, names in os.walk(SRC):
        dirs[:] = sorted(x for x in dirs if x != "__pycache__" and not x.startswith("."))
        for n in sorted(names):
            if n.endswith(".pyc") or n.startswith("."):
                continue
            full = os.path.join(d, n)
            files.append((full, "leads-crm/" + os.path.relpath(full, SRC).replace(os.sep, "/")))
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with zipfile.ZipFile(OUT, "w", zipfile.ZIP_DEFLATED) as z:
        for full, arc in files:
            info = zipfile.ZipInfo(arc, date_time=(2026, 1, 1, 0, 0, 0))
            info.compress_type = zipfile.ZIP_DEFLATED
            info.external_attr = (0o755 if arc.endswith(".py") else 0o644) << 16
            with open(full, "rb") as f:
                z.writestr(info, f.read())
    print("%s (%d files, %d bytes)" % (os.path.relpath(OUT, ROOT), len(files), os.path.getsize(OUT)))
    return 0


if __name__ == "__main__":
    sys.exit(main())
