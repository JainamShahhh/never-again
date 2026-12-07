import Resolver from '@forge/resolver';
import { checkChangeRisk, addGuardChecks } from './actions.js';

const resolver = new Resolver();

resolver.define('check', async ({ context }) => {
  const issueKey = context.extension?.issue?.key;
  return JSON.parse(await checkChangeRisk({ issueKey, cloudId: context.cloudId }));
});

resolver.define('guard', async ({ payload, context }) => {
  const issueKey = context.extension?.issue?.key;
  return { message: await addGuardChecks({ issueKey, incidentIds: (payload?.ids || []).join(',') }) };
});

export const handler = resolver.getDefinitions();
