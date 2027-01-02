import { beforeAll, describe, expect, it } from 'vitest';
import { clubOf, squadOf } from '../brains.ts';
import { hold } from '../ground.ts';
import { allTurns, landGround, trainNow, turnsFor } from '../growing.ts';
import { addSession, coachThinks, dropSession, handBack, keepRecipe, keepWeek, lacks, LONGEST, minutes, myWeek, recipeIn, refit, SESSION, setDay, STEER, tidy, toll, walk, type Day } from '../plan.ts';
import type { Player } from '../player.ts';
import { coachOf } from '../staff.ts';
import type { World } from '../types.ts';
import { closeMatchday, openMatchday } from '../week.ts';
import { createWorld, landFriendlies, takeCharge } from '../world.ts';

let base: World;
const copy = (): World => JSON.parse(JSON.stringify(base)) as World;
const mine = (w: World): Player[] => squadOf(w, clubOf(w, w.me));
/** a match has just been played, and the next one is this many days away */
const after = (days: number, legs = 0.5): World => { const w = copy(), xi = new Set(clubOf(w, w.me).xi); for (const p of mine(w)) p.energy = xi.has(p.id) ? legs : 0.95; w.ground = { season: w.season, md: w.md, days }; refit(w); return w; };
const eleven = (w: World): number => { const c = clubOf(w, w.me); return c.xi.reduce((s, id) => s + w.players[id]!.energy, 0) / 11; };
const all = (drill: Day['drill'], load: Day['load'], n = 6): Day[] => Array.from({ length: n }, () => ({ drill, load }));

beforeAll(() => { base = createWorld('plan', 'Tester'); landFriendlies(base, []); takeCharge(base, base.clubs[20]!.id); });

describe('the week between matches', () => {
  it('is planned by the coach, the same way every time, with a day for each one between', () => {
    const w = after(7), t = myWeek(w)!;
    expect(t.week).toHaveLength(6); expect(myWeek(w)).toEqual(t); expect(t.week.some((d) => d.drill !== 'rest')).toBe(true); expect(myWeek(after(3))!.week).toHaveLength(2);
  });
  it('can be changed after the match, and rest then gives fresher legs than hard work', () => {
    const easy = after(4), hard = after(4);
    easy.ground!.mine = all('rest', 'light', 3); refit(easy); hard.ground!.mine = all('fitness', 'hard', 3); hard.steer = { ...STEER, sit: 0 }; refit(hard);
    expect(eleven(easy)).toBeGreaterThan(eleven(hard) + 0.15);
    // and what was promised is close to what they get
    const told = eleven(hard), t = allTurns(hard, 'us'); hard.ground!.others = {}; landGround(hard, t.map((x) => hold(x)), t, 'us');
    expect(Math.abs(eleven(hard) - told)).toBeLessThan(0.08); expect(hard.ground).toBeNull(); expect(mine(hard).every((p) => p.now === undefined)).toBe(true);
  });
  it('lets me take a day, keeps the rest with the coach, and gives it back', () => {
    const w = after(7), was = myWeek(w)!;
    setDay(w, 2, { drill: 'finishing', load: 'hard', split: { def: 'defending', gk: 'rest' } });
    const t = myWeek(w)!; expect(t.week[2]).toMatchObject({ drill: 'finishing', load: 'hard' });
    const turns = turnsFor(w, clubOf(w, w.me), w.ground!).filter((x) => x.day === 2), pos = (id: string): string | undefined => w.players[id]?.pos[0];
    expect(turns.some((x) => x.work === 'finish' && pos(x.men[0]!.id) === 'ST')).toBe(true); expect(turns.some((x) => x.work === 'finish' && ['LB', 'RB', 'CB'].includes(pos(x.men[0]!.id)!))).toBe(false); expect(turns.some((x) => x.work === 'duel')).toBe(true);
    keepWeek(w); w.ground = { season: w.season, md: w.md + 1, days: 7 }; expect(myWeek(w)!.week).toEqual(t.week);
    w.ground = { season: w.season, md: w.md, days: 7 }; handBack(w); expect(myWeek(w)!.week).toEqual(was.week);
  });
  it('lets me change the drills in a session, for a day, for a part of the squad, and for good', () => {
    const w = after(7), day = (i: number): Set<string> => new Set(turnsFor(w, clubOf(w, w.me), w.ground!).filter((x) => x.day === i).map((x) => x.work));
    setDay(w, 2, { drill: 'finishing', load: 'normal', drills: { jump: 5, pass: 6 } }); expect(day(2)).toEqual(new Set(['jump', 'pass']));
    setDay(w, 2, { drill: 'finishing', load: 'normal', drills: { pass: 6 }, split: { gk: 'gym' }, parts: { gk: { throw: 3 } } });
    const t = turnsFor(w, clubOf(w, w.me), w.ground!).filter((x) => x.day === 2 && x.work === 'throw').flatMap((x) => x.men); expect(t.length).toBeGreaterThan(0); expect(t.every((q) => q.pos[0] === 'GK')).toBe(true);
    // for good: wherever that session turns up, for everyone or for some, until I go back to his
    handBack(w); keepRecipe(w, 'finishing', { finish: 7 }); setDay(w, 1, { drill: 'finishing', load: 'normal' }); setDay(w, 3, { drill: 'gym', load: 'normal', split: { att: 'finishing' } });
    const k = myWeek(w)!.week; expect(recipeIn(k[1]!)).toEqual({ finish: 7 }); expect(recipeIn(k[3]!, 'att')).toEqual({ finish: 7 }); expect(recipeIn(k[3]!, 'def')).toEqual(SESSION.gym);
    keepRecipe(w, 'finishing', null); handBack(w); setDay(w, 1, { drill: 'finishing', load: 'normal' }); expect(recipeIn(myWeek(w)!.week[1]!)).toEqual(SESSION.finishing);
  });
  it('has only so much time in a session, and more work costs more energy', () => {
    for (const r of Object.values(SESSION)) expect(minutes(r)).toBeLessThanOrEqual(LONGEST), expect(tidy(r)).toEqual(r);
    expect(minutes(tidy({ race: 50, game: 50, pass: 50 }))).toBeLessThanOrEqual(LONGEST); expect(tidy({ finish: 3, pass: 0 })).toEqual({ finish: 3 });
    const p = mine(base).find((x) => x.pos[0] === 'CM')!, cost = (n: number): number => toll(p, { drill: 'fitness', load: 'normal', drills: { race: n } }); expect(cost(6)).toBeGreaterThan(1.8 * cost(3));
  });
  it('listens to what I ask for', () => {
    const w = after(7, 0.8); w.steer = { aim: 'setPieces', push: 'normal', sit: null };
    expect(myWeek(w)!.week.filter((d) => d.drill === 'setPieces').length).toBeGreaterThan(1);
    const load = (push: 'easy' | 'hard'): number => { w.steer = { ...STEER, push, sit: 0 }; const t = myWeek(w)!; return mine(w).reduce((s, p) => s + walk(p, t.week, t.sit).spent, 0); };
    expect(load('hard')).toBeGreaterThan(load('easy'));
    w.steer = { ...STEER, sit: 0.8 }; const t = myWeek(w)!; for (const p of mine(w)) { const x = walk(p, t.week, t.sit); x.in.forEach((on, i) => { if (on) expect(x.morning[i]).toBeGreaterThanOrEqual(0.8); }); }
  });
  it('sends a squad that is short of stamina on 5 km runs, and a weak one to the gym, at any club', () => {
    for (const [skill, drill] of [['stamina', 'running'], ['strength', 'gym']] as const) {
      const w = copy(), c = w.clubs.find((x) => x.id !== w.me)!; c.coaching = 0.95; for (const p of squadOf(w, c)) { p.skills[skill] = Math.max(0.05, p.skills[skill] - 0.25); p.energy = 1; }
      expect(coachThinks(w, c, { season: w.season, md: w.md, days: 7 }).first).toBe(drill);
    }
  });
  it('is planned better by a better coach', () => {
    // how often he starts with what the squad is really shortest of
    const right = (eye: number): number => { let n = 0; for (let md = 0; md < 120; md++) { const w = base; coachOf(w).eye = eye; const c = clubOf(w, w.me), short = lacks(w, c), worst = Object.keys(short).sort((a, b) => short[b]! - short[a]!)[0]; if (coachThinks(w, c, { season: 1, md, days: 7 }).needs[0] === worst) n++; } return n; };
    const was = coachOf(base).eye, good = right(0.95), poor = right(0.15); coachOf(base).eye = was;
    expect(good).toBeGreaterThan(poor);
  }, 30_000);
  it('lets the other clubs train first and mine when I am ready, and copes if nobody waited', () => {
    const w = copy(); openMatchday(w); closeMatchday(w, []);
    const theirs = allTurns(w, 'them'); expect(theirs.some((t) => t.club === w.me)).toBe(false);
    landGround(w, [], [], 'them'); expect(w.ground!.others).toBeTruthy(); expect(allTurns(w).every((t) => t.club === w.me)).toBe(true);
    trainNow(w); expect(w.ground).toBeNull(); expect(w.session!.week).toHaveLength(6);
  }, 30_000);
  it('keeps sessions of my own, and days follow them until I change the day', () => {
    const w = copy(); openMatchday(w); closeMatchday(w, []);
    const id = addSession(w, 'Sharp', 'finishing', { finish: 6, pass: 3 })!, again = addSession(w, 'Sharp', 'finishing', { finish: 2 })!; expect(w.sessions!.map((s) => s.name)).toEqual(['Sharp', 'Sharp 2']); expect(again).not.toBe(id);
    setDay(w, 2, { drill: 'finishing', load: 'normal', as: { all: id }, split: { def: 'finishing' } }); w.ground!.mine![2]!.as!.def = again;
    const day = () => myWeek(w)!.week[2]!; expect(recipeIn(day())).toEqual({ finish: 6, pass: 3 }); expect(recipeIn(day(), 'def')).toEqual({ finish: 2 });
    setDay(w, 2, { ...day(), load: 'hard' }); w.sessions![0]!.drills = { finish: 4 }; expect(day().load).toBe('hard'); expect(recipeIn(day())).toEqual({ finish: 4 });
    setDay(w, 2, { ...day(), drills: { finish: 9 } }); w.sessions![0]!.drills = { finish: 1 }; expect(recipeIn(day())).toEqual({ finish: 9 });
    setDay(w, 3, { drill: 'finishing', load: 'normal', as: { all: id } }); dropSession(w, id); expect(recipeIn(myWeek(w)!.week[3]!)).toEqual({ finish: 1 }); expect(w.sessions).toHaveLength(1);
    for (let n = 0; n < 40; n++) addSession(w, 'More', 'gym', { gym: 1 }); expect(addSession(w, 'More', 'gym', { gym: 1 })).toBeNull();
  }, 30_000);
});
