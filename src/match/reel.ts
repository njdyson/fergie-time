/** A drill from the training ground, played again exactly as it went and put on tape for the pitch to show. */
import { FULL_H, FULL_W } from '../engine/pitch.ts';
import { hold, SMALL, type Turn } from '../world/ground.ts';
import { META, POS, write, type Chunk } from './live.ts';

export interface Reel { chunk: Chunk; /** what happened, and when */ said: Array<{ t: number; text: string }> }
/** Ticks to stand still after each go, so that you can see how it ended. */
const PAUSE = 9;

export function reelOf(turn: Turn): Reel {
  // a small pitch is marked out in the middle of the big one
  const dx = turn.work === 'small' ? 50 * (FULL_W - SMALL.w) : 0, dy = turn.work === 'small' ? 50 * (FULL_H - SMALL.h) : 0, match = turn.work === 'game' || turn.work === 'small';
  let size = 2000;
  const c: Chunk = { epoch: 0, from: 1, n: 0, pos: new Int16Array(size * POS), meta: new Uint8Array(size * META), events: [], thoughts: [], samples: [] }, said: Reel['said'] = [];
  hold(turn, (S, words) => {
    for (let i = 0; i < (words === undefined || match ? 1 : PAUSE); i++) {
      if (c.n + 1 >= size) { size *= 2; const p = new Int16Array(size * POS), m = new Uint8Array(size * META); p.set(c.pos); m.set(c.meta); c.pos = p; c.meta = m; }
      write(S, c);
      if (dx) { const o = (c.n - 1) * POS; c.pos[o]! += dx; c.pos[o + 1]! += dy; for (let k = 3; k < 47; k += 2) { c.pos[o + k]! += dx; c.pos[o + k + 1]! += dy; } }
    }
    if (words) said.push({ t: c.n - (match ? 0 : PAUSE - 1), text: words });
  });
  return { chunk: c, said };
}
