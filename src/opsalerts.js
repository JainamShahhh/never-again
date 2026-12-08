// Pull recent Jira Service Management alerts (Opsgenie's successor) so the agent can turn
// recurring or high-priority alerts into postmortems or near misses with save-postmortem.
import { route } from '@forge/api';
import { client } from './actor.js';

export async function getRecentAlerts(payload) {
  const cloudId = payload?.context?.cloudId || payload?.cloudId;
  const query = payload?.query || 'priority: (P1 OR P2)';
  const r = await client().requestJira(route`/jsm/ops/api/${cloudId}/v1/alerts?size=20&sort=createdAt&order=desc&query=${query}`);
  const text = await r.text();
  console.log(`ops-alerts status=${r.status} body=${text.slice(0, 300)}`);
  if (!r.ok) return `Could not read alerts (HTTP ${r.status}). Alerts need Jira Service Management operations on this site.`;
  const items = (JSON.parse(text).values || []).map(a => ({
    message: a.message, priority: a.priority, status: a.status, count: a.count,
    tags: a.tags, createdAt: a.createdAt, services: (a.affectedServices || []).map(s => s.name || s)
  }));
  return JSON.stringify({ alerts: items,
    instructions: 'Group alerts by message or service. For a recurring or P1 alert that points to a risky change, offer to record it with save-postmortem (kind: near-miss if it was caught before customers were affected). Save only after the user confirms.' });
}
