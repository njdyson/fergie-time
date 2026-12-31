/**
 * npm run lab:season -- 1 lab season.json, then npm run lab:numbers -- season.json: ask
 * how big the figures make a save, how soon each figure settles, and whether
 * the men who top them really are better.
 */
import { gzipSync } from 'node:zlib';
import { readFileSync } from 'node:fs';
import { cell, FIGS, settled, swing, tallyOf, valueOf, wobble, type Tally } from '../src/world/numbers.ts';
import { rate } from '../src/world/player.ts';
import type { Group } from '../src/world/style.ts';
import type { World } from '../src/world/types.ts';

const w = JSON.parse(readFileSync(process.argv[2]!, 'utf8')) as World, s = w.numbers!.now;
const size = (x: unknown): string => { const t = JSON.stringify(x); return `${(t.length / 1e6).toFixed(2)}MB, ${(gzipSync(t).length / 1e6).toFixed(2)}MB packed`; };
console.log('whole save', size(w), '| figures', size(s), '| players', size(s.men), '| matches', size(s.games), '| my men', size(s.mine));
const corr = (x: number[], y: number[]): number => { const n = x.length, a = x.reduce((p, q) => p + q, 0) / n, b = y.reduce((p, q) => p + q, 0) / n; let u = 0, v = 0, z = 0; x.forEach((_, i) => { const p = x[i]! - a, q = y[i]! - b; u += p * q; v += p * p; z += q * q; }); return u / Math.sqrt(v * z || 1); };
for (const g of ['GK', 'CB', 'FB', 'CM', 'W', 'ST'] as Group[]) {
  const men = Object.values(w.players).map((p) => ({ p, t: tallyOf(s, p.id, g) })).filter((x): x is { p: typeof x.p; t: Tally } => !!x.t && cell(x.t.n, 'mins') >= 900);
  console.log(`\n${g}, ${men.length} men with 900 minutes. Figure: how much of the gaps is the men, and agreement with true level`);
  console.log(FIGS.filter((f) => (g === 'GK' ? f.fam === 'keep' : f.fam !== 'keep')).map((f) => { const pool = swing(f, men.map((m) => m.t)), vs = men.flatMap((m) => { const v = valueOf(f, m.t.n); return v === null ? [] : [{ v, se: wobble(f, m.t, pool), l: rate(m.p) }]; }); const k = settled(vs); return `${f.name} ${k === null ? '-' : k.toFixed(2)} (${corr(vs.map((x) => x.v), vs.map((x) => x.l)).toFixed(2)})`; }).join('; '));
}
