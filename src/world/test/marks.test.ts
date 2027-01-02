import { describe, expect, it } from 'vitest';
import type { SkillKey } from '../../engine/types.ts';
import { clubOf, squadOf } from '../brains.ts';
import { hold } from '../ground.ts';
import { allTurns, firstGoes, landGround } from '../growing.ts';
import { formAt, gamesOf, GAUGES, keepGoes, keepMarks, measure, placeOf, readings, type Test } from '../marks.ts';
import type { Player } from '../player.ts';
import type { Drill, World } from '../types.ts';
import { createWorld, landFriendlies, takeCharge } from '../world.ts';

const fresh = (): World => { const w = createWorld('marks', 'Tester'); landFriendlies(w, []); takeCharge(w, w.clubs[20]!.id); return w; };
const mine = (w: World): Player[] => squadOf(w, clubOf(w, w.me));
const sessions = (w: World, drill: Drill, n: number): void => { for (let k = 0; k < n; k++) { for (const p of mine(w)) { p.energy = 1; p.injury = 0; } w.ground = { season: w.season, md: k, days: 2, mine: [{ drill, load: 'normal' }], others: {} }; const t = allTurns(w, 'us'); landGround(w, t.map((x) => hold(x)), t, 'us'); } };

describe('the stopwatch and the bar', () => {
  it('finds the quick, the fit and the strong', () => {
    for (const [drill, k, fig, skill, up] of [['fitness', 'race', 1, 'pace', false], ['running', 'five', 0, 'stamina', false], ['gym', 'gym', 0, 'strength', true], ['gym', 'jump', 0, 'jumping', true], ['setPieces', 'throw', 0, 'strength', true]] as Array<[Drill, Test, number, SkillKey, boolean]>) {
      const w = fresh(), was = new Map(mine(w).map((p) => [p.id, p.skills[skill]])); sessions(w, drill, 3);
      const r = readings(mine(w), k).sort((a, b) => (up ? 1 : -1) * (b.usual[fig]! - a.usual[fig]!)), mean = (xs: typeof r): number => xs.reduce((s, x) => s + was.get(x.p.id)!, 0) / xs.length;
      expect(r.length).toBeGreaterThan(15); expect(mean(r.slice(0, 5)) - mean(r.slice(-5))).toBeGreaterThan(0.12);
    }
  });
  it('keeps what they do in practice games, added up week by week', () => {
    const w = fresh(); sessions(w, 'smallSided', 2);
    const all = mine(w).flatMap((p) => { const g = gamesOf(p, w.season); return g ? [g] : []; }); expect(all.length).toBeGreaterThan(15);
    expect(all.reduce((s, g) => s + g.goals, 0)).toBeGreaterThan(0); for (const g of all) { expect(g.mins).toBeGreaterThan(0); expect(g.passesOk).toBeLessThanOrEqual(g.passes); expect(g.goals).toBeLessThanOrEqual(g.shots); }
  });
  it('makes a young squad stronger in the gym', () => {
    const w = fresh(), lads = mine(w).filter((p) => p.age < 25), was = lads.reduce((s, p) => s + p.skills.strength, 0); sessions(w, 'gym', 6);
    const up = (lads.reduce((s, p) => s + p.skills.strength, 0) - was) / lads.length; expect(up).toBeGreaterThan(0.002); expect(up).toBeLessThan(0.02);
  });
  it('keeps the last twelve, and says how he has changed once there is enough to go on', () => {
    const p = mine(fresh())[0]!; for (let i = 0; i < 15; i++) keepMarks(p, 'gym', i, [80 + 5 * i]);
    const [r] = readings([p], 'gym'); expect(r!.n).toBe(12); expect(r!.last[0]).toBe(150); expect(r!.change![0]).toBe(45); keepMarks(p, 'duel', 1, [1]); expect(Object.keys(p.marks!)).toEqual(['gym']);
  });
  it('knows his best of the season from his last effort', () => {
    const p = mine(fresh())[0]!; keepMarks(p, 'race', 104, [1.7, 4]); for (let i = 0; i < 15; i++) keepMarks(p, 'race', 200 + i, [1.9, i === 1 ? 4.2 : 4.5]);
    const m = measure(p, GAUGES.thirty)!; expect([m.season, m.best, m.last, m.when]).toEqual([2, 4.2, 4.5, 214]); expect(m.all.length).toBe(15);
    expect(measure(p, GAUGES.top)!.best).toBeCloseTo(72 / 2.3); expect(measure(p, GAUGES.squat)).toBeNull();
  });
  it('counts his goes in the drills week by week', () => {
    const w = fresh(); sessions(w, 'finishing', 2); const shooters = mine(w).filter((p) => p.goes?.finish0), keepers = mine(w).filter((p) => p.pos[0] === 'GK');
    expect(shooters.length).toBeGreaterThan(8); expect(keepers.some((p) => p.goes?.finish1)).toBe(true); expect(keepers.every((p) => !p.goes?.finish0)).toBe(true);
    for (const p of shooters) { const f = formAt(p, 'finish0')!; expect(f.rows.length).toBe(2); expect(f.ok).toBeLessThanOrEqual(f.n); }
    expect(w.clubs.filter((c) => c.id !== w.me).flatMap((c) => squadOf(w, c)).every((p) => !p.goes)).toBe(true);
    // an older save starts from the session it still has
    const was = new Map(shooters.map((p) => [p.id, p.goes!.finish0!.at(-1)])); for (const p of mine(w)) delete p.goes; firstGoes(w); for (const p of shooters) expect(p.goes!.finish0).toEqual([was.get(p.id)]);
  });
  it('does not call two out of two his best week', () => {
    const p = mine(fresh())[0]!; for (const [md, n, ok] of [[1, 2, 2], [2, 10, 4], [3, 8, 5]] as const) keepGoes(p, 'finish', 0, 100 + md, n, ok);
    keepGoes(p, 'finish', 0, 103, 2, 0); const f = formAt(p, 'finish0')!; expect(f.best).toEqual([103, 10, 5]); expect([f.n, f.ok]).toEqual([22, 11]);
    expect(placeOf(3, [3, 1, 2, 5, 4], (x) => x)).toEqual({ at: 3, of: 5 }); expect(placeOf(3, [3, 1], (x) => x)).toBeNull();
  });
});
