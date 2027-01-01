import { beforeAll, describe, expect, it } from 'vitest';
import { readBrief } from '../brief.ts';
import { clubOf, squadOf } from '../brains.ts';
import { rate } from '../player.ts';
import type { Report } from '../report.ts';
import { runMatch } from '../run.ts';
import { busyScouts, endBrief, field, figures, follow, freeScout, giveBrief, landTests, landTrials, learned, looks, SCOUTS, testsFor, trialsFor, TRIED, verdict } from '../scouting.ts';
import { fade, mark, matchesIn, newJob, noteDown, usual, type Row } from '../seen.ts';
import { cameOff, runDrill } from '../drills.ts';
import { scoutNo } from '../staff.ts';
import type { World } from '../types.ts';
import { createWorld, friendlies, landFriendlies, takeCharge } from '../world.ts';

describe('reading a brief', () => {
  it('hears the full back Nick asked for', () => {
    const r = readBrief('we need a full back that can get up and down the line quickly all game and not tire');
    expect(r).toMatchObject({ group: 'FB', pos: null, want: ['upDown', 'quick', 'lasts'], limits: {}, assumed: false, cannot: [], lost: [] });
  });
  it('hears limits', () => {
    expect(readBrief('Tall left footed centre half, 23 or under, up to £2.5m').limits).toEqual({ tall: 1.85, foot: -1, maxAge: 23, fee: 2500 });
    expect(readBrief('holding midfielder aged 24 to 29 on less than 20k a week').limits).toEqual({ minAge: 24, maxAge: 29, wage: 20 });
    expect(readBrief('box to box midfielder with a big engine').limits).toEqual({});
  });
  it('does not take a no for a yes', () => {
    expect(readBrief('winger who gets crosses in, he does not need to be quick').want).toEqual(['crosses']);
  });
  it('says what it cannot judge and what it did not follow', () => {
    const r = readBrief('a clinical striker with a cool haircut');
    expect(r.want).toEqual(['finishes']); expect(r.lost).toEqual(['cool haircut']);
    const v = readBrief('a playmaker with vision'); expect(v.cannot[0]).toMatch(/vision/);
    expect(readBrief('winger with good delivery').want).toEqual(['delivers']); expect(readBrief('winger who gets crosses in').want).toEqual(['crosses']);
    expect(readBrief('somebody fast').group).toBeNull();
  });
});

describe('scouts', () => {
  let start: string;
  const fresh = (): World => JSON.parse(start) as World;
  beforeAll(() => {
    const w = createWorld('scouting', 'Tester');
    // one round of friendlies played for real, and counted twice to save the time of a second
    const reps = friendlies(w).slice(0, 16).map((m) => runMatch(m));
    landFriendlies(w, reps); landFriendlies(w, reps);
    takeCharge(w, w.clubs[20]!.id);
    start = JSON.stringify(w);
  }, 90_000);
  const brief = (w: World) => giveBrief(w, readBrief('full back who gets up and down and does not tire'))!;

  it('takes notes on what everybody did', () => {
    const w = fresh(), fb = Object.values(w.players).filter((p) => p.pos[0] === 'LB' && matchesIn(p.seen) > 1);
    expect(fb.length).toBeGreaterThan(15);
    const u = usual(Object.values(w.players), 'FB'), z = fb.map((p) => mark('quick', 'FB', u, p.seen).z);
    // the stopwatch agrees with the legs
    const byPace = [...fb].sort((a, b) => b.skills.pace - a.skills.pace), top = byPace.slice(0, 5), slow = byPace.slice(-5), mean = (xs: typeof fb): number => xs.reduce((s, p) => s + z[fb.indexOf(p)]!, 0) / xs.length;
    expect(mean(top)).toBeGreaterThan(mean(slow) + 0.8);
    const was = matchesIn(fb[0]!.seen); fade(fb[0]!); expect(matchesIn(fb[0]!.seen)).toBeCloseTo(was * 0.45, 1);
  });

  it('is less sure of a man it has hardly seen, and copes with one it never has', () => {
    const w = fresh(), u = usual(Object.values(w.players), 'FB'), p = Object.values(w.players).find((x) => x.pos[0] === 'RB' && matchesIn(x.seen) > 1.8)!;
    const few = p.seen!.map((v) => v / 4) as Row;
    expect(mark('upDown', 'FB', u, few).sure).toBeLessThan(mark('upDown', 'FB', u, p.seen).sure);
    expect(mark('upDown', 'FB', u, undefined)).toEqual({ z: 0, sure: 0 });
  });

  it('keeps to the limits and to three scouts', () => {
    const w = fresh(), r = readBrief('full back, 23 or under, up to £3m');
    const men = field(w, r);
    for (const p of men) { expect(p.age).toBeLessThanOrEqual(23); expect(['LB', 'RB']).toContain(p.pos[0]); expect(clubOf(w, w.me).squad).not.toContain(p.id); }
    const b = brief(w); expect(b.scout).toBe(0);
    const [x, y, z] = Object.values(w.players).filter((p) => !clubOf(w, w.me).squad.includes(p.id));
    expect(follow(w, x!.id)).toBe(true); expect(follow(w, y!.id)).toBe(true); expect(follow(w, z!.id)).toBe(false);
    expect(busyScouts(w)).toBe(SCOUTS); expect(brief(w)).toBeNull();
    endBrief(w, b.id); expect(freeScout(w)).toBe(0);
  });

  it('tries each man in our side under the same conditions, leaves the world alone, and reports', () => {
    const w = fresh(), b = brief(w), rng = JSON.stringify(w.rng), t = trialsFor(w, b);
    expect(b.finds.length).toBe(TRIED); expect(t).toHaveLength((TRIED + 1) * looks(scoutNo(w, 0).eye));
    expect(JSON.stringify(trialsFor(w, b).map((x) => x.setup))).toBe(JSON.stringify(t.map((x) => x.setup)));
    const ours = new Set(squadOf(w, clubOf(w, w.me)).map((p) => p.id));
    for (const x of t) { expect(x.setup.home.xi.filter((p) => !ours.has(p.id)).length).toBeLessThanOrEqual(1); expect(new Set([...x.setup.home.xi, ...x.setup.away.xi].map((p) => p.id)).size).toBe(22); }
    const reps = t.slice(0, TRIED + 1).map((x): { men: string[]; report: Report } => ({ men: x.men, report: runMatch(x.setup) }));
    expect(landTrials(w, b.id, reps)).toBe(b);
    expect(JSON.stringify(w.rng)).toBe(rng);
    expect(b.due).toBe(false); expect(b.finds.length).toBeGreaterThan(0);
    for (const f of b.finds) expect(b.trials[f.player]).toBeDefined();
    for (const id of b.ours) expect(b.trials[id]).toBeDefined();
    expect(w.inbox[0]!.player).toBe(b.finds[0]!.player);
    expect(w.inbox[0]!.body).not.toMatch(/\d|NaN|undefined/);
    const f = figures(w, b, b.finds[0]!.player);
    expect(b.want).toContain(f.lines[0]!.k); expect(f.lines.every((l) => ![l.club, l.side, l.ours, l.usual].some((v) => v && /NaN|undefined|Infinity/.test(v)))).toBe(true);
    expect(f.lines[0]!.side).not.toBeNull(); expect(f.lines[0]!.ours).not.toBeNull(); expect(f.matches.side).toBeGreaterThan(1);
    expect(landTrials(w, 99999, reps)).toBeNull();
  }, 60_000);

  it('drills everyone the same way when matches cannot settle it', () => {
    const w = fresh(), b = giveBrief(w, readBrief('a clinical striker'))!, t = testsFor(w, b), field_ = field(w, b);
    expect(t.length).toBeGreaterThanOrEqual(field_.length);
    // one man, with only his finishing changed
    const man = structuredClone(t[0]!.man), as = (v: number): number => { man.skills.finishing = v; return cameOff(runDrill({ kind: 'shoot', man, times: 600 })); };
    expect(as(0.9)).toBeGreaterThan(as(0.4) + 0.06); expect(as(0.9)).toBe(as(0.9));
    const go = runDrill({ kind: 'beat', man, times: 5 });
    expect(runDrill({ kind: 'beat', man, times: 2, from: 3 })).toEqual(go.slice(3));
    expect(figures(w, b, t[0]!.id).drills).toEqual([]);
    landTests(w, b.id, t.map((x) => ({ k: x.k, id: x.id, v: x.man.skills.finishing })));
    expect(testsFor(w, b)).toEqual([]);
    const top = b.finds[0]!, f = figures(w, b, top.player);
    expect(f.drills[0]).toMatchObject({ k: 'finishes', side: `${(100 * w.players[top.player]!.skills.finishing).toFixed(1)}%` });
    // he talks in words, and leaves the numbers to the figures
    expect(verdict(w, b, top)).toMatch(/^For finishing, he is /); expect(verdict(w, b, top)).not.toMatch(/\d|NaN|undefined/);
  }, 30_000);

  it('learns more about a man who plays', () => { expect(learned(0.5, 7, 90)).toBeGreaterThan(2 * learned(0.5, 7, 0)); });
  it('starts his notes again when a man becomes known for another kind of job', () => {
    const w = structuredClone(createWorld('newjob', 'x')), l = runMatch(friendlies(w)[0]!).lines.find((x) => x.pos === 'LB')!, p = w.players[l.id]!;
    p.pos = ['LB']; delete p.seen; noteDown(p, l); noteDown(p, l); const two = matchesIn(p.seen);
    p.pos = ['RB', 'LB']; newJob(p, 'LB', l); expect(matchesIn(p.seen)).toBe(two);
    p.pos = ['LW', 'LB']; newJob(p, 'LB', { ...l, pos: 'LW' }); expect(matchesIn(p.seen)).toBeCloseTo(two / 2, 1);
    p.pos = ['LB', 'LW']; newJob(p, 'LW'); expect(p.seen).toBeUndefined();
  });
  it('opens a career saved before scouts took notes', () => {
    const w = fresh(); delete w.briefs; for (const p of Object.values(w.players)) delete p.seen;
    const b = brief(w); expect(b.finds).toEqual([]); expect(rate(Object.values(w.players)[0]!)).toBeGreaterThan(0);
    const l = runMatch(friendlies(w)[0]!).lines[0]!; noteDown(w.players[l.id]!, l); expect(matchesIn(w.players[l.id]!.seen)).toBeGreaterThan(0);
  });
});
