// Close the loop: turn a resolved incident into a Never Again postmortem.
// Rovo reads the incident with get-incident-details, drafts the fields, and (after the user confirms)
// calls save-postmortem. The new page immediately guards future changes.
import { route } from '@forge/api';
import { client } from './actor.js';
import { CHANGE_TYPES, changeTypes } from './engine/match.js';
import { ensureSpace, upsertPage, toStorage, listPostmortemPages } from './confluence.js';

const adfToText = (n) => !n ? '' : typeof n === 'string' ? n : n.type === 'text' ? (n.text || '')
  : (n.content || []).map(adfToText).join(n.type === 'paragraph' ? '\n' : ' ');

// Labels Never Again itself adds; never treat them as service names.
const OWN_LABELS = new Set(['never-again-demo', 'never-again-guarded', 'never-again-alerted', 'incident']);

const list = (v) => String(v || '').split(/[;\n,]+/).map(s => s.trim()).filter(Boolean);

/** Rovo action: return an incident ticket's text so the agent can draft a postmortem. */
export async function getIncidentDetails(payload) {
  const key = payload?.issueKey || payload?.context?.jira?.issueKey;
  if (!key) return 'Which incident ticket? Give me the Jira issue key.';
  const res = await client().requestJira(route`/rest/api/3/issue/${key}?fields=summary,description,labels,components,created,resolutiondate,comment`);
  if (!res.ok) return `Could not read ${key} (HTTP ${res.status}).`;
  const { fields: f } = await res.json();
  return JSON.stringify({
    issueKey: key,
    summary: f.summary,
    description: adfToText(f.description),
    services: [...(f.components || []).map(c => c.name), ...(f.labels || [])].filter(l => !OWN_LABELS.has(String(l).toLowerCase())),
    date: (f.resolutiondate || f.created || '').slice(0, 10),
    comments: (f.comment?.comments || []).map(c => adfToText(c.body)).slice(-15),
    allowedChangeTypes: Object.keys(CHANGE_TYPES),
    instructions: 'Draft a postmortem: title, whatChanged (the change that triggered the incident), rootCause, 1-3 lessons phrased as concrete checks for future changes, services, and changeTypes chosen only from allowedChangeTypes. Show the draft to the user and call save-postmortem only after they confirm.'
  });
}

/** Rovo action: save a postmortem page in the Never Again format and link it from the incident. */
export async function savePostmortem(payload) {
  // Lessons are split on semicolons or new lines only, since a lesson can contain commas.
  const lessons = String(payload?.lessons || '').split(/[;\n]+/).map(s => s.trim()).filter(Boolean).slice(0, 5);
  const whatChanged = String(payload?.whatChanged || '').trim();
  if (!payload?.title || !whatChanged || !lessons.length) return 'A postmortem needs a title, what changed, and at least one lesson.';
  // Use the agent's change types when valid; otherwise detect them from what changed.
  let tags = list(payload?.changeTypes).filter(t => CHANGE_TYPES[t]);
  if (!tags.length) tags = changeTypes(`${payload.title}. ${whatChanged}`);
  if (!tags.length) return `Could not tell what kind of change caused this. Pick change types from: ${Object.keys(CHANGE_TYPES).join(', ')}.`;

  const space = await ensureSpace();
  const existing = await listPostmortemPages();
  const next = 1 + Math.max(100, ...existing.map(p => parseInt(String(p.id).replace(/\D/g, ''), 10)).filter(Number.isFinite));
  const pm = {
    id: `PM#${next}`, title: String(payload.title).trim(),
    date: payload?.date || new Date().toISOString().slice(0, 10),
    services: list(payload?.services).map(s => s.toLowerCase()).filter(s => !OWN_LABELS.has(s)), tags,
    trigger: whatChanged, rootCause: String(payload?.rootCause || '').trim() || 'Not recorded.', lessons,
    kind: /near/i.test(String(payload?.kind || '')) ? 'near-miss' : 'incident',
    source: String(payload?.source || '').trim()
  };
  await upsertPage(space.id, `${pm.id}: ${pm.title}`, toStorage(pm).replace('Synthetic demo postmortem for a fictional company, created by Never Again.', `Created by Never Again from ${pm.kind === 'near-miss' ? 'a near miss' : 'incident'} ${payload?.issueKey || ''}${pm.source ? ` (recorded by ${pm.source})` : ''}.`));

  if (payload?.issueKey) {
    await client().requestJira(route`/rest/api/3/issue/${payload.issueKey}/comment`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ body: { type: 'doc', version: 1, content: [{ type: 'paragraph', content: [
        { type: 'text', text: `Never Again saved this incident as ${pm.id}. Future changes of type ${tags.join(', ')} will be checked against its lessons.` }] }] } })
    });
  }
  console.log(`save-postmortem ${pm.id} tags=${tags} from=${payload?.issueKey || 'text'}`);
  return `Saved ${pm.id}${pm.kind === 'near-miss' ? ' (near miss)' : ''}: "${pm.title}" (change types: ${tags.join(', ')}; ${lessons.length} lesson(s)). From now on, changes like this will be checked against it.`;
}
