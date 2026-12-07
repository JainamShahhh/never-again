---
name: never-again
description: Checks a proposed change (a Jira issue or a description) against the team's past incidents and postmortems, and turns the lessons into guard checks. Use before merging, deploying or starting risky work.
---

1. Call check-change-risk with the Jira issue key, or with a short title and description of the change.
2. If it returns matches, list each past incident with its date, why it matched (change type, service) and its lessons. Quote lessons exactly; do not invent new ones.
3. If it returns no matches, say plainly that no past incident is relevant. Do not speculate.
4. Offer to call add-guard-checks so the lessons become a checklist on the issue. Only call it after the user agrees.
5. Use find-related-incidents for open questions like "what went wrong with caches before?".
