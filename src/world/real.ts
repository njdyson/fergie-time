/**
 * Careers with real clubs and players. None of them are in the game's own code: the whole world, on the day
 * such a career begins, comes from one private file that the owner of the site puts on the server
 * (docs/REAL.md). Opening it gives every career its own fixtures and its own luck.
 */
import { gauss, int, makeRng } from '../engine/rng.ts';
import { clamp } from '../engine/pitch.ts';
import { rate } from './player.ts';
import type { World } from './types.ts';
import { fixtures } from './world.ts';

export function openReal(w: World, seed: string, manager: string): World {
  w.seed = seed; w.manager = manager; w.rng = makeRng(seed);
  fixtures(w);
  for (const p of Object.values(w.players)) {
    p.look = int(w.rng, 0, 1e9);
    // how good he is now is known, and how good a young man will become is not
    if (p.age < 28) { const now = rate(p); p.ceiling = clamp(now + (28 - p.age) * 0.0145 * (0.4 + 0.9 * Math.abs(gauss(w.rng))), now, 0.93); }
  }
  return w;
}
