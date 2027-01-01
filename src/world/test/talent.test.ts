import { beforeEach, describe, expect, it } from 'vitest';
import { clubOf } from '../brains.ts';
import { follow } from '../scouting.ts';
import { scoutsOf } from '../staff.ts';
import { onProspect, onTalent, PROSPECT, prospects, talentWeek, trips } from '../talent.ts';
import type { World } from '../types.ts';
import { createWorld, takeCharge } from '../world.ts';

let w: World;
/** A round in which everybody played. */
const round = (x: World): void => { for (const f of x.fixtures) if (f.md === x.md) f.score = [0, 0]; talentWeek(x, new Map(Object.keys(x.players).map((id) => [id, 90]))); x.md++; };
beforeEach(() => { w = createWorld('talent', 'Tester'); takeCharge(w, w.clubs[10]!.id); clubOf(w, w.me).cash = 50_000; });

describe('a scout on talent', () => {
  it('notes young players who get a game elsewhere, and costs the career none of its dice', () => {
    const dice = [...w.rng], s = scoutsOf(w)[0]!; round(w);
    const ids = Object.keys(w.spotted!); expect(ids.length).toBeGreaterThan(0); expect(w.rng).toEqual(dice);
    const mine = clubOf(w, w.me).squad; for (const id of ids) { expect(w.players[id]!.age).toBeLessThanOrEqual(PROSPECT); expect(mine).not.toContain(id); expect(w.spotted![id]).toMatchObject({ n: 1, by: s.id }); }
    expect(new Set(ids.map((id) => w.clubs.findIndex((c) => c.squad.includes(id)))).size).toBeLessThanOrEqual(2 * trips(s.eye));
  });
  it('puts the best forward in words, and only those who would come and could be paid for', () => {
    for (let i = 0; i < 12; i++) round(w);
    const xs = prospects(w); expect(xs.length).toBeGreaterThan(0); expect(xs.length).toBeLessThanOrEqual(8);
    for (const x of xs) expect(onProspect(w, x).join(' ')).not.toMatch(/\d|undefined|NaN/);
    expect(xs.map((x) => x.special)).toEqual([...xs.map((x) => x.special)].sort((a, b) => Number(b) - Number(a)));
    clubOf(w, w.me).cash = 0; expect(prospects(w).every((x) => !w.clubs.some((c) => c.squad.includes(x.p.id)))).toBe(true);
  });
  it('stops while he is on an assignment, and when he is on the next opponent', () => {
    expect(onTalent(w)).toHaveLength(1); follow(w, w.clubs[0]!.squad[0]!); expect(onTalent(w)).toHaveLength(0); round(w); expect(w.spotted).toEqual({});
    w.scouts = []; expect(onTalent(w)).toHaveLength(1); scoutsOf(w)[0]!.duty = 'rivals'; expect(onTalent(w)).toHaveLength(0);
  });
  it('is right more often with a good eye', () => {
    const off = (eye: number): number => { const s = scoutsOf(w)[0]!; s.eye = eye; s.bold = 1; w.spotted = Object.fromEntries(Object.values(w.players).filter((p) => p.age <= PROSPECT).map((p) => [p.id, { n: 3, by: s.id }])); const xs = prospects(w); return xs.reduce((a, x) => a + x.p.ceiling, 0) / xs.length; };
    expect(off(0.95)).toBeGreaterThan(off(0.1));
  });
});
