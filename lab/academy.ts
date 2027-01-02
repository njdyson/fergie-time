/** npm run lab:academy -- [clubs]: what the academy turns up, how far lads come on there, how good the coach's hunch is, and how long a trial takes. */
import { ALL_POS } from '../src/engine/roles.ts';
import { askAcademy, coachOnLad, landTrial, potAt, trialFor } from '../src/world/academy.ts';
import { clubOf, levelOf } from '../src/world/brains.ts';
import { runDrill } from '../src/world/drills.ts';
import { rate } from '../src/world/player.ts';
import { createWorld, takeCharge } from '../src/world/world.ts';

const N = Number(process.argv[2] ?? 16), avg = (xs: number[]): number => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length), pc = (x: number): string => (100 * x).toFixed(1);
const words = new Map<string, number[]>(), part: number[] = [], year: number[] = [], after: number[] = [], all: Array<{ now: number; over: number }> = [];
for (let i = 0; i < N; i++) {
  const w = createWorld(`lads${i}`, 'Lab'); takeCharge(w, w.clubs[(i * 5) % 32]!.id);
  const L = levelOf(w, clubOf(w, w.me)), lads = (pos: (typeof ALL_POS)[number]) => potAt(w, pos)!.lads;
  for (const pos of ALL_POS) {
    askAcademy(w, pos);
    for (const l of lads(pos)) { const over = l.p.ceiling - L, say = coachOnLad(w, pos, l)[0]!; all.push({ now: rate(l.p), over }); words.set(say, [...(words.get(say) ?? []), over]); }
    const was = new Map(lads(pos).map((l) => [l.p.id, rate(l.p)])), gain = (to: number[]): void => { for (const l of lads(pos)) if (was.has(l.p.id)) to.push(rate(l.p) - was.get(l.p.id)!); };
    w.md = 20; askAcademy(w, pos); gain(part);
    w.md = 0; w.season = 2; askAcademy(w, pos); gain(year); after.push(lads(pos).length);
    w.season = 1;
  }
}
console.log(`${all.length} lads at ${N} clubs, rated ${pc(avg(all.map((x) => x.now)))} now and ending ${pc(avg(all.map((x) => x.over)))} beside the side they would join`);
for (const d of [0, 0.05, 0.1, 0.15]) console.log(`  could end ${pc(d)} or more above it: ${pc(avg(all.map((x) => (x.over >= d ? 1 : 0))))}%`);
console.log(`they came on ${pc(avg(part))} in 20 matchdays and ${pc(avg(year))} in a season; ${avg(after).toFixed(1)} there the season after`);
for (const [say, v] of [...words].sort((a, b) => avg(b[1]) - avg(a[1]))) console.log(`${pc(v.length / all.length).padStart(5)}%  ends ${pc(avg(v)).padStart(5)}, from ${pc(Math.min(...v))} to ${pc(Math.max(...v))}  "${say}"`);
const w = createWorld('time', 'Lab'); takeCharge(w, w.clubs[20]!.id);
for (const pos of ['GK', 'LB', 'ST'] as const) { askAcademy(w, pos); const t = performance.now(); landTrial(w, pos, trialFor(w, pos).map((x) => ({ ...x, tries: runDrill(x.ask) }))); console.log(`trial at ${pos}: ${(performance.now() - t).toFixed(0)} ms`); }
