import type { Feel, Pos, RoleId, Slot, Tactic } from './types.ts';

/** How a role bends off-ball behaviour. Numbers are leanings, not scripts. */
export interface RoleShape {
  name: string;
  blurb: string;
  /** metres added to attacking height */
  up: number;
  /** pull toward touchline (+) or infield (-), metres */
  wide: number;
  /** how far he will wander to find space, metres */
  roam: number;
  /** appetite for runs in behind */
  run: number;
  /** appetite for coming short */
  drop: number;
  /** arrives in the box */
  box: number;
  /** joins the press */
  press: number;
  /** on-ball leanings */
  through: number; carry: number; shoot: number; cross: number; long: number; hold: number;
}
const base: Omit<RoleShape, 'name' | 'blurb'> = {
  up: 0, wide: 0, roam: 6, run: 0, drop: 0, box: 0, press: 0, through: 0, carry: 0, shoot: 0, cross: 0, long: 0, hold: 0,
};
export const ROLES: Record<RoleId, RoleShape> = {
  keeper: { ...base, name: 'Keeper', blurb: 'Stays home and makes saves.' },
  sweeperKeeper: { ...base, name: 'Sweeper keeper', blurb: 'Starts high, cleans up behind the line and passes out.', up: 5, long: -0.15 },
  stopper: { ...base, name: 'Stopper', blurb: 'Defends first and gives it simply.', roam: 3, long: 0.1, carry: -0.35, through: -0.3 },
  ballPlayer: { ...base, name: 'Ball player', blurb: 'Steps out with the ball and passes through lines.', up: 2, roam: 5, through: 0.2, carry: 0.25, long: 0.1 },
  fullBack: { ...base, name: 'Full back', blurb: 'Supports play but minds the space behind.', up: 2, roam: 6, cross: 0.05 },
  wingBack: { ...base, name: 'Wing back', blurb: 'Bombs on, overlaps and crosses.', up: 11, wide: 3, roam: 9, run: 0.35, cross: 0.3, carry: 0.15, box: 0.05 },
  invertedBack: { ...base, name: 'Inverted back', blurb: 'Tucks into midfield when you have the ball.', up: 6, wide: -13, roam: 6, drop: 0.2, cross: -0.4 },
  anchor: { ...base, name: 'Anchor', blurb: 'Sits in front of the defence and screens.', up: -4, roam: 4, carry: -0.3, shoot: -0.3, press: -0.1 },
  deepPlaymaker: { ...base, name: 'Deep playmaker', blurb: 'Wants every ball and picks passes from deep.', up: -3, roam: 10, drop: 0.45, through: 0.25, long: 0.2, shoot: -0.15 },
  boxToBox: { ...base, name: 'Box to box', blurb: 'Gets up, gets back, arrives late in the area.', up: 3, roam: 9, run: 0.35, box: 0.62, press: 0.2, shoot: 0.1 },
  carrier: { ...base, name: 'Ball carrier', blurb: 'Drives at people from midfield.', up: 2, roam: 8, run: 0.15, carry: 0.45, box: 0.35, shoot: 0.1 },
  playmaker: { ...base, name: 'Playmaker', blurb: 'Drifts between the lines looking for the killer pass.', up: 2, roam: 14, drop: 0.25, through: 0.4, hold: 0.1, box: 0.35, shoot: 0.1 },
  winger: { ...base, name: 'Winger', blurb: 'Hugs the line, beats his man and crosses.', up: 3, wide: 4, roam: 7, run: 0.4, cross: 0.35, carry: 0.25, box: 0.42 },
  insideForward: { ...base, name: 'Inside forward', blurb: 'Starts wide, cuts in and shoots.', up: 5, wide: -5, roam: 9, run: 0.65, box: 0.72, shoot: 0.3, cross: -0.2, carry: 0.2 },
  wideMid: { ...base, name: 'Wide midfielder', blurb: 'Keeps the shape and works both ways.', roam: 6, cross: 0.15, press: 0.15, box: 0.3, run: 0.15 },
  targetMan: { ...base, name: 'Target man', blurb: 'Goes up for the long one and holds it up.', up: 1, roam: 6, hold: 0.45, drop: 0.25, box: 0.6, run: -0.2 },
  poacher: { ...base, name: 'Poacher', blurb: 'Lives on the last shoulder.', up: 5, roam: 6, run: 0.62, box: 0.7, shoot: 0.1, drop: -0.35 },
  falseNine: { ...base, name: 'False nine', blurb: 'Drops off and drags defenders with him.', up: -8, roam: 13, drop: 0.7, through: 0.35, box: 0.25 },
  pressForward: { ...base, name: 'Pressing forward', blurb: 'First line of defence.', up: 1, roam: 7, run: 0.45, box: 0.5, press: 0.6 },
};

export const ROLES_FOR: Record<Pos, RoleId[]> = {
  GK: ['keeper', 'sweeperKeeper'],
  CB: ['stopper', 'ballPlayer'],
  LB: ['fullBack', 'wingBack', 'invertedBack'],
  RB: ['fullBack', 'wingBack', 'invertedBack'],
  DM: ['anchor', 'deepPlaymaker', 'boxToBox'],
  CM: ['boxToBox', 'deepPlaymaker', 'carrier', 'playmaker', 'anchor'],
  AM: ['playmaker', 'carrier', 'poacher', 'boxToBox'],
  LM: ['wideMid', 'winger', 'insideForward'],
  RM: ['wideMid', 'winger', 'insideForward'],
  LW: ['insideForward', 'winger', 'wideMid'],
  RW: ['insideForward', 'winger', 'wideMid'],
  ST: ['poacher', 'targetMan', 'pressForward', 'falseNine'],
};

// ── Formations ──────────────────────────────────────────────────────────────

type Raw = [Pos, RoleId, number, number, number?, number?];
/** pos, role, x, y in possession; optional x, y out of possession (x: 0 back line .. 1 front line). */
const OX: Record<Pos, number> = { GK: 0, CB: 0, LB: 0.03, RB: 0.03, DM: 0.3, CM: 0.44, AM: 0.7, LM: 0.48, RM: 0.48, LW: 0.68, RW: 0.68, ST: 1 };
const f = (rows: Raw[]): Slot[] => rows.map(([pos, role, x, y, ox, oy]) => ({
  pos, role, x, y, ox: ox ?? OX[pos], oy: oy ?? (pos === 'LB' || pos === 'LM' || pos === 'LW' ? Math.max(y, 0.1) : pos === 'RB' || pos === 'RM' || pos === 'RW' ? Math.min(y, 0.9) : y),
}));

export const FORMATIONS: Record<string, Slot[]> = {
  '4-4-2': f([
    ['GK', 'keeper', 0.06, 0.5], ['LB', 'fullBack', 0.38, 0.12], ['CB', 'stopper', 0.29, 0.38], ['CB', 'ballPlayer', 0.29, 0.62], ['RB', 'fullBack', 0.38, 0.88],
    ['LM', 'winger', 0.6, 0.1], ['CM', 'boxToBox', 0.5, 0.4], ['CM', 'deepPlaymaker', 0.46, 0.6], ['RM', 'winger', 0.6, 0.9],
    ['ST', 'targetMan', 0.72, 0.42], ['ST', 'poacher', 0.75, 0.58],
  ]),
  '4-3-3': f([
    ['GK', 'sweeperKeeper', 0.06, 0.5], ['LB', 'wingBack', 0.4, 0.12], ['CB', 'stopper', 0.29, 0.38], ['CB', 'ballPlayer', 0.29, 0.62], ['RB', 'fullBack', 0.38, 0.88],
    ['DM', 'anchor', 0.43, 0.5], ['CM', 'boxToBox', 0.54, 0.32], ['CM', 'playmaker', 0.54, 0.68],
    ['LW', 'insideForward', 0.7, 0.14], ['ST', 'poacher', 0.75, 0.5], ['RW', 'winger', 0.7, 0.86],
  ]),
  '4-2-3-1': f([
    ['GK', 'keeper', 0.06, 0.5], ['LB', 'fullBack', 0.38, 0.12], ['CB', 'stopper', 0.29, 0.38], ['CB', 'ballPlayer', 0.29, 0.62], ['RB', 'wingBack', 0.4, 0.88],
    ['DM', 'anchor', 0.44, 0.38, 0.36], ['DM', 'deepPlaymaker', 0.45, 0.62, 0.38],
    ['LW', 'insideForward', 0.66, 0.13, 0.55], ['AM', 'playmaker', 0.63, 0.5], ['RW', 'winger', 0.66, 0.87, 0.55], ['ST', 'poacher', 0.76, 0.5],
  ]),
  '3-5-2': f([
    ['GK', 'keeper', 0.06, 0.5], ['CB', 'stopper', 0.29, 0.27], ['CB', 'ballPlayer', 0.27, 0.5], ['CB', 'stopper', 0.29, 0.73],
    ['LB', 'wingBack', 0.5, 0.08, 0.1], ['CM', 'boxToBox', 0.5, 0.33], ['DM', 'anchor', 0.42, 0.5], ['CM', 'carrier', 0.52, 0.67], ['RB', 'wingBack', 0.5, 0.92, 0.1],
    ['ST', 'targetMan', 0.73, 0.42], ['ST', 'poacher', 0.75, 0.58],
  ]),
  '5-3-2': f([
    ['GK', 'keeper', 0.06, 0.5], ['LB', 'wingBack', 0.45, 0.08, 0.02], ['CB', 'stopper', 0.28, 0.28], ['CB', 'stopper', 0.26, 0.5], ['CB', 'ballPlayer', 0.28, 0.72], ['RB', 'wingBack', 0.45, 0.92, 0.02],
    ['CM', 'boxToBox', 0.54, 0.3], ['DM', 'anchor', 0.43, 0.5], ['CM', 'carrier', 0.55, 0.7],
    ['ST', 'targetMan', 0.7, 0.42], ['ST', 'poacher', 0.74, 0.58],
  ]),
  '4-1-4-1': f([
    ['GK', 'keeper', 0.06, 0.5], ['LB', 'fullBack', 0.37, 0.12], ['CB', 'stopper', 0.28, 0.38], ['CB', 'stopper', 0.28, 0.62], ['RB', 'fullBack', 0.37, 0.88],
    ['DM', 'anchor', 0.41, 0.5, 0.26], ['LM', 'wideMid', 0.6, 0.12, 0.54], ['CM', 'boxToBox', 0.54, 0.36, 0.54], ['CM', 'deepPlaymaker', 0.52, 0.64, 0.54], ['RM', 'wideMid', 0.6, 0.88, 0.54],
    ['ST', 'targetMan', 0.73, 0.5],
  ]),
  '3-4-3': f([
    ['GK', 'sweeperKeeper', 0.06, 0.5], ['CB', 'ballPlayer', 0.3, 0.27], ['CB', 'stopper', 0.27, 0.5], ['CB', 'ballPlayer', 0.3, 0.73],
    ['LM', 'wideMid', 0.55, 0.07, 0.3, 0.05], ['CM', 'boxToBox', 0.5, 0.4], ['CM', 'deepPlaymaker', 0.48, 0.6], ['RM', 'wideMid', 0.55, 0.93, 0.3, 0.95],
    ['LW', 'insideForward', 0.71, 0.2, 0.85, 0.28], ['ST', 'pressForward', 0.75, 0.5], ['RW', 'insideForward', 0.71, 0.8, 0.85, 0.72],
  ]),
  '4-4-2 diamond': f([
    ['GK', 'keeper', 0.06, 0.5], ['LB', 'wingBack', 0.42, 0.1], ['CB', 'stopper', 0.29, 0.38], ['CB', 'stopper', 0.29, 0.62], ['RB', 'wingBack', 0.42, 0.9],
    ['DM', 'anchor', 0.41, 0.5], ['CM', 'boxToBox', 0.52, 0.29], ['CM', 'carrier', 0.52, 0.71], ['AM', 'playmaker', 0.63, 0.5],
    ['ST', 'pressForward', 0.74, 0.4], ['ST', 'poacher', 0.75, 0.6],
  ]),
};

export function makeTactic(formation: string, over: Partial<Tactic> = {}): Tactic {
  return {
    name: formation,
    slots: (FORMATIONS[formation] ?? FORMATIONS['4-4-2']!).map((s) => ({ ...s })),
    mentality: 0.5, line: 0.5, press: 0.5, counterPress: 0.5, width: 0.5, tempo: 0.5, direct: 0.5, compact: 0.5,
    marking: 0.5, focus: 'mixed', corners: 'far', offsideTrap: false, wasteTime: false,
    ...over,
  };
}

const NEAR: Record<Pos, Partial<Record<Pos, number>>> = {
  GK: {},
  CB: { DM: 0.6, LB: 0.62, RB: 0.62 },
  LB: { LM: 0.72, RB: 0.7, CB: 0.62, LW: 0.5, DM: 0.45 },
  RB: { RM: 0.72, LB: 0.7, CB: 0.62, RW: 0.5, DM: 0.45 },
  DM: { CM: 0.86, CB: 0.62, AM: 0.5, LB: 0.45, RB: 0.45 },
  CM: { DM: 0.86, AM: 0.82, LM: 0.6, RM: 0.6 },
  AM: { CM: 0.82, LW: 0.72, RW: 0.72, ST: 0.68, LM: 0.62, RM: 0.62, DM: 0.5 },
  LM: { LW: 0.9, RM: 0.8, LB: 0.68, CM: 0.6, AM: 0.62, RW: 0.7 },
  RM: { RW: 0.9, LM: 0.8, RB: 0.68, CM: 0.6, AM: 0.62, LW: 0.7 },
  LW: { LM: 0.9, RW: 0.85, ST: 0.68, AM: 0.72, RM: 0.7 },
  RW: { RM: 0.9, LW: 0.85, ST: 0.68, AM: 0.72, LM: 0.7 },
  ST: { AM: 0.66, LW: 0.66, RW: 0.66 },
};
export const ALL_POS = Object.keys(OX) as Pos[];
/** What knowing one position is worth in another. */
export const carriesOver = (from: Pos, to: Pos): number => (from === to ? 1 : NEAR[from][to] ?? (from === 'GK' || to === 'GK' ? 0.05 : 0.28));
/** 0..1 how at home a player with these positions is in a slot, if nobody has kept count. */
export function fitFor(have: readonly Pos[], want: Pos): number {
  let best = want === 'GK' || have[0] === 'GK' ? 0.05 : 0.28;
  have.forEach((h, i) => {
    const v = h === want ? 1 - i * 0.03 : (NEAR[h][want] ?? 0) * (1 - i * 0.05);
    if (v > best) best = v;
  });
  return best;
}

/** 0..1 how at home he is in a position: by what he has played, or failing that by what he is known as. */
export const atHome = (q: { pos: readonly Pos[]; feel?: Feel }, want: Pos): number => q.feel?.[want] ?? fitFor(q.pos, want);

/** Where each position usually stands, with the ball and without it. What a man's feet remember when he is asked to play somewhere else. */
export const USUAL_SPOT = Object.fromEntries(ALL_POS.map((pos) => {
  const all = Object.values(FORMATIONS).flat().filter((s) => s.pos === pos), mean = (k: 'x' | 'y' | 'ox' | 'oy'): number => all.reduce((a, s) => a + s[k], 0) / all.length;
  return [pos, { x: mean('x'), y: mean('y'), ox: mean('ox'), oy: mean('oy') }];
})) as Record<Pos, { x: number; y: number; ox: number; oy: number }>;
/** Which touchline he is used to having beside him: -1 the left, 1 the right, 0 neither. */
export const flankOf = (pos: Pos): number => (pos[0] === 'L' ? -1 : pos[0] === 'R' ? 1 : 0);
