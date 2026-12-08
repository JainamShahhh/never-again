# Eval log

Protocol: the score threshold is picked on the dev split only. Test and blind sets are scored once with that threshold.
The dev/test sets were written by us alongside the rules, so their scores are optimistic. The blind sets are what count.

## Blind set 1 (2026-12-07): written by a separate assistant that saw only incident titles, never the rules

`demo/blind.json`, threshold 0.2 (from dev), no retuning.

| Metric | Result |
|---|---|
| Risky changes caught (top 3) | 5/5 |
| Right incident ranked first | 4/5 |
| Safe changes left alone | 2/5 |
| Precision of all warnings | 29% |

False alarms:
- "...with no index or mapping changes" was flagged as an index change, because negation is not handled.
- "Add optional field to API response" was flagged like a field removal; additive changes aren't told apart from breaking ones.
- "lodash patch bump" was flagged like a major-version upgrade; patch bumps aren't told apart from major ones.

## After fixing round 1 (negation, additive fields, patch bumps)

Blind set 1 (no longer blind) now scores 5/5 risky caught and 5/5 safe left alone.

## Blind set 2 (2026-12-07): fresh author, harder safe cases, scored once

`demo/blind2.json`, threshold 0.2, no retuning.

| Metric | Result |
|---|---|
| Risky changes caught (top 3) | 6/6 |
| Right incident ranked first | 6/6 |
| Safe changes left alone | **0/6** |

Every safe change in this set touched a risky area but explicitly said the risky part was unchanged ("schedule and timezone are unchanged", "retry counts and timeouts are unchanged"). Keyword rules can't read that. This is the limit of a rules-only engine.

## Blind set 3 (2026-12-07): fresh author; engine alone vs engine + agent verification

Two changes went in before this set was written: clause-level handling of "unchanged/untouched" and a stricter flag rule. Matches now also carry `incidentTrigger`, so the calling agent (Rovo, Claude Code) can verify them.
The verifier was a separate model given only the changes and the candidates, never the answers. That simulates what Rovo or an MCP client does with our output.

| | Risky caught | Safe left alone |
|---|---|---|
| Engine only | 5/6 | 2/6 |
| Engine + agent verification | 5/6 | **6/6** |

- The one miss ("Adds a NOT NULL constraint... single online ALTER") was a bug, not a scoring miss: the negation handling also deleted the SQL term "NOT NULL". We fixed that bug only; after the fix the engine returns PM#101 and PM#113 for it. This number is post-hoc, so it's reported separately.
- The verifier kept exactly the right incident for every risky change it received and dropped every false alarm.
- Raw verifier output: `eval/blind3_verifier_kept.json`.

## Current engine on blind set 3 (re-run 2026-12-08; post-hoc, so not blind for the engine)

After the panel review we changed the ranking so that incidents with several change-type tags are no longer penalized, and added light stemming. Those changes came from a ranking problem on screen, not from blind set 3. A fresh verifier (it never saw the labels) checked the current engine's candidates.

| | Risky caught | Safe left alone |
|---|---|---|
| Engine only | 6/6 | 1/6 |
| Engine + agent verification | **6/6** | **6/6** |

The engine is tuned for recall (never miss), and verification removes the false alarms. Raw verifier output: `eval/blind3_verifier_kept_v2.json`.
