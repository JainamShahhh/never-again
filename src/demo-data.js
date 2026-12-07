// Generated from demo/postmortems.json. Synthetic demo data for a fictional company.
export default [
 {
  "id": "PM-101",
  "title": "Checkout outage after ledger_entries migration locked the table",
  "date": "2025-03-14",
  "services": [
   "ledger-service",
   "checkout-api"
  ],
  "tags": [
   "schema-migration"
  ],
  "trigger": "Migration added a NOT NULL column with a default to ledger_entries during business hours.",
  "rootCause": "On our Postgres version the ALTER rewrote the whole table and held an exclusive lock for 11 minutes, so every checkout write queued and timed out.",
  "lessons": [
   "Run migrations on tables over 1M rows with a lock_timeout and in an off-peak window.",
   "Add nullable column first, backfill in batches, then add the constraint."
  ]
 },
 {
  "id": "PM-102",
  "title": "Payments gateway timeouts after retry policy change",
  "date": "2025-04-02",
  "services": [
   "payments-gateway"
  ],
  "tags": [
   "retry-timeout"
  ],
  "trigger": "Retries were raised from 1 to 5 with no backoff to reduce card declines.",
  "rootCause": "During a provider slowdown the extra retries multiplied traffic 5x and tripped the provider's rate limit, turning a slowdown into a full outage.",
  "lessons": [
   "Every retry change needs exponential backoff with jitter and a retry budget.",
   "Load-test retry changes against a slow dependency, not a healthy one."
  ]
 },
 {
  "id": "PM-103",
  "title": "Users logged out after auth signing key rotation",
  "date": "2025-04-21",
  "services": [
   "auth-service",
   "mobile-bff"
  ],
  "tags": [
   "secrets-rotation",
   "auth-token"
  ],
  "trigger": "JWT signing key was rotated and the old key removed in the same deploy.",
  "rootCause": "Mobile clients cached tokens signed with the old key; with no overlap window every mobile session failed validation.",
  "lessons": [
   "Publish the new key, keep the old key valid for at least one token lifetime, then remove it.",
   "Check mobile token lifetimes before any key rotation."
  ]
 },
 {
  "id": "PM-104",
  "title": "Duplicate invoice emails from notification consumer redeploy",
  "date": "2025-05-08",
  "services": [
   "notifications"
  ],
  "tags": [
   "queue-consumer"
  ],
  "trigger": "Notification consumer was redeployed with a new consumer group name.",
  "rootCause": "The new consumer group started from the earliest offset and re-sent 40,000 invoice emails.",
  "lessons": [
   "Never rename a consumer group without setting its starting offset explicitly.",
   "Make email sends idempotent with a dedupe key."
  ]
 },
 {
  "id": "PM-105",
  "title": "Search results empty after index mapping change",
  "date": "2025-05-30",
  "services": [
   "search-indexer",
   "web-frontend"
  ],
  "tags": [
   "index-reindex"
  ],
  "trigger": "A field type in the products index mapping changed from keyword to text.",
  "rootCause": "The change required a full reindex; the alias was switched to the new empty index before the reindex finished.",
  "lessons": [
   "Switch the search alias only after the new index document count matches the old one.",
   "Add a smoke query to the deploy that fails if results drop to zero."
  ]
 },
 {
  "id": "PM-106",
  "title": "Billing cron charged customers twice at DST change",
  "date": "2025-03-09",
  "services": [
   "billing-cron"
  ],
  "tags": [
   "cron-schedule",
   "timezone-date"
  ],
  "trigger": "Billing job was scheduled at 02:30 local time.",
  "rootCause": "On the daylight saving transition the scheduler ran the 02:30 job twice in the repeated hour, double-charging 1,200 customers.",
  "lessons": [
   "Schedule money-moving jobs in UTC.",
   "Make billing runs idempotent per customer per period."
  ]
 },
 {
  "id": "PM-107",
  "title": "Checkout errors after feature flag defaulted on for all regions",
  "date": "2025-06-11",
  "services": [
   "checkout-api",
   "web-frontend"
  ],
  "tags": [
   "feature-flag"
  ],
  "trigger": "New tax calculation flag was created with default=true instead of a 1% rollout.",
  "rootCause": "The tax service had not been provisioned in the EU region, so every EU checkout failed.",
  "lessons": [
   "New flags must default off and ramp by percentage and region.",
   "Flag changes that touch checkout need a named owner watching dashboards."
  ]
 },
 {
  "id": "PM-108",
  "title": "Mobile app crash after API removed a response field",
  "date": "2025-06-25",
  "services": [
   "mobile-bff"
  ],
  "tags": [
   "api-contract"
  ],
  "trigger": "The order summary endpoint dropped the deprecated 'discount' field.",
  "rootCause": "Older app versions (30% of users) still read the field and crashed on null.",
  "lessons": [
   "Check client version analytics before removing any response field.",
   "Contract tests for every field the mobile app reads."
  ]
 },
 {
  "id": "PM-109",
  "title": "Data export jobs failed after Python dependency upgrade",
  "date": "2025-07-03",
  "services": [
   "data-export"
  ],
  "tags": [
   "dependency-upgrade"
  ],
  "trigger": "pandas was bumped two major versions as part of a routine dependency update.",
  "rootCause": "A changed default in CSV writing silently altered date formats; downstream customer imports rejected the files.",
  "lessons": [
   "Major version bumps need a diff of real output files, not just green unit tests.",
   "Pin transitive dependencies for customer-facing export formats."
  ]
 },
 {
  "id": "PM-110",
  "title": "Login outage after expired TLS certificate on auth domain",
  "date": "2025-07-19",
  "services": [
   "auth-service"
  ],
  "tags": [
   "dns-cert"
  ],
  "trigger": "Certificate for auth.acme.example expired; auto-renewal had been disabled during a DNS migration.",
  "rootCause": "The DNS provider change broke the ACME challenge and nobody re-enabled renewal.",
  "lessons": [
   "Any DNS or domain change must re-verify certificate auto-renewal.",
   "Alert 21 days before any certificate expiry."
  ]
 },
 {
  "id": "PM-111",
  "title": "Ledger balances wrong after cache TTL increase",
  "date": "2025-08-05",
  "services": [
   "ledger-service"
  ],
  "tags": [
   "cache"
  ],
  "trigger": "Balance cache TTL was raised from 30 seconds to 10 minutes to cut database load.",
  "rootCause": "Writes did not invalidate the cache, so users saw stale balances and some double-spent available credit.",
  "lessons": [
   "Cache changes on money data need write-through invalidation, not longer TTLs.",
   "Document which reads are allowed to be stale."
  ]
 },
 {
  "id": "PM-112",
  "title": "Public API rate limiter blocked our own mobile app",
  "date": "2025-08-22",
  "services": [
   "mobile-bff",
   "payments-gateway"
  ],
  "tags": [
   "rate-limit"
  ],
  "trigger": "A new per-IP rate limit was added to the public API.",
  "rootCause": "Mobile traffic arrives through a small set of carrier NAT IPs, so whole carriers were throttled.",
  "lessons": [
   "Rate limit by authenticated client or token, not by IP alone.",
   "Shadow-mode a new limit for a week and review who would be blocked."
  ]
 },
 {
  "id": "PM-113",
  "title": "Partial deploy left checkout on two schema versions",
  "date": "2025-09-10",
  "services": [
   "checkout-api",
   "ledger-service"
  ],
  "tags": [
   "rollout-deploy",
   "schema-migration"
  ],
  "trigger": "Deploy was paused midway after an alert, leaving old and new pods running together.",
  "rootCause": "New code wrote a column that old code did not read, and old code overwrote it with nulls.",
  "lessons": [
   "Schema changes must be backward compatible for at least one full deploy cycle.",
   "Never pause a deploy halfway; roll forward or roll back completely."
  ]
 },
 {
  "id": "PM-114",
  "title": "Webhook deliveries stopped after HTTP client timeout change",
  "date": "2025-09-28",
  "services": [
   "notifications"
  ],
  "tags": [
   "retry-timeout"
  ],
  "trigger": "Outbound webhook timeout was lowered from 30 seconds to 2 seconds.",
  "rootCause": "Several large customers' endpoints take 3 to 5 seconds; their webhooks failed and were dropped after max retries.",
  "lessons": [
   "Check p99 latency of real customer endpoints before lowering timeouts.",
   "Send failed webhooks to a dead-letter queue instead of dropping them."
  ]
 },
 {
  "id": "PM-115",
  "title": "Search outage from unbounded pagination query",
  "date": "2025-10-12",
  "services": [
   "search-indexer",
   "web-frontend"
  ],
  "tags": [
   "pagination-limit"
  ],
  "trigger": "The admin product list allowed page_size up to 10,000 with deep offsets.",
  "rootCause": "A bot crawled deep pages, each request scanned the whole index, and search CPU hit 100%.",
  "lessons": [
   "Cap page size and use cursor pagination instead of offsets.",
   "Load-test admin endpoints, not just customer ones."
  ]
 },
 {
  "id": "PM-116",
  "title": "Secrets rotation broke payment provider connection",
  "date": "2025-10-30",
  "services": [
   "payments-gateway"
  ],
  "tags": [
   "secrets-rotation"
  ],
  "trigger": "Provider API key was rotated in the vault but pods kept the old key in memory.",
  "rootCause": "The gateway reads secrets only at startup; no restart was triggered, so calls failed once the provider revoked the old key.",
  "lessons": [
   "Secret rotation runbooks must include a rolling restart or hot reload.",
   "Keep both keys valid at the provider until all pods confirm the new one."
  ]
 },
 {
  "id": "PM-117",
  "title": "Reports showed wrong day totals after timezone refactor",
  "date": "2025-11-15",
  "services": [
   "data-export",
   "web-frontend"
  ],
  "tags": [
   "timezone-date"
  ],
  "trigger": "Date handling was refactored to use server local time for 'today'.",
  "rootCause": "Servers run in UTC while merchants are in many timezones, so daily totals split at the wrong midnight.",
  "lessons": [
   "Every date boundary must use the merchant's timezone explicitly.",
   "Add test cases around midnight in at least three timezones."
  ]
 },
 {
  "id": "PM-118",
  "title": "Queue backlog after consumer concurrency was reduced",
  "date": "2025-12-02",
  "services": [
   "notifications",
   "billing-cron"
  ],
  "tags": [
   "queue-consumer"
  ],
  "trigger": "Consumer concurrency was lowered from 20 to 4 to save memory.",
  "rootCause": "Month-end billing produced 10x normal volume; the backlog delayed receipts by 9 hours.",
  "lessons": [
   "Size consumer concurrency for month-end peak, not average load.",
   "Alert on queue age, not only queue length."
  ]
 },
 {
  "id": "PM-119",
  "title": "Checkout broke after frontend dependency upgrade changed rounding",
  "date": "2026-01-09",
  "services": [
   "web-frontend",
   "checkout-api"
  ],
  "tags": [
   "dependency-upgrade"
  ],
  "trigger": "The currency formatting library was upgraded to a new major version.",
  "rootCause": "The new version rounded half-cents differently, so displayed totals did not match server totals and checkout validation rejected orders.",
  "lessons": [
   "Money formatting libraries need snapshot tests on real totals before upgrading.",
   "Server should own rounding; the client only displays."
  ]
 },
 {
  "id": "PM-120",
  "title": "Auth service overloaded after session cache eviction change",
  "date": "2026-01-27",
  "services": [
   "auth-service"
  ],
  "tags": [
   "cache"
  ],
  "trigger": "Session cache max size was cut in half during a memory optimization.",
  "rootCause": "Cache hit rate fell from 95% to 60% and the token validation database could not handle the extra reads.",
  "lessons": [
   "Measure hit rate under peak load before shrinking any cache.",
   "Capacity-plan the database behind a cache for a cold-cache scenario."
  ]
 },
 {
  "id": "PM-121",
  "title": "Mobile push notifications sent to wrong users after ID format change",
  "date": "2026-02-14",
  "services": [
   "notifications",
   "mobile-bff"
  ],
  "tags": [
   "api-contract"
  ],
  "trigger": "User IDs in the push payload changed from integers to strings.",
  "rootCause": "An older push service compared IDs as numbers, matched leading-zero IDs incorrectly and delivered to the wrong devices.",
  "lessons": [
   "ID format changes need an inventory of every consumer that parses them.",
   "Treat identifiers as opaque strings everywhere."
  ]
 },
 {
  "id": "PM-122",
  "title": "Ledger reconciliation cron skipped a day after schedule edit",
  "date": "2026-03-03",
  "services": [
   "ledger-service",
   "billing-cron"
  ],
  "tags": [
   "cron-schedule"
  ],
  "trigger": "The reconciliation cron expression was edited to move it one hour earlier.",
  "rootCause": "A typo in the day-of-week field made it skip Sundays; the gap was found 3 weeks later by finance.",
  "lessons": [
   "Validate cron expressions with a next-10-runs preview in code review.",
   "Alert when a scheduled job has not run in its expected window."
  ]
 },
 {
  "id": "PM-123",
  "title": "Gateway outage after load balancer health check change",
  "date": "2026-04-18",
  "services": [
   "payments-gateway",
   "checkout-api"
  ],
  "tags": [
   "config-change",
   "rollout-deploy"
  ],
  "trigger": "The health check path was changed to /ready, which checks downstream dependencies.",
  "rootCause": "A brief provider blip failed /ready on every pod at once, and the load balancer removed all of them.",
  "lessons": [
   "Liveness checks must not depend on downstream services.",
   "Config changes to load balancers need a staged rollout like code."
  ]
 },
 {
  "id": "PM-124",
  "title": "Customer data export leaked other merchants' rows after query refactor",
  "date": "2026-05-06",
  "services": [
   "data-export"
  ],
  "tags": [
   "permissions-scope"
  ],
  "trigger": "Export query was refactored to use a shared view for speed.",
  "rootCause": "The view dropped the merchant_id filter in one join path, so 14 exports contained other merchants' rows.",
  "lessons": [
   "Every query that touches customer data needs a tenant-isolation test.",
   "Security review is required for changes to export queries."
  ]
 }
];
