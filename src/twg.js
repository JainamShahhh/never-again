import api from '@forge/api';

// Connectivity check for the Teamwork Graph API (built-in echo query).
export async function graphEcho(payload) {
  const text = (payload?.message || 'never again').replace(/["\\]/g, '');
  const res = await api.asUser().requestTeamworkGraph(`query neverAgain_graphEcho { echo(myString: "${text}") }`);
  const json = await res.json();
  console.log(`TWG echo status=${res.status} body=${JSON.stringify(json)}`);
  return JSON.stringify(json);
}
