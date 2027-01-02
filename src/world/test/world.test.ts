import { beforeAll, describe, expect, it } from 'vitest';
import { clubOf, selectSide, squadOf } from '../brains.ts';
import { agree, bid, clubOfPlayer, sign, windowOpen } from '../market.ts';
import { blankTrace, type Player } from '../player.ts';
import { runMatch } from '../run.ts';
import { played, ROUNDS, table } from '../season.ts';
import { landGround } from '../growing.ts';
import type { World } from '../types.ts';
import { closeMatchday, openMatchday } from '../week.ts';
import { createWorld, landFriendlies, nextSeason, takeCharge } from '../world.ts';
import type { MatchSetup, Side } from '../../engine/types.ts';
import { gauss, makeRng, rand } from '../../engine/rng.ts';
import type { Line, Report } from '../report.ts';

// Dice stand in for matches here, so that whole seasons take a moment. The engine has its own tests.
const R = makeRng('world-tests');
function dice(m: MatchSetup): Report {
  const goals = (): number => { let k = 0, p = rand(R); while (p > 0.26 && k < 7) { k++; p *= rand(R) + 0.25; } return k; };
  const score: [number, number] = [goals(), goals()], lines: Line[] = [];
  for (const side of [0, 1] as Side[]) {
    const t = side ? m.away : m.home;
    t.xi.forEach((p, i) => {
      const tr = blankTrace(); tr.n = 40; tr.short = 30; tr.nPos = 100; tr.x = 5000; tr.y = 3400;
      lines.push({ ...BLANK, id: p.id, name: p.name, num: p.num, pos: t.tactic.slots[i]!.pos, side, mins: 90, started: true, rating: 6.7 + gauss(R) * 0.6, energy: 0.62, trace: tr });
    });
  }
  const pens: [number, number] | null = m.extraTime && score[0] === score[1] ? (rand(R) < 0.5 ? [4, 3] : [3, 5]) : null;
  return { ...SHELL, score, pens, lines, motm: lines[0]!.id };
}
let BLANK: Line, SHELL: Report;
const people = (w: World): Player[] => w.clubs.flatMap((c) => squadOf(w, c));
const week = (w: World): void => {
  selectSide(w, clubOf(w, w.me));
  if (w.md === 20) for (const p of squadOf(w, clubOf(w, w.me))) if (p.contract <= 1) agree(w, p.id);
  const d = openMatchday(w); closeMatchday(w, d.setups.map((x) => ({ id: x.id, report: dice(x.setup) }))); landGround(w, []); // and nobody trains: ground.test.ts does that
  if (w.state === 'sacked') { w.state = w.md >= w.calendar.length ? 'seasonEnd' : 'playing'; w.board.confidence = 50; }
};
const fresh = (seed: string): World => { const w = createWorld(seed, 'Tester'); landFriendlies(w, []); takeCharge(w, w.clubs.find((c) => c.div === 1)!.id); return w; };

beforeAll(() => {
  // a real match gives the shape of a real report
  const w = fresh('shape'), d = openMatchday(w), real = runMatch(d.setups[0]!.setup);
  BLANK = structuredClone(real.lines[0]!); BLANK.hab = BLANK.hab.map(() => 0); BLANK.bonds = {}; BLANK.foes = {}; BLANK.red = BLANK.off = BLANK.sub = false;
  for (const k of Object.keys(BLANK) as Array<keyof Line>) if (typeof BLANK[k] === 'number') (BLANK as unknown as Record<string, number>)[k] = 0;
  SHELL = { ...real, goals: [], shots: [], moments: [], links: [], kicks: [], flow: [] };
});

describe('a career', () => {
  it('is the same world twice from the same seed, and a different one from another', () => {
    expect(JSON.stringify(createWorld('one', 'A'))).toBe(JSON.stringify(createWorld('one', 'A')));
    expect(JSON.stringify(createWorld('one', 'A').players)).not.toBe(JSON.stringify(createWorld('two', 'A').players));
  });

  it('survives being saved and carries on exactly as it would have', () => {
    const a = fresh('save'), b = JSON.parse(JSON.stringify(a)) as World;
    const da = openMatchday(a), db = openMatchday(b);
    expect(JSON.stringify(db.setups)).toBe(JSON.stringify(da.setups));
    const reps = da.setups.map((x) => ({ id: x.id, report: dice(x.setup) }));
    closeMatchday(a, structuredClone(reps)); closeMatchday(b, structuredClone(reps));
    expect(JSON.stringify(b)).toBe(JSON.stringify(a));
  });

  it('plays a complete, fair season', () => {
    const w = fresh('season');
    while (w.state !== 'seasonEnd') week(w);
    for (const d of [0, 1] as const) { const t = table(w, d); expect(t).toHaveLength(16); for (const r of t) expect(r.p).toBe(ROUNDS); }
    const league = w.fixtures.filter((f) => f.comp !== 'cup');
    for (const c of w.clubs) { expect(league.filter((f) => f.home === c.id)).toHaveLength(ROUNDS / 2); expect(league.filter((f) => f.away === c.id)).toHaveLength(ROUNDS / 2); }
    expect(w.fixtures.filter((f) => f.comp === 'cup')).toHaveLength(31);
    const up = table(w, 1).slice(0, 3).map((r) => r.id), down = table(w, 0).slice(-3).map((r) => r.id);
    nextSeason(w);
    expect(w.summary!.up).toHaveLength(3); expect(w.summary!.down).toHaveLength(3);
    for (const id of up) expect(clubOf(w, id).div).toBe(0);
    for (const id of down) expect(clubOf(w, id).div).toBe(1);
  });

  it('remembers matches in the order they were played, cup ties among them', () => {
    const w = fresh('order');
    while (w.md < 7) week(w);
    expect(w.fixtures.filter((f) => f.comp === 'cup' && f.score).length).toBeGreaterThan(0);
    // form is written down match by match, so it knows the true order
    for (const c of w.clubs) expect(played(w, c.id).map((f) => { const d = (f.score![0] - f.score![1]) * (f.home === c.id ? 1 : -1); return d > 0 ? 'W' : d < 0 ? 'L' : 'D'; }).join('')).toBe(c.form);
  });
  it('means it when it sacks you, even on the last day', () => {
    const w = fresh('sack'); while (w.md < w.calendar.length - 1) { week(w); w.board.confidence = 60; }
    w.board.confidence = -50;
    const d = openMatchday(w); closeMatchday(w, d.setups.map((x) => ({ id: x.id, report: dice(x.setup) })));
    landGround(w, []);
    expect(w.state).toBe('sacked'); expect(w.jobs.length).toBeGreaterThan(0);
    takeCharge(w, w.jobs[0]!);
    expect(w.state).toBe('seasonEnd');
    nextSeason(w); expect(w.state).toBe('playing'); expect(w.md).toBe(0);
  });

  it('stays healthy for six seasons', () => {
    const w = fresh('years');
    for (let s = 0; s < 6; s++) {
      while (w.state !== 'seasonEnd') week(w);
      nextSeason(w);
      expect(w.clubs.filter((c) => c.div === 0)).toHaveLength(16);
      const ids = w.clubs.flatMap((c) => c.squad);
      expect(new Set(ids).size, 'nobody plays for two clubs').toBe(ids.length);
      for (const id of ids) expect(w.players[id], id).toBeDefined();
      const faces = Object.values(w.players).map((p) => p.face); expect(faces.includes(undefined), 'everybody has a face').toBe(false); expect(new Set(faces).size, 'nobody shares a face').toBe(faces.length);
      const called = Object.values(w.players).map((p) => `${p.first} ${p.last}`); expect(new Set(called).size, 'nobody shares a name').toBe(called.length);
      for (const c of w.clubs) { const n = squadOf(w, c); expect(n.length, c.name).toBeGreaterThanOrEqual(18); expect(n.length, c.name).toBeLessThanOrEqual(36); expect(n.some((p) => p.pos[0] === 'GK'), `${c.name} has a keeper`).toBe(true); expect(Number.isFinite(c.cash)).toBe(true); }
      for (const p of people(w)) for (const v of [...Object.values(p.skills), ...Object.values(p.mind)]) { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(1); }
    }
    expect(JSON.stringify(w)).not.toMatch(/"[a-z]+":null,"[a-z]+":null,"[a-z]+":null,"[a-z]+":null/i);
  });
});

describe('the market', () => {
  it('moves one man and one sum of money', () => {
    const w = fresh('market'), me = clubOf(w, w.me); me.cash = 500_000;
    expect(windowOpen(w)).toBe(true);
    let done = 0;
    for (const p of people(w)) {
      const from = clubOfPlayer(w, p.id)!; if (from.id === me.id || done >= 2) continue;
      const cash = me.cash, theirs = from.cash, a = bid(w, p.id, 60_000);
      if (!a.ok) continue;
      const s = sign(w, p.id, 60_000); if (!s.ok) continue;
      done++;
      expect(clubOfPlayer(w, p.id)!.id).toBe(me.id); expect(from.squad).not.toContain(p.id);
      expect(cash - me.cash).toBeGreaterThanOrEqual(60_000); expect(from.cash - theirs).toBeGreaterThan(0);
    }
    expect(done).toBe(2);
  });
  it('will not sell without the money', () => {
    const w = fresh('poor'), me = clubOf(w, w.me); me.cash = 10;
    const p = people(w).find((x) => clubOfPlayer(w, x.id)!.id !== me.id)!;
    expect(bid(w, p.id, 90_000).ok && sign(w, p.id, 90_000).ok).toBe(false);
  });
});
