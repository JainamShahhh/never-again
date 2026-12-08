import ResolverModule from '@forge/resolver';
// @forge/resolver is CommonJS; under "type": "module" its default export arrives wrapped.
const Resolver = ResolverModule.default || ResolverModule;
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
