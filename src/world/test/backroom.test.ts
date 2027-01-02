import { beforeAll, describe, expect, it } from 'vitest';
import { backroomSummer, backroomWeek, cannotHire, declines, giveAcademy, hire, letGo, onBooks, openBackroom, payOff, priceOf, putInCharge, putOn, wants } from '../backroom.ts';
import { clubOf, squadOf } from '../brains.ts';
import { askCoach, goes, goesNow, landSession, sessionFor, training } from '../coaching.ts';
import { wageBill } from '../market.ts';
import { PROOF, total } from '../records.ts';
import { busyScouts, follow, freeScout } from '../scouting.ts';
import { assistantOf, coachesOf, coachOf, fillStaff, LIMIT, scoutNo, scoutsOf, teaching, watcher, youthCoachOf, type Job, type Staff } from '../staff.ts';
import type { World } from '../types.ts';
import { createWorld, takeCharge } from '../world.ts';

let base: World;
const copy = (): World => structuredClone(base);
beforeAll(() => { base = createWorld('backroom', 'Tester'); takeCharge(base, base.clubs[10]!.id); });
const me = (w: World) => clubOf(w, w.me);
const out = (w: World, job: Job, k = 0): Staff => w.hands!.filter((s) => s.job === job && !declines(w, s))[k]!;
const JOBS: Job[] = ['assistant', 'coach', 'scout'];

describe('the staff market', () => {
  it('has named people with a past, and costs the career none of its dice', () => {
    const a = createWorld('dice', 'T'), b = createWorld('dice', 'T'), id = a.clubs[3]!.id; takeCharge(a, id); takeCharge(b, id);
    expect(b.hands).toEqual(a.hands); const was = [...a.rng]; backroomWeek(a); delete a.hands; openBackroom(a); expect(a.rng).toEqual(was);
    const all = [...b.hands!, ...b.staff!];
    expect(new Set(all.map((s) => s.face)).size).toBe(all.length); expect(new Set(all.map((s) => s.name)).size).toBe(all.length); expect(new Set(all.map((s) => s.id)).size).toBe(all.length);
    for (const s of all) { expect(s.record!.length).toBeGreaterThan(0); expect(s.record!.every((x) => x.season < b.season && x.ok <= x.n)).toBe(true); expect(s.wage).toBeGreaterThan(0); }
    for (const c of b.clubs) for (const j of JOBS) expect(b.hands!.filter((s) => s.club === c.id && s.job === j).length).toBeLessThanOrEqual(LIMIT[j]);
  });
  it('rewards reading the record: a long one tells you more than what people think', () => {
    let rec = 0, name = 0, n = 0;
    for (let k = 0; k < 6; k++) {
      const w = createWorld(`read${k}`, 'T'); takeCharge(w, w.clubs[k]!.id);
      for (const s of w.hands!.filter((x) => x.job === 'coach' && x.record!.length >= 4)) { const t = total(s), p = PROOF.coach; rec += Math.abs((t.ok / t.n - p.from) / p.by - s.eye); name += Math.abs(s.fame! - s.eye); n++; }
    }
    expect(n).toBeGreaterThan(20); expect(rec / n).toBeLessThan(0.75 * name / n);
  });
  it('takes a man on for his wages and what his club want, and no more than there is room for', () => {
    const w = copy(), c = me(w), at = out(w, 'coach', w.hands!.filter((s) => s.job === 'coach' && !declines(w, s)).findIndex((s) => !!s.club)), fee = priceOf(at), wage = wants(at), cash = c.cash, bill = wageBill(w, c);
    expect(fee).toBeGreaterThan(0); expect(cannotHire(w, at)).toContain('Let one go first'); expect(hire(w, at.id).ok).toBe(false); expect(onBooks(w, 'coach')).toHaveLength(2);
    // once the youth coach has gone there is room, and the job is his
    const gone = youthCoachOf(w), pay = payOff(gone); letGo(w, gone.id); expect(youthCoachOf(w)).toBe(coachOf(w)); expect(onBooks(w, 'coach')).toHaveLength(1);
    expect(hire(w, at.id).ok).toBe(true); expect(youthCoachOf(w).id).toBe(at.id); expect(w.hands!.find((s) => s.id === gone.id)!.duty).toBeUndefined();
    expect(c.cash).toBe(cash - fee - pay); expect(c.books.other).toBe(-fee - pay); expect(wageBill(w, c)).toBe(bill + wage - gone.wage!); expect(w.hands!.some((s) => s.id === at.id)).toBe(false);
    // and the next one can take his place at once
    const more = out(w, 'coach'); expect(hire(w, more.id, at.id).ok).toBe(true); expect(onBooks(w, 'coach')).toHaveLength(2); expect(youthCoachOf(w).id).toBe(more.id);
    expect(w.staff!.map((s) => s.duty)).toEqual([undefined, 'first', 'youth', 'talent', 'rivals']);
    c.cash = 0; expect(hire(w, out(w, 'assistant').id, assistantOf(w).id).ok).toBe(false); expect(assistantOf(w).id).toBe(base.staff![0]!.id);
  });
  it('always leaves somebody beside me, and he makes way for a real one', () => {
    const w = copy(), was = assistantOf(w), cash = me(w).cash; expect(letGo(w, was.id).ok).toBe(true);
    expect(me(w).cash).toBe(cash - payOff(was)); expect(assistantOf(w).standIn).toBe(true); expect(onBooks(w, 'assistant')).toHaveLength(0);
    expect(declines(w, w.hands!.find((s) => s.id === was.id)!)).toContain('let him go');
    expect(hire(w, out(w, 'assistant').id).ok).toBe(true); expect(w.staff!.filter((s) => s.job === 'assistant')).toHaveLength(1); expect(assistantOf(w).standIn).toBeUndefined();
    const y = youthCoachOf(w); letGo(w, coachOf(w).id); expect(coachOf(w).standIn).toBe(true); expect(youthCoachOf(w)).toBe(y); expect(hire(w, out(w, 'coach').id).ok).toBe(true); expect(coachesOf(w)).toHaveLength(1); expect(coachOf(w).standIn).toBeUndefined(); expect(youthCoachOf(w)).toBe(y);
    // with both jobs open, one who knows young players takes the academy and the stand-in stays
    letGo(w, coachOf(w).id); letGo(w, y.id); const x = out(w, 'coach'); x.field = 'youth'; hire(w, x.id); expect(youthCoachOf(w)).toBe(x); expect(coachOf(w).standIn).toBe(true);
    putInCharge(w, x.id); expect(coachOf(w)).toBe(x); expect(onBooks(w, 'coach')).toEqual([x]); expect(w.staff!.some((s) => s.standIn)).toBe(false);
  });
  it('hands a scout\'s work to one who is free, and every other scout keeps his own', () => {
    const w = copy(), men = w.clubs.find((c) => c.id !== w.me)!.squad, [a, b] = scoutsOf(w).map((s) => s.id), who = (p: string): string => scoutNo(w, w.scouts.find((j) => j.player === p)!.scout!).id;
    // the one on the next opponent does not count as free until he is moved
    follow(w, men[0]!); expect(follow(w, men[1]!)).toBe(false); putOn(w, b!, 'talent'); expect(watcher(w)).toBeNull(); expect(freeScout(w)).toBe(1);
    putOn(w, a!, 'rivals'); expect(who(men[0]!)).toBe(b); expect(watcher(w)!.id).toBe(a); putOn(w, a!, 'talent'); expect(follow(w, men[1]!)).toBe(true);
    letGo(w, a!); expect(w.scouts.map((j) => j.player)).toEqual([men[0]]); expect(who(men[0]!)).toBe(b); letGo(w, b!); expect(busyScouts(w)).toBe(0); expect(freeScout(w)).toBe(-1); expect(follow(w, men[0]!)).toBe(false);
    expect(hire(w, out(w, 'scout').id).ok).toBe(true); expect(follow(w, men[0]!)).toBe(true);
  });
  it('gives the players more with better coaches, more of them, and one who knows the subject', () => {
    const w = copy(), lead = coachOf(w); Object.assign(lead, { eye: 0.5, field: 'attack' });
    const alone = teaching(w, me(w), 'finishing'), def = teaching(w, me(w), 'tackling'); expect(alone).toBeGreaterThan(def);
    lead.eye = 0.9; expect(teaching(w, me(w), 'finishing')).toBeGreaterThan(alone + 0.3); lead.eye = 0.5;
    // the youth coach has the lads to himself, and the young ones in the squad get whoever is better for them
    const y = youthCoachOf(w); Object.assign(y, { eye: 0.5, field: 'youth' });
    expect(teaching(w, me(w), 'tackling', 'lad')).toBeCloseTo(0.6); expect(teaching(w, me(w), 'tackling', 'young')).toBeCloseTo(0.6); expect(teaching(w, me(w), 'finishing', 'young')).toBe(alone); expect(teaching(w, me(w), 'tackling')).toBe(def);
    y.eye = 0.9; expect(teaching(w, me(w), 'tackling')).toBe(def); expect(teaching(w, me(w), 'finishing', 'lad')).toBeCloseTo(1);
  });
  it('keeps the coach\'s notes when the two coaches swap, and when he leaves', () => {
    const w = copy(), lead = coachOf(w), y = youthCoachOf(w), p = squadOf(w, me(w)).find((x) => x.pos[0] === 'CM')!;
    expect(goesNow(w)).toBe(goes(lead.eye)); askCoach(w, p.id); const xs = sessionFor(w); landSession(w, xs.map((e) => ({ ...e, tries: Array.from({ length: e.ask.times }, () => ({ ok: true, quality: 1 })) })) as never); expect(training(w)!.rounds).toBe(1);
    putInCharge(w, y.id); expect(coachOf(w)).toBe(y); expect(youthCoachOf(w)).toBe(lead); expect(training(w)!.rounds).toBe(1); expect(w.staff!.map((s) => s.duty)).toEqual([undefined, 'first', 'youth', 'talent', 'rivals']);
    giveAcademy(w, y.id); expect(coachOf(w)).toBe(y);
  });
  it('moves on by itself, and leaves my people behind when I take another job', () => {
    const w = copy(), before = new Set(w.hands!.map((s) => s.id)); for (w.md = 0; w.md < 36; w.md++) backroomWeek(w); w.season++; w.md = 0; backroomSummer(w);
    expect(w.hands!.some((s) => !before.has(s.id))).toBe(true); expect(w.hands!.some((s) => before.has(s.id) && s.record!.at(-1)!.season === w.season - 1)).toBe(true); expect(w.hands!.length).toBe(base.hands!.length);
    const mine = w.staff!.map((s) => s.id), old = w.me; takeCharge(w, w.clubs.find((c) => c.id !== old)!.id);
    expect(w.hands!.filter((s) => s.club === old).map((s) => s.id)).toEqual(expect.arrayContaining(mine)); expect(w.staff!.some((s) => mine.includes(s.id))).toBe(false); expect(w.hands!.every((s) => s.club !== w.me)).toBe(true);
  });
  it('shares the jobs out in a career from before there were any, without anybody leaving or losing his work', () => {
    const w = copy(), man = w.clubs.find((c) => c.id !== w.me)!.squad[0]!, [a, , c, d, e] = w.staff!, third = { ...structuredClone(d!), id: 'third', last: 'Third', name: 'Third' };
    // as it used to be: one coach and three scouts, the last of them on a player
    w.staff = [a!, c!, d!, e!, third]; for (const s of w.staff) delete s.duty; delete c!.field; w.scouts = [{ player: man, weeks: 2, scout: 2 }]; const was = w.inbox.length, dice = [...w.rng];
    openBackroom(w); expect(w.rng).toEqual(dice); expect(w.staff).toHaveLength(6); expect(coachOf(w)).toBe(c); expect(youthCoachOf(w).id).not.toBe(c!.id); expect(w.staff.every((s) => s.wage! > 0)).toBe(true); expect(new Set(w.staff.map((s) => s.face)).size).toBeGreaterThan(4);
    expect(watcher(w)).toBe(e); expect(w.scouts).toHaveLength(1); expect(scoutsOf(w)[2]!.duty).toBe('talent'); expect(w.inbox).toHaveLength(was + 1); expect(w.inbox[0]!.body).toMatch(/two coaches and two scouts/); expect(w.inbox[0]!.body).not.toMatch(/undefined|  /);
    const once = JSON.stringify(w.staff); openBackroom(w); expect(JSON.stringify(w.staff)).toBe(once); expect(w.inbox).toHaveLength(was + 1);
    // three are more than there is room for, even if one makes way
    expect(hire(w, out(w, 'scout').id, 'third').ok).toBe(false); expect(hire(w, out(w, 'scout').id).say).toMatch(/Two is the most/);
    // and with two coaches already, one of them gets the academy
    const v = copy(); for (const s of v.staff!) delete s.duty; openBackroom(v); expect(v.staff).toHaveLength(5); expect(youthCoachOf(v)).not.toBe(coachOf(v));
  });
  it('opens for a career saved before there was one', () => {
    const w = copy(); delete w.hands; for (const s of w.staff!) { delete s.wage; delete s.fame; delete s.record; delete s.field; }
    fillStaff(w); openBackroom(w); expect(w.staff!.map((s) => s.id)).toEqual(base.staff!.map((s) => s.id)); expect(w.staff!.every((s) => s.wage! > 0 && s.record)).toBe(true); expect(coachOf(w).field).toBeDefined(); expect(w.hands!.length).toBeGreaterThan(20);
  });
});
