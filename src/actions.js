import api, { route } from '@forge/api';
import { client } from './actor.js';
import { buildIndex, matchChange } from './engine/match.js';
import { loadPostmortems } from './corpus.js';
import demo from './demo-data.js';
import { ensureSpace, createPostmortemPage, SPACE_KEY } from './confluence.js';

/** Rovo action: create the demo postmortem space and pages so anyone can try the app. */
export async function setupDemo() {
  const space = await ensureSpace();
  let created = 0;
  for (let i = 0; i < demo.length; i += 8) { // small parallel batches to stay inside the action time limit
    const ok = await Promise.all(demo.slice(i, i + 8).map(pm => createPostmortemPage(pm, space.id)));
    created += ok.filter(Boolean).length;
  }
  return `Demo workspace ready: Confluence space ${SPACE_KEY} (${space.created ? 'created' : 'already existed'}), ` +
    `${created} new postmortem page(s) out of ${demo.length}. All data is synthetic.`;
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
      .concat((fields.labels || []).map(l => l.toLowerCase()))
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
    `${i + 1}. ${m.id} "${m.title}" (${m.date}, score ${m.score})${m.url ? ` ${m.url}` : ''}\n` +
    `   Why: same change type [${m.why.changeTypes.join(', ')}]` +
    (m.why.services.length ? `, same service [${m.why.services.join(', ')}]` : '') + '\n' +
    m.lessons.map(l => `   - Lesson: ${l}`).join('\n'));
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
  console.log(`check-change-risk ${key || 'text'} types=${result.types} matches=${result.matches.map(m => m.id)}`);
  return JSON.stringify({ subject: key || change.title, ...result, summary: summarize(result, key || 'this change') });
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
