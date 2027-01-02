import { beforeAll, describe, expect, it } from 'vitest';
import { clubOf, squadOf } from '../brains.ts';
import { askCoach, landSession, sessionFor } from '../coaching.ts';
import { runDrill } from '../drills.ts';
import { CY, GOAL_HALF, H, LX, LY, onPitch, W } from '../../engine/pitch.ts';
import { hold, WORKS, type Held, type Turn } from '../ground.ts';
import { allTurns, dose, landGround, turnAgain, turnsFor } from '../growing.ts';
import type { Day, Pending } from '../plan.ts';
import type { Player } from '../player.ts';
import { cameOff } from '../drills.ts';
import { giveBrief, landTests, landTrials, testsFor, trialsFor } from '../scouting.ts';
import { readBrief } from '../brief.ts';
import { runMatch } from '../run.ts';
import type { Drill, World } from '../types.ts';
import { closeMatchday, openMatchday } from '../week.ts';
import { createWorld, landFriendlies, takeCharge } from '../world.ts';
import { glimpse } from '../../match/live.ts';
import { reelOf } from '../../match/reel.ts';

let base: World;
const copy = (): World => JSON.parse(JSON.stringify(base)) as World;
const mine = (w: World): Player[] => squadOf(w, clubOf(w, w.me));
/** everything about a man that learning can touch */
const self = (w: World): string => JSON.stringify(Object.values(w.players).map((p) => [p.id, p.skills, p.mind, p.habits, p.bonds, p.foes, p.growth, p.did, p.energy, p.morale]));
/** a week of nothing but this */
const setTraining = (w: World, drill: Drill): Turn[] => { const g: Pending = { season: w.season, md: w.md, days: 7, mine: Array.from({ length: 6 }, (): Day => ({ drill, load: 'normal' })) }; w.ground = g; return turnsFor(w, clubOf(w, w.me), g); };

beforeAll(() => { base = createWorld('ground', 'Tester'); landFriendlies(base, []); takeCharge(base, base.clubs[20]!.id); });

describe('being judged teaches nobody anything', () => {
  it('not by the coach', () => {
    const w = copy(), was = self(w);
    expect(askCoach(w, mine(w)[5]!.id)).toBe(true);
    landSession(w, sessionFor(w).map((x) => ({ ...x, tries: runDrill(x.ask) })));
    expect(w.training!.rounds).toBe(1); expect(self(w)).toBe(was);
  });
  it('not by the assistant', () => {
    const w = copy(), d = openMatchday(w), was = self(w);
    glimpse(d.setups[0]!.setup, 'head-1', []);
    expect(self(w)).toBe(was);
  });
  it('not by a scout, in drills or pictured in our side', () => {
    const w = copy(), was = self(w), b = giveBrief(w, readBrief('a clinical striker'))!;
    const tests = testsFor(w, b).slice(0, 4);
    expect(tests.length).toBeGreaterThan(0);
    landTests(w, b.id, tests.map((t) => ({ k: t.k, id: t.id, v: cameOff(runDrill({ ...t, times: 20 })) })));
    const g = trialsFor(w, b)[0]!;
    landTrials(w, b.id, [{ men: g.men, report: runMatch(g.setup) }]);
    expect(self(w)).toBe(was);
  });
});

describe('the training ground', () => {
  it('goes the same way every time, changes nobody until it is over, and can be watched again as it was', () => {
    const w = copy(), turns = setTraining(w, 'balanced'), was = self(w), held = turns.map((t) => hold(t));
    expect(self(w)).toBe(was);
    expect(turns.slice(0, 5).map((t) => hold(t))).toEqual(held.slice(0, 5));
    landGround(w, held, turns);
    expect(self(w)).not.toBe(was); expect(w.ground).toBeNull();
    const s = (JSON.parse(JSON.stringify(w)) as World).session!, i = s.turns.findIndex((t) => t.work === 'duel');
    expect(hold(turnAgain(s, i))).toEqual(held[i]);
    const r = reelOf(turnAgain(s, i)); expect(r.said).toHaveLength(s.turns[i]!.times); expect(r.said.filter((x) => x.text.includes('gets past'))).toHaveLength(held[i]!.lessons[0]!.ok);
  });

  it('has a use for every drill, and nobody in two places at once', () => {
    const w = copy(), seen = new Set<string>();
    for (const drill of ['balanced', 'smallSided', 'setPieces', 'running', 'gym'] as Drill[]) for (const t of setTraining(w, drill)) { seen.add(t.work); expect(new Set(t.men.map((q) => q.id)).size).toBe(t.men.length); }
    expect(seen).toEqual(new Set(WORKS));
  });

  it('plays small games on a small pitch, with far more of the ball each, and leaves the big one as it was', () => {
    const w = copy(), touches = (t: Turn): number => { const h = hold(t); return h.lessons.reduce((s, l) => s + (l.reps.passing?.[0] ?? 0), 0) / h.lessons.length / t.times; };
    const small = setTraining(w, 'smallSided').filter((t) => t.work === 'small'), big = setTraining(w, 'matchPrep').filter((t) => t.work === 'game');
    // everyone fit is in one
    const fit = mine(w).filter((p) => !p.injury && p.focus !== 'rest'), day = small.filter((t) => t.day === small[0]!.day).flatMap((t) => t.men.map((q) => q.id));
    expect(fit.filter((p) => !day.includes(p.id))).toHaveLength(0);
    const mean = (ts: Turn[]): number => ts.reduce((s, t) => s + touches(t), 0) / ts.length;
    expect(mean(small)).toBeGreaterThan(1.6 * mean(big));
    expect([W, H, CY, LX, LY, GOAL_HALF]).toEqual([105, 68, 34, 1, 1, 3.66]);
    expect(() => onPitch(40, 28, 5, () => { throw new Error('rain'); })).toThrow('rain'); expect([W, H, GOAL_HALF]).toEqual([105, 68, 3.66]);
    // and is watched in the middle of the big one
    const r = reelOf(small[0]!).chunk; let out = 0;
    for (let k = 0; k < r.n; k++) for (let i = 0; i < 22; i++) { const x = r.pos[k * 47 + 3 + i * 2]! / 100, y = r.pos[k * 47 + 4 + i * 2]! / 100, on = r.meta[k * 24 + i] !== 255; expect(on).toBe(i % 11 < 7); if (on && (x < 22 || x > 83 || y < 13 || y > 55)) out++; }
    // a stride over the line is football, and so is running one out of play
    expect(out / (r.n * 14)).toBeLessThan(0.01);
  });

  it('practises passing, long shots, penalties and set pieces as they are', () => {
    const w = copy(), rate = (ts: Turn[]): number => { let n = 0, ok = 0; for (const t of ts) for (const l of hold(t).lessons) if (l.at === 0) { n += l.n; ok += l.ok; } return ok / n; };
    const sp = setTraining(w, 'setPieces'), of = (k: string): Turn[] => sp.filter((t) => t.work === k).slice(0, 40);
    expect(rate(of('pass'))).toBeGreaterThan(0.45); // nobody is offside in a passing drill
    const pens = rate(of('pen')); expect(pens).toBeGreaterThan(0.4); expect(pens).toBeLessThan(0.95);
    const s = of('setPiece')[0]!, r = reelOf(s), corners = hold(s);
    expect(r.said).toHaveLength(s.times); expect(corners.lessons.some((l) => (l.reps.crossing?.[0] ?? 0) > 0)).toBe(true); expect(corners.lessons.some((l) => (l.reps.heading?.[0] ?? 0) > 0)).toBe(true);
  });

  it('shows a whole drill, everyone in turn, with the same results as when it was held', () => {
    const w = copy(), all = setTraining(w, 'defending').filter((t) => t.day === 1);
    for (const work of ['duel', 'pass', 'race', 'cross'] as const) {
      const ts = all.filter((t) => t.work === work), r = reelOf(ts), held = ts.map((t) => hold(t)); expect(ts.length).toBeGreaterThan(1);
      expect(r.said).toHaveLength(ts.reduce((s, t) => s + t.times, 0)); expect(r.legs).toHaveLength(r.said.length); expect(r.said.at(-1)!.t).toBeLessThanOrEqual(r.chunk.n);
      // one each before anyone goes again
      expect(new Set(r.legs.slice(0, ts.length).map((l) => l.turn)).size).toBe(ts.length);
      held.forEach((h, k) => { const end = r.said.filter((x) => x.turn === k).at(-1)!.score!; for (const l of h.lessons) expect(end[l.at]).toEqual([l.n, l.ok]); });
      // nobody is in two places, and everyone named is on the pitch
      for (const l of r.legs) { expect(new Set(l.who.map((x) => x[1])).size).toBe(l.who.length); expect(new Set(l.who.map((x) => x[0])).size).toBe(l.who.length); for (const [d] of l.who) expect(r.chunk.meta[l.from * 24 + d]).not.toBe(255); }
    }
  });

  it('teaches what is practised', () => {
    const after = (drill: Drill): World => { const w = copy(); for (let k = 0; k < 4; k++) { const t = setTraining(w, drill); w.md++; landGround(w, t.map((x) => hold(x)), t); } return w; };
    const a = after('finishing'), b = after('fitness'), gain = (w: World, k: 'finishing' | 'pace'): number => mine(w).filter((p) => p.age < 26 && p.pos[0] !== 'GK').reduce((s, p) => s + p.skills[k] - base.players[p.id]!.skills[k], 0);
    expect(gain(a, 'finishing')).toBeGreaterThan(1.3 * gain(b, 'finishing')); expect(gain(b, 'pace')).toBeGreaterThan(1.3 * gain(a, 'pace'));
  });

  it('teaches most when it could go either way', () => {
    expect(dose('dribbling', [10, 5])).toBeGreaterThan(dose('dribbling', [10, 9])); expect(dose('dribbling', [10, 9])).toBeGreaterThan(dose('dribbling', [3, 3])); expect(dose('dribbling', undefined)).toBe(0);
  });

  it('puts partners together, spares the injured and those on a lighter load, and shows a man how a better one does it', () => {
    const w = copy(), st = mine(w).find((p) => ['ST', 'LW', 'RW'].includes(p.pos[0]!))!, cb = mine(w).find((p) => p.pos[0] === 'CB')!, [hurt, light] = mine(w).filter((p) => p !== st && p !== cb) as [Player, Player];
    st.partner = cb.id; hurt.injury = 3; light.focus = 'rest';
    const turns = setTraining(w, 'balanced'), out = new Set(turns.flatMap((t) => t.men.map((q) => q.id)));
    expect(turns.some((t) => t.work === 'duel' && t.men[0]!.id === st.id && t.men[1]!.id === cb.id)).toBe(true);
    expect(out.has(hurt.id)).toBe(false); expect(out.has(light.id)).toBe(false);
    const [x, y] = mine(w).filter((p) => p.pos[0] === 'ST' || p.pos[0] === 'AM') as [Player, Player];
    x.partner = y.id;
    const lesson = (p: Player, ok: number): Held => ({ club: w.me, work: 'finish', lessons: [{ id: p.id, at: 0, n: 10, ok, reps: { finishing: [10, ok] }, hab: p.habits.map(() => 0), bonds: {} }] });
    landGround(w, [lesson(x, 1), lesson(y, 8)], turns);
    expect(w.session!.copied).toContainEqual({ id: x.id, from: y.id, work: 'finish' });
  });

  it('is held before the next match even if nobody waited for it', () => {
    const w = copy(); w.clubs = w.clubs.slice(); const d = openMatchday(w);
    closeMatchday(w, []); expect(w.ground).toBeTruthy(); expect(allTurns(w).length).toBeGreaterThan(1000); expect(d.fixtures.length).toBe(16);
    landGround(w, []); expect(w.ground).toBeNull(); expect(() => openMatchday(w)).not.toThrow();
  });
});
