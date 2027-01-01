/** npm run lab:learning -- [matchdays]: how much training towards a new position teaches, beside playing there. My club's own plan, nobody in a real match. */
import { clubOf, squadOf } from '../src/world/brains.ts';
import { hold } from '../src/world/ground.ts';
import { allTurns, landGround } from '../src/world/growing.ts';
import { atHome } from '../src/engine/roles.ts';
import type { Pos } from '../src/engine/types.ts';
import { playThere } from '../src/world/places.ts';
import type { Player } from '../src/world/player.ts';
import { createWorld, takeCharge } from '../src/world/world.ts';

const n = Number(process.argv[2] ?? 12), w = createWorld('learning', 'Lab'); takeCharge(w, w.clubs[20]!.id);
const sq = squadOf(w, clubOf(w, w.me)), jobs: Array<[Pos, Pos]> = [['LW', 'RW'], ['LM', 'RM'], ['ST', 'AM'], ['LB', 'CB'], ['CM', 'DM'], ['RB', 'LB']];
const men = jobs.flatMap(([a, b]) => { const p = sq.find((q) => q.pos[0] === a && !q.pos.includes(b) && !q.learning); if (!p) return []; p.age = 27; p.learning = b; return [{ p, b, from: atHome(p, b), twin: structuredClone(p) as Player }]; });
const plans: string[] = [];
for (let k = 0; k < n; k++) {
  for (const p of sq) { p.energy = 0.9; p.injury = 0; }
  w.md = k; w.ground = { season: 1, md: k, days: w.calendar[k + 1]!.day - w.calendar[k]!.day };
  const t = allTurns(w, 'us'), h = t.map((x) => hold(x)); w.ground.others = {}; landGround(w, h, t, 'us');
  plans.push((w.session?.week ?? []).map((d) => d.drill).join('+'));
}
for (const x of men) { let m = 0; while (atHome(x.twin, x.b) < atHome(x.p, x.b) - 1e-4 && m < 99) { playThere(x.twin, { [x.b]: 15 }); m += 15 / 90; } console.log(`${x.p.pos[0]} to ${x.b}: ${x.from} to ${atHome(x.p, x.b).toFixed(3)} in ${n} matchdays of training, as much as ${m.toFixed(1)} matches`); }
console.log(plans.join(' | '));
