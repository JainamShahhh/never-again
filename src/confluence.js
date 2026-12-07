import api, { route } from '@forge/api';
import { client } from './actor.js';

export const SPACE_KEY = 'NEVERAGAIN';
export const LABEL = 'never-again-postmortem';

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const unesc = (s) => String(s).replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&').trim();

async function conf(path, init) {
  const res = await client().requestConfluence(path, init);
  const text = await res.text();
  return { ok: res.ok, status: res.status, json: text ? JSON.parse(text) : null };
}

/** Postmortem -> Confluence storage format, with a small fact table we can parse back. */
export function toStorage(pm) {
  const row = (k, v) => `<tr><th>${k}</th><td>${esc(v)}</td></tr>`;
  return [
    '<p><em>Synthetic demo postmortem for a fictional company, created by Never Again.</em></p>',
    `<table><tbody>${row('Incident ID', pm.id)}${row('Date', pm.date)}${row('Services', pm.services.join(', '))}${row('Change type', pm.tags.join(', '))}</tbody></table>`,
    `<h2>What changed</h2><p>${esc(pm.trigger)}</p>`,
    `<h2>Root cause</h2><p>${esc(pm.rootCause)}</p>`,
    `<h2>Lessons</h2><ul>${pm.lessons.map(l => `<li>${esc(l)}</li>`).join('')}</ul>`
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

async function spaceId() {
  const r = await conf(route`/wiki/api/v2/spaces?keys=${SPACE_KEY}`);
  if (!r.ok) throw new Error(`Space lookup failed (HTTP ${r.status})`);
  return r.json.results?.[0]?.id || null;
}

export async function listPostmortemPages() {
  const id = await spaceId();
  if (!id) return [];
  const r = await conf(route`/wiki/api/v2/spaces/${id}/pages?body-format=storage&limit=250`);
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

export async function createPostmortemPage(pm, id) {
  const r = await conf(route`/wiki/api/v2/pages`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      spaceId: id, status: 'current', title: `${pm.id}: ${pm.title}`,
      body: { representation: 'storage', value: toStorage(pm) }
    })
  });
  if (!r.ok && r.status !== 400) throw new Error(`Could not create page for ${pm.id} (HTTP ${r.status})`);
  return r.ok; // 400 usually means a page with that title already exists
}
