import { expect, it } from 'vitest';
import type { Pos } from '../../engine/types.ts';
import { askAcademy, coachOnLad, landTrial, LOOKS, potAt, signLad, testsAt, TOO_OLD, trialFor } from '../academy.ts';
import { clubOf, squadOf } from '../brains.ts';
import { runDrill } from '../drills.ts';
import { ladsOf } from '../lads.ts';
import { fullName } from '../names.ts';
import { rate } from '../player.ts';
import type { World } from '../types.ts';
import { createWorld, nextSeason, takeCharge } from '../world.ts';

const start = (seed = 'academy'): World => { const w = createWorld(seed, 'Tester'); takeCharge(w, w.clubs[20]!.id); return w; };
const ids = (w: World, pos: Pos): string[] => potAt(w, pos)!.lads.map((l) => l.p.id);
const hold = (w: World, pos: Pos): void => landTrial(w, pos, trialFor(w, pos).map((x) => ({ ...x, tries: runDrill(x.ask) })));
/** everything but what asking is meant to change */
const rest = (w: World): string => JSON.stringify({ ...w, academy: 0, faces: 0, serial: 0 });

it('shows three lads in the position asked for, and nothing else in the career moves', () => {
  const w = start(), was = rest(w);
  expect(potAt(w, 'LB')).toBeNull();
  expect(askAcademy(w, 'LB')).toBe(true); hold(w, 'LB');
  expect(rest(w)).toBe(was);
  const lads = potAt(w, 'LB')!.lads;
  expect(lads).toHaveLength(3);
  for (const { p } of lads) { expect(p.pos[0]).toBe('LB'); expect(p.age).toBeGreaterThanOrEqual(16); expect(p.age).toBeLessThan(TOO_OLD); expect(w.players[p.id]).toBeUndefined(); }
  expect(askAcademy(w, 'LB')).toBe(false); // nothing to add until there has been another match
});
it('keeps them: the same ones later in the season, further on, less whoever was signed', () => {
  const w = start(); askAcademy(w, 'ST');
  const [a, ...left] = ids(w, 'ST'), before = new Map(potAt(w, 'ST')!.lads.map((l) => [l.p.id, rate(l.p)]));
  expect(signLad(w, 'ST', a!).ok).toBe(true);
  w.md = 12; askAcademy(w, 'ST');
  expect(ids(w, 'ST')).toEqual(left);
  for (const l of potAt(w, 'ST')!.lads) { const up = rate(l.p) - before.get(l.p.id)!; expect(up).toBeGreaterThan(0); expect(up).toBeLessThan(0.04); }
  for (const id of left) signLad(w, 'ST', id);
  w.md = 13; askAcademy(w, 'ST'); expect(ids(w, 'ST')).toEqual([]); expect(potAt(w, 'ST')!.due).toBe(false);
});
it('has one or two more every season, and lets go of those who are too old', () => {
  for (const pos of ['GK', 'CB', 'CM', 'RW'] as Pos[]) {
    const w = start(`years ${pos}`); askAcademy(w, pos);
    for (let s = 2; s < 7; s++) {
      const stay = potAt(w, pos)!.lads.filter((l) => l.p.age + 1 < TOO_OLD).map((l) => l.p.id);
      w.season = s; expect(potAt(w, pos)).toBeNull(); askAcademy(w, pos);
      const now = ids(w, pos); expect(now.slice(0, stay.length)).toEqual(stay); expect([1, 2]).toContain(now.length - stay.length);
      for (const l of potAt(w, pos)!.lads) expect(l.p.age).toBeLessThan(TOO_OLD);
    }
    // years without asking are caught up all at once
    w.season = 12; askAcademy(w, pos); expect(ids(w, pos).length).toBeGreaterThan(0); for (const l of potAt(w, pos)!.lads) expect([16, 17, 18]).toContain(l.p.age);
  }
});
it('teaches nobody anything in a trial, and measures them all on the same goes', () => {
  const w = start(); askAcademy(w, 'CB');
  const was = JSON.stringify(ladsOf(w)), man = potAt(w, 'CB')!.ours!.id; hold(w, 'CB');
  expect(JSON.stringify(ladsOf(w))).toBe(was); expect(clubOf(w, w.me).squad).toContain(man);
  const pot = potAt(w, 'CB')!; expect(pot.due).toBe(false);
  for (const t of [...pot.lads.map((l) => l.trial), pot.ours!.trial]) { for (const k of testsAt('CB')) expect(t[k]).toBeDefined(); expect(t.tackle!.n).toBe(pot.ours!.trial.tackle!.n); }
  for (let md = 1; md < 9; md++) { w.md = md; askAcademy(w, 'CB'); }
  for (const l of potAt(w, 'CB')!.lads) expect(l.looks).toBe(LOOKS);
});
it('carries on with a trial that was under way when the game was closed', () => {
  const a = start(); askAcademy(a, 'AM'); const b = JSON.parse(JSON.stringify(a)) as World;
  hold(a, 'AM'); hold(b, 'AM'); expect(JSON.stringify(b.academy)).toBe(JSON.stringify(a.academy));
});
it('signs a lad for the first team, unless there is no room', () => {
  const w = start(), c = clubOf(w, w.me); askAcademy(w, 'CM'); hold(w, 'CM');
  const [a, b] = ids(w, 'CM') as [string, string], cash = c.cash;
  c.squad = c.squad.slice(0, 29); while (c.squad.length < 29) c.squad.push(w.clubs[0]!.squad.pop()!);
  expect(signLad(w, 'CM', a).ok).toBe(true); const p = w.players[a]!;
  expect(c.squad).toContain(a); expect(p.homegrown).toBe(true); expect(p.contract).toBe(3); expect(p.wage).toBeGreaterThan(0); expect(c.cash).toBe(cash);
  expect(squadOf(w, c).filter((q) => q.num === p.num)).toHaveLength(1); expect(p.face).toBeDefined();
  expect(signLad(w, 'CM', b)).toMatchObject({ ok: false }); expect(ids(w, 'CM')).toContain(b); expect(signLad(w, 'CM', a).ok).toBe(false);
});
it('never gives two people the same name, face or id', () => {
  const w = start(); for (const pos of ['GK', 'LB', 'CB', 'RB', 'DM', 'CM', 'AM', 'LM', 'RM', 'LW', 'RW', 'ST'] as Pos[]) askAcademy(w, pos);
  const check = (): void => { const all = [...Object.values(w.players), ...ladsOf(w)]; for (const f of [fullName, (p: (typeof all)[number]) => p.id, (p: (typeof all)[number]) => p.face]) expect(new Set(all.map(f as (p: (typeof all)[number]) => unknown)).size).toBe(all.length); };
  check(); expect(ladsOf(w)).toHaveLength(36);
  nextSeason(w); askAcademy(w, 'CB'); check();
});
it('sends nobody up unasked, while other clubs still bring up their own', () => {
  const w = start(), c = clubOf(w, w.me), was = new Set(Object.keys(w.players)); nextSeason(w);
  const fresh = (id: string): boolean => !was.has(id) && w.players[id]!.homegrown;
  expect(c.squad.filter(fresh)).toHaveLength(0); for (const o of w.clubs) if (o !== c) expect(o.squad.filter(fresh)).toHaveLength(2);
  expect(w.inbox.some((m) => m.kind === 'youth')).toBe(true);
});
it('sends lads up when I am too short of players to get through a season', () => {
  const w = start(), c = clubOf(w, w.me); for (const id of c.squad.splice(12)) delete w.players[id]; for (const p of squadOf(w, c)) { p.contract = 3; p.age = 24; }
  nextSeason(w); expect(c.squad).toHaveLength(18);
  expect(squadOf(w, c).filter((p) => p.pos[0] === 'GK').length).toBeGreaterThan(0); expect(w.inbox.find((m) => m.kind === 'youth')!.body).toContain(w.players[c.squad[17]!]!.last);
});
it('starts again at another club', () => {
  const w = start(); askAcademy(w, 'LB'); const was = ids(w, 'LB');
  takeCharge(w, w.clubs[3]!.id); expect(potAt(w, 'LB')).toBeNull(); askAcademy(w, 'LB'); expect(ids(w, 'LB').some((x) => was.includes(x))).toBe(false); expect(ladsOf(w)).toHaveLength(3);
});
it('has the coach speak in words, and only about what the trial showed', () => {
  const w = start();
  for (const pos of ['GK', 'RB', 'DM', 'ST'] as Pos[]) { askAcademy(w, pos); hold(w, pos); for (const l of potAt(w, pos)!.lads) { const s = coachOnLad(w, pos, l); expect(s).toHaveLength(2); expect(s.join(' ')).not.toMatch(/\d|undefined|NaN|—/); } }
});
