# Never Again

**The safety memory for AI coding agents and the teams behind them. Before a change ships, Never Again checks it against your own past outages.**

AI agents now write migrations, retry logic and config changes, and they've never read your postmortems. Neither has the engineer in a hurry. Never Again turns a team's postmortems into memory that Cursor, Claude, Rovo and Jira consult at the moment of change. It warns only when a past incident really applies, and it grows on its own: every resolved incident becomes a new guard.

Built on Atlassian Forge for Codegeist 2026 (Apps for Software Teams).

## What it does

When a change is planned, Never Again finds the past incidents it resembles, explains why, and turns their lessons into guard checks.

- **Jira issue panel.** Open a ticket and see related past incidents with links to the postmortems, their lessons, the linked runbook, and an **Add guard checks** button that posts the lessons as a checklist and labels the ticket `never-again-guarded`.
- **Rovo agent.** Ask "Is MOBL-63 risky?" or "What went wrong with cache changes before?" in Rovo chat. The agent verifies each match before answering and asks before writing anything.
- **Reusable Rovo skill.** Other agents can use the same three tools.
- **MCP tools for AI coding agents.** Cursor, Claude Code or VS Code call `check-change-risk` through the Atlassian MCP server before writing risky code, and change their plan using the lessons.
- **Teamwork Graph.** For each matched postmortem, Never Again follows the graph to the runbook it links to and the people who wrote it.
- **Memory that grows itself.** In Rovo, say "Turn MOBL-70 into a Never Again postmortem". Rovo reads the incident, drafts the postmortem (what changed, root cause, lessons as concrete checks), and saves it after you confirm. The next change of that kind gets flagged.
- **Near misses from coding agents.** When a change an agent made breaks a test, fails CI or gets rolled back, the agent offers to record a near miss (what changed, why it failed, the check that would have caught it). It's saved only after the user confirms, so the next agent touching that area is warned before anything reaches production.
- **One-click demo.** "Set up the Never Again demo workspace" creates a Confluence space with 24 postmortems and 4 runbooks, plus 5 demo Jira tickets. All demo data is synthetic and labelled.

Tools: `check-change-risk`, `find-related-incidents`, `add-guard-checks`, `get-incident-details`, `save-postmortem`, `setup-demo`.

## How it works

Matching uses two steps, **find then verify**:

1. **Find (deterministic, explainable).** The engine (`src/engine/match.js`) detects the risky *change types* in a change: schema migration, retry or timeout, cache, feature flag, secret rotation and 13 more. A past incident is a candidate only if it shares a change type; working on the same service alone is never enough. Candidates are ranked by change type, service and text similarity, and every match says why it matched. Negations ("no schema changes") and "unchanged" clauses are ignored.
2. **Verify (the calling agent).** Each match carries the incident's trigger. Rovo, or the MCP client's own model, keeps a match only if the change really alters the same thing. This step costs nothing extra: it uses the AI that is already in the loop.

Postmortems live in Confluence as normal pages, so the memory stays readable and editable by people. Never Again reads them through the Confluence API; nothing is copied elsewhere.

## Try it in 5 minutes

1. **Install** Never Again with the install link on the Devpost page. It installs in Jira and connects to Confluence on the same site, so one install covers both.
2. **Create the demo data.** In **Rovo chat**, pick the **Never Again** agent and send `Set up the Never Again demo workspace`, then confirm.
3. **Open a demo ticket.** In Jira, open the ticket "Add non-null currency_code column to ledger_entries", click **Apps → Never Again**, then **Add guard checks**.
4. **Ask Rovo:** `Is this change risky: fix a typo on the checkout button label`. It should say that no past incident is relevant.
5. **Close the loop.** Ask Rovo `Turn the "INCIDENT: Receipts delayed 6 hours after Kafka partition count change" ticket into a Never Again postmortem`, then confirm the draft. Then open "Increase partitions on the invoices Kafka topic": the new postmortem now appears in its panel.

### Connect an AI coding agent over MCP

1. **Allow outside tools.** In **admin.atlassian.com**, go to **Apps → Sites → your site → Connected apps → Never Again**. Open its app details and turn on **Expose tools to MCP-compatible apps**. This is set per site.
2. **Use Never Again's own MCP address**, not the general Atlassian one:
   `https://mcp.atlassian.com/forge/1aead6de-96e4-4e72-8212-4f9e903dfb70`
3. **Cursor** needs the `mcp-remote` bridge, because Cursor drops the connection when Atlassian's server doesn't offer an optional notification stream. Add this to `~/.cursor/mcp.json`:
   ```json
   { "mcpServers": { "never-again": { "command": "npx", "args": ["-y", "mcp-remote", "https://mcp.atlassian.com/forge/1aead6de-96e4-4e72-8212-4f9e903dfb70"] } } }
   ```
   Sign in with Atlassian when the browser opens. Then, in a **local** Agent chat with a folder open, ask it to check a change with `check-change-risk`.
4. **Claude Code:** `claude mcp add --transport http never-again https://mcp.atlassian.com/forge/1aead6de-96e4-4e72-8212-4f9e903dfb70`, then run `/mcp` to sign in.

## Evaluation

We built the engine with a dev set and a test set, then checked it on **blind sets written by a separate model that saw only incident titles, never the rules**. Each blind set was scored once with the threshold chosen on the dev split. The full log is in [`eval/RESULTS.md`](eval/RESULTS.md).

| Round | What we learned | Result |
|---|---|---|
| Blind set 1 | False alarms on negation ("no index changes"), on adding an API field (versus removing one), and on patch version bumps | 5/5 risky caught, **2/5** safe left alone. We fixed all three causes in general form |
| Blind set 2 | Keyword rules can't read "the schedule is unchanged" | 6/6 caught, **0/6** safe. We added agent verification |
| Blind set 3 | Engine plus agent verification | 5/6 caught, **6/6** safe left alone |
| Current engine (re-run, post-hoc) | Ranking fix, light stemming, NOT NULL bug fixed | **6/6** caught, **6/6** safe left alone with verification (1/6 safe with the engine alone, by design) |

The one miss in round 3 was a bug, which we disclose: the negation handling also removed the SQL term "NOT NULL". We fixed only that bug; the case is reported separately because the fix came after scoring. All sets are small and synthetic, so treat these as sanity checks, not benchmarks.

Run it yourself with `node eval/run.mjs --blind demo/blind3.json`.

## Security and privacy

- **Runs as the user.** Every call runs as the signed-in user, so Never Again can only see and change what that person can.
- **Runs on Atlassian eligible.** There are no external calls, no outside LLM and no data egress. Data stays in your Atlassian site.
- **Asks before writing.** Writes happen only when the user confirms in Rovo or clicks the button: a checklist comment and a label on a Jira issue, plus demo pages if the user asks for them.
- **Synthetic demo data.** All demo data describes a fictional company and is labelled synthetic on every page.

## What's next

- **Jira Service Management.** Learn automatically from JSM incidents and post-incident reviews. Teamwork Graph already links them.

**Alerts today.** Opsgenie's alerting now lives in Jira Service Management. Route important alerts into **incident tickets** (JSM's alert-to-incident option or a Jira Automation rule), and Never Again turns resolved incidents into postmortems with "Turn this incident into a Never Again postmortem". We tried reading the JSM operations alerts API directly from Forge, but it rejected the app's user authorization (a 401 after consent), so we use the supported incident route instead.
- **Compass.** Show each component's past incidents and lessons in Compass, mapping our "services" to Compass components.
- **Free-form postmortems.** Read postmortems written without our template.
- **Bitbucket.** A pre-merge check on pull requests.

## Limitations

- **Keyword detection.** Change types come from patterns, so unusual wording can be missed. Verification removes false alarms but cannot recover a candidate the engine never found.
- **A fixed postmortem template.** Postmortems need the small fact table (Incident ID, Date, Services, Change type) that the demo uses. Reading free-form postmortems and Jira Service Management post-incident reviews is next.
- **Small evaluation sets**, all synthetic.

## Repository layout

| Path | What it holds |
|---|---|
| `manifest.yml` | Rovo agent, actions, skill, MCP module, Jira panel and scopes |
| `src/engine/match.js` | The matching engine (no dependencies; also runs in Node for the evals) |
| `src/actions.js` | Tool implementations and demo setup |
| `src/confluence.js` | Postmortem pages: read, write and parse |
| `src/graph.js` | Teamwork Graph curated queries |
| `src/frontend/panel.jsx` | The Jira issue panel (UI Kit) |
| `skills/never-again/SKILL.md` | The skill: how any agent should use the tools |
| `demo/`, `eval/` | Synthetic corpus, blind sets and scoring scripts |
