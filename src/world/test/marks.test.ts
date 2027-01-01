import { describe, expect, it } from 'vitest';
import type { SkillKey } from '../../engine/types.ts';
import { clubOf, squadOf } from '../brains.ts';
import { hold } from '../ground.ts';
import { allTurns, landGround } from '../growing.ts';
import { keepMarks, readings, type Test } from '../marks.ts';
import type { Player } from '../player.ts';
import type { Drill, World } from '../types.ts';
import { createWorld, landFriendlies, takeCharge } from '../world.ts';

const fresh = (): World => { const w = createWorld('marks', 'Tester'); landFriendlies(w, []); takeCharge(w, w.clubs[20]!.id); return w; };
const mine = (w: World): Player[] => squadOf(w, clubOf(w, w.me));
const sessions = (w: World, drill: Drill, n: number): void => { for (let k = 0; k < n; k++) { for (const p of mine(w)) { p.energy = 1; p.injury = 0; } w.ground = { season: w.season, md: k, days: 2, mine: [{ drill, load: 'normal' }], others: {} }; const t = allTurns(w, 'us'); landGround(w, t.map((x) => hold(x)), t, 'us'); } };

describe('the stopwatch and the bar', () => {
  it('finds the quick, the fit and the strong', () => {
    for (const [drill, k, fig, skill, up] of [['fitness', 'race', 1, 'pace', false], ['running', 'run', 0, 'stamina', true], ['gym', 'gym', 0, 'strength', true]] as Array<[Drill, Test, number, SkillKey, boolean]>) {
      const w = fresh(), was = new Map(mine(w).map((p) => [p.id, p.skills[skill]])); sessions(w, drill, 3);
      const r = readings(mine(w), k).sort((a, b) => (up ? 1 : -1) * (b.usual[fig]! - a.usual[fig]!)), mean = (xs: typeof r): number => xs.reduce((s, x) => s + was.get(x.p.id)!, 0) / xs.length;
      expect(r.length).toBeGreaterThan(15); expect(mean(r.slice(0, 5)) - mean(r.slice(-5))).toBeGreaterThan(0.12);
    }
  });
  it('makes a young squad stronger in the gym', () => {
    const w = fresh(), lads = mine(w).filter((p) => p.age < 25), was = lads.reduce((s, p) => s + p.skills.strength, 0); sessions(w, 'gym', 6);
    const up = (lads.reduce((s, p) => s + p.skills.strength, 0) - was) / lads.length; expect(up).toBeGreaterThan(0.002); expect(up).toBeLessThan(0.02);
  });
  it('keeps the last twelve, and says how he has changed once there is enough to go on', () => {
    const p = mine(fresh())[0]!; for (let i = 0; i < 15; i++) keepMarks(p, 'gym', i, [80 + 5 * i]);
    const [r] = readings([p], 'gym'); expect(r!.n).toBe(12); expect(r!.last[0]).toBe(150); expect(r!.change![0]).toBe(45); keepMarks(p, 'duel', 1, [1]); expect(Object.keys(p.marks!)).toEqual(['gym']);
  });
});
