import { describe, expect, it } from 'vitest';
import { clubOf, sheet, squadOf } from '../brains.ts';
import { anger, feelings, lean, MEANS, onHisMind, takes, traitsOf, type Happening } from '../character.ts';
import { afterMatch, innerOf, letGo, putUpForSale, remember } from '../minds.ts';
import { lot, type Player } from '../player.ts';
import type { Report } from '../report.ts';
import type { World } from '../types.ts';
import { aside, fact, outlook } from '../voice.ts';
import { createWorld, landFriendlies, takeCharge } from '../world.ts';

const start = (): { w: World; men: Player[] } => { const w = createWorld('minds', 'Tester'); landFriendlies(w, []); takeCharge(w, w.clubs[4]!.id); return { w, men: squadOf(w, clubOf(w, w.me)) }; };
/** A man whose hidden lots come out as asked. */
function made(p: Player, want: (p: Player) => boolean): Player { for (let i = 0; i < 20_000; i++) { p.look = i; if (want(p)) return p; } throw new Error('no such man'); }

describe('minds', () => {
  it('gives every man traits that never change, and a squad of different men', () => {
    const { men } = start(), all = men.map((p) => traitsOf(p).map((x) => x.word).join());
    expect(men.map((p) => traitsOf(p).map((x) => x.word).join())).toEqual(all);
    expect(new Set(all).size).toBeGreaterThan(men.length * 0.9);
    for (const p of men) { expect(traitsOf(p).length).toBeGreaterThan(1); expect(traitsOf(p).length).toBeLessThan(5); }
  });
  it('lets the same thing hurt one man and please another', () => {
    const { w, men } = start(), a = men[3]!, b = men[4]!;
    a.mind.ego = 0.85; made(a, (p) => lean(p, 'open') < -0.8); b.mind.ego = 0.3; made(b, (p) => lean(p, 'open') > 0.8);
    const was = [a.content, b.content], x = remember(w, a, 'place', { x: 'RB', n: 3 }), y = remember(w, b, 'place', { x: 'RB', n: 3 });
    expect(x.v).toBeLessThan(-0.3); expect(y.v).toBeGreaterThan(0.2); expect(a.content).toBeLessThan(was[0]!); expect(b.content).toBeGreaterThan(was[1]!);
    expect(feelings(a, w).role).toBeLessThan(0); expect(feelings(b, w).role).toBeGreaterThan(0); expect(outlook(a, w)).not.toEqual(outlook(b, w));
    // and it comes out that he is set in his ways
    expect(innerOf(a).shown.open).toBeGreaterThan(0.5);
  });
  it('fades, forgives and never keeps more than a dozen', () => {
    const { w, men } = start(), p = men[5]!;
    remember(w, p, 'left', { x: 'Somebody' }); const now = feelings(p, w).boss; w.md += 20;
    expect(Math.abs(feelings(p, w).boss)).toBeLessThan(Math.abs(now) / 3);
    for (const k of Object.keys(MEANS) as Happening[]) { remember(w, p, k, { x: 'X', n: 3 }); w.md++; }
    expect(p.inner!.mem.length).toBe(12); expect(p.content).toBeGreaterThanOrEqual(0); expect(p.content).toBeLessThanOrEqual(1);
  });
  it('cannot be worked by putting a man up for sale and taking him down again', () => {
    const { w, men } = start(), p = men[6]!, was = p.content;
    for (let i = 0; i < 10; i++) { putUpForSale(w, p, true); putUpForSale(w, p, false); }
    expect(p.listed).toBe(false); expect(p.content).toBeLessThanOrEqual(was);
  });
  it('sends an angry man out to go in harder, for a match or two and only if he has a temper', () => {
    const { w, men } = start(), c = clubOf(w, w.me), p = w.players[c.xi[5]!]!, real = p.mind.aggression, on = (): number => sheet(w, c, c.tactic, true).xi[5]!.mind.aggression;
    p.mind.temper = 0.9; p.mind.ego = 0.8; expect(on()).toBe(real);
    remember(w, p, 'left', { x: 'the final', much: 1.5 }); expect(on()).toBeGreaterThan(real + 0.02); expect(on()).toBeLessThanOrEqual(real + 0.1 + 1e-9); expect(p.mind.aggression).toBe(real);
    p.mind.temper = 0.15; expect(anger(p, w)).toBe(0); p.mind.temper = 0.9; w.md += 3; expect(on()).toBe(real);
    expect(men.length).toBeGreaterThan(11);
  });
  it('notices a regular who is dropped, but not one who was tired or hurt', () => {
    const { w } = start(), c = clubOf(w, w.me), f = w.fixtures.find((x) => x.home === w.me)!, rep = { lines: [], motm: '', score: [1, 0] } as unknown as Report, [a, b, d] = c.xi.slice(2, 5).map((id) => w.players[id]!) as [Player, Player, Player];
    for (const p of [a, b, d]) { innerOf(p).was = 'SSSS'; p.energy = 1; } b.energy = 0.6;
    afterMatch(w, f, rep, new Set([d.id]));
    expect(a.inner!.mem.map((m) => m.k)).toEqual(['left']); expect(b.inner!.mem).toEqual([]); expect(d.inner!.mem).toEqual([]);
    letGo(a, 'left'); expect(a.inner!.mem).toEqual([]);
  });
  it('has words for everything that can happen, however it was taken', () => {
    const { w, men } = start(), p = men[2]!;
    for (const k of Object.keys(MEANS) as Happening[]) for (const v of [-0.8, 0, 0.8]) { const m = { k, s: 1, md: 1, v, x: k === 'place' ? 'RB' : 'Rovers', n: 5 }; expect(fact(m)).not.toMatch(/undefined|NaN/); expect(aside(p, m).length).toBeGreaterThan(10); }
    expect(onHisMind(p, w)).toEqual([]); expect(outlook(p, w)[0]!.length).toBeGreaterThan(5); expect(Math.abs(takes(p, 'listed'))).toBeLessThanOrEqual(1); expect(lot(p, 'warmth')).toBe(lot(p, 'warmth'));
  });
});
