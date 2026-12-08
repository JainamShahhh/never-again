// Proactive alerts: when a Jira issue is created, check it against incident memory and,
// only on a high-confidence match, post one warning comment. This runs as the app (an event
// has no signed-in user), so it only reads the new issue and the postmortem space, and its
// only write is that comment plus a label that stops it from warning twice.
import api, { route } from '@forge/api';
import { buildIndex, matchChange } from './engine/match.js';
import { listPostmortemPages } from './confluence.js';
import demo from './demo-data.js';

const ALERT_THRESHOLD = 0.6; // stricter than the panel (0.2): only clear matches alert unprompted
const LABEL = 'never-again-alerted';

const adfToText = (n) => !n ? '' : typeof n === 'string' ? n : n.type === 'text' ? (n.text || '')
  : (n.content || []).map(adfToText).join(n.type === 'paragraph' ? '\n' : ' ');

export async function onIssueCreated(event) {
  const key = event?.issue?.key;
  if (!key) return;
  const app = api.asApp();
  const res = await app.requestJira(route`/rest/api/3/issue/${key}?fields=summary,description,labels,components`);
  if (!res.ok) { console.warn(`alert: cannot read ${key} (HTTP ${res.status})`); return; }
  const { fields } = await res.json();
  const labels = (fields.labels || []).map(l => l.toLowerCase());
  if (labels.includes(LABEL) || labels.includes('incident')) return; // already warned, or this is the incident itself

  let pms = [];
  try { pms = await listPostmortemPages(app); } catch (e) { console.warn(`alert: Confluence read failed: ${e.message}`); }
  if (!pms.length) pms = demo;

  const change = {
    title: fields.summary, description: adfToText(fields.description),
    services: [...(fields.components || []).map(c => c.name.toLowerCase()), ...labels]
  };
  const result = matchChange(change, buildIndex(pms), { threshold: ALERT_THRESHOLD, topK: 2 });
  console.log(`alert ${key} types=${result.types} matches=${result.matches.map(m => `${m.id}:${m.score}`)}`);
  if (result.quiet) return;

  const para = (text, strong) => ({ type: 'paragraph', content: [{ type: 'text', text, ...(strong ? { marks: [{ type: 'strong' }] } : {}) }] });
  const body = { type: 'doc', version: 1, content: [
    para('Never Again: this change looks like a past incident', true),
    { type: 'bulletList', content: result.matches.map(m => ({ type: 'listItem', content: [{ type: 'paragraph', content: [
      { type: 'text', text: `${m.id}: ${m.title}`, ...(m.url ? { marks: [{ type: 'link', attrs: { href: m.url } }] } : {}) },
      { type: 'text', text: ` (${m.why.changeTypes.join(', ')}). Lesson: ${m.lessons[0]}` }
    ] }] })) },
    para('Open Apps > Never Again on this issue for all lessons, or add them as guard checks.')
  ] };
  await app.requestJira(route`/rest/api/3/issue/${key}/comment`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ body })
  });
  await app.requestJira(route`/rest/api/3/issue/${key}`, {
    method: 'PUT', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ update: { labels: [{ add: LABEL }] } })
  });
}
