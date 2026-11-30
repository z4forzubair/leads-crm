/* Browser test of the CRM page against the mock runtime in mock-claude.js.
   node tests/page.test.js [--shots DIR]   (needs Playwright with Chromium) */
"use strict";
const fs = require("fs");
const path = require("path");
const { chromium } = require("playwright");

const ROOT = path.resolve(__dirname, "..");
const PAGE = fs.readFileSync(path.join(ROOT, "skills/leads-crm/assets/leads-crm.html"), "utf8");
const MOCK = fs.readFileSync(path.join(__dirname, "mock-claude.js"), "utf8");
const shotsAt = process.argv.indexOf("--shots");
const SHOTS = shotsAt > 0 ? process.argv[shotsAt + 1] : null;

function day(offset) {
  const d = new Date(); d.setDate(d.getDate() + offset);
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}
const T = day(0);

const SEED = {
  "settings/main": { name: "Acme Leads", you: "Ana", senders: ["Ana", "Ben"], defaultSender: "Ana", pipelines: ["Clients", "Partners"], brands: [], timezone: "UTC", noteLimit: 300, rules: "", pageVersion: 1 },
  "leads/L1": { id: "L1", n: 1, name: "Maya Chen", title: "Head of Ops", company: "Northwind Freight", email: "maya@northwind.example", emailKey: "maya@northwind.example", linkedin: "https://www.linkedin.com/in/maya-chen", linkedinKey: "maya-chen", phone: null, phoneKey: null, sender: "Ana", pipeline: "Clients", stage: "New", tags: ["Hot"], search: ["maya", "chen", "northwind", "freight", "hot"] },
  "details/L1": { id: "L1", angle: "Saw their post about manual dispatch", project: "Route planner", context: [{ heading: "Notes", link: null, text: "Met at a logistics meetup." }],
    timeline: [
      { id: "t1", kind: "email", round: "first", label: "Email", subject: "Dispatch at Northwind", body: "Hi Maya, ...", planned: day(-3), date: day(-3), status: "sent" },
      { id: "t2", kind: "invite", round: "first", label: "Connection note", body: "Hi Maya, enjoyed your post on dispatch.", planned: day(-1), status: "scheduled" },
      { id: "t3", kind: "email", round: "follow-up", label: "Follow-up 1", subject: "Re: Dispatch at Northwind", body: "Following up.", planned: day(2), status: "scheduled" }
    ] },
  "leads/L2": { id: "L2", n: 2, name: "Omar Haddad", title: "Founder", company: "Cedar Clinics", email: null, emailKey: null, linkedin: null, linkedinKey: null, phone: "+44 20 7946 0958", phoneKey: "442079460958", sender: "Ben", pipeline: "Partners", stage: "New", tags: [], refs: ["SU-LI-0044"], search: ["omar", "haddad", "cedar", "clinics", "442079460958", "su-li-0044"] },
  "details/L2": { id: "L2", context: [], timeline: [
      { id: "t1", kind: "dm", round: "first", label: "LinkedIn message", body: "Hi Omar", date: day(-5), status: "sent" },
      { id: "t2", kind: "reply", round: null, channel: "linkedin", body: "Sounds interesting, tell me more.", date: day(-1), status: "received" }
    ] },
  "leads/D1": { id: "D1", n: 0, demo: true, name: "Sample Lead", company: "Example Co", stage: "New", tags: [], search: ["sample", "lead", "example", "co"] },
  "details/D1": { id: "D1", context: [], timeline: [] }
};

function documentFor(seed, opts) {
  const reset = ":root{color-scheme:light;padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)}body{margin:0;font:14px system-ui,sans-serif}img{max-width:100%}[hidden]{display:none!important}";
  const boot = "<script>" + MOCK + "</script><script>(function(){var s=" + JSON.stringify(seed).replace(/</g, "\\u003c") + ";Object.keys(s).forEach(function(k){__mock.seed(k,s[k]);});" +
    (opts && opts.readonly ? "__mock.readonly=true;" : "") + "})();</script>";
  return "<!doctype html><html><head><meta charset=utf8><meta name=viewport content=\"width=device-width,initial-scale=1,viewport-fit=cover\"><style>" + reset + "</style></head><body>" + boot + PAGE + "</body></html>";
}

let failures = 0;
function ok(cond, msg) { if (cond) console.log("  ok   " + msg); else { failures++; console.log("  FAIL " + msg); } }

async function settle(page) { await page.waitForTimeout(120); }

async function computeSummaries(page) {
  await page.evaluate(async () => {
    const db = await window.claude.use("db");
    for (const key of Object.keys(window.__mock.store)) {
      if (!key.startsWith("leads/")) continue;
      const id = key.slice(6), lead = window.__mock.get(key), det = window.__mock.get("details/" + id);
      await db.doc(key).update(window.__leadsCrm.summarize(det, lead));
    }
  });
  await settle(page);
}

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  /* Network failures (the font stylesheet, offline runs) are not page bugs. */
  page.on("console", (m) => { if (m.type() === "error" && !/fonts\.(googleapis|gstatic)|Failed to load resource/.test(m.text())) errors.push(m.text()); });

  console.log("load and derived fields");
  await page.setContent(documentFor(SEED), { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => /updates live/.test(document.getElementById("status-line").textContent));
  await computeSummaries(page);
  ok((await page.textContent("#crm-name")) === "Acme Leads", "the CRM name comes from settings");
  ok((await page.textContent("#status-line")).startsWith("3 leads"), "status line counts 3 leads");
  const L1 = await page.evaluate(() => window.__mock.get("leads/L1"));
  ok(L1.stage === "Initiated", "L1 is Initiated (one first touch sent, one pending): " + L1.stage);
  ok(L1.nextDue === day(-1) && L1.nextDueWhat === "Connection note", "L1's next due is yesterday's connection note");
  ok(L1.touches.email === "sent" && L1.touches.invite === "planned" && L1.touches.dm === null, "L1 touches: email sent, invite planned, the rest null");
  const L2 = await page.evaluate(() => window.__mock.get("leads/L2"));
  ok(L2.stage === "Replied" && L2.needsAnswer === true, "L2 replied and needs an answer");
  ok((await page.textContent("#n-answer")) === "1" && (await page.textContent("#n-due")) === "1" && (await page.textContent("#n-init")) === "1", "tiles: 1 needs answer, 1 due, 1 started");
  ok(!(await page.isHidden("#demo-banner")), "the examples banner shows for D1");
  ok(!(await page.isHidden("#f-sender")) && !(await page.isHidden("#pipe-pick")), "sender and pipeline filters show when settings have them");
  ok(!(await page.isHidden("#open-settings")) && !(await page.isHidden("#add-lead")), "owner sees Add lead and Settings");
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, "desktop-light.png"), fullPage: true });

  console.log("search and filters");
  await page.fill("#q", "4420794");
  ok((await page.$$("#rows tr")).length === 1 && (await page.textContent("#rows tr")).includes("Omar"), "search by phone digits finds Omar");
  await page.fill("#q", "su-li-0044");
  ok((await page.$$("#rows tr")).length === 1 && (await page.textContent("#rows tr")).includes("Omar"), "search by an Other ID finds Omar");
  await page.fill("#q", "");
  await page.selectOption("#f-pipe", "Partners");
  ok((await page.$$("#rows tr")).length === 1, "pipeline filter keeps one lead");
  await page.selectOption("#f-pipe", "");

  console.log("work a lead");
  await page.click('tr[data-id="L1"] td.who');
  await page.waitForSelector("#detail .item");
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, "desktop-lead.png"), fullPage: true });
  await page.click('#detail .item.planned button[data-act="sent"]');
  await page.waitForFunction(() => window.__mock.get("leads/L1").touches.invite === "sent");
  const L1b = await page.evaluate(() => window.__mock.get("leads/L1"));
  ok(L1b.stage === "Contacted" && L1b.nextDue === day(2), "marking the note sent moves L1 to Contacted, next due the follow-up");
  await page.selectOption("#a-type", "reply");
  await page.fill("#a-body", "Yes, let's talk Thursday.");
  await page.click('#d-add button[type="submit"]');
  await page.waitForFunction(() => window.__mock.get("leads/L1").stage === "Replied");
  ok((await page.evaluate(() => window.__mock.get("leads/L1").needsAnswer)) === true, "logging their reply sets Replied and needs-answer");
  await page.selectOption("#d-stage", "Client");
  await page.waitForFunction(() => window.__mock.get("leads/L1").stage === "Client");
  const det1 = await page.evaluate(() => window.__mock.get("details/L1"));
  ok(det1.timeline.every((t) => t.status !== "scheduled" && t.status !== "draft"), "Client skips every pending item");
  ok((await page.evaluate(() => window.__mock.get("leads/L1").nextDue)) === null, "a client has nothing due");
  await page.fill("#d-tag", "Won Q4");
  await page.press("#d-tag", "Enter");
  await page.waitForFunction(() => (window.__mock.get("leads/L1").tags || []).includes("Won Q4"));
  ok((await page.evaluate(() => window.__mock.get("leads/L1").search)).includes("won q4"), "adding a tag updates search tokens");

  console.log("add, duplicate check, edit, delete");
  await page.click("#add-lead");
  await page.fill("#lf-name", "Priya Nair");
  await page.fill("#lf-company", "Lumen Analytics");
  await page.fill("#lf-email", "Priya@Lumen.example");
  await page.fill("#lf-linkedin", "https://www.linkedin.com/in/priya-nair/");
  await page.fill("#lf-tags", "Agency partner, Hot");
  await page.fill("#lf-refs", "Row 12");
  await page.fill("#lf-note", "Asked about our pricing on a webinar.");
  ok((await page.inputValue("#lf-sender")) === "Ana", "a new lead gets the default sender");
  await page.click('#lead-form button[type="submit"]');
  await page.waitForFunction(() => !!window.__mock.get("leads/L3"));
  const L3 = await page.evaluate(() => window.__mock.get("leads/L3"));
  ok(L3.n === 3 && L3.emailKey === "priya@lumen.example" && L3.linkedinKey === "priya-nair", "L3 created with lookup keys");
  ok(L3.stage === "New" && L3.touches && L3.touches.email === null, "L3 starts New with null touches");
  ok(JSON.stringify(L3.refs) === '["Row 12"]' && L3.search.includes("row 12"), "Other IDs are saved and searchable");
  ok((await page.evaluate(() => window.__mock.get("details/L3").context[0].text)) === "Asked about our pricing on a webinar.", "the note is saved as context");
  await page.waitForSelector("#detail .detail-head h3");
  ok((await page.textContent("#detail .detail-head h3")) === "Priya Nair", "the new lead opens");
  await page.click("#add-lead");
  await page.fill("#lf-name", "P. Nair");
  await page.fill("#lf-email", "priya@lumen.example");
  await page.click('#lead-form button[type="submit"]');
  await page.waitForSelector("#lf-dupe:not([hidden])");
  ok((await page.textContent("#lf-dupe")).includes("L3"), "adding the same email again points to L3 instead");
  await page.fill("#lf-email", "");
  await page.fill("#lf-refs", "ROW 12");
  await page.click('#lead-form button[type="submit"]');
  await settle(page);
  ok((await page.textContent("#lf-dupe")).includes("L3"), "the same Other ID also points to L3");
  ok(!(await page.evaluate(() => window.__mock.get("leads/L4"))), "no duplicate was created");
  await page.click('#lf-dupe button[data-open="L3"]');
  await page.click('#detail button[data-act="edit"]');
  await page.fill("#lf-company", "Lumen Labs");
  await page.fill("#lf-website", "https://www.lumen.example/about");
  await page.click('#lead-form button[type="submit"]');
  await page.waitForFunction(() => window.__mock.get("leads/L3").company === "Lumen Labs");
  const s3 = await page.evaluate(() => window.__mock.get("leads/L3").search);
  ok(s3.includes("labs") && s3.includes("lumen.example") && s3.includes("row 12"), "editing updates search tokens: company words, website domain, Other IDs kept");
  await page.waitForSelector('#detail button[data-act="delete"]');
  await page.click('#detail button[data-act="delete"]');
  ok(!!(await page.evaluate(() => window.__mock.get("leads/L3"))), "one click on Delete doesn't delete");
  await page.click('#detail button[data-act="delete"]');
  await page.waitForFunction(() => !window.__mock.get("leads/L3") && !window.__mock.get("details/L3"));
  ok(true, "a second click deletes the lead and its details");

  console.log("settings, examples, export");
  await page.click("#open-settings");
  await page.fill("#sf-name", "Acme Pipeline");
  await page.fill("#sf-pipelines", "Clients, Partners, Hiring");
  await page.fill("#sf-rules", "Never mention pricing in a first message.");
  await page.click('#settings-form button[type="submit"]');
  await page.waitForFunction(() => document.getElementById("crm-name").textContent === "Acme Pipeline");
  const st = await page.evaluate(() => window.__mock.get("settings/main"));
  ok(st.pipelines.length === 3 && st.rules.startsWith("Never") && st.senders.join() === "Ana,Ben", "settings saved without losing senders");
  await page.click("#demo-remove");
  ok(!!(await page.evaluate(() => window.__mock.get("leads/D1"))), "one click doesn't remove the examples");
  await page.click("#demo-remove");
  await page.waitForFunction(() => !window.__mock.get("leads/D1"));
  await settle(page);
  ok(await page.isHidden("#demo-banner"), "examples removed and the banner is gone");
  await page.click("#exp-csv");
  await settle(page);
  const dl = await page.evaluate(() => window.__mock.downloads[0]);
  ok(dl && /\.csv$/.test(dl.filename) && dl.data.split("\n")[0].startsWith("id,pipeline,name") && dl.data.includes("+44 20 7946 0958") && !dl.data.includes("'+44"), "CSV export has the header and keeps phone numbers as they are");
  ok(dl.data.split("\n")[0].includes(",tags,refs,") && dl.data.includes("SU-LI-0044"), "CSV export has Other IDs");
  await page.click("#exp-json");
  await page.waitForFunction(() => window.__mock.downloads.length === 2);
  const backup = JSON.parse(await page.evaluate(() => window.__mock.downloads[1].data));
  ok(backup.settings.name === "Acme Pipeline" && backup.details.length === 2 && backup.leads.length === 2, "backup has settings, leads and details");

  console.log("themes and phone width");
  await page.emulateMedia({ colorScheme: "dark" });
  const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  ok(bg === "rgb(17, 23, 22)", "dark theme repaints the page background: " + bg);
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, "desktop-dark.png"), fullPage: true });
  await page.evaluate(() => document.documentElement.setAttribute("data-theme", "light"));
  ok((await page.evaluate(() => getComputedStyle(document.body).backgroundColor)) === "rgb(243, 245, 244)", "an explicit light choice wins over a dark system setting");
  await page.evaluate(() => document.documentElement.removeAttribute("data-theme"));
  await page.emulateMedia({ colorScheme: "light" });
  await page.setViewportSize({ width: 390, height: 844 });
  await settle(page);
  ok(await page.evaluate(() => document.scrollingElement.scrollWidth <= window.innerWidth), "no horizontal scroll at 390px");
  await page.click('tr[data-id="L2"] td.who');
  await page.waitForSelector("#detail.open .detail-head h3");
  ok(await page.evaluate(() => { const r = document.getElementById("detail").getBoundingClientRect(); return r.right <= window.innerWidth + 1 && r.left >= 0; }), "the lead panel slides in within the screen on a phone");
  await page.waitForSelector("#detail .item");
  const panel = await page.textContent("#detail");
  ok(panel.includes("Other IDs: SU-LI-0044") && panel.includes("From Omar · LinkedIn"), "the panel shows Other IDs, and a channel saved as linkedin reads LinkedIn");
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, "phone-lead.png") });
  await page.keyboard.press("Escape");

  console.log("read-only viewer");
  const ro = await ctx.newPage();
  ro.on("pageerror", (e) => errors.push(String(e)));
  await ro.setContent(documentFor(SEED, { readonly: true }), { waitUntil: "domcontentloaded" });
  await ro.waitForFunction(() => /updates live/.test(document.getElementById("status-line").textContent));
  await settle(ro);
  ok(await ro.isHidden("#add-lead"), "no Add lead without write access");
  ok(await ro.isHidden("#open-settings"), "no Settings without editor access");
  ok(!(await ro.isHidden("#ro-banner")), "a read-only notice shows");
  ok(await ro.$eval('tr[data-id="L1"] select.stage-select', (el) => el.disabled), "stage menus are disabled");
  await ro.click('tr[data-id="L1"] td.who');
  await ro.waitForSelector("#detail .item");
  ok(!(await ro.$('#detail button[data-act="sent"]')) && !(await ro.$("#d-add")) && !(await ro.$('#detail button[data-act="delete"]')), "no write controls in the lead panel");

  console.log("parity: the skill's helper and the page compute the same fields");
  const { spawnSync } = require("child_process");
  const os = require("os");
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "lcrm-"));
  const CRM = path.join(ROOT, "skills/leads-crm/scripts/crm.py");
  const it = (id, kind, round, status, extra) => Object.assign({ id, kind, round, status }, extra || {});
  const CASES = [
    ["empty", { timeline: [] }, { stage: "New" }],
    ["initiated", { timeline: [it("a", "email", "first", "sent", { date: "2026-11-01" }), it("b", "invite", "first", "scheduled", { planned: "2026-11-03" })] }, { stage: "New" }],
    ["replied", { timeline: [it("a", "dm", "first", "sent", { date: "2026-11-01" }), it("b", "reply", null, "received", { date: "2026-11-02" })] }, { stage: "Contacted" }],
    ["answered", { timeline: [it("a", "dm", "first", "sent", { date: "2026-11-01" }), it("b", "reply", null, "received", { date: "2026-11-02" }), it("c", "dm", null, "sent", { date: "2026-11-02" })] }, { stage: "Replied" }],
    ["client", { timeline: [it("a", "email", "first", "sent", { date: "2026-11-01" }), it("b", "email", "follow-up", "scheduled", { planned: "2026-11-09" }), it("c", "reply", null, "received", { date: "2026-11-05" })] }, { stage: "Client" }],
    ["meeting", { timeline: [it("a", "call", "first", "sent", { date: "2026-11-01" }), it("b", "reply", null, "received", { date: "2026-11-02" })] }, { stage: "Meeting" }],
    ["connected", { timeline: [it("a", "invite", "first", "sent", { date: "2026-11-01" }), it("e", "event", null, "done", { date: "2026-11-02", label: "Connected on LinkedIn" })] }, { stage: "New" }],
    ["same-day", { timeline: [it("a", "reply", null, "received", { date: "2026-11-02" }), it("b", "email", "first", "sent", { date: "2026-11-02" })] }, { stage: "New" }],
    ["mixed", { timeline: [it("a", "message", "first", "skipped"), it("b", "inmail", "first", "draft"), it("c", "call", "first", "scheduled", { planned: "2026-12-01", label: "Intro call" }), it("d", "email", "first", "draft", { planned: "2026-11-20" })] }, { stage: "New" }],
    ["kept-connected", { timeline: [] }, { stage: "Lost", connected: true }]
  ];
  let parityOk = true;
  for (const [name, det, lead] of CASES) {
    fs.writeFileSync(path.join(tmp, "d.json"), JSON.stringify(det));
    fs.writeFileSync(path.join(tmp, "l.json"), JSON.stringify(lead));
    const py = JSON.parse(spawnSync("python3", ["-I", CRM, "derive", path.join(tmp, "d.json"), path.join(tmp, "l.json")], { encoding: "utf8" }).stdout);
    const js = await page.evaluate(([d, l]) => window.__leadsCrm.summarize(d, l), [det, lead]);
    if (JSON.stringify(py) !== JSON.stringify(js)) { parityOk = false; console.log("    differs on " + name + "\n      py " + JSON.stringify(py) + "\n      js " + JSON.stringify(js)); }
  }
  ok(parityOk, CASES.length + " timeline cases derive identically in crm.py and the page");
  const KEYCASES = [
    { name: "José Müller", company: "Café & Co_Ltd", email: " Jose@Cafe.EXAMPLE ", linkedin: "https://www.linkedin.com/in/Jose-Muller/?trk=x", phone: "+49 (0)30 1234-567", tags: ["Hot lead", "x"] },
    { name: "Sam", company: null, email: "not-an-email", linkedin: "https://www.linkedin.com/sales/lead/ACwAAA", phone: "123", tags: [] },
    { name: "Mary-Jane O'Brien", company: "fixai.tech (Pop-up) Zain’s", website: "https://www.Verropay.com/about?x=1", refs: ["SU-LI-0044", " Row 7 ", ""], tags: ["Agency partner"] },
    { name: "  A.I. Labs ", company: "", website: "localhost:3000", refs: null, tags: null }
  ];
  let keysOk = true;
  for (const lead of KEYCASES) {
    fs.writeFileSync(path.join(tmp, "k.json"), JSON.stringify(lead));
    const py = JSON.parse(spawnSync("python3", ["-I", CRM, "keys", path.join(tmp, "k.json")], { encoding: "utf8" }).stdout);
    const js = await page.evaluate((l) => ({ linkedinKey: window.__leadsCrm.linkedinKey(l.linkedin), emailKey: window.__leadsCrm.emailKey(l.email), phoneKey: window.__leadsCrm.phoneKey(l.phone), search: window.__leadsCrm.searchTokens(l) }), lead);
    if (JSON.stringify(py) !== JSON.stringify(js)) { keysOk = false; console.log("    keys differ\n      py " + JSON.stringify(py) + "\n      js " + JSON.stringify(js)); }
  }
  ok(keysOk, "lookup keys and search tokens match between crm.py and the page");

  console.log("errors");
  ok(errors.length === 0, "no script errors" + (errors.length ? ": " + errors.join(" | ") : ""));
  await browser.close();
  console.log(failures ? failures + " FAILED" : "all passed");
  process.exit(failures ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
