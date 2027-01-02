/** node --import tsx lab/marks.ts: how well do the timed sprints, the long run, the gym and the hardest shot find the fast, fit and strong men of a squad, and what do they teach? A few seconds. */
import { clubOf, squadOf } from '../src/world/brains.ts';
import { hold } from '../src/world/ground.ts';
import { allTurns, landGround } from '../src/world/growing.ts';
import { readings, type Test, workOf } from '../src/world/marks.ts';
import type { Drill } from '../src/world/types.ts';
import { createWorld, landFriendlies, takeCharge } from '../src/world/world.ts';
import type { SkillKey } from '../src/engine/types.ts';

const mean = (x: number[]): number => x.reduce((s, v) => s + v, 0) / x.length;
const corr = (a: number[], b: number[]): number => { const A = mean(a), B = mean(b); let x = 0, y = 0, z = 0; a.forEach((v, i) => { x += (v - A) * (b[i]! - B); y += (v - A) ** 2; z += (b[i]! - B) ** 2; }); return x / Math.sqrt(y * z || 1); };
const SQUADS = 5, AT = [1, 3, 6], KEYS: SkillKey[] = ['pace', 'accel', 'stamina', 'strength', 'jumping', 'longShots'];
for (const [drill, k, names] of [['fitness', 'race', ['10 m', '30 m']], ['running', 'five', ['5 km']], ['gym', 'gym', ['squat']], ['gym', 'jump', ['box jump']], ['setPieces', 'throw', ['long throw']], ['finishing', 'range', ['hardest shot']]] as Array<[Drill, Test, string[]]>) {
  const got = new Map<string, number[]>(), up = new Map<string, number[]>(), spent: number[] = [], range: number[][] = names.map(() => []);
  for (let c = 0; c < SQUADS; c++) {
    const w = createWorld(`marks${c}`, 'Lab'); landFriendlies(w, []); takeCharge(w, w.clubs[20]!.id);
    const sq = squadOf(w, clubOf(w, w.me)), was = new Map(sq.map((p) => [p, { ...p.skills }]));
    for (let n = 1; n <= 6; n++) {
      for (const p of sq) { p.energy = 1; p.injury = 0; }
      w.ground = { season: w.season, md: n, days: 2, mine: [{ drill, load: 'normal' }], others: {} };
      const t = allTurns(w, 'us'), h = t.map((x) => hold(x)); landGround(w, h, t, 'us');
      if (n === 1) for (const x of h) if (x.work === workOf(k)) for (const l of x.lessons) spent.push(l.spent ?? 0);
      if (AT.includes(n)) { const r = readings(sq, k); names.forEach((name, i) => { for (const s of KEYS) { const key = `${name}|${s}|${n}`; got.set(key, [...(got.get(key) ?? []), corr(r.map((x) => x.usual[i]!), r.map((x) => was.get(x.p)![s]))]); } if (n === 6) range[i]!.push(...r.map((x) => x.usual[i]!)); }); }
    }
    for (const s of KEYS) up.set(s, [...(up.get(s) ?? []), ...sq.filter((p) => p.age < 24).map((p) => 100 * (p.skills[s] - was.get(p)![s]))]);
  }
  names.forEach((name, i) => { const v = range[i]!.sort((a, b) => a - b); console.log(`${drill} ${name}`.padEnd(16), `lowest ${v[0]!.toFixed(2)} middle ${v[v.length >> 1]!.toFixed(2)} highest ${v.at(-1)!.toFixed(2)} | agreement after ${AT.join(' / ')} sessions:`, KEYS.map((s) => `${s} ${AT.map((n) => mean(got.get(`${name}|${s}|${n}`)!).toFixed(2)).join('/')}`).join(', ')); });
  console.log(`  energy ${(100 * mean(spent)).toFixed(1)} in 100 before weighting; six sessions teach men under 24:`, KEYS.map((s) => `${s} +${mean(up.get(s)!).toFixed(2)}`).join(', '));
}
