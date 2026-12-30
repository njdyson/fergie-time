/** Twelve yards, a goalkeeper and your own thoughts. */
import { chance, gauss, rand, type Rng } from './rng.ts';
import type { MatchState, MP, Side } from './types.ts';
import { clamp, sig } from './pitch.ts';

export interface SpotKick { side: Side; id: string; name: string; scored: boolean; how: 'in' | 'saved' | 'wide' | 'over' | 'post' }

/** Nerve matters more than technique here, and more with every kick. */
function kick(r: Rng, p: MP, k: MP | undefined, heat: number): SpotKick['how'] {
  const calm = 0.55 * p.md.nerve + 0.3 * p.md.composure + 0.15 * (0.5 + 0.5 * p.conf);
  const strike = 0.55 * p.sk.finishing + 0.3 * p.sk.technique + 0.15 * p.sk.longShots;
  const shaky = clamp(0.055 + 0.17 * heat * (1 - calm) + 0.1 * (0.6 - strike) + 0.04 * (1 - p.energy), 0.02, 0.45);
  if (chance(r, shaky * 0.75)) return rand(r) < 0.45 ? 'over' : rand(r) < 0.6 ? 'wide' : 'post';
  const keep = k ? 0.35 * k.sk.reflexes + 0.3 * k.sk.oneOnOne + 0.2 * k.sk.agility + 0.15 * k.md.nerve : 0.2;
  const stop = sig(-1.75 + 2.6 * (keep - 0.55) - 2.2 * (strike - 0.55) - 1.1 * (calm - 0.5) + gauss(r) * 0.25);
  return chance(r, stop) ? 'saved' : 'in';
}

export function shootout(S: MatchState): { score: [number, number]; kicks: SpotKick[] } {
  const r = S.rng, kicks: SpotKick[] = [], score: [number, number] = [0, 0], taken: [number, number] = [0, 0];
  const order = ([0, 1] as const).map((s) => S.P.filter((p) => p.side === s && !p.off)
    .sort((a, b) => (b.sk.finishing + 0.8 * b.md.nerve + 0.3 * b.md.ego) - (a.sk.finishing + 0.8 * a.md.nerve + 0.3 * a.md.ego)));
  const keeper = ([0, 1] as const).map((s) => S.P.find((p) => p.side === s && !p.off && p.pos === 'GK'));
  const first: Side = rand(r) < 0.5 ? 0 : 1;
  for (let n = 0; n < 60; n++) {
    const side = (n % 2 === 0 ? first : 1 - first) as Side;
    const men = order[side]!;
    const p = men[taken[side] % men.length]!;
    const must = score[1 - side]! - score[side] >= Math.max(1, 5 - taken[side]);
    const how = kick(r, p, keeper[1 - side], clamp(0.45 + 0.09 * taken[side] + (must ? 0.25 : 0), 0, 1));
    taken[side]++;
    if (how === 'in') score[side]++;
    kicks.push({ side, id: p.id, name: p.name, scored: how === 'in', how });
    const left0 = Math.max(0, 5 - taken[0]), left1 = Math.max(0, 5 - taken[1]);
    if (taken[0] <= 5 && taken[1] <= 5 && (left0 + left1 > 0 || taken[0] !== taken[1])) {
      if (score[0] > score[1] + left1 || score[1] > score[0] + left0) break;
    } else if (taken[0] === taken[1] && score[0] !== score[1]) break;
  }
  return { score, kicks };
}
