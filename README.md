# Leads CRM

A lead CRM that lives in your Claude account. Claude keeps it up to date while you work leads in any chat, and you can work it on its own page too.

![The Leads CRM page with example leads](docs/screenshot.png)

Outreach usually ends up spread across chats, sheets and notes, so when a lead replies you can't find what you sent them, and every new chat needs the lead's details pasted again. Leads CRM keeps it all in one place:

- **Every lead in one page**: who they are, the profile or post you found them through, every message planned, sent and received, and the stage.
- **Claude does the bookkeeping.** "Add this lead", "log her reply", "mark the invite sent", "what's due today?" work in any chat, and Claude loads a lead's full history before it writes the next message.
- **Today at a glance**: who replied and is waiting for your answer, which follow-ups are due or late, and what's planned next for each lead.
- **Works with lists**: give Claude a sheet or CSV of leads and it adds them all, skipping the ones already in your CRM. Each row's ID from your sheet stays on the lead, so you can find it by that ID later.
- **Your own rules**: write instructions under Settings ("mark emails sent only when I say so", "never mention pricing in a first message") and Claude follows them.
- **Built for teams**: several senders and pipelines, and access controlled by the page's Share menu.

## Requirements

- A **paid Claude plan**: pages with their own database aren't available on Free.
- **Code execution turned on**, which skills need: **Settings > Capabilities**. It's on by default on Team plans; on Enterprise, an owner turns it on.
- **Claude Cowork** for the one-time setup, because creating the page needs Claude's artifact tools. After that you can also work it from regular Claude chats; if a chat can't reach the CRM, Claude says so.

It works in Claude only. ChatGPT and Gemini skills have no storage of their own, so a CRM there would need a separate database service.

## Install

1. Download **leads-crm.zip** from the [latest release](https://github.com/z4forzubair/leads-crm/releases/latest).
2. In Claude, go to **Customize > Skills**, click **+**, choose **Create skill**, then **Upload a skill**, and pick the zip. Skills you add there are available in Cowork too.
3. In Cowork, say **"Set up my Leads CRM"**.

Claude asks one short question (who sends your outreach, any pipelines, your time zone), creates the page, and gives you its link. Pin it to your sidebar so it's one click away.

Claude Code and Cowork users who install plugins from a marketplace can add this repository as one: it carries a plugin manifest.

## Using it

Talk to Claude the way you'd talk to an assistant:

| You say | Claude |
| --- | --- |
| "Add this lead" + a LinkedIn profile, an email or a business page | Checks for duplicates, adds the lead with the profile text saved as context |
| "Add everyone in this sheet to my CRM" | Adds the whole list in batches, skipping leads you already have |
| "Write a connection note and a follow-up for L12" | Drafts them from what's saved about the lead, and plans them with send dates |
| "Sent L12's invite and email" | Marks exactly those as sent today |
| "Maya replied: …" | Logs her words, moves her to Replied, and shows the history before drafting your answer |
| "What's due today?" | Lists follow-ups due or late, and leads waiting for your answer |
| "L12 is now a client" | Moves the lead to Client and cancels pending follow-ups |

On the page you can add and edit leads, log replies and calls, mark messages sent or skipped, change stages and dates, filter by pipeline, stage and sender, and export everything as CSV or as a full backup.

Each lead's stage moves on its own while you reach out: **New**, then **Initiated** (some first messages sent, others still planned), **Contacted**, and **Replied** when they answer. From there you set **Meeting**, **Proposal**, **Client**, **Lost** or **Not interested**.

## Sharing and access

The CRM is private to you until you share it from the page's Share menu:

| Role in the Share menu | Can |
| --- | --- |
| Owner | Everything |
| Editor | Work leads and change settings |
| Contributor | Work leads |
| Viewer or Commenter | Nothing: the leads stay hidden |

Teammates who work leads through Claude need the skill too. On Team and Enterprise plans, share it from **Customize > Skills** (the three-dot menu, then **Share**). Their Claude finds a CRM shared with them by its title, or they can give Claude its link.

## Your data

Your leads are stored in the page's database, inside your Claude account. Claude reads and writes them as you, and the page only shows them to people you've given Contributor access or above. A CRM holds up to about 20 MB of text, enough for a few thousand leads with full profile notes. Export a backup from the page whenever you like.

Leads are other people's personal data: keep to what you need for your outreach, and follow the privacy rules that apply to you.

## How it works

- `skills/leads-crm/SKILL.md` tells Claude how to find your CRM, set it up, and add, find and update leads, including the rules for each lead's stage and what's due.
- `skills/leads-crm/assets/leads-crm.html` is the page. It runs on Claude's artifact runtime: a database for the leads, the viewer's sharing level to decide who can edit, and downloads for the exports.
- `skills/leads-crm/scripts/crm.py` computes a lead's stage, what's due and its search keys with the same rules as the page, so Claude doesn't have to work them out by hand, and creates the example leads.
- `tests/` runs the page in a browser against a stand-in database, and checks that the page and `crm.py` compute every field the same way.
- `tools/build.py` builds the zip you upload, and `tools/check.py` keeps the skill, the page and the setup guide consistent.

## License

MIT
