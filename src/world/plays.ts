/** Looking for men by where they play: the kind of position, and the side of the pitch. */
import type { Pos } from '../engine/types.ts';
import { groupOf, type Group } from './style.ts';

export type Side = '' | 'L' | 'R';
export const SIDES: Array<[Side, string]> = [['L', 'Left'], ['R', 'Right']];
/** The first of his positions that is what was asked for. Both have to be true of the same one, so a left back who can fill in at right wing is no right back. */
export const playsAt = (p: { pos: Pos[] }, g: Group | '', side: Side): Pos | undefined => p.pos.find((x) => (!g || groupOf(x) === g) && (!side || (x.length === 2 && x[0] === side)));
