// Never Again matching engine: no LLM, no external calls, fully explainable.
// A change is matched to past incidents only when it shares a risky *change type*
// (migration, retry/timeout, cache, ...). Same service alone is never enough.

export const CHANGE_TYPES = {
  'schema-migration': /migrat|alter table|\b(add|new) (a )?(non-null |not null )?column|backfill|add(s)? an index|index on|not null|non-null|schema/,
  'retry-timeout': /retr(y|ies)|timeout|time out|backoff|fail fast/,
  'secrets-rotation': /rotat|secret|api key|credential|vault|signing key/,
  'auth-token': /jwt|\btoken|session|signing key|oauth/,
  'queue-consumer': /consumer|queue|kafka|\bworker|concurren|backlog/,
  'index-reindex': /reindex|re-index|mapping|analy[sz]er|\balias|new index|elasticsearch|index with/,
  'cron-schedule': /\bcron|schedul|nightly|runs? at|\bjob to run|renewal job/,
  'timezone-date': /timezone|time zone|local time|server (time|clock)|\butc\b|\bdst\b|daylight|midnight|day boundar|'today'/,
  // Changing a flag's state (enable, default on, roll out), not merely reading flag values.
  'feature-flag': /(enabl|turn\w* on|flip|default|roll\w* ?out|launch|switch\w* on|creat)\w*[^.]*\b(flag|toggle)|\b(flag|toggle)\b[^.]*\b(on|enabled|default\w*|globally|for all)\b|behind a (feature )?flag/,
  // Breaking API changes only: removing/renaming fields or changing identifier formats. Additive fields are safe.
  'api-contract': /(remov|drop|renam|delet)\w* [^.]*field|deprecated field|id format|identifier format|\buuid|breaking|contract/,
  'dependency-upgrade': /upgrad|\bbump|dependenc|major version|librar|package/,
  'dns-cert': /\bdns\b|certificate|\btls\b|\bssl\b|\bdomain\b|issuer/,
  'cache': /cache|redis|\bttl\b|evict/,
  'rate-limit': /rate limit|throttl|requests per|req\/min|per-ip|per ip|limiter|source address/,
  'pagination-limit': /page size|page_size|per page|pagination|deep offset/,
  'rollout-deploy': /\bdeploy|rollout|readiness|health (check|endpoint)|probe|load balancer|canary/,
  'config-change': /\bconfig|health (check|endpoint)|probe|load balancer/,
  'permissions-scope': /tenant|merchant_id|permission|shared view|reporting view|access control|isolation/
};

const STOP = new Set('a an the to of for and or in on at by with from into is are be as it its this that so we our no new use using only all add change update'.split(' '));
// Light stemming so "partitions"/"partition" and "consumers"/"consumer" match.
const stem = (t) => t.length > 4 && t.endsWith('ies') ? t.slice(0, -3) + 'y' : t.length > 3 && t.endsWith('s') && !t.endsWith('ss') ? t.slice(0, -1) : t;
const tokens = (s) => (s || '').toLowerCase().match(/[a-z0-9_]+/g)?.filter(t => t.length > 2 && !STOP.has(t)).map(stem) || [];

// Drop negated phrases ("no index or mapping changes", "without schema changes") before matching.
const NEGATION = /\b(no|without|not|never)\b(?! null)[^.,;:()]*/g; // but keep the SQL term "NOT NULL"
// Drop whole clauses that say something stays the same ("schedule and timezone are unchanged").
const UNCHANGED = /\b(unchanged|untouched|not (being )?(changed|touched|modified)|stays? the same|remains? the same|as before|left alone|no changes? to)\b/;
const keepChangedClauses = (t) => t.split(/[.;:]|, and |\bbut\b/).filter(c => !UNCHANGED.test(c)).join('. ');

export function changeTypes(text) {
  const t = keepChangedClauses((text || '').toLowerCase()).replace(NEGATION, ' ');
  let types = Object.keys(CHANGE_TYPES).filter(k => CHANGE_TYPES[k].test(t));
  // Patch-level dependency bumps are routine; only major/minor upgrades are risky.
  if (types.includes('dependency-upgrade') && /\bpatch\b/.test(t) && !/\bmajor\b/.test(t)) {
    types = types.filter(x => x !== 'dependency-upgrade');
  }
  return types;
}

// Build once per corpus: document frequencies for a light TF-IDF similarity.
export function buildIndex(postmortems) {
  const docs = postmortems.map(pm => ({
    pm,
    terms: tokens([pm.title, pm.trigger, pm.rootCause].join(' ')),
    types: new Set(pm.tags)
  }));
  const df = new Map();
  for (const d of docs) for (const t of new Set(d.terms)) df.set(t, (df.get(t) || 0) + 1);
  const idf = (t) => Math.log(1 + docs.length / (1 + (df.get(t) || 0)));
  for (const d of docs) d.vec = vectorize(d.terms, idf);
  return { docs, idf };
}

function vectorize(terms, idf) {
  const v = new Map();
  for (const t of terms) v.set(t, (v.get(t) || 0) + idf(t));
  let n = 0; for (const x of v.values()) n += x * x;
  n = Math.sqrt(n) || 1;
  for (const [k, x] of v) v.set(k, x / n);
  return v;
}

function cosine(a, b) {
  let s = 0; const shared = [];
  for (const [k, x] of a) if (b.has(k)) { s += x * b.get(k); shared.push(k); }
  return { s, shared };
}

export const DEFAULTS = { threshold: 0.45, topK: 3, weights: { type: 0.5, service: 0.3, text: 0.2 } };

/**
 * Match a proposed change against past incidents.
 * @param {{title:string, description?:string, services?:string[]}} change
 * @returns {{types:string[], matches:Array, quiet:boolean}}
 */
export function matchChange(change, index, opts = {}) {
  const { threshold, topK, weights } = { ...DEFAULTS, ...opts, weights: { ...DEFAULTS.weights, ...(opts.weights || {}) } };
  const text = `${change.title || ''}. ${change.description || ''}`;
  const types = changeTypes(text);
  const services = new Set((change.services || []).map(s => s.toLowerCase()));
  const cvec = vectorize(tokens(text), index.idf);
  const scored = [];
  for (const d of index.docs) {
    const sharedTypes = types.filter(t => d.types.has(t));
    if (!sharedTypes.length) continue; // a risky change type must match
    // Share of the change's risky types that this incident explains (an incident with extra tags isn't penalized).
    const typeSim = sharedTypes.length / types.length;
    const sharedServices = d.pm.services.filter(s => services.has(s));
    const serviceSim = sharedServices.length ? 1 : 0;
    const { s: textSim, shared } = cosine(cvec, d.vec);
    const score = weights.type * typeSim + weights.service * serviceSim + weights.text * textSim;
    scored.push({
      id: d.pm.id, pageId: d.pm.pageId, kind: d.pm.kind, title: d.pm.title, date: d.pm.date, url: d.pm.url, score: +score.toFixed(3),
      why: { changeTypes: sharedTypes, services: sharedServices, terms: shared.slice(0, 5) },
      incidentTrigger: d.pm.trigger,
      lessons: d.pm.lessons
    });
  }
  scored.sort((a, b) => b.score - a.score);
  const matches = scored.filter(m => m.score >= threshold).slice(0, topK);
  return { types, matches, quiet: matches.length === 0 };
}
