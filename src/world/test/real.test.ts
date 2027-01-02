import { describe, expect, it } from 'vitest';
import { makeRng } from '../../engine/rng.ts';
import { BELOW, clubName, outside } from '../elsewhere.ts';
import { dealFaces, portrait } from '../faces.ts';
import { makeName, NATIONS, nationName } from '../names.ts';
import { rate } from '../player.ts';
import { openReal } from '../real.ts';
import { cupName, leagues } from '../types.ts';
import { createWorld } from '../world.ts';

const made = () => { const w = createWorld('file', 'x'); w.called = { leagues: ['Top', 'Next'], cup: 'The Pot', others: { t9: 'Elsewhere Town' } }; return w; };

describe('a world from a file', () => {
  it('has names of its own, and an invented one has the usual', () => {
    const w = made(), plain = createWorld('file', 'x');
    expect([...leagues(w), cupName(w), clubName(w, 't9')]).toEqual(['Top', 'Next', 'The Pot', 'Elsewhere Town']);
    expect([...leagues(plain), cupName(plain), clubName(plain, 't9')]).toEqual(['First Division', 'Second Division', 'League Cup', 'Another club']);
  });
  it('has the same people in every career, and its own fixtures and futures', () => {
    const file = JSON.stringify(made()), open = (seed: string) => openReal(JSON.parse(file) as ReturnType<typeof made>, seed, 'Me'), a = open('a'), b = open('b');
    expect(JSON.stringify(open('a'))).toBe(JSON.stringify(a));
    const games = (w: typeof a): string => w.fixtures.map((f) => f.home + f.away).join();
    expect(games(a)).not.toBe(games(b)); expect(a.fixtures).toHaveLength(480); expect(new Set(a.fixtures.map((f) => f.id)).size).toBe(480);
    for (const p of Object.values(a.players)) { expect(b.players[p.id]!.skills).toEqual(p.skills); expect(p.ceiling).toBeGreaterThanOrEqual(Math.min(0.93, rate(p)) - 1e-9); }
    expect(Object.values(a.players).some((p) => p.age < 24 && p.ceiling !== b.players[p.id]!.ceiling)).toBe(true);
  });
  it('leaves the library to those who came without a portrait', () => {
    const w = made(), [p, q] = Object.values(w.players); delete p!.face; delete q!.face; p!.mug = '/mine.webp'; dealFaces(w);
    expect(portrait(p!)).toBe('/mine.webp'); expect(p!.face).toBeUndefined(); expect(portrait(q!)).toMatch(/^\/faces\//);
  });
  it('can have players from anywhere, though nobody is invented from just anywhere', () => {
    expect(new Set(NATIONS.map(nationName)).size).toBe(NATIONS.length); expect(NATIONS.length).toBeGreaterThan(90);
    const r = makeRng('n'), from = new Set(Array.from({ length: 3000 }, () => makeName(r).nation)); expect(from.size).toBe(22);
  });
  it('calls the clubs outside the two divisions by the names it came with, sellers and buyers too', () => {
    const w = createWorld('named', 'Tester'), id = BELOW[0]!.id, was = outside(w, id)!;
    w.called = { leagues: ['One', 'Two'], cup: 'Cup', others: { [id]: 'Somewhere Town' } };
    expect(outside(w, id)).toEqual({ ...was, name: 'Somewhere Town' });
  });
});
