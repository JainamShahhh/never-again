// DEV ONLY: end-to-end self-test behind a web trigger. Remove before submission.
import { route } from '@forge/api';
import { client, useAppActor } from './actor.js';
import { checkChangeRisk, addGuardChecks, setupDemo } from './actions.js';

const out = (code, body) => ({ statusCode: code, headers: { 'Content-Type': ['application/json'] }, body: JSON.stringify(body, null, 2) });

export async function run(request, context) {
  useAppActor(true);
  const steps = [];
  try {
    const q = request?.queryParameters || {};
    const mode = q.mode?.[0] || 'full';
    const cloudId = String(context?.installContext || '').split('/').pop();
    if (mode === 'setup') { steps.push({ step: 'setup-demo', message: await setupDemo() }); return out(200, { ok: true, steps }); }

    // 1) Find a software project to put the test ticket in.
    const pr = await client().requestJira(route`/rest/api/3/project/search?typeKey=software&maxResults=5`);
    const projects = (await pr.json()).values || [];
    steps.push({ step: 'projects', status: pr.status, found: projects.map(p => p.key) });
    if (!projects.length) return out(200, { ok: false, steps });
    const projectKey = q.project?.[0] || projects[0].key;

    // 2) Create the test ticket (or reuse one passed in).
    let issueKey = q.issue?.[0];
    if (!issueKey) {
      const meta = await client().requestJira(route`/rest/api/3/issue/createmeta/${projectKey}/issuetypes`);
      const types = (await meta.json()).issueTypes || [];
      const type = types.find(t => /task/i.test(t.name) && !t.subtask) || types.find(t => !t.subtask);
      const cr = await client().requestJira(route`/rest/api/3/issue`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fields: {
          project: { key: projectKey }, issuetype: { id: type.id }, labels: ['ledger-service'],
          summary: mode === 'safe' ? 'Fix typo on checkout button label' : 'Add non-null currency_code column to ledger_entries',
          description: { type: 'doc', version: 1, content: [{ type: 'paragraph', content: [{ type: 'text', text: mode === 'safe' ? "Change 'Proceed to pay' to 'Continue to payment'." : 'Migration sets a default of USD for existing rows.' }] }] }
        } })
      });
      const created = await cr.json();
      steps.push({ step: 'create-issue', status: cr.status, key: created.key, errors: created.errors });
      issueKey = created.key;
    }

    // 3) Same call the panel makes.
    const risk = JSON.parse(await checkChangeRisk({ issueKey, cloudId }));
    steps.push({ step: 'check-change-risk', issueKey, types: risk.types, matches: risk.matches.map(m => ({ id: m.id, score: m.score, url: m.url, people: m.people, runbooks: m.runbooks })), quiet: risk.quiet });

    // 4) Same call the "Add guard checks" button makes.
    if (!risk.quiet && mode !== 'nocheck') {
      const msg = await addGuardChecks({ issueKey, incidentIds: risk.matches.map(m => m.id).join(',') });
      steps.push({ step: 'add-guard-checks', message: msg });
      const ir = await client().requestJira(route`/rest/api/3/issue/${issueKey}?fields=labels,comment`);
      const issue = await ir.json();
      steps.push({ step: 'verify', labels: issue.fields.labels, comments: issue.fields.comment?.total });
    }
    return out(200, { ok: true, steps });
  } catch (e) {
    return out(500, { ok: false, error: String(e), steps });
  } finally {
    useAppActor(false);
  }
}
