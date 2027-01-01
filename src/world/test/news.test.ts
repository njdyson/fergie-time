import { describe, expect, it } from 'vitest';
import { clubOf, squadOf } from '../brains.ts';
import { marketWeek, timeLeft, windowOpen } from '../market.ts';
import { news, reportRead, sorted } from '../news.ts';
import { createWorld, takeCharge } from '../world.ts';
import type { World } from '../types.ts';

const fresh = (): World => { const w = createWorld('news', 'Tester'); takeCharge(w, w.clubs[4]!.id); w.inbox = []; return w; };
const titles = (ms: Array<{ title: string }>): string[] => ms.map((m) => m.title);

describe('messages', () => {
  it('keeps what needs an answer in front until it has one', () => {
    const w = fresh(), [a, b] = squadOf(w, clubOf(w, w.me)) as [ReturnType<typeof squadOf>[0], ReturnType<typeof squadOf>[0]];
    w.offers.push({ id: 900, player: a.id, from: w.clubs[1]!.id, to: w.me, fee: 500, md: 0, until: 2 });
    news(w, 'offer', 'A bid', '', { player: a.id, offer: 900 });
    b.unhappy = true; news(w, 'player', 'He wants to talk', '', { player: b.id, desk: 'now' });
    w.board.warned = true; news(w, 'board', 'Losing patience', '', { desk: 'now' });
    expect(titles(sorted(w).now)).toEqual(['A bid', 'Losing patience', 'He wants to talk']);
    // reading an offer is not answering it
    for (const m of w.inbox) m.read = true;
    expect(titles(sorted(w).now)).toEqual(['A bid']);
    for (const m of w.inbox) m.read = false;
    w.offers = []; b.unhappy = false; w.board.warned = false;
    const p = sorted(w); expect(p.now).toEqual([]); expect(p.fresh).toHaveLength(3);
  });
  it('tells a day of team news together, and other clubs apart', () => {
    const w = fresh(); w.md = 5;
    news(w, 'injury', 'One'); news(w, 'market', 'Somebody joins somebody'); news(w, 'player', 'Two', '', { desk: 'fit' }); news(w, 'coach', 'Three');
    const p = sorted(w);
    expect(p.fresh.map(titles)).toEqual([['Three'], ['Two', 'One']]); expect(titles(p.league)).toEqual(['Somebody joins somebody']);
    w.md = 7; expect(sorted(w).fresh).toEqual([]); expect(sorted(w).older.map(titles)).toEqual([['Three'], ['Two', 'One']]);
  });
  it('says once that a report is in, and stops when it has been read', () => {
    const w = fresh(), from = { from: 's', at: 'coach' as const };
    news(w, 'coach', 'First', '', { player: 'a', ...from }); news(w, 'coach', 'Again', '', { player: 'a', ...from }); news(w, 'coach', 'Other', '', { player: 'b', ...from });
    expect(titles(w.inbox)).toEqual(['Other', 'Again']);
    expect(reportRead(w, 'scouts')).toBe(false); expect(reportRead(w, 'coach', 'a')).toBe(true); expect(titles(w.inbox)).toEqual(['Other']);
  });
  it('does not let other clubs push our own news out', () => {
    const w = fresh(); news(w, 'youth', 'Ours');
    for (let i = 0; i < 200; i++) news(w, 'market', `Deal ${i}`);
    expect(w.inbox.length).toBeLessThan(60); expect(titles(w.inbox)).toContain('Ours'); expect(w.inbox[0]!.title).toBe('Deal 199');
  });
  it('lets an offer run out after the window has closed', () => {
    const w = fresh(); w.md = w.calendar.findIndex((_, i) => !windowOpen({ ...w, md: i }));
    const o = { id: 1, player: 'x', from: 'y', to: w.me, fee: 1, md: w.md - 1, until: w.md + 1 }; w.offers = [o];
    expect(windowOpen(w)).toBe(false); expect(timeLeft(w, o)).toBe(2);
    marketWeek(w); expect(w.offers).toHaveLength(1); w.md += 2; expect(timeLeft(w, o)).toBe(0); marketWeek(w); expect(w.offers).toHaveLength(0);
  });
});
