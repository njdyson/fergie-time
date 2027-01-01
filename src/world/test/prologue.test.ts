import { beforeAll, describe, expect, it } from 'vitest';
import { clubOf, squadOf } from '../brains.ts';
import { clubName } from '../elsewhere.ts';
import { scoresOf } from '../numbers.ts';
import { rate, type Player } from '../player.ts';
import { endYear, meetStaff, playDay, yearBefore, yearOver } from '../prologue.ts';
import { runMatch } from '../run.ts';
import { closeMatchday, openMatchday } from '../week.ts';
import { canAim, goal, introduces, spare } from '../welcome.ts';
import { takeCharge } from '../world.ts';
import type { MatchSetup } from '../../engine/types.ts';
import type { Line, Report } from '../report.ts';
import type { World } from '../types.ts';

// One real match is told over and over with different men in it, so that a whole year takes a moment.
let real: Report, w: World, before: World;
function again(m: MatchSetup, k: number): Report {
  const lines = ([0, 1] as const).flatMap((side) => { const t = side ? m.away : m.home, was = real.lines.filter((l) => l.side === side && l.started); return t.xi.map((p, i): Line => ({ ...structuredClone(was[i]!), id: p.id, name: p.name, num: p.num, hab: p.habits, bonds: {}, foes: {}, hurt: 0, red: false })); });
  const score: [number, number] = [k % 3, (k >> 1) % 3];
  return { ...real, score, pens: m.extraTime && score[0] === score[1] ? [4, 3] : null, goals: [], shots: [], moments: [], links: [], kicks: [], flow: [], lines, motm: lines[0]!.id };
}
let n = 0;
const play = (ms: MatchSetup[]): Promise<Report[]> => Promise.resolve(ms.map((m) => again(m, n++)));
beforeAll(async () => {
  const a = yearBefore('prologue', 'Tester'); real = runMatch(openMatchday(a).setups[0]!.setup);
  w = yearBefore('prologue', 'Tester');
  while (!yearOver(w)) await playDay(w, play);
  before = structuredClone(w); endYear(w);
}, 60_000);
const all = (x: World): Player[] => Object.values(x.players), past = (p: Player): Player['lines'] => p.lines.filter((l) => l.season < 0);

describe('the year before a career', () => {
  it('leaves a season behind it: a table, honours, figures and nobody in my chair', () => {
    expect([w.season, w.md, w.me, w.state]).toEqual([1, 0, '', 'playing']);
    expect(w.past).toHaveLength(1); expect(w.past[0]!.season).toBe(0); expect(w.clubs.every((c) => c.history.length === 1)).toBe(true);
    expect(w.began).toBeUndefined(); expect(w.inbox).toHaveLength(0);
    const scored = w.clubs.flatMap((c) => squadOf(w, c)).filter((p) => scoresOf(w, p.id));
    expect(scored.length).toBeGreaterThan(250); expect(scored.every((p) => !scoresOf(w, p.id)!.pre)).toBe(true);
  });
  it('stops without changing anything when the career is abandoned half way', async () => {
    const x = yearBefore('left', 'T'); expect(await playDay(x, play, () => false)).toBe(false); expect(x.md).toBe(0);
  });
  it('hands over to a manager who can play on', () => {
    const x = structuredClone(w), c = x.clubs.find((q) => q.div === 1)!; meetStaff(x, c.id);
    const staff = x.staff!.map((s) => s.id), cash = c.cash, left = spare(c), youth = c.youth;
    for (const s of x.staff!) expect(introduces(x, c, s)).not.toMatch(/NaN|undefined/);
    takeCharge(x, c.id, undefined, { aim: 0, pot: 'youth' });
    expect(x.staff!.map((s) => s.id)).toEqual(staff); expect(c.cash).toBe(cash); expect(c.youth).toBeGreaterThan(youth); expect(left).toBeGreaterThan(0);
    const d = openMatchday(x); closeMatchday(x, d.setups.map((s, i) => ({ id: s.id, report: again(s.setup, i) }))); expect(x.md).toBe(1);
  });
  it('lets a bigger promise buy more money and a harder target', () => {
    const x = structuredClone(w), c = x.clubs.find((q) => canAim(x, q, 1) && canAim(x, q, -1))!, cash = c.cash, easy = goal(x, c).target;
    takeCharge(x, c.id, undefined, { aim: 1, pot: 'coaching' });
    expect(x.board.target).toBeLessThan(easy); expect(c.cash).toBeGreaterThan(cash);
  });
});

describe('a player\'s past', () => {
  it('runs without a gap from his late teens to now', () => {
    for (const p of all(w)) { const ss = [...new Set(p.lines.map((l) => l.season))]; expect(ss).toEqual([...ss].sort((a, b) => a - b)); const old = past(p); if (!old.length) continue; expect(old.map((l) => l.season)).toEqual(old.map((_, i) => i - old.length)); const first = p.age - 1 + old[0]!.season; expect(first).toBeGreaterThanOrEqual(17); expect(first).toBeLessThanOrEqual(19); }
    const thirty = all(w).filter((p) => p.age === 30); expect(thirty.reduce((a, p) => a + p.lines.length, 0) / thirty.length).toBeGreaterThan(10);
  });
  it('has him at his club since he joined it, and only at clubs that have a name', () => {
    for (const p of all(before)) { const was = before.began![p.id]; if (!was || !w.players[p.id]) continue; for (const l of past(w.players[p.id]!)) if (l.season >= was.joined) expect(l.club).toBe(was.club); }
    for (const p of all(w)) for (const l of p.lines) expect(clubName(w, l.club)).not.toBe('Another club');
  });
  it('adds up', () => {
    for (const p of all(w)) for (const l of past(p)) {
      expect(Object.values(l).every((v) => typeof v === 'string' || Number.isFinite(v))).toBe(true);
      expect(l.goals).toBeLessThanOrEqual(l.shots); expect(l.passesOk).toBeLessThanOrEqual(l.passes); expect(l.takeOnsOk).toBeLessThanOrEqual(l.takeOns); expect(l.cleanSheets).toBeLessThanOrEqual(l.apps); expect(l.apps).toBeLessThanOrEqual(35);
    }
  });
  it('keeps a goalkeeper on for the whole match and takes strikers off', () => {
    const each = (pos: string): number => { const ls = all(w).filter((p) => p.pos[0] === pos).flatMap(past).filter((l) => l.apps >= 20); return ls.reduce((a, l) => a + l.mins, 0) / ls.reduce((a, l) => a + l.apps, 0); };
    expect(each('GK')).toBeGreaterThan(85); expect(each('ST')).toBeLessThan(65); expect(each('ST')).toBeGreaterThan(45);
  });
  it('tells a good finisher from a poor one over the years, and is the same every time', () => {
    const st = all(w).filter((p) => p.pos[0] === 'ST' && p.age >= 26).map((p) => { const l = past(p); return { f: p.skills.finishing, g: l.reduce((a, x) => a + x.goals, 0) / Math.max(1, l.reduce((a, x) => a + x.apps, 0)) }; }).sort((a, b) => b.f - a.f), k = Math.floor(st.length / 3), mean = (xs: typeof st): number => xs.reduce((a, x) => a + x.g, 0) / xs.length;
    expect(mean(st.slice(0, k))).toBeGreaterThan(1.25 * mean(st.slice(-k)));
    const x = structuredClone(before); endYear(x); expect(JSON.stringify(x.players)).toBe(JSON.stringify(w.players));
  });
  it('does not hand out a past to a boy or give away a rating', () => {
    for (const c of w.clubs) for (const p of squadOf(w, clubOf(w, c.id))) if (p.homegrown && p.joined === 1) expect(p.lines).toHaveLength(0);
    expect(all(w).every((p) => !JSON.stringify(p.lines).includes(String(rate(p))))).toBe(true);
  });
});
