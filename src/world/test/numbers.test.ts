import { beforeAll, describe, expect, it } from 'vitest';
import { clubOf } from '../brains.ts';
import { allowedFor, changes, myViews, verdict } from '../luck.ts';
import { cell, COLS, FIGS, figBy, keepNumbers, settled, swing, tallyOf, teamBy, teamValue, valueOf, views, wobble, zoneOf } from '../numbers.ts';
import { asSeen, guess, price, rate, SKILL_KEYS, talk, type Player } from '../player.ts';
import type { Report } from '../report.ts';
import { runMatch } from '../run.ts';
import type { World } from '../types.ts';
import { closeMatchday, openMatchday } from '../week.ts';
import { createWorld, landFriendlies, nextSeason, takeCharge } from '../world.ts';
import { gauss, makeRng } from '../../engine/rng.ts';

let w: World, rep: Report, fid: number;
beforeAll(() => {
  w = createWorld('figures', 'Tester'); landFriendlies(w, []); takeCharge(w, w.clubs.find((c) => c.div === 1)!.id);
  const d = openMatchday(w), mine = d.setups.find((x) => x.id === d.mine!.id)!;
  rep = runMatch(mine.setup); fid = mine.id;
  closeMatchday(w, [{ id: fid, report: rep }]);
}, 60000);

describe('the season in figures', () => {
  it('counts what the match report counted', () => {
    const s = w.numbers!.now, g = s.games[0]!, side = g.h === w.me ? 0 : 1;
    expect(s.games).toHaveLength(1); expect(g.f).toBe(fid); expect(g.s).toEqual(rep.score);
    for (const k of [0, 1] as const) { const ls = rep.lines.filter((l) => l.side === k); expect(cell(g.row[k], 'passes')).toBe(ls.reduce((a, l) => a + l.st.passes, 0)); expect(cell(g.row[k], 'xg')).toBeCloseTo(rep.xg[k], 1); expect(zoneOf(g.zone[k]).reduce((a, b) => a + b, 0)).toBe(ls.flatMap((l) => l.heat).reduce((a, b) => a + b, 0)); }
    expect(g.shots).toHaveLength(rep.shots.length);
    const l = rep.lines.find((x) => x.side === side && x.started && x.st.passes > 10)!, t = tallyOf(s, l.id, '')!;
    expect(valueOf(figBy('passes'), t.n)).toBeCloseTo((l.st.passes / Math.round(l.mins)) * 90, 5);
    expect(valueOf(figBy('passesOk/passes'), t.n)).toBeCloseTo(l.st.passesOk / l.st.passes, 5);
    expect(s.mine[l.id]).toHaveLength(1); expect(g.plan!.xi).toHaveLength(11); expect(g.plan!.by).toBe(w.me);
  });
  it('knows which way passes went even when nobody is watching', () => {
    const ls = rep.lines.filter((l) => l.pos !== 'GK' && l.st.passes > 20);
    for (const l of ls) { expect(l.way!.fwd + l.way!.back).toBeLessThanOrEqual(l.st.passes); expect(l.way!.kept).toBeGreaterThan(0); expect(l.way!.len / l.way!.kept).toBeGreaterThan(5); }
  });
  it('does not count matches from before a figure was kept', () => {
    const s = w.numbers!.now, id = rep.lines.find((l) => l.st.shots > l.st.headed + l.st.ranged)!.id, t = tallyOf(s, id, '')!, f = figBy('close/closed');
    const older = { n: t.n.map((v, i) => (i < COLS.indexOf('close') ? v * 2 : v)), q: t.q };
    expect(valueOf(f, older.n)).toBeCloseTo(valueOf(f, t.n)!, 6);
    const never = { n: t.n.slice(0, COLS.indexOf('close')), q: t.q.slice(0, COLS.indexOf('close')) };
    expect(valueOf(f, never.n)).toBeNull(); expect(wobble(f, never, 0.1)).toBeNull();
  });
  it('gives every figure and its likely range as a number, or nothing', () => {
    const s = w.numbers!.now, ts = Object.keys(s.men).map((id) => tallyOf(s, id, '')!);
    for (const f of FIGS) { const pool = swing(f, ts); for (const t of ts) { const v = valueOf(f, t.n), e = wobble(f, t, pool); if (v !== null) expect(Number.isFinite(v), f.key).toBe(true); if (e !== null) expect(e >= 0 && Number.isFinite(e), f.key).toBe(true); } }
    for (const v of views(s, w.me)) expect(teamValue(teamBy('poss'), [v])).toBeCloseTo(rep.poss[v.side] / 100, 5);
  });
  it('tells real differences from noise', () => {
    const R = makeRng('settle'), noise = Array.from({ length: 200 }, () => ({ v: gauss(R), se: 1 })), real = Array.from({ length: 200 }, () => ({ v: 3 * gauss(R) + gauss(R), se: 1 }));
    expect(settled(noise)!).toBeLessThan(0.25); expect(settled(real)!).toBeGreaterThan(0.8);
  });
  it('keeps last season without its maps, and lets the one before go', () => {
    const x = structuredClone(w); nextSeason(x);
    expect(x.numbers!.now).toMatchObject({ season: 2, games: [] }); expect(x.numbers!.last!.season).toBe(1); expect(x.numbers!.last!.games[0]!.shots).toEqual([]);
    nextSeason(x); expect(x.numbers!.last!.games).toEqual([]);
  });
  it('starts counting in a career that was saved before there were figures', () => {
    const x = structuredClone(w); delete x.numbers; const f = x.fixtures.find((q) => q.id === fid)!;
    keepNumbers(x, f, rep); expect(x.numbers!.now.games).toHaveLength(1); expect(x.numbers!.now.from).toBe(x.md);
  });
});

describe('was it luck', () => {
  it('cries wolf no more often than it says it will, and sees a real change', () => {
    const R = makeRng('wolf'); let wolf = 0, seen = 0;
    for (let k = 0; k < 200; k++) {
      const a = Array.from({ length: 12 }, () => gauss(R)), b = Array.from({ length: 12 }, () => gauss(R));
      if (verdict(a, b, `w${k}`, 300).luck! < 0.05) wolf++;
      if (verdict(a, b.map((x) => x + 2), `s${k}`, 300).luck! < 0.05) seen++;
    }
    expect(wolf).toBeLessThan(22); expect(seen).toBeGreaterThan(190);
    expect(verdict([1, 2, 3], [4, 5, 6, 7], 'few').luck).toBeNull();
  });
  it('allows for who was played and where', () => {
    // everybody makes one more expected goal against the pushover, and half a goal more at home
    const x = structuredClone(w), s = x.numbers!.now, me = w.me, others = w.clubs.filter((c) => c.div === 1 && c.id !== me).map((c) => c.id), soft = others[0]!, base = s.games[0]!;
    const row = (xg: number): number[] => base.row[0].map((v, i) => (i === 0 ? 90 : i === 6 ? xg : v));
    const make = (h: string, a: string, md: number) => ({ ...base, f: md, md, h, a, row: [row(1.5 + (a === soft ? 1 : 0)), row(1 + (h === soft ? 1 : 0))] as [number[], number[]] });
    s.games = []; let md = 0; for (const h of [me, ...others]) for (const a of [me, ...others]) if (h !== a) s.games.push(make(h, a, md++));
    const fair = allowedFor(teamBy('xg'), s, new Set([me, ...others]), views(s, me)) as number[], raw = views(s, me).map((v) => teamValue(teamBy('xg'), [v])!);
    const wide = (v: number[]): number => Math.max(...v) - Math.min(...v);
    expect(wide(raw)).toBeCloseTo(1.5, 5); expect(wide(fair)).toBeLessThan(0.35);
  });
  it('lists the changes I made, and not the nudges', () => {
    const x = structuredClone(w), s = x.numbers!.now, g = s.games[0]!, on = (md: number, line: number, shape: string) => ({ ...structuredClone(g), md, f: md, shape: (g.h === w.me ? [shape, 'x'] : ['x', shape]) as [string, string], plan: { ...g.plan!, dials: g.plan!.dials.map((d, i) => (i === 1 ? line : d)) } });
    s.games = [on(0, 50, '4-4-2'), on(1, 55, '4-4-2'), on(2, 80, '4-4-2'), on(3, 80, '4-3-3')];
    const cs = changes(myViews(s, w.me));
    expect(cs.map((c) => c.at)).toEqual([2, 3]); expect(cs[0]!.dials).toEqual([{ k: 'line', was: 55, is: 80 }]); expect(cs[1]!.shape).toEqual(['4-4-2', '4-3-3']);
  });
});

describe('what we are told about a player', () => {
  const men = (): Player[] => Object.values(w.players);
  const KEYS = [...SKILL_KEYS, 'level', 'ceiling'] as const, truth = (p: Player, k: (typeof KEYS)[number]): number => (k === 'level' ? rate(p) : k === 'ceiling' ? p.ceiling : p.skills[k]);
  it('is always a band with the truth in it, narrower the better we know him, and never a number', () => {
    for (const p of men().slice(0, 300)) for (const k of KEYS) {
      let was = Infinity;
      for (const known of [0, 0.3, 0.6, 0.9, 1]) { const g = guess({ ...p, known }, k), v = truth(p, k); expect(v).toBeGreaterThanOrEqual(g.lo - 1e-9); expect(v).toBeLessThanOrEqual(g.hi + 1e-9); expect(g.hi - g.lo).toBeLessThanOrEqual(was + 1e-9); expect(g.hi - g.lo).toBeGreaterThan(0.045); was = g.hi - g.lo; }
    }
  });
  it('does not put the truth in the middle, or anywhere else you could learn', () => {
    const at = men().flatMap((p) => SKILL_KEYS.map((k) => { const g = guess({ ...p, known: 1 }, k); return (p.skills[k] - g.lo) / (g.hi - g.lo); }));
    const bins = [0, 0, 0, 0, 0]; for (const x of at) bins[Math.min(4, Math.floor(x * 5))]!++;
    for (const b of bins) expect(b / at.length).toBeGreaterThan(0.17);
  });
  it('gives nothing more away as a band narrows', () => {
    // where the band was heading from says nothing about where in the last band he is
    // (away from the ends of the scale, where a band has to stop)
    const xs = men().flatMap((p) => SKILL_KEYS.filter((k) => p.skills[k] > 0.35 && p.skills[k] < 0.7).map((k) => { const a = guess({ ...p, known: 0.2 }, k), b = guess({ ...p, known: 1 }, k); return [(b.lo - a.lo) / (a.hi - a.lo), (p.skills[k] - b.lo) / (b.hi - b.lo)] as const; }));
    const m = (i: 0 | 1): number => xs.reduce((a, x) => a + x[i], 0) / xs.length, a = m(0), b = m(1); let u = 0, v = 0, z = 0; for (const x of xs) { u += (x[0] - a) * (x[1] - b); v += (x[0] - a) ** 2; z += (x[1] - b) ** 2; }
    expect(Math.abs(u / Math.sqrt(v * z))).toBeLessThan(0.03);
  });
  it('is not given away by his price either', () => {
    const out = men().map((p) => Math.abs(talk(p))); expect(Math.max(...out)).toBeGreaterThan(0.03); expect(Math.max(...out)).toBeLessThanOrEqual(0.04);
    const [a, b] = men().slice(0, 2).map((p) => ({ ...p })) as [Player, Player]; Object.assign(b, { skills: a.skills, pos: a.pos, age: a.age, ceiling: a.ceiling, contract: a.contract }); price(a); price(b);
    expect(a.value).not.toBe(b.value);
  });
  it('is all our own people have to go on when they pick a side', () => {
    const c = clubOf(w, w.me), p = w.players[c.squad[0]!]!, q = asSeen(p); expect(q.id).toBe(p.id); expect(q.skills).not.toEqual(p.skills); expect(p.skills[SKILL_KEYS[0]!]).toBe(w.players[p.id]!.skills[SKILL_KEYS[0]!]);
  });
});
