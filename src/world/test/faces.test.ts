import { existsSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { dealFaces, FACES, faceGroup, portrait, stageOf } from '../faces.ts';
import { makePlayer } from '../player.ts';
import type { World } from '../types.ts';
import { createWorld } from '../world.ts';
import { makeRng } from '../../engine/rng.ts';

const all = (w: World) => Object.values(w.players);

describe('faces', () => {
  it('gives every man in a new career a face nobody else has', () => {
    const w = createWorld('faces', 'Tester'), faces = all(w).map((p) => p.face);
    expect(faces.every((f) => f !== undefined)).toBe(true);
    expect(new Set(faces).size).toBe(faces.length);
  });

  it('never uses a face twice in one career, even after its owner has gone', () => {
    const w = createWorld('gone', 'Tester'), r = makeRng('gone'), owner = new Map<number, string>();
    const note = (): void => { for (const p of all(w)) { if (p.face === undefined) continue; expect(owner.get(p.face) ?? p.id).toBe(p.id); owner.set(p.face, p.id); } };
    note();
    for (let year = 0; year < 10; year++) {
      for (const p of all(w).slice(0, 65)) delete w.players[p.id];
      for (let i = 0; i < 65; i++) { const p = makePlayer(r, { level: 0.5, pos: 'CM', age: 17, homeGrown: 2 }); p.id = `y${year}-${i}`; w.players[p.id] = p; }
      dealFaces(w); note();
    }
    expect(all(w).every((p) => p.face !== undefined)).toBe(true);
    expect(owner.size).toBe(w.faces!.length);
  });

  it('gives faces to a career saved before there were any, and leaves them alone after that', () => {
    const w = createWorld('old', 'Tester'); delete w.faces; for (const p of all(w)) delete p.face;
    dealFaces(w); const first = JSON.stringify(all(w).map((p) => p.face));
    expect(new Set(all(w).map((p) => p.face)).size).toBe(all(w).length);
    dealFaces(w); expect(JSON.stringify(all(w).map((p) => p.face))).toBe(first);
  });

  it('carries on without a picture when the library runs out', () => {
    const w = createWorld('full', 'Tester'), r = makeRng('full');
    for (let i = 0; i < FACES; i++) { const p = makePlayer(r, { level: 0.5, pos: 'CM', age: 17 }); p.id = `z${i}`; w.players[p.id] = p; }
    dealFaces(w); const got = all(w).map((p) => p.face).filter((f) => f !== undefined);
    expect(new Set(got).size).toBe(got.length); expect(portrait({ age: 17 })).toBeNull();
  });

  it('has a picture on disk for every man at every age he can be shown', () => {
    const w = createWorld('disk', 'Tester'), files = new Set(readdirSync('public/faces'));
    for (const p of all(w)) for (const age of [p.age, 23, 34]) if (age >= p.age) expect(existsSync(`public${portrait({ face: p.face, age })}`)).toBe(true);
    for (let i = 0; i < FACES; i++) expect(files.has(`${i}-2.webp`)).toBe(true);
    // boys are drawn as boys
    const boys = all(w).filter((p) => stageOf(p.age) === 0); expect(boys.filter((p) => portrait(p)!.endsWith('-0.webp')).length).toBe(boys.length);
  });

  it('fits the name', () => {
    expect(faceGroup({ nation: 'JPN', first: 'Ren', last: 'Sato', look: 5 })).toBe('asia');
    expect(faceGroup({ nation: 'FRA', first: 'Yanis', last: 'Moreau', look: 5 })).toBe('maghreb');
    expect(faceGroup({ nation: 'FRA', first: 'Hugo', last: 'Traoré', look: 5 })).toBe('black');
  });
});
