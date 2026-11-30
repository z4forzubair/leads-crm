"""Unit tests for skills/leads-crm/scripts/crm.py.  python3 -m unittest discover -s tests -v"""
import importlib.util
import json
import os
import subprocess
import sys
import tempfile
import unittest
from datetime import date

HERE = os.path.dirname(os.path.abspath(__file__))
CRM = os.path.join(os.path.dirname(HERE), "skills", "leads-crm", "scripts", "crm.py")
spec = importlib.util.spec_from_file_location("crm", CRM)
crm = importlib.util.module_from_spec(spec)
spec.loader.exec_module(crm)


def item(kind, round_, status, **kw):
    d = {"kind": kind, "round": round_, "status": status}
    d.update(kw)
    return d


class Derive(unittest.TestCase):
    def test_new_lead_has_every_touch_key(self):
        s = crm.summarize({"timeline": []})
        self.assertEqual(s["stage"], "New")
        self.assertEqual(sorted(s["touches"]), sorted(crm.FIRST_KINDS))
        self.assertTrue(all(v is None for v in s["touches"].values()))

    def test_initiated_then_contacted(self):
        tl = [item("email", "first", "sent", date="2026-11-01"), item("invite", "first", "scheduled", planned="2026-11-02")]
        s = crm.summarize({"timeline": tl}, {"stage": "New"})
        self.assertEqual((s["stage"], s["nextDue"], s["nextDueWhat"]), ("Initiated", "2026-11-02", "Connection note"))
        tl[1]["status"], tl[1]["date"] = "sent", "2026-11-02"
        s = crm.summarize({"timeline": tl}, {"stage": s["stage"]})
        self.assertEqual((s["stage"], s["nextDue"], s["firstContact"], s["lastOut"]), ("Contacted", None, "2026-11-01", "2026-11-02"))

    def test_reply_needs_answer_until_answered(self):
        tl = [item("dm", "first", "sent", date="2026-11-01"), item("reply", None, "received", date="2026-11-03")]
        s = crm.summarize({"timeline": tl}, {"stage": "Contacted"})
        self.assertEqual((s["stage"], s["needsAnswer"], s["lastIn"]), ("Replied", True, "2026-11-03"))
        tl.append(item("dm", None, "sent", date="2026-11-03"))
        self.assertFalse(crm.summarize({"timeline": tl}, {"stage": "Replied"})["needsAnswer"])

    def test_closed_stage_has_nothing_due(self):
        tl = [item("email", "follow-up", "scheduled", planned="2026-11-09"), item("reply", None, "received", date="2026-11-05")]
        s = crm.summarize({"timeline": tl}, {"stage": "Client"})
        self.assertEqual((s["stage"], s["nextDue"], s["needsAnswer"]), ("Client", None, False))

    def test_manual_stage_is_kept(self):
        tl = [item("call", "first", "sent", date="2026-11-01")]
        self.assertEqual(crm.summarize({"timeline": tl}, {"stage": "Meeting"})["stage"], "Meeting")

    def test_connected(self):
        tl = [item("event", None, "done", date="2026-11-02", label="Connected on LinkedIn")]
        self.assertTrue(crm.summarize({"timeline": tl})["connected"])
        self.assertTrue(crm.summarize({"timeline": []}, {"connected": True})["connected"])

    def test_skipped_and_planned_touches(self):
        tl = [item("message", "first", "skipped"), item("inmail", "first", "draft")]
        t = crm.summarize({"timeline": tl})["touches"]
        self.assertEqual((t["message"], t["inmail"], t["email"]), ("skipped", "planned", None))


class Keys(unittest.TestCase):
    def test_keys(self):
        k = crm.keys({"name": "José Müller", "company": "Café & Co_Ltd", "email": " Jose@Cafe.EXAMPLE ",
                      "linkedin": "https://www.linkedin.com/in/Jose-Muller/?trk=x", "phone": "+49 (0)30 1234-567", "tags": ["Hot lead"]})
        self.assertEqual(k["emailKey"], "jose@cafe.example")
        self.assertEqual(k["linkedinKey"], "jose-muller")
        self.assertEqual(k["phoneKey"], "4903012345 67".replace(" ", ""))
        for token in ("josé", "müller", "café", "co", "ltd", "cafe.example", "hot lead"):
            self.assertIn(token, k["search"])

    def test_compound_words_website_and_refs(self):
        k = crm.keys({"name": "Mary-Jane O'Brien", "company": "fixai.tech (Pop-up)", "website": "https://www.Verropay.com/about",
                      "refs": ["SU-LI-0044", " Row 7 ", ""], "tags": None})
        for token in ("mary-jane", "mary", "jane", "o'brien", "brien", "fixai.tech", "fixai", "tech", "pop-up", "pop", "up",
                      "verropay.com", "su-li-0044", "row 7"):
            self.assertIn(token, k["search"])
        self.assertNotIn("www.verropay.com", k["search"])
        self.assertNotIn("", k["search"])
        self.assertIsNone(crm.website_host("localhost:3000"))
        self.assertEqual(crm.website_host("verropay.com"), "verropay.com")

    def test_missing_keys(self):
        k = crm.keys({"name": "Sam", "email": "nope", "linkedin": "https://www.linkedin.com/sales/lead/ACwAAA", "phone": "123"})
        self.assertEqual((k["emailKey"], k["linkedinKey"], k["phoneKey"]), (None, None, None))


class Examples(unittest.TestCase):
    def test_examples(self):
        leads, details = crm.examples(date(2026, 11, 30))
        d1, d2 = leads
        self.assertEqual((d1["id"], d1["demo"], d1["n"], d1["stage"], d1["nextDue"]), ("D1", True, 0, "Initiated", "2026-11-30"))
        self.assertEqual((d2["stage"], d2["needsAnswer"]), ("Replied", True))
        for lead, det in zip(leads, details):
            self.assertEqual(lead["id"], det["id"])
            self.assertEqual({k: lead[k] for k in crm.summarize(det, lead)}, crm.summarize(det, lead))

    def test_cli_writes_four_documents(self):
        with tempfile.TemporaryDirectory() as tmp:
            out = subprocess.run([sys.executable, "-I", CRM, "examples", tmp, "--today", "2026-11-30"], stdout=subprocess.PIPE, check=True, universal_newlines=True).stdout
            names = sorted(os.path.basename(p) for p in out.split())
            self.assertEqual(names, ["details-D1.json", "details-D2.json", "leads-D1.json", "leads-D2.json"])
            with open(os.path.join(tmp, "leads-D1.json")) as f:
                self.assertEqual(json.load(f)["stage"], "Initiated")


if __name__ == "__main__":
    unittest.main()
