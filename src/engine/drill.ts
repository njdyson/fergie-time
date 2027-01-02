import type { Act, Side } from './types.ts';
/**
 * In practice matches a man now and then does a job just to see, and keeps at it for a moment. It is the only fair way
 * to learn what each job brings: men go where the danger is, so the jobs they choose always look as if they fail.
 * Each job on offer comes with what it promised, and what leaving his place might cost.
 */
export type Offer = [act: Act, who: number, parts: number[], hole: number, x?: number, y?: number];
export interface Drilled { t: number; side: Side; did: number; on: Offer[]; now: number; x: number; ball: boolean }
/** How often (never, in a real match), whether it is the side with the ball that is trying things, and what was tried. */
export const drill: { rate: number; ball: boolean; log: Drilled[] } = { rate: 0, ball: false, log: [] };
/** Tenths of a second he keeps at it. */
export const KEEP_AT = 15;
