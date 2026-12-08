# Devpost submission: Never Again

**Tagline:** The safety memory for AI coding agents: every change is checked against your own past outages.

**Category:** Apps for Software Teams

**Bonus prizes entered:** Best Agents (Rovo), Best app with Atlassian MCP, Best apps with Teamwork Graph integration, Best Marketplace published app (once the review ticket exists)

**Built with:** Forge, Rovo agents, Rovo skills, Rovo MCP, Teamwork Graph API, Jira, Confluence, UI Kit, Node.js

---

## Inspiration

Most outages aren't new. The same table lock, the same retry storm, the same expired key: each one already has a good postmortem in Confluence. But nobody rereads postmortems when they open a ticket, and AI coding agents never read them at all. Now that agents write migrations and config changes, a team's hard-won lessons need to reach the agent at the moment it acts.

## What it does

Never Again checks a planned change against the team's past incidents and turns their lessons into guard checks. It works everywhere the change happens:

- **Jira issue panel.** Open a ticket and see the past incidents it resembles, why each one matched, its lessons, and the linked runbook. One click adds the lessons to the ticket as a checklist.
- **Rovo agent and skill.** Ask "Is MOBL-63 risky?" in Rovo chat. The agent verifies each match, quotes the lessons, and asks before writing anything. The same tools are packaged as a reusable skill for other agents.
- **MCP for AI coding agents.** In Cursor, the agent calls `check-change-risk` through the Atlassian MCP server, gets the incident, lessons and runbook in one call, and rewrites its migration plan: nullable column, then batch backfill, then the constraint.
- **Teamwork Graph.** For each matched postmortem, Never Again follows the graph to its runbook and the people who wrote it.
- **Memory that grows itself.** Ask Rovo to turn a resolved incident into a Never Again postmortem. It drafts one from the ticket and saves it after you confirm, and the next similar change gets flagged.
- **Near misses from coding agents.** When an agent's change breaks a test or gets rolled back, it offers to record a near miss, saved only after the user confirms, so the next agent is warned before anything reaches production.
- **Stays quiet.** When nothing applies (a typo fix, a docs change, a log message), it says so. A warning tool that cries wolf gets ignored.

## How we built it

A Forge app with a Rovo agent, three actions shared by a Rovo skill and a `rovo:mcp` module, a UI Kit Jira issue panel, and Confluence as the incident memory: postmortems stay normal, human-editable pages. Teamwork Graph curated queries enrich each match.

Matching uses two steps, **find then verify**. A deterministic engine detects risky change types (migration, retry or timeout, cache, flag, secret rotation and 13 more) and ranks candidate incidents. Every match explains itself, and working on the same service is never enough on its own. Each match carries the original incident's trigger, so the calling agent (Rovo, or the MCP client's model) can drop candidates where the change doesn't really alter the same thing. That verification uses the AI already in the loop, so it adds no LLM cost, and the app is eligible for Runs on Atlassian with no data egress.

## Challenges we ran into

- **Honest evaluation.** Our first rules scored 100% on our own test set, which proved nothing because we had written both. So we had separate models write blind test sets from incident titles alone, and scored each set once:
  - **Round 1** found 3 false alarms: negation, adding versus removing an API field, and patch versus major version bumps.
  - **Round 2** showed that keyword rules can't read "the schedule is unchanged": 0/6 safe changes left alone.
  - **Round 3**, with agent verification, left 6/6 safe changes alone and caught 5/6 risky ones. The one miss was a bug we disclose: our negation handling also deleted the SQL term "NOT NULL".
- **Getting MCP working end to end.** Forge app tools live at their own MCP address, not the general Atlassian one. The admin switch is per installation, and Cursor needed the `mcp-remote` bridge. All of it is documented in the README so judges don't hit the same walls.
- **Confluence API changes.** The older content API returned 410 Gone, so we moved to the v2 page API.

## Accomplishments we're proud of

- A coding agent in Cursor called our tool, got PM#101 and its runbook back, and changed its plan, confirmed in our Forge logs.
- One feature in four places: Jira, Rovo, a reusable skill and MCP.
- An evaluation log that includes our failures.

## What we learned

The most useful thing a safety tool can do is stay quiet when nothing applies. And retrieval that explains itself, with a model verifying it, beats a black box at both trust and cost.

## What's next

- Learn automatically from Jira Service Management incidents and post-incident reviews, where Opsgenie's alerting and on-call now live. Teamwork Graph already links them.
- Show each Compass component's past incidents and lessons.
- Read free-form postmortems written without our template.
- Offer to save the postmortem automatically when an incident is resolved.
- A pre-merge check on pull requests in Bitbucket.

## Testing instructions for judges

The full steps are in the README under "Try it in 5 minutes" and "Connect an AI coding agent over MCP".

**Install link:** {{INSTALL_LINK}}

**Repository:** https://github.com/JainamShahhh/never-again
