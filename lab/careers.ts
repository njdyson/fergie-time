/** The pasts of everybody in a played year, looked at all together and a few one by one. node --import tsx lab/careers.ts <file.year> [surname] */
import { readFileSync } from 'node:fs';
import { deserialize } from 'node:v8';
import { clubName } from '../src/world/elsewhere.ts';
import { groupIn } from '../src/world/past.ts';
import { endYear } from '../src/world/prologue.ts';
import { rate, type SeasonLine } from '../src/world/player.ts';
import type { World } from '../src/world/types.ts';

const w = deserialize(readFileSync(process.argv[2]!)) as World;
w.ground = null;
const t0 = performance.now(); endYear(w);
const all = Object.values(w.players), made = all.flatMap((p) => p.lines.filter((l) => l.season < 0).map((l) => ({ p, l }))), real = all.flatMap((p) => p.lines.filter((l) => l.season === 0 && p.lines.filter((x) => x.season === 0).length === 1).map((l) => ({ p, l })));
console.log(`${(performance.now() - t0).toFixed(0)}ms, ${made.length} made up seasons, ${(JSON.stringify(all.map((p) => p.lines)).length / 1e6).toFixed(2)}MB, seasons each at 30: ${(all.filter((p) => p.age === 30).reduce((a, p) => a + p.lines.length, 0) / all.filter((p) => p.age === 30).length).toFixed(1)}`);
const avg = (xs: number[]): number => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length), q = (xs: number[], k: number): number => [...xs].sort((a, b) => a - b)[Math.floor(k * (xs.length - 1))] ?? 0;
for (const g of ['ST', 'W', 'CM', 'CB', 'GK']) for (const [n, xs] of [['played', real], ['made  ', made]] as const) {
  const s = xs.filter((x) => groupIn(x.p) === g && x.l.apps > 0), f = (k: (l: SeasonLine) => number): number[] => s.map((x) => k(x.l));
  console.log(g.padEnd(2), n, `apps ${avg(f((l) => l.apps)).toFixed(1)} (${[0.1, 0.5, 0.9].map((k) => q(f((l) => l.apps), k)).join(' ')}) goals/app ${(avg(f((l) => l.goals)) / avg(f((l) => l.apps))).toFixed(3)} most ${q(f((l) => l.goals), 1)} 99% ${q(f((l) => l.goals), 0.99)} 90% ${q(f((l) => l.goals), 0.9)} assists/app ${(avg(f((l) => l.assists)) / avg(f((l) => l.apps))).toFixed(3)} rating ${avg(f((l) => l.rating)).toFixed(2)} (${[0.05, 0.95].map((k) => q(f((l) => l.rating), k).toFixed(1)).join('-')}) clean ${(avg(f((l) => l.cleanSheets)) / avg(f((l) => l.apps))).toFixed(2)} saves ${(avg(f((l) => l.saves)) / avg(f((l) => l.apps))).toFixed(1)}`);
}
const by = (ag: number[]): string => avg(made.filter((x) => ag.includes(x.p.age - 1 + x.l.season)).map((x) => x.l.apps)).toFixed(1);
console.log('apps by age', [17, 18, 19, 20, 22, 25, 28, 31, 33].map((a) => `${a}: ${by([a])}`).join(', '));
const where = made.reduce<Record<string, number>>((a, x) => { const k = x.l.club.startsWith('low') ? 'lower' : x.l.club.includes('-') ? 'abroad' : 'ours'; a[k] = (a[k] ?? 0) + 1; return a; }, {}); console.log('where', where);
const show = process.argv[3] ? all.filter((p) => p.last === process.argv[3]) : ['ST', 'W', 'GK', 'CB'].flatMap((g, i) => all.filter((p) => groupIn(p) === g && p.age === 31 - i && p.lines.some((l) => l.season === 0)).slice(0, 1 + (i ? 0 : 1)));
for (const p of show) { console.log(`\n${p.first} ${p.last}, ${p.pos[0]}, ${p.age}, ${p.nation}, level ${(100 * rate(p)).toFixed(0)} finishing ${(100 * p.skills.finishing).toFixed(0)}`); for (const l of [...p.lines].reverse()) console.log(`  ${l.season} ${clubName(w, l.club).padEnd(24)} apps ${l.apps} goals ${l.goals} assists ${l.assists} clean ${l.cleanSheets} rating ${l.rating}`); }
