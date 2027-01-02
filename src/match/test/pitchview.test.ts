import { afterEach, describe, expect, it, vi } from 'vitest';
import { PitchView } from '../pitchview.ts';
import { META, POS } from '../live.ts';
import type { Tape } from '../tape.ts';

/** A canvas that draws nothing, but remembers how the picture was last laid out. */
function canvas(w: number, h: number): { cv: HTMLCanvasElement; spot: (x: number, y: number) => [number, number] } {
  let m = [1, 0, 0, 1, 0, 0];
  const g = new Proxy({} as Record<string, unknown>, { get: (o, k: string) => (k === 'setTransform' ? (...a: number[]) => { m = a; } : k === 'measureText' ? () => ({ width: 3 }) : k === 'createRadialGradient' ? () => ({ addColorStop: () => undefined }) : k in o ? o[k] : () => undefined), set: (o, k: string, v) => { o[k] = v; return true; } });
  const cv = { clientWidth: w, clientHeight: h, width: 0, height: 0, getContext: () => g, getBoundingClientRect: () => ({ left: 0, top: 0, width: w, height: h }) } as unknown as HTMLCanvasElement;
  return { cv, spot: (x, y) => [m[0]! * x + m[2]! * y + m[4]!, m[1]! * x + m[3]! * y + m[5]!] };
}
/** Twenty-two men along the pitch, with the ball in the middle. */
function still(): Tape {
  const pos = new Int16Array(POS * 4), at = (i: number): [number, number] => [5 + i * 4.4, 8 + ((i * 17) % 52)];
  for (let t = 0; t < 4; t++) { pos.set([5250, 3400, 0], t * POS); for (let i = 0; i < 22; i++) { const [x, y] = at(i); pos.set([x * 100, y * 100], t * POS + 3 + i * 2); } }
  return { n: 3, pos, meta: new Uint8Array(META * 4), owner: () => -1, thoughtAt: () => null, homeRight: () => true } as unknown as Tape;
}
const look = { kits: [{ body: '#fff', trim: '#000', ink: '#000' }, { body: '#000', trim: '#fff', ink: '#fff' }] as never, names: () => ({ num: 1, name: 'A' }), minds: false, legs: null, watch: 0, focus: -1 };

describe('the pitch from above', () => {
  afterEach(() => vi.unstubAllGlobals());
  for (const upright of [false, true]) it(`finds the man under a finger ${upright ? 'on end' : 'lying down'}`, () => {
    vi.stubGlobal('window', { devicePixelRatio: 1 }); vi.stubGlobal('document', { createElement: () => canvas(1, 1).cv });
    const { cv, spot } = canvas(upright ? 400 : 1150, upright ? 620 : 800), v = new PitchView(cv), tape = still();
    v.draw(tape, 1, 0.1, { ...look, upright });
    for (let i = 0; i < 22; i++) expect(v.manAt(...spot(tape.pos[POS + 3 + i * 2]! / 100, tape.pos[POS + 4 + i * 2]! / 100))).toBe(i);
    // the whole pitch is in view, and on end the right-hand goal is at the top
    const [l, r] = [spot(0, 34), spot(105, 34)];
    if (upright) { expect(r[1]).toBeLessThan(l[1]); expect(r[1]).toBeGreaterThanOrEqual(0); expect(l[1]).toBeLessThanOrEqual(620); expect(spot(50, 68)[0]).toBeGreaterThan(spot(50, 0)[0]); } else expect(r[0]).toBeGreaterThan(l[0]);
  });
});
