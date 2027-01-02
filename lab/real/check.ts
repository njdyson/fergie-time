/** How a played season compares with life. node --import tsx lab/real/check.ts <pack.json> <played> [a club to look at] */
import { readFileSync } from 'node:fs';
import { deserialize } from 'node:v8';
import { groupIn } from '../../src/world/past.ts';
import { table } from '../../src/world/season.ts';
import { seasonTotal } from '../../src/world/week.ts';
import { seenOf, SIGNS } from './fit.ts';
import type { Pack } from './pack.ts';
import type { Played } from './play.ts';

const [file, from, look] = process.argv.slice(2) as [string, string, string?], pack = JSON.parse(readFileSync(file, 'utf8')) as Pack, { w, who } = deserialize(readFileSync(from)) as Played;
const men = who.flatMap(([id, eid]) => { const p = w.players[id], m = pack.men.find((x) => x.eid === eid)!; return p && p.pos[0] !== 'GK' ? [{ p, m, l: seasonTotal(p, 0), seen: seenOf(m, pack) }] : []; });
const mean = (x: number[]): number => x.reduce((a, b) => a + b, 0) / x.length, sd = (x: number[]): number => Math.sqrt(mean(x.map((v) => (v - mean(x)) ** 2))), corr = (a: number[], b: number[]): number => mean(a.map((v, i) => (v - mean(a)) * (b[i]! - mean(b)))) / (sd(a) * sd(b));
console.log('each 90 minutes, for men with 1200 minutes in both: agreement | agreement within a position | in life, in here | how far men differ in life, in here');
for (const [c] of SIGNS) {
  const xs = men.filter((q) => q.l.mins >= 1200 && (q.seen[c]?.m ?? 0) >= 1200), life = xs.map((q) => (90 * q.seen[c]!.n) / q.seen[c]!.m), here = xs.map((q) => (90 * q.l[c]) / q.l.mins);
  let t = 0, n = 0;
  for (const g of new Set(xs.map((q) => groupIn(q.p)))) { const i = xs.flatMap((q, k) => (groupIn(q.p) === g ? [k] : [])); if (i.length < 12) continue; const r = corr(i.map((k) => life[k]!), i.map((k) => here[k]!)); if (Number.isFinite(r)) { t += r * i.length; n += i.length; } }
  console.log(c.padEnd(10), String(xs.length).padStart(4), corr(life, here).toFixed(2), '|', (t / n).toFixed(2), '|', mean(life).toFixed(2), mean(here).toFixed(2), '|', sd(life).toFixed(2), sd(here).toFixed(2));
}
for (const d of [0, 1] as const) { const t = table(w, d), rank = pack.clubs.filter((k) => k.div === d).map((k) => k.id); console.log(t.map((r, i) => `${i + 1} ${r.id} ${r.pts}`).join(', ')); console.log('  agreement with how strong they are', corr(t.map((_, i) => i), t.map((r) => rank.indexOf(r.id))).toFixed(2)); }
console.log('scorers', men.sort((a, b) => b.l.goals - a.l.goals).slice(0, 14).map((q) => `${q.p.last} ${q.l.goals} (${q.l.shots} shots, ${q.l.apps})`).join(', '));
console.log('assists', men.sort((a, b) => b.l.assists - a.l.assists).slice(0, 8).map((q) => `${q.p.last} ${q.l.assists}`).join(', '));
if (look) for (const q of men.filter((x) => x.m.club === look).sort((a, b) => b.l.mins - a.l.mins)) console.log(q.p.pos.join('/').padEnd(9), q.p.last.padEnd(18), `${q.l.mins}'`, SIGNS.map(([c]) => `${c} ${((90 * (q.seen[c]?.n ?? 0)) / (q.seen[c]?.m ?? 1)).toFixed(1)}>${((90 * q.l[c]) / Math.max(1, q.l.mins)).toFixed(1)}`).join('  '));
