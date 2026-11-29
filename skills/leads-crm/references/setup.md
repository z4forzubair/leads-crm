# Setting up Leads CRM

Run this once per user, in a session that has the `Artifact` tool (Claude Cowork). It takes a minute.

## 1. Ask once
In one question, ask only what you don't already know:
- Who sends the outreach: only the user, or also teammates or other accounts (their names)?
- Pipelines, if they keep separate lists (for example Clients, Partners, Hiring), or none.
- Their time zone, if you don't know it.
- Whether to add two example leads to show how it works (recommended; they can be removed with one button).

## 2. Publish the page
Copy `<skill folder>/assets/leads-crm.html` into your working or scratch folder, then publish the copy with the `Artifact` tool:
- `file_path`: the copy
- `icon`: `"contacts"`
- `description`: `"Leads and outreach, kept up to date by Claude."`
- `capabilities`:

```json
{
  "db": { "rules": [
    { "path": "", "read": "interact", "write": "interact" },
    { "path": "settings", "read": "interact", "write": "admin" }
  ] },
  "user": {},
  "downloads": {}
}
```

These rules keep the leads hidden from anyone the CRM is shared with as a Viewer or Commenter; Contributors can work the leads, and only the owner and Editors can change the settings. Keep the returned URL: it is the CRM's address.

## 3. Write the settings
Create `settings/main` (no `if_version`, since it's new):

```json
{
  "name": "Leads CRM",
  "you": "<the user's name, if known>",
  "senders": [],
  "defaultSender": "",
  "pipelines": [],
  "brands": [],
  "timezone": "<IANA zone, e.g. Europe/London>",
  "noteLimit": 300,
  "rules": "",
  "pageVersion": 1,
  "createdAt": "<now>",
  "updatedAt": "<now>"
}
```

Fill `senders`, `defaultSender` and `pipelines` from the answers. If the user named only themselves, leave `senders` empty.

## 4. Add the examples
If the user wants them, run `python3 -I <skill folder>/scripts/crm.py examples <scratch folder>/examples` (add `--today YYYY-MM-DD` for the user's date if it differs from the session's). It writes four documents with dates relative to today and the derived fields already computed. Write them in one batch, each entry with `op: "set"`, the collection (`leads` or `details`), the doc ID (`D1`, `D2`) and the file as `file_path`.

## 5. Check
One read of each: `get settings/main` and `list leads`. Then list `leads` again with `as_level: "view"`: it must come back empty, because Viewers can't read leads. If it doesn't, republish with the capabilities above.

## 6. Hand over
Tell the user, in a few lines:
- the link, and offer to pin it to their sidebar;
- that they can add leads on the page or ask you in any chat ("add this lead", "log her reply", "what's due today?");
- that teammates who should work leads need the Contributor role in the page's Share menu (Editors can also change settings), and that Viewers see nothing;
- that they can write their own rules for you under Settings, such as "mark emails sent only when I say so".
