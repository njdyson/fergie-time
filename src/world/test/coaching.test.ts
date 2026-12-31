import { beforeAll, describe, expect, it } from 'vitest';
import { clubOf, squadOf } from '../brains.ts';
import { askCoach, cannotLook, figuresFor, goes, landSession, reportOn, ROUNDS, sessionFor, standing, SURE, training } from '../coaching.ts';
import { runDrill } from '../drills.ts';
import { coachOf } from '../staff.ts';
import type { World } from '../types.ts';
import { createWorld, takeCharge } from '../world.ts';

let start: string;
const fresh = (): World => JSON.parse(start) as World;
const play = (w: World): void => landSession(w, sessionFor(w).map((x) => ({ ...x, tries: runDrill(x.ask) })));
beforeAll(() => { const w = createWorld('coaching', 'Tester'); takeCharge(w, w.clubs[20]!.id); start = JSON.stringify(w); }, 60_000);

describe('the coach', () => {
  it('judges a man by what he does, changes nothing about him, and agrees with the stopwatch', () => {
    const w = fresh(), out = squadOf(w, clubOf(w, w.me)).filter((p) => p.pos[0] !== 'GK' && !p.injury), byPace = [...out].sort((a, b) => b.skills.pace + b.skills.accel - a.skills.pace - a.skills.accel);
    const fast = byPace[0]!, slow = byPace[byPace.length - 1]!, before = JSON.stringify(w.players), rng = JSON.stringify(w.rng);
    expect(reportOn(w, fast)).toBeNull();
    expect(askCoach(w, fast.id)).toBe(true); expect(askCoach(w, slow.id)).toBe(true);
    expect(askCoach(w, fast.id)).toBe(false);
    play(w);
    expect(JSON.stringify(w.players)).toBe(before); expect(JSON.stringify(w.rng)).toBe(rng);
    const f = reportOn(w, fast)!, s = reportOn(w, slow)!, quick = (r: typeof f) => r.marks.find((m) => m.k === 'quick')!;
    expect(quick(f).place).toBeLessThanOrEqual(3); expect(quick(s).z).toBeLessThan(-0.8);
    expect(f.say.length).toBeGreaterThan(1); expect(f.say.join(' ')).not.toMatch(/undefined|\d/);
    const fig = figuresFor(w, fast); expect(fig.map((x) => x.k)).toEqual(f.marks.map((m) => m.k));
    for (const x of fig) { expect(x.best.score.v).toBeGreaterThanOrEqual(x.him.v); expect(x.avg.v).toBeLessThanOrEqual(x.best.score.v); }
    expect(w.inbox[0]!.from).toBe(coachOf(w).id);
  }, 60_000);

  it('holds one session between matches, and grows surer', () => {
    const w = fresh(), p = squadOf(w, clubOf(w, w.me)).find((q) => q.pos[0] === 'CB' && !q.injury)!;
    const tackle = () => reportOn(w, p)!.marks.find((m) => m.k === 'tackle')!;
    askCoach(w, p.id); play(w);
    const one = tackle();
    expect(one.score.n).toBe(goes(coachOf(w).eye));
    expect(one.sure).toBeLessThan(SURE); expect(standing(one)).toBe('too early to say'); expect(reportOn(w, p)!.say.join(' ')).toMatch(/not seen enough of his defending yet/);
    expect(cannotLook(w, p)).toMatch(/after the next match/);
    w.md++; expect(askCoach(w, p.id)).toBe(true); play(w);
    expect(tackle().score.n).toBe(2 * one.score.n); expect(tackle().sure).toBeGreaterThan(one.sure);
    expect(training(w)!.rounds).toBe(2);
    // a second man on the same day needs no new session
    const q = squadOf(w, clubOf(w, w.me)).find((x) => x.id !== p.id && !x.injury)!;
    askCoach(w, q.id); expect(sessionFor(w)).toHaveLength(0); play(w); expect(reportOn(w, q)).not.toBeNull();
  }, 60_000);

  it('adds a second session to the first as if it had been one', () => {
    const w = fresh(), man = squadOf(w, clubOf(w, w.me)).find((q) => q.pos[0] === 'ST')!, only = (x: World): void => landSession(x, sessionFor(x).filter((e) => e.id === man.id).map((e) => ({ ...e, tries: runDrill(e.ask) })));
    askCoach(w, man.id); only(w); w.md++; askCoach(w, man.id); only(w);
    const n = 2 * goes(coachOf(w).eye), all = runDrill({ kind: 'beat', man, times: n });
    expect(training(w)!.men[man.id]!.t.beat).toMatchObject({ n, ok: all.filter((x) => x.ok).length });
  }, 60_000);

  it('keeps a man waiting if he was asked for after another match, while a session was still going on', () => {
    const w = fresh(), [a, b] = squadOf(w, clubOf(w, w.me)).filter((q) => q.pos[0] === 'GK' && !q.injury);
    askCoach(w, a!.id);
    const going = sessionFor(w).filter((x) => w.players[x.id]!.pos[0] === 'GK').map((x) => ({ ...x, tries: runDrill(x.ask) }));
    w.md++; askCoach(w, b!.id); landSession(w, going);
    expect(training(w)!.due).toContain(b!.id); expect(training(w)!.men[b!.id]!.rounds).toBe(1);
    play(w); expect(training(w)!.due).toEqual([]); expect(reportOn(w, w.players[b!.id]!)).not.toBeNull();
  }, 60_000);

  it('forgets when it is out of date, and copes with keepers, injuries and strangers', () => {
    const w = fresh(), sq = squadOf(w, clubOf(w, w.me)), gk = sq.find((q) => q.pos[0] === 'GK' && !q.injury)!, hurt = sq.find((q) => q.pos[0] === 'CM')!, them = w.players[w.clubs[3]!.squad[0]!]!;
    hurt.injury = 3; expect(askCoach(w, hurt.id)).toBe(false); expect(askCoach(w, them.id)).toBe(false);
    askCoach(w, gk.id); play(w);
    expect(reportOn(w, gk)!.marks.map((m) => m.k)).toEqual(['save', 'pass']); expect(training(w)!.men[hurt.id]).toBeUndefined();
    w.md += 20; expect(reportOn(w, gk)).toBeNull(); expect(cannotLook(w, gk)).toBeNull();
    expect(ROUNDS).toBeGreaterThan(1);
  }, 60_000);
});
