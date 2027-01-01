import { describe, expect, it } from 'vitest';
import { createMatch, setTactic, step } from '../../engine/match.ts';
import { makeRng } from '../../engine/rng.ts';
import { atHome, makeTactic } from '../../engine/roles.ts';
import type { Pos } from '../../engine/types.ts';
import { labMatch, labTeam } from '../../../lab/setup.ts';
import { clubOf, squadOf } from '../brains.ts';
import { hold } from '../ground.ts';
import { allTurns, landGround } from '../growing.ts';
import { comfort, placeFor, playThere, toLearn } from '../places.ts';
import { makePlayer, type Player } from '../player.ts';
import { toll } from '../plan.ts';
import { makeReport } from '../report.ts';
import type { Drill, World } from '../types.ts';
import { createWorld, takeCharge } from '../world.ts';

const man = (pos: Pos, age = 27): Player => { const p = makePlayer(makeRng(`man${pos}`), { level: 0.6, pos, age }); p.pos = [pos]; return p; };
/** the match in which each thing happened */
const career = (p: Player, at: Pos, n: number): { second: number; main: number } => {
  const out = { second: 0, main: 0 };
  for (let k = 1; k <= n; k++) { const c = playThere(p, { [at]: 90 }); if (c?.gained.includes(at)) out.second = k; if (c?.main === at) out.main = k; }
  return out;
};

describe('where a man is at home', () => {
  it('comes from the matches he plays: a second position first, his main one much later', () => {
    const p = man('ST'), was = { ...p.skills }, c = career(p, 'CM', 160);
    expect(c.second).toBeGreaterThan(40); expect(c.main).toBeGreaterThan(c.second + 15); expect(p.pos[0]).toBe('CM');
    expect(atHome(p, 'ST')).toBeLessThan(0.86); expect(atHome(p, 'ST')).toBeGreaterThan(0.4);
    expect(p.skills).toEqual(was);
  });
  it('comes sooner for a job that is nearly his own, and sooner for the young', () => {
    expect(career(man('LW'), 'RW', 160).second).toBeLessThan(career(man('ST'), 'CM', 160).second);
    expect(career(man('LW', 19), 'RW', 160).second).toBeLessThan(career(man('LW', 33), 'RW', 160).second);
  });
  it('does not move for a man who stays where he is, or for the odd afternoon elsewhere', () => {
    const p = man('CB'); career(p, 'CB', 200); playThere(p, { DM: 30, CB: 60 });
    expect(p.pos).toEqual(['CB']); expect(atHome(p, 'CB')).toBeGreaterThan(0.99); expect(comfort(p, 'ST').word).toBe('Out of position');
  });
  it('reads an old save, where nobody kept count, from what he is known as', () => {
    const p = man('LW'); expect(p.feel).toBeUndefined(); expect(atHome(p, 'LW')).toBe(1); expect(atHome(p, 'RW')).toBe(0.85);
  });
  it('tells in a match at once when he is moved: he reads it less well, and runs and kicks as before', () => {
    const S = createMatch(labMatch('mv', labTeam('mvh', 0.6, '4-3-3', {}, false), labTeam('mva', 0.6, '4-3-3', {}, false)));
    while (S.tick < 6000) { step(S); S.events.length = 0; S.thoughts.length = 0; }
    const t = makeTactic('4-3-3'), i = t.slots.findIndex((s) => s.pos === 'ST'), p = S.P[i]!, was = { ...p.sk };
    t.slots[i] = { ...t.slots.find((s) => s.pos === 'CB')! }; setTactic(S, 0, t);
    expect(p.pos).toBe('CB'); expect(p.fit).toBeLessThan(0.7); expect(p.sk.positioning).toBeLessThan(was.positioning); expect(p.sk.pace).toBe(was.pace); expect(p.sk.passing).toBe(was.passing);
    while (S.tick < 12000) { step(S); S.events.length = 0; S.thoughts.length = 0; }
    const l = makeReport(S, [], [], null).lines.find((x) => x.id === p.id)!; expect(l.places).toEqual({ ST: 10, CB: 10 });
    setTactic(S, 0, makeTactic('4-3-3')); expect(p.fit).toBe(1); expect(p.sk).toEqual(was);
  });
});

describe('training for a new position', () => {
  const fresh = (): World => { const w = createWorld('learn', 'Tester'); takeCharge(w, w.clubs[20]!.id); return w; };
  const week = (w: World, drill: Drill): ReturnType<typeof allTurns> => { for (const p of squadOf(w, clubOf(w, w.me))) { p.energy = 1; p.injury = 0; } w.ground = { season: 1, md: 1, days: 2, mine: [{ drill, load: 'normal' }], others: {} }; const t = allTurns(w, 'us'); landGround(w, t.map((x) => hold(x)), t, 'us'); return t; };
  it('helps the man who was asked, less than a match would, and nobody else', () => {
    const w = fresh(), sq = squadOf(w, clubOf(w, w.me)), p = sq.find((q) => q.pos[0] === 'ST')!, other = sq.find((q) => q.pos[0] === 'CM')!, twin = structuredClone(p), from = atHome(p, 'CB');
    p.learning = 'CB'; const t = week(w, 'matchPrep'), g = t.find((x) => x.work === 'game' && x.men.some((q) => q.id === p.id))!;
    expect(makeTactic('4-4-2').slots[g.men.findIndex((q) => q.id === p.id) % 11]!.pos).toBe('CB');
    playThere(twin, { CB: 90 }); expect(atHome(p, 'CB')).toBeGreaterThan(from); expect(atHome(p, 'CB')).toBeLessThan(atHome(twin, 'CB')); expect(other.feel).toBeUndefined();
  });
  it('has him defend in the one on ones when he is learning to defend, and gives him nothing for a day off', () => {
    const w = fresh(), p = squadOf(w, clubOf(w, w.me)).find((q) => q.pos[0] === 'ST')!, from = atHome(p, 'CB'); p.learning = 'CB';
    week(w, 'rest'); expect(atHome(p, 'CB')).toBe(from);
    const duels = week(w, 'defending').filter((x) => x.work === 'duel' && x.men.some((q) => q.id === p.id)); expect(duels.length).toBeGreaterThan(0); expect(duels.some((x) => x.men[1]!.id === p.id)).toBe(true); expect(atHome(p, 'CB')).toBeGreaterThan(from);
  });
  it('sets his habits beside those of the men whose drills he shares, and expects him to tire as they do', () => {
    const w = fresh(), sq = squadOf(w, clubOf(w, w.me)), p = sq.find((q) => q.pos[0] === 'ST')!, day = { drill: 'defending', load: 'normal' } as const, before = toll(p, day), was = [...p.habits]; p.learning = 'CB';
    expect(toll(p, day)).toBeGreaterThan(before);
    w.ground = { season: 1, md: 1, days: 2, mine: [], others: {} };
    landGround(w, [{ club: w.me, work: 'duel', lessons: [p, ...sq.filter((q) => q.pos[0] === 'CB')].map((q) => ({ id: q.id, at: 1, reps: {}, hab: q.habits.map(() => 0.05), bonds: {}, n: 10, ok: 5 })).concat(sq.filter((q) => q.pos[0] === 'ST' && q !== p).map((q) => ({ id: q.id, at: 0, reps: {}, hab: q.habits.map(() => -0.05), bonds: {}, n: 10, ok: 5 }))) }], [], 'us');
    p.habits.forEach((h, i) => expect(h).toBeCloseTo(was[i]!, 2));
  });
  it('finds a place for every job in a practice match, and only offers what he does not know', () => {
    for (const x of ['CB', 'LB', 'RB', 'DM', 'CM', 'AM', 'LM', 'RM', 'LW', 'RW', 'ST'] as Pos[]) expect(placeFor(x, makeTactic('4-4-2').slots)).toBeTruthy();
    expect(placeFor('LW', makeTactic('4-4-2').slots)).toBe('LM'); expect(toLearn(man('ST'))).not.toContain('ST'); expect(toLearn(man('GK'))).toEqual([]);
  });
});
