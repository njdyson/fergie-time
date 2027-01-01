/**
 * Ways of playing nobody can work out by judging one decision at a time. A patient pass pays three passes later, and a
 * back line is only as good as what the other side can do about it. So these are learned by lab/evolve.ts the hard way:
 * sides that lean a little differently meet thousands of times, and the leanings that win are kept. Every player starts
 * from them; his own habits, character and orders come on top.
 */
export const WAYS = {
  /** Leaning towards short, as a log: what the odds alone do not tell him. */
  like_short: 0.4313,
  /** Leaning towards long, as a log: what the odds alone do not tell him. */
  like_long: -0.21,
  /** Leaning towards switch, as a log: what the odds alone do not tell him. */
  like_switch: -0.2278,
  /** Leaning towards through, as a log: what the odds alone do not tell him. */
  like_through: -0.0548,
  /** Leaning towards cross, as a log: what the odds alone do not tell him. */
  like_cross: 0.8997,
  /** Leaning towards throw, as a log: what the odds alone do not tell him. */
  like_throw: -0.2798,
  /** Leaning towards carry, as a log: what the odds alone do not tell him. */
  like_carry: 1.454,
  /** Leaning towards takeOn, as a log: what the odds alone do not tell him. */
  like_takeOn: -0.2327,
  /** Leaning towards hold, as a log: what the odds alone do not tell him. */
  like_hold: -0.1255,
  /** Leaning towards trap, as a log: what the odds alone do not tell him. */
  like_trap: 0.3956,
  /** Leaning towards shot, as a log: what the odds alone do not tell him. */
  like_shot: -0.002308,
  /** Leaning towards far, as a log: what the odds alone do not tell him. */
  like_far: 0.3692,
  /** Leaning towards header, as a log: what the odds alone do not tell him. */
  like_header: -0.08496,
  /** Leaning towards headerPass, as a log: what the odds alone do not tell him. */
  like_headerPass: 0.1091,
  /** Leaning towards clear, as a log: what the odds alone do not tell him. */
  like_clear: -0.01858,
  /** How much more a big promise tempts him than it has proved to mean. */
  bold: 0.06361,
  /** How much more he makes of a promise where the ball is already worth a lot. */
  settle: 0.03474,
  /** How much more he makes of getting further up the pitch than it is worth. */
  forward: 0.2927,
  /** How much he minds losing it, as a log. */
  wary: 0.2157,
  /** Going to the man on the ball, as a log. */
  press: 0.659,
  /** Backing up the man who goes. */
  cover: -0.494,
  /** Picking a man up. */
  mark: -0.2579,
  /** Minding the place he would leave. */
  hole: -0.8126,
  /** How far off its own goal the back line stands, in metres. */
  lineBase: 4.949,
  /** And how much further for each metre the ball is away. */
  lineRise: 0.4468,
  /** How far goal side of the ball the midfield gets. */
  behind: 12.85,
  /** How much of the way back the forwards come. */
  front: 1,
  /** Metres from the back line to the front one. */
  depth: 30.13,
  /** Metres across the lot of them. */
  width: 36.69,
  /** How hard a man runs who is the wrong side of the ball. */
  hurry: 0.854,
  /** What it is worth to be there for a pass, wherever it is. */
  pocket: 0.01061,
  /** Getting into the box, as a log. */
  box: 0.5668,
  /** Running in behind, as a log. */
  run: -0.2214,
  /** Minding his place when his side has it, as a log. */
  leave: 0.1182,
  /** How many metres further up everyone goes with the ball. */
  up: 3.058,
  /** How much wider they stand with it. */
  spread: 0.004122,
};
export type Ways = typeof WAYS;
/** What each side plays by. The same for both, except in the lab. */
export const ways: [Ways, Ways] = [WAYS, WAYS];
