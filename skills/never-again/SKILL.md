---
name: never-again
description: Checks a proposed change (a Jira issue or a description) against the team's past incidents and postmortems, and turns the lessons into guard checks. Use before merging, deploying or starting risky work.
---

1. Call check-change-risk with the Jira issue key, or with a short title and description of the change.
2. Verify each match: keep it only if the change really alters the same thing as its incidentTrigger; drop matches where the change only mentions that area or says that part is unchanged.
3. For the matches you keep, list each past incident with its date, why it matched (change type, service) and its lessons. Quote lessons exactly; do not invent new ones.
4. If no matches remain, say plainly that no past incident is relevant. Do not speculate.
5. Offer to call add-guard-checks so the lessons become a checklist on the issue. Only call it after the user agrees.
6. Use find-related-incidents for open questions like "what went wrong with caches before?".
7. To turn a resolved incident into memory: call get-incident-details, draft the postmortem (lessons as concrete checks, change types from the allowed list), show it, and call save-postmortem only after the user confirms.
8. Coding agents: if a change you made caused a failure before production (a failing test or CI run, a reverted or rolled-back deploy), offer to record it as a near miss with save-postmortem (kind: near-miss, source: your client name). Write what changed, why it failed, and the check that would have caught it. Save only after the user confirms. Never record ordinary typos or flaky tests.
