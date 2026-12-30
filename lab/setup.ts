import { makeRng, rand, type Rng } from '../src/engine/rng.ts';
import { FORMATIONS, fitFor, makeTactic } from '../src/engine/roles.ts';
import type { MatchSetup, Pos, Squaddie, Tactic, TeamSheet } from '../src/engine/types.ts';
import { makePlayer, rate, type Player } from '../src/world/player.ts';

export function labTeam(seed: string, level: number, formation = '4-4-2', over: Partial<Tactic> = {}, auto = true): TeamSheet {
  const r = makeRng(seed);
  const tactic = makeTactic(formation, over);
  const xi = tactic.slots.map((s, i) => numbered(makePlayer(r, { level, pos: s.pos, age: 26 }), i + 1));
  const bench = (['GK', 'CB', 'LB', 'CM', 'DM', 'RW', 'ST', 'AM', 'ST'] as Pos[]).map((p, i) => numbered(makePlayer(r, { level: level - 0.04, pos: p, age: 25 }), 12 + i));
  return { id: seed, name: seed, tactic, xi, bench, autoManage: auto, managerBoldness: rand(r) };
}
const numbered = (p: Player, n: number): Player => { p.num = n; return p; };

export function labMatch(seed: string, home: TeamSheet, away: TeamSheet, crowd = 0.7): MatchSetup {
  const r: Rng = makeRng(`ref-${seed}`);
  return { seed, home, away, crowd, referee: { name: 'Ref', strict: 0.25 + 0.5 * rand(r), cards: 0.25 + 0.5 * rand(r), generous: 0.2 + 0.6 * rand(r) } };
}
export { FORMATIONS, fitFor, rate };
export type { Squaddie };
