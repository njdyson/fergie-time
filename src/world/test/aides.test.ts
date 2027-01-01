import { describe, expect, it } from 'vitest';
import { bent, factOf, feelsOn, goesWith, HEART, knownOf, MEANT, marks, natureOf, onMind, saysOf, showsIt, signedOn, spirits, staffAfterMatch, suggests, takesIt, weekWas, type Event } from '../aides.ts';
import { backroomSummer, declines, hire, letGo, openBackroom, putInCharge } from '../backroom.ts';
import { clubOf, squadOf } from '../brains.ts';
import { assistantOf, coachOf, effort, scoutNo, scoutsOf, youthCoachOf, type Staff } from '../staff.ts';
import { sorted } from '../news.ts';
import type { Report } from '../report.ts';
import type { World } from '../types.ts';
import { createWorld, landFriendlies, takeCharge } from '../world.ts';

const start = (): World => { const w = createWorld('aides', 'Tester'); landFriendlies(w, []); takeCharge(w, w.clubs[4]!.id); openBackroom(w); return w; };
function made(s: Staff, want: (s: Staff) => boolean): Staff { for (let i = 0; i < 20_000; i++) { s.look = i; if (want(s)) return s; } throw new Error('no such man'); }
const match = (w: World, us: number, them: number): void => { const f = w.fixtures.find((x) => x.home === w.me)!; staffAfterMatch(w, f, { score: [us, them], lines: [] } as unknown as Report); w.md++; };

describe('the minds of the staff', () => {
  it('gives everybody a nature of his own that nobody can see at first', () => {
    const w = start(), all = [...w.staff!, ...w.hands!];
    for (const s of all) { expect(natureOf(s).length).toBeGreaterThan(1); expect(natureOf(s).length).toBeLessThan(4); expect(knownOf(s)).toEqual([]); }
    expect(new Set(all.map((s) => natureOf(s).map((x) => x.word).join())).size).toBeGreaterThan(all.length / 2);
    const dice = [...w.rng]; for (const k of Object.keys(MEANT) as Event[]) marks(w, w.staff![0]!, k, { x: 'Hill', n: 3 }); expect(w.rng).toEqual(dice); expect(w.staff![0]!.inner!.mem.length).toBeLessThan(11);
    for (const k of Object.keys(MEANT) as Event[]) for (const v of [-0.5, 0.5]) { const s = { ...w.staff![1]!, inner: { shown: {}, mem: [{ k, s: w.season, md: w.md, v, x: 'Hill', n: 3 }] } }; expect(`${factOf(s.inner.mem[0]!)} ${saysOf(s, w).join(' ')}`).not.toMatch(/undefined|\{/); }
  });
  it('settles what came of his idea after the match, and only minds being passed over when it keeps happening', () => {
    const w = start(), s = assistantOf(w), ks = (): Event[] => s.inner!.mem.map((m) => m.k);
    goesWith(w, s, 'Go wide'); suggests(w, s, 'Something else'); match(w, 2, 0); expect(ks()).toEqual(['heeded', 'paid']);
    // what was lost already is not his fault
    goesWith(w, s, 'Fresh legs', -2); match(w, 0, 2); expect(ks().filter((k) => k === 'flop')).toEqual([]);
    goesWith(w, s, 'Sit back', 1); match(w, 1, 1); expect(ks()).toContain('flop');
    for (let i = 0; i < 2; i++) { suggests(w, s, 'Press'); match(w, 1, 1); } expect(ks()).not.toContain('ignored');
    suggests(w, s, 'Press'); match(w, 1, 1); expect(ks()).toContain('ignored'); expect(s.inner!.said).toBeUndefined();
  });
  it('hurts a proud coach more than a modest one to have his weeks changed, and it shows', () => {
    const w = start(), s = coachOf(w); made(s, (x) => bent(x, 'ego') > 0.8 && bent(x, 'open') < 0); const proud = takesIt(s, 'overruled');
    for (let i = 0; i < 3; i++) { weekWas(w, true); w.md++; } expect(s.inner!.mem[0]!.k).toBe('overruled'); expect(s.inner!.shown.ego).toBeGreaterThan(0.3); expect(showsIt(s, w)[0]!.tone).not.toBe('good');
    // what he suggested himself is not being overruled
    goesWith(w, s, 'More finishing'); weekWas(w, true); expect(s.inner!.changed).toBe(0);
    made(s, (x) => bent(x, 'ego') < -0.8 && bent(x, 'open') > 0); expect(takesIt(s, 'overruled')).toBeGreaterThan(proud + 0.3);
  });
  it('gives the scout who found him the credit for a signing, and the blame', () => {
    const w = start(), c = clubOf(w, w.me), s = scoutNo(w, 1), [a, b] = squadOf(w, c);
    for (const [p, r] of [[a!, 7.3], [b!, 6]] as const) { w.dossiers = [{ player: p.id, by: s.last }]; signedOn(w, p); p.joined = w.season; p.lines = [{ ...(p.lines[0] ?? {}), season: w.season, club: c.id, apps: 8, rating: r } as (typeof p.lines)[0]]; }
    expect(s.inner!.found).toHaveLength(2); match(w, 1, 1); expect(s.inner!.found).toEqual([]);
    expect(s.inner!.mem.map((m) => m.k)).toEqual(['signed', 'signed', 'proved', 'misfit']); expect(scoutNo(w, 0).inner?.mem ?? []).toEqual([]);
  });
  it('warns before he leaves, leaves in the summer, and would not come back', () => {
    const w = start(), s = scoutsOf(w)[1]!, n = w.staff!.length, hard = (): void => { s.inner!.mem = [{ k: 'passed', s: w.season, md: w.md, v: -1, x: 'Hill' }, { k: 'misfit', s: w.season, md: w.md, v: -0.9, x: 'Hill' }]; };
    match(w, 1, 1); const eye = effort(s); hard(); match(w, 1, 1);
    expect(s.inner!.warned).toBe(true); expect(w.inbox[0]).toMatchObject({ from: s.id, title: `${s.first} ${s.last} is thinking of leaving` }); expect(effort(s)).toBeLessThan(eye); expect(eye - effort(s)).toBeLessThan(HEART);
    expect(sorted(w).now.map((m) => m.from)).toContain(s.id);
    // he can be won round
    const t = structuredClone(w), x = t.staff!.find((y) => y.id === s.id)!; x.inner!.mem = []; match(t, 1, 1); expect(x.inner!.warned).toBeUndefined(); expect(sorted(t).now.map((m) => m.from)).not.toContain(s.id); backroomSummer(t); expect(t.staff).toHaveLength(n);
    hard(); w.season++; w.md = 0; backroomSummer(w); expect(w.staff).toHaveLength(n - 1); expect(w.inbox.some((m) => m.title.endsWith('has resigned'))).toBe(true);
    const gone = w.hands!.find((y) => y.id === s.id); if (gone) expect(declines(w, gone)).toContain('had enough');
  });
  it('always leaves somebody to take training, and everybody notices who comes and goes', () => {
    const w = start(), was = coachOf(w), k = w.hands!.find((s) => s.job === 'coach' && !declines(w, s))!; clubOf(w, w.me).cash = 99_999;
    letGo(w, youthCoachOf(w).id); expect(hire(w, k.id).ok).toBe(true); putInCharge(w, k.id); expect(onMind(was, w).map((m) => m.k)).toContain('passed'); expect(spirits(was, w)).toBeLessThan(0); expect(spirits(k, w)).toBeGreaterThan(0);
    letGo(w, k.id); expect(was.inner!.mem.some((m) => m.k === 'gone' && m.x === k.last)).toBe(true);
    was.inner = { shown: {}, warned: true, mem: [{ k: 'passed', s: w.season, md: w.md, v: -1, x: 'Hill' }] }; backroomSummer(w); expect(w.staff).not.toContain(was); expect(coachOf(w).standIn).toBe(true); expect(feelsOn(coachOf(w), w)).toEqual({ boss: 0, work: 0, club: 0 });
  });
});
