import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { dealFaces, STAFF_FACES, staffPortrait } from '../faces.ts';
import { fullName } from '../names.ts';
import { assistantOf, coachOf, fillStaff, scoutNo, titleOf, watcher, youthCoachOf } from '../staff.ts';
import { SCOUTS } from '../scouting.ts';
import { createWorld, takeCharge } from '../world.ts';

const start = (seed: string) => { const w = createWorld(seed, 'Tester'); takeCharge(w, w.clubs[4]!.id); return w; };

describe('staff', () => {
  it('are named people, each with a face of his own from the staff pictures', () => {
    const w = start('staff'), s = w.staff!, faces = s.map((x) => x.face), dealt = [...w.faces!];
    expect(s.map((x) => x.job)).toEqual(['assistant', 'coach', 'coach', 'scout', 'scout']);
    expect(s.map((x) => x.duty)).toEqual([undefined, 'first', 'youth', 'talent', 'rivals']); expect(SCOUTS).toBe(2); expect(s.map((x) => titleOf(w, x))).toEqual(['Assistant manager', 'First-team coach', 'Youth coach', 'Talent scout', 'Opposition scout']);
    expect(new Set(faces).size).toBe(faces.length);
    for (const x of s) { expect(x.age).toBeGreaterThanOrEqual(35); expect(x.age).toBeLessThanOrEqual(70); }
    for (let i = 0; i < STAFF_FACES; i++) expect(existsSync(`public${staffPortrait(i)}`)).toBe(true);
    // the players' pictures are left to the players
    dealFaces(w); expect(w.faces).toEqual(dealt);
    const names = [...s, ...Object.values(w.players)].map(fullName); expect(new Set(names).size).toBe(names.length);
    expect(scoutNo(w, 0)).toBe(s[3]); expect(scoutNo(w, 1)).toBe(s[4]); expect(coachOf(w)).toBe(s[1]); expect(youthCoachOf(w)).toBe(s[2]); expect(watcher(w)).toBe(s[4]);
  });

  it('join a career saved before there were any, and stay', () => {
    const w = start('old-staff'), dice = [...w.rng]; delete w.staff;
    fillStaff(w); const first = JSON.stringify(w.staff);
    expect(w.staff).toHaveLength(5); expect(w.rng).toEqual(dice);
    fillStaff(w); expect(JSON.stringify(w.staff)).toBe(first);
  });

  it('do not follow you to the next club', () => {
    const w = start('move'), was = assistantOf(w).id, faces = w.staff!.map((s) => s.face);
    takeCharge(w, w.clubs[9]!.id); expect(assistantOf(w).id).not.toBe(was);
    expect(w.staff!.some((s) => faces.includes(s.face))).toBe(false);
  });
});
