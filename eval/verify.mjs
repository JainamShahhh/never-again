// Two-stage eval: engine candidates -> agent verification.
//   node eval/verify.mjs prompt <blind.json>            prints the verifier input (no labels)
//   node eval/verify.mjs score  <blind.json> <kept.json> scores engine-only vs engine+verifier
import { readFileSync } from 'node:fs';
import { buildIndex, matchChange } from '../src/engine/match.js';

const [mode, blindPath, keptPath] = process.argv.slice(2);
const pms = JSON.parse(readFileSync(new URL('../demo/postmortems.json', import.meta.url)));
const index = buildIndex(pms);
const blind = JSON.parse(readFileSync(blindPath));
const THRESHOLD = 0.2; // chosen on the dev split, never tuned on blind sets

const runs = blind.map((c, i) => ({ n: i + 1, c, r: matchChange(c, index, { threshold: THRESHOLD }) }));

if (mode === 'prompt') {
  console.log(JSON.stringify(runs.map(({ n, c, r }) => ({
    n, change: { title: c.title, description: c.description },
    candidates: r.matches.map(m => ({ id: m.id, incidentTrigger: m.incidentTrigger }))
  })), null, 1));
} else {
  const kept = Object.fromEntries(JSON.parse(readFileSync(keptPath)).map(k => [k.n, k.keep]));
  const score = (pick) => {
    let risky = 0, caught = 0, safe = 0, quiet = 0;
    for (const { n, c, r } of runs) {
      const ids = pick(n, r);
      if (c.expected.length) { risky++; if (ids.some(id => c.expected.includes(id))) caught++; }
      else { safe++; if (!ids.length) quiet++; }
    }
    return `caught ${caught}/${risky}, stayed quiet ${quiet}/${safe}`;
  };
  console.log('engine only:        ', score((n, r) => r.matches.map(m => m.id)));
  console.log('engine + verifier:  ', score((n, r) => r.matches.map(m => m.id).filter(id => (kept[n] || []).includes(id))));
}
