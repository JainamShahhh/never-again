# Demo video script (target 3:30, hard limit under 5:00)

Record at 1080p, with Jira and Cursor in light mode. Use the production install on the demo site. Narrate in your own words; the lines below are a guide.

| Time | On screen | Say |
|---|---|---|
| 0:00–0:25 | Cursor, Agent chat. Prompt: "I'm adding a non-null currency_code column to ledger_entries. Check it with Never Again, then plan the migration." The tool call `check-change-risk` appears, PM#101 comes back, and the plan changes to nullable column, backfill, then constraint | "An AI agent is about to repeat an outage we already had. Never Again stopped it." |
| 0:25–0:50 | The Confluence space with PM#101 open | "Most outages aren't new. The lesson is already in a postmortem, but nobody rereads postmortems, and coding agents never do." |
| 0:50–1:40 | Jira ticket MOBL-63 → Apps → Never Again panel: PM#101 and PM#113 with why, lessons and runbook. Click **Add guard checks** and the checklist comment appears | "Open any ticket and Never Again shows the incidents this change resembles, why, and what we learned. One click turns the lessons into guard checks." |
| 1:40–2:00 | The typo ticket: green "No related past incidents" | "And when nothing applies, it stays quiet. A tool that cries wolf gets ignored." |
| 2:00–2:40 | Rovo chat with the Never Again agent: "Is MOBL-63 risky?" The answer cites the runbook. Then "What went wrong with cache changes before?" | "The same tools power a Rovo agent and a reusable skill. Teamwork Graph links each postmortem to its runbook and the people who wrote it." |
| 2:40–3:00 | Rovo: "Turn the Kafka incident ticket into a Never Again postmortem". Draft, confirm, PM#125 saved. Open "Increase partitions on the invoices Kafka topic": PM#125 is in the panel | "And the memory grows itself. Every resolved incident becomes a guard for the next change." |
| 3:00–3:25 | The eval table from the README (rounds 1 to 3) | "We tested it on blind sets written by a separate model. The first round found false alarms; keyword rules couldn't read 'unchanged', so the calling agent now verifies every match. Final round: 6 of 6 safe changes left alone. The one miss was our bug, and we say so." |
| 3:25–3:45 | Architecture: Confluence → engine → Jira, Rovo and MCP. "Runs on Atlassian" | "Find, then verify. It runs as the signed-in user, makes no outside calls, and keeps data in your site. Never Again: so the same outage never happens twice." |

## Before recording

1. Run "Set up the Never Again demo workspace" once on the production install.
2. Turn on MCP exposure for both installs, and point Cursor at the production MCP address.
3. Re-run the Cursor prompt until it's clean on screen, then record it.
