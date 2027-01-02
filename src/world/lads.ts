/** Everybody the academy has shown us who has not been signed. On its own so that faces.ts can ask without knowing the rest. */
import type { Player } from './player.ts';
import type { World } from './types.ts';

export const ladsOf = (w: World): Player[] => Object.values(w.academy?.pots ?? {}).flatMap((pot) => pot.lads.map((l) => l.p));
