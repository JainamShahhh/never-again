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
