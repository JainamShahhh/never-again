import api, { route } from '@forge/api';
import { client } from './actor.js';
import { buildIndex, matchChange } from './engine/match.js';
import { loadPostmortems } from './corpus.js';
import demo from './demo-data.js';
import { ensureSpace, createPostmortemPage, upsertPage, SPACE_KEY } from './confluence.js';
import { incidentContext } from './graph.js';

const RUNBOOK_BODY = {
  'Runbook: Safe schema migrations': 'Add nullable columns first, backfill in batches, then add constraints. Set lock_timeout. Keep every schema change backward compatible for one full deploy cycle.',
  'Runbook: Retries, timeouts and backoff': 'Exponential backoff with jitter, a retry budget, and timeouts based on measured p99 latency of the real dependency.',
  'Runbook: Secret, key and certificate rotation': 'Publish new key, keep old key valid for one token lifetime, rolling restart, verify, then revoke. Re-check certificate auto-renewal after DNS changes.',
  'Runbook: Cache changes on critical data': 'Write-through invalidation for money data, measure hit rate at peak before resizing, capacity-plan the database for a cold cache.'
};

const DEMO_TICKETS = [
  ['Add non-null currency_code column to ledger_entries', 'Migration sets a default of USD for existing rows.', ['ledger-service']],
  ['Increase card authorization retries to reduce declines', 'Retry soft declines up to 4 times immediately at the provider.', ['payments-gateway']],
  ['Cache account balance reads for 5 minutes', 'Add a Redis cache in front of balance lookups to reduce DB load.', ['ledger-service']],
  ['Turn on express checkout toggle for all markets', 'Flip the feature toggle on globally now that QA passed in the US.', ['checkout-api']],
  ['Fix typo on checkout button label', "Change 'Proceed to pay' to 'Continue to payment'.", ['web-frontend']],
  ['INCIDENT: Receipts delayed 6 hours after Kafka partition count change', 'Resolved. We raised the receipts topic from 6 to 24 partitions to speed up consumers. Kafka rebalanced and the receipt consumers re-read old partitions, sending duplicate receipts, then fell 6 hours behind. Fix: reset consumer offsets per partition and throttle replays. Partition changes on consumer topics must be planned with offset handling and a backlog alert.', ['notifications', 'incident']],
  ['Increase partitions on the invoices Kafka topic', 'Raise the invoices topic from 8 to 32 partitions so the invoice consumers scale.', ['notifications']]
];

async function demoProject() {
  const r = await client().requestJira(route`/rest/api/3/project/search?typeKey=software&maxResults=50`);
  const projects = (await r.json()).values || [];
  return projects.find(p => p.key === 'NADEMO') || projects[0] || null;
}

async function createDemoTickets() {
  const project = await demoProject();
  if (!project) return 'no software project found for demo tickets';
  const meta = await (await client().requestJira(route`/rest/api/3/issue/createmeta/${project.key}/issuetypes`)).json();
  const type = (meta.issueTypes || []).find(t => /task/i.test(t.name) && !t.subtask) || (meta.issueTypes || []).find(t => !t.subtask);
  // Skip demo tickets that already exist, so re-running setup is safe.
  const found = await client().requestJira(route`/rest/api/3/search/jql?jql=${'labels = never-again-demo'}&fields=summary&maxResults=100`);
  const have = new Set(found.ok ? ((await found.json()).issues || []).map(i => i.fields.summary) : []);
  const keys = await Promise.all(DEMO_TICKETS.filter(([summary]) => !have.has(summary)).map(async ([summary, text, labels]) => {
    const res = await client().requestJira(route`/rest/api/3/issue`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fields: { project: { key: project.key }, issuetype: { id: type.id }, summary, labels: [...labels, 'never-again-demo'],
        description: { type: 'doc', version: 1, content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] } } })
    });
    return res.ok ? (await res.json()).key : null;
  }));
  return `${keys.filter(Boolean).length} new demo tickets in ${project.key} (${keys.filter(Boolean).join(', ') || 'all already existed'})`;
}

/** Rovo action: create the demo workspace (runbooks, linked postmortems, Jira tickets). All data is synthetic. */
export async function setupDemo() {
  const space = await ensureSpace();
  await Promise.all(Object.entries(RUNBOOK_BODY).map(([t, b]) => upsertPage(space.id, t, `<p><em>Synthetic demo runbook.</em></p><p>${b}</p>`)));
  let created = 0, updated = 0;
  for (let i = 0; i < demo.length; i += 12) {
    const r = await Promise.all(demo.slice(i, i + 12).map(pm => createPostmortemPage(pm, space.id)));
    created += r.filter(x => x === 'created').length; updated += r.filter(x => x === 'updated').length;
  }
  let tickets = 'skipped';
  try { tickets = await createDemoTickets(); } catch (e) { tickets = `failed: ${e.message}`; }
  return `Demo workspace ready (all data is synthetic): Confluence space ${SPACE_KEY} with ${Object.keys(RUNBOOK_BODY).length} runbooks and ` +
    `${demo.length} postmortems (${created} created, ${updated} updated); Jira: ${tickets}.`;
}

// Atlassian Document Format -> plain text (enough for matching).
function adfToText(node) {
  if (!node) return '';
  if (typeof node === 'string') return node;
  if (node.type === 'text') return node.text || '';
  return (node.content || []).map(adfToText).join(node.type === 'paragraph' ? '\n' : ' ');
}

async function readIssue(issueKey) {
  const res = await client().requestJira(
    route`/rest/api/3/issue/${issueKey}?fields=summary,description,components,labels`
  );
  if (!res.ok) throw new Error(`Could not read ${issueKey} (HTTP ${res.status})`);
  const { fields } = await res.json();
  return {
    title: fields.summary,
    description: adfToText(fields.description),
    services: (fields.components || []).map(c => c.name.toLowerCase())
      .concat((fields.labels || []).map(l => l.toLowerCase()).filter(l => !l.startsWith('never-again-') && l !== 'incident'))
  };
}

function issueKeyFrom(payload) {
  return payload?.issueKey || payload?.context?.jira?.issueKey || null;
}

function summarize(result, subject) {
  if (result.quiet) {
    return `No past incident matches ${subject}. Never Again stays quiet when nothing relevant is found (detected change types: ${result.types.join(', ') || 'none'}).`;
  }
  const lines = result.matches.map((m, i) =>
    `${i + 1}. ${m.id}${m.kind === 'near-miss' ? ' [near miss]' : ''} "${m.title}" (${m.date}, score ${m.score})${m.url ? ` ${m.url}` : ''}\n` +
    `   Why: same change type [${m.why.changeTypes.join(', ')}]` +
    (m.why.services.length ? `, same service [${m.why.services.join(', ')}]` : '') + '\n' +
    m.lessons.map(l => `   - Lesson: ${l}`).join('\n') +
    (m.people?.length ? `\n   Ask: ${m.people.join(', ')} (wrote this postmortem)` : '') +
    (m.runbooks?.length ? `\n   Runbook: ${m.runbooks.map(r => `${r.title} ${r.url || ''}`).join('; ')}` : ''));
  return `${result.matches.length} past incident(s) look relevant to ${subject}:\n${lines.join('\n')}`;
}

/** Rovo/MCP action: how risky is this change, given our incident history? */
export async function checkChangeRisk(payload) {
  const key = issueKeyFrom(payload);
  const change = key ? await readIssue(key) : {
    title: payload?.title || payload?.change || '',
    description: payload?.description || '',
    services: (payload?.services || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean)
  };
  if (!change.title && !change.description) return 'Tell me the Jira issue key or describe the change.';
  const index = buildIndex(await loadPostmortems());
  const result = matchChange(change, index);
  const ctx = await incidentContext(result.matches, payload?.context?.cloudId || payload?.cloudId);
  for (const m of result.matches) Object.assign(m, ctx[m.id] || {});
  console.log(`check-change-risk ${key || 'text'} types=${result.types} matches=${result.matches.map(m => m.id)}`);
  return JSON.stringify({
    subject: key || change.title, change, ...result,
    verify: 'Before answering, check each match: keep it only if this change actually alters the same thing as the incident trigger (incidentTrigger). Drop matches where the change only mentions that area, or says that part stays unchanged. If none remain, say no past incident is relevant.',
    summary: summarize(result, key || 'this change')
  });
}

/** Rovo/MCP action: search incident memory by free text. */
export async function findRelatedIncidents(payload) {
  const query = payload?.query || '';
  const index = buildIndex(await loadPostmortems());
  const result = matchChange({ title: query, services: [] }, index, { threshold: 0.2, topK: 5 });
  return JSON.stringify({ query, ...result, summary: summarize(result, `"${query}"`) });
}

/** Rovo/MCP action: turn incident lessons into a guard checklist on the issue. */
export async function addGuardChecks(payload) {
  const key = issueKeyFrom(payload);
  if (!key) return 'Which Jira issue should get the guard checks?';
  const ids = String(payload?.incidentIds || '').split(',').map(s => s.trim()).filter(Boolean);
  const pms = (await loadPostmortems()).filter(p => !ids.length || ids.includes(p.id));
  if (!pms.length) return 'No matching incidents to turn into guard checks.';
  const items = pms.flatMap(p => p.lessons.map(l => ({ p, l })));
  const body = {
    type: 'doc', version: 1, content: [
      { type: 'paragraph', content: [{ type: 'text', text: 'Never Again guard checks (from past incidents)', marks: [{ type: 'strong' }] }] },
      { type: 'taskList', attrs: { localId: 'na' }, content: items.map(({ p, l }, i) => ({
        type: 'taskItem', attrs: { localId: `na-${i}`, state: 'TODO' },
        content: [{ type: 'text', text: `${l} (${p.id}: ${p.title})` }]
      })) }
    ]
  };
  const res = await client().requestJira(route`/rest/api/3/issue/${key}/comment`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ body })
  });
  if (!res.ok) return `Could not add guard checks to ${key} (HTTP ${res.status}).`;
  await client().requestJira(route`/rest/api/3/issue/${key}`, {
    method: 'PUT', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ update: { labels: [{ add: 'never-again-guarded' }] } })
  });
  return `Added ${items.length} guard check(s) from ${pms.map(p => p.id).join(', ')} to ${key} and labelled it never-again-guarded.`;
}
