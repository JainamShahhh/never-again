import api, { route } from '@forge/api';
import { client } from './actor.js';

export const SPACE_KEY = 'NEVERAGAIN';
export const LABEL = 'never-again-postmortem';

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const unesc = (s) => String(s).replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&').trim();

// `req` defaults to the signed-in user; only the background alert trigger passes the app actor.
async function conf(path, init, req = client()) {
  const res = await req.requestConfluence(path, init);
  const text = await res.text();
  return { ok: res.ok, status: res.status, json: text ? JSON.parse(text) : null };
}

/** Postmortem -> Confluence storage format, with a small fact table we can parse back. */
export const RUNBOOKS = {
  'Runbook: Safe schema migrations': ['schema-migration', 'rollout-deploy'],
  'Runbook: Retries, timeouts and backoff': ['retry-timeout'],
  'Runbook: Secret, key and certificate rotation': ['secrets-rotation', 'auth-token', 'dns-cert'],
  'Runbook: Cache changes on critical data': ['cache']
};
export const runbookFor = (pm) => Object.keys(RUNBOOKS).find(t => pm.tags.some(tag => RUNBOOKS[t].includes(tag)));

export function toStorage(pm) {
  const row = (k, v) => `<tr><th>${k}</th><td>${esc(v)}</td></tr>`;
  return [
    '<p><em>Synthetic demo postmortem for a fictional company, created by Never Again.</em></p>',
    `<table><tbody>${row('Incident ID', pm.id)}${row('Date', pm.date)}${row('Services', pm.services.join(', '))}${row('Change type', pm.tags.join(', '))}${pm.kind === 'near-miss' ? row('Kind', 'Near miss (caught before production)') : ''}${pm.source ? row('Recorded by', pm.source) : ''}</tbody></table>`,
    `<h2>What changed</h2><p>${esc(pm.trigger)}</p>`,
    `<h2>Root cause</h2><p>${esc(pm.rootCause)}</p>`,
    `<h2>Lessons</h2><ul>${pm.lessons.map(l => `<li>${esc(l)}</li>`).join('')}</ul>`,
    runbookFor(pm) ? `<h2>Runbook</h2><p><ac:link><ri:page ri:content-title="${esc(runbookFor(pm))}" /></ac:link></p>` : ''
  ].join('');
}

/** Confluence page -> postmortem object (inverse of toStorage). */
export function fromStorage(page, baseUrl) {
  const html = page.body?.storage?.value || '';
  const cell = (k) => { const m = html.match(new RegExp(`<th>${k}</th><td>(.*?)</td>`)); return m ? unesc(m[1]) : ''; };
  const section = (h) => { const m = html.match(new RegExp(`<h2>${h}</h2>(.*?)(?=<h2>|$)`, 's')); return m ? m[1] : ''; };
  const list = (s) => [...s.matchAll(/<li>(.*?)<\/li>/gs)].map(m => unesc(m[1]));
  return {
    id: cell('Incident ID') || `PAGE#${page.id}`,
    pageId: page.id,
    kind: /near miss/i.test(cell('Kind')) ? 'near-miss' : 'incident',
    title: page.title.replace(/^PM#\d+:\s*/, ''),
    date: cell('Date'),
    services: cell('Services').split(',').map(s => s.trim().toLowerCase()).filter(Boolean),
    tags: cell('Change type').split(',').map(s => s.trim()).filter(Boolean),
    trigger: unesc(section('What changed')),
    rootCause: unesc(section('Root cause')),
    lessons: list(section('Lessons')),
    url: baseUrl && page._links?.webui ? `${baseUrl}${page._links.webui}` : undefined
  };
}

async function spaceId(req) {
  const r = await conf(route`/wiki/api/v2/spaces?keys=${SPACE_KEY}`, undefined, req);
  if (!r.ok) throw new Error(`Space lookup failed (HTTP ${r.status})`);
  return r.json.results?.[0]?.id || null;
}

export async function listPostmortemPages(req) {
  const id = await spaceId(req);
  if (!id) return [];
  const r = await conf(route`/wiki/api/v2/spaces/${id}/pages?body-format=storage&limit=250`, undefined, req);
  if (!r.ok) throw new Error(`Listing pages failed (HTTP ${r.status})`);
  const base = r.json._links?.base;
  return (r.json.results || [])
    .filter(p => /^PM#\d+:/.test(p.title))
    .map(p => fromStorage({ ...p, body: { storage: { value: p.body?.storage?.value } } }, base));
}

export async function ensureSpace() {
  const existing = await spaceId();
  if (existing) return { created: false, id: existing };
  const made = await conf(route`/wiki/rest/api/space`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ key: SPACE_KEY, name: 'Never Again: Postmortems (demo)', description: { plain: { value: 'Synthetic postmortems created by the Never Again demo setup.', representation: 'plain' } } })
  });
  if (!made.ok) throw new Error(`Could not create space ${SPACE_KEY} (HTTP ${made.status}): ${JSON.stringify(made.json).slice(0, 200)}`);
  return { created: true, id: await spaceId() };
}

/** Create a page, or update it in place if a page with that title already exists. */
export async function upsertPage(spaceId, title, storage) {
  const r = await conf(route`/wiki/api/v2/pages`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ spaceId, status: 'current', title, body: { representation: 'storage', value: storage } })
  });
  if (r.ok) return 'created';
  const found = await conf(route`/wiki/api/v2/spaces/${spaceId}/pages?title=${title}`);
  const page = found.json?.results?.[0];
  if (!page) throw new Error(`Could not create or find page "${title}" (HTTP ${r.status})`);
  const u = await conf(route`/wiki/api/v2/pages/${page.id}`, {
    method: 'PUT', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id: page.id, status: 'current', title, body: { representation: 'storage', value: storage }, version: { number: page.version.number + 1, message: 'Never Again demo setup' } })
  });
  if (!u.ok) throw new Error(`Could not update page "${title}" (HTTP ${u.status})`);
  return 'updated';
}

export async function createPostmortemPage(pm, id) {
  return upsertPage(id, `${pm.id}: ${pm.title}`, toStorage(pm));
}
