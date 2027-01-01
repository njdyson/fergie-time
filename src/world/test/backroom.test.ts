import { beforeAll, describe, expect, it } from 'vitest';
import { backroomSummer, backroomWeek, cannotHire, declines, hire, letGo, onBooks, openBackroom, payOff, priceOf, putInCharge, wants } from '../backroom.ts';
import { clubOf, squadOf } from '../brains.ts';
import { askCoach, goes, goesNow, landSession, sessionFor, training } from '../coaching.ts';
import { wageBill } from '../market.ts';
import { PROOF, total } from '../records.ts';
import { busyScouts, follow, freeScout } from '../scouting.ts';
import { assistantOf, coachesOf, coachOf, fillStaff, LIMIT, scoutNo, scoutsOf, teaching, type Job, type Staff } from '../staff.ts';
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
    expect(fee).toBeGreaterThan(0); expect(hire(w, at.id).ok).toBe(true);
    expect(c.cash).toBe(cash - fee); expect(c.books.other).toBe(-fee); expect(wageBill(w, c)).toBe(bill + wage); expect(w.hands!.some((s) => s.id === at.id)).toBe(false);
    expect(hire(w, out(w, 'coach').id).ok).toBe(true); expect(onBooks(w, 'coach')).toHaveLength(3);
    const more = out(w, 'coach'); expect(cannotHire(w, more)).toContain('Let one go first'); expect(hire(w, more.id).ok).toBe(false); expect(onBooks(w, 'coach')).toHaveLength(3);
    // unless somebody makes way
    const gone = coachesOf(w)[1]!; expect(hire(w, more.id, gone.id).ok).toBe(true); expect(onBooks(w, 'coach')).toHaveLength(3); expect(w.staff!.some((s) => s.id === gone.id)).toBe(false);
    expect(w.staff!.map((s) => s.job)).toEqual(['assistant', 'coach', 'coach', 'coach', 'scout', 'scout', 'scout']);
    c.cash = 0; expect(hire(w, out(w, 'assistant').id, assistantOf(w).id).ok).toBe(false); expect(assistantOf(w).id).toBe(base.staff![0]!.id);
  });
  it('always leaves somebody beside me, and he makes way for a real one', () => {
    const w = copy(), was = assistantOf(w), cash = me(w).cash; expect(letGo(w, was.id).ok).toBe(true);
    expect(me(w).cash).toBe(cash - payOff(was)); expect(assistantOf(w).standIn).toBe(true); expect(onBooks(w, 'assistant')).toHaveLength(0);
    expect(declines(w, w.hands!.find((s) => s.id === was.id)!)).toContain('let him go');
    expect(hire(w, out(w, 'assistant').id).ok).toBe(true); expect(w.staff!.filter((s) => s.job === 'assistant')).toHaveLength(1); expect(assistantOf(w).standIn).toBeUndefined();
    letGo(w, coachOf(w).id); expect(coachOf(w).standIn).toBe(true); expect(hire(w, out(w, 'coach').id).ok).toBe(true); expect(coachesOf(w)).toHaveLength(1);
  });
  it('hands a scout\'s work to one who is free, and every other scout keeps his own', () => {
    const w = copy(), men = w.clubs.find((c) => c.id !== w.me)!.squad;
    follow(w, men[0]!); follow(w, men[1]!); const [a, b, c] = scoutsOf(w).map((s) => s.id);
    letGo(w, a!); const who = (p: string): string => scoutNo(w, w.scouts.find((j) => j.player === p)!.scout!).id;
    expect(who(men[0]!)).toBe(c); expect(who(men[1]!)).toBe(b); expect(freeScout(w)).toBe(-1); expect(follow(w, men[2]!)).toBe(false);
    letGo(w, b!); expect(w.scouts.map((j) => j.player)).toEqual([men[0]]); letGo(w, c!); expect(busyScouts(w)).toBe(0); expect(freeScout(w)).toBe(-1); expect(follow(w, men[0]!)).toBe(false);
    expect(hire(w, out(w, 'scout').id).ok).toBe(true); expect(follow(w, men[0]!)).toBe(true);
  });
  it('gives the players more with better coaches, more of them, and one who knows the subject', () => {
    const w = copy(), lead = coachOf(w); Object.assign(lead, { eye: 0.5, field: 'attack' });
    const alone = teaching(w, me(w), 'finishing'), def = teaching(w, me(w), 'tackling'); expect(alone).toBeGreaterThan(def);
    const two = out(w, 'coach'); hire(w, two.id); Object.assign(two, { eye: 0.5, field: 'defence' });
    expect(teaching(w, me(w), 'tackling')).toBeGreaterThan(def + 0.2); expect(teaching(w, me(w), 'finishing')).toBeGreaterThan(alone);
    two.eye = 0.9; expect(teaching(w, me(w), 'tackling')).toBeGreaterThan(1);
  });
  it('lets a second coach help with a look at a player, and the notes outlive a change of coach', () => {
    const w = copy(), two = out(w, 'coach'); hire(w, two.id); const lead = coachOf(w), p = squadOf(w, me(w)).find((x) => x.pos[0] === 'CM')!;
    expect(goesNow(w)).toBe(goes(lead.eye) + Math.round(goes(two.eye) / 2)); const n = goesNow(w);
    const look = (): number => { askCoach(w, p.id); const xs = sessionFor(w), x = xs.find((e) => e.id === p.id && e.ask.kind === 'pass')!; landSession(w, xs.map((e) => ({ ...e, tries: Array.from({ length: e.ask.times }, () => ({ ok: true, quality: 1 })) })) as never); expect(x.ask.from).toBe(x.rounds === 1 ? 0 : n); return x.ask.times; };
    expect(look()).toBe(n); putInCharge(w, two.id); expect(coachOf(w).id).toBe(two.id); expect(training(w)!.rounds).toBe(1);
    letGo(w, two.id); expect(coachOf(w).id).toBe(lead.id); expect(training(w)!.rounds).toBe(1);
    w.md++; expect(look()).toBe(goes(lead.eye));
  });
  it('moves on by itself, and leaves my people behind when I take another job', () => {
    const w = copy(), before = new Set(w.hands!.map((s) => s.id)); for (w.md = 0; w.md < 36; w.md++) backroomWeek(w); w.season++; w.md = 0; backroomSummer(w);
    expect(w.hands!.some((s) => !before.has(s.id))).toBe(true); expect(w.hands!.some((s) => before.has(s.id) && s.record!.at(-1)!.season === w.season - 1)).toBe(true); expect(w.hands!.length).toBe(base.hands!.length);
    const mine = w.staff!.map((s) => s.id), old = w.me; takeCharge(w, w.clubs.find((c) => c.id !== old)!.id);
    expect(w.hands!.filter((s) => s.club === old).map((s) => s.id)).toEqual(expect.arrayContaining(mine)); expect(w.staff!.some((s) => mine.includes(s.id))).toBe(false); expect(w.hands!.every((s) => s.club !== w.me)).toBe(true);
  });
  it('opens for a career saved before there was one', () => {
    const w = copy(); delete w.hands; for (const s of w.staff!) { delete s.wage; delete s.fame; delete s.record; delete s.field; }
    fillStaff(w); openBackroom(w); expect(w.staff!.map((s) => s.id)).toEqual(base.staff!.map((s) => s.id)); expect(w.staff!.every((s) => s.wage! > 0 && s.record)).toBe(true); expect(coachOf(w).field).toBeDefined(); expect(w.hands!.length).toBeGreaterThan(20);
  });
});
