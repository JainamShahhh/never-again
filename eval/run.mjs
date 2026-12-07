// Offline eval for the matching engine.
// Threshold is chosen on the dev split only, then reported on the held-out test split.
import { readFileSync } from 'node:fs';
import { buildIndex, matchChange } from '../src/engine/match.js';

const pms = JSON.parse(readFileSync(new URL('../demo/postmortems.json', import.meta.url)));
const changes = JSON.parse(readFileSync(new URL('../demo/changes.json', import.meta.url)));
const index = buildIndex(pms);

function evaluate(split, threshold, verbose = false) {
  const rows = changes.filter(c => c.split === split);
  let risky = 0, caught = 0, top1 = 0, safe = 0, quiet = 0, returned = 0, correct = 0;
  for (const c of rows) {
    const r = matchChange(c, index, { threshold });
    const ids = r.matches.map(m => m.id);
    if (c.expected.length) {
      risky++;
      if (ids.some(id => c.expected.includes(id))) caught++;
      if (ids[0] && c.expected.includes(ids[0])) top1++;
    } else {
      safe++;
      if (r.quiet) quiet++;
    }
    returned += ids.length;
    correct += ids.filter(id => c.expected.includes(id)).length;
    if (verbose) console.log(`${c.id} ${c.expected.length ? 'risky' : 'safe '} -> [${ids.join(', ')}] types=${r.types.join('|')}${c.expected.length && !ids.some(id => c.expected.includes(id)) ? '  <-- MISS' : ''}${!c.expected.length && ids.length ? '  <-- FALSE ALARM' : ''}`);
  }
  return { split, threshold, risky, caughtAt3: caught / risky, top1: top1 / risky, safe, quietRate: quiet / safe, precision: returned ? correct / returned : 1 };
}

// 1) Tune threshold on dev: maximize (caught@3 + quietRate) / 2.
let best = null;
for (let t = 0.2; t <= 0.8001; t += 0.05) {
  const r = evaluate('dev', +t.toFixed(2));
  const bal = (r.caughtAt3 + r.quietRate) / 2;
  if (!best || bal > best.bal) best = { ...r, bal };
}
const fmt = (r) => `${r.split.padEnd(4)} thr=${r.threshold}  caught@3=${(100 * r.caughtAt3).toFixed(0)}% (${Math.round(r.caughtAt3 * r.risky)}/${r.risky})  top1=${(100 * r.top1).toFixed(0)}%  stayed-quiet=${(100 * r.quietRate).toFixed(0)}% (${Math.round(r.quietRate * r.safe)}/${r.safe})  precision=${(100 * r.precision).toFixed(0)}%`;
console.log(fmt(best));
// 2) Report held-out test with the dev-chosen threshold.
console.log(fmt(evaluate('test', best.threshold)));
if (process.argv.includes('--verbose')) { console.log('--- test detail'); evaluate('test', best.threshold, true); }

// 3) Blind set: written by someone who never saw the matching rules. Same dev-chosen threshold, no retuning.
const bi = process.argv.indexOf('--blind');
if (bi > -1) {
  const blind = JSON.parse(readFileSync(process.argv[bi + 1])).map((c, i) => ({ id: `BL-${String(i + 1).padStart(2, '0')}`, split: 'blind', ...c }));
  changes.push(...blind);
  console.log(fmt(evaluate('blind', best.threshold)));
  console.log('--- blind detail'); evaluate('blind', best.threshold, true);
}
