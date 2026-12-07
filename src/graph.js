import { client } from './actor.js';

// Teamwork Graph enrichment for matched postmortems, using Atlassian's curated queries:
//  - confluencePageContributors: who wrote the postmortem (people to ask)
//  - confluencePageLinkedConfluencePages: pages the postmortem links to (runbooks)
export async function incidentContext(matches, cloudId) {
  const withPages = matches.filter(m => m.pageId).slice(0, 3);
  if (!withPages.length || !cloudId) { console.log(`TWG skip pages=${withPages.length} cloudId=${cloudId}`); return {}; }
  const vars = {};
  const fields = withPages.map((m, i) => {
    vars[`p${i}`] = `ari:cloud:confluence:${cloudId}:page/${m.pageId}`;
    return `
      p${i}_links: confluencePageLinkedConfluencePages(id: $p${i}, first: 5) { edges { node { ... on ConfluencePage { title webUrl } } } }
      p${i}_people: confluencePageContributors(id: $p${i}, first: 5) { edges { node { ... on AtlassianUser { name } } } }`;
  });
  const query = `query neverAgain_incidentContext(${withPages.map((_, i) => `$p${i}: ID!`).join(', ')}) {${fields.join('\n')}\n}`;
  try {
    const res = await client().requestTeamworkGraph(query, vars);
    const json = await res.json();
    if (json.errors?.length) console.warn(`TWG errors: ${JSON.stringify(json.errors).slice(0, 300)}`);
    const out = {};
    withPages.forEach((m, i) => {
      const nodes = (k) => (json.data?.[`p${i}_${k}`]?.edges || []).map(e => e.node).filter(Boolean);
      out[m.id] = {
        runbooks: nodes('links').filter(n => n.title).map(n => ({ title: n.title, url: n.webUrl })),
        people: [...new Set(nodes('people').map(n => n.name).filter(Boolean))]
      };
    });
    console.log(`TWG context ${JSON.stringify(out).slice(0, 300)}`);
    return out;
  } catch (e) {
    console.warn(`TWG enrichment skipped: ${e.message}`);
    return {};
  }
}
