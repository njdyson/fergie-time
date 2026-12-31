import { describe, expect, it } from 'vitest';
import { portrait } from '../faces.ts';
import { fullName } from '../names.ts';
import { assistantOf, fillStaff, scoutNo } from '../staff.ts';
import { SCOUTS } from '../scouting.ts';
import { createWorld, takeCharge } from '../world.ts';

const start = (seed: string) => { const w = createWorld(seed, 'Tester'); takeCharge(w, w.clubs[4]!.id); return w; };

describe('staff', () => {
  it('are named people with faces nobody else has', () => {
    const w = start('staff'), s = w.staff!, faces = [...s, ...Object.values(w.players)].map((x) => x.face);
    expect(s.map((x) => x.job)).toEqual(['assistant', 'coach', ...Array<string>(SCOUTS).fill('scout')]);
    expect(faces.every((f) => f !== undefined)).toBe(true);
    expect(new Set(faces).size).toBe(faces.length);
    for (const x of s) { expect(portrait({ face: x.face, age: 60 })).toMatch(/-2\.webp$/); expect(w.faces).toContain(x.face); }
    const names = [...s, ...Object.values(w.players)].map(fullName); expect(new Set(names).size).toBe(names.length);
    expect(scoutNo(w, 0)).toBe(s[2]); expect(scoutNo(w, 2)).toBe(s[4]);
  });

  it('join a career saved before there were any, and stay', () => {
    const w = start('old-staff'), dice = [...w.rng]; delete w.staff;
    fillStaff(w); const first = JSON.stringify(w.staff);
    expect(w.staff).toHaveLength(2 + SCOUTS); expect(w.rng).toEqual(dice);
    fillStaff(w); expect(JSON.stringify(w.staff)).toBe(first);
  });

  it('do not follow you to the next club', () => {
    const w = start('move'), was = assistantOf(w).id;
    takeCharge(w, w.clubs[9]!.id); expect(assistantOf(w).id).not.toBe(was);
  });
});
