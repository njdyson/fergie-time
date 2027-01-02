/**
 * Ways of playing nobody can work out by judging one decision at a time. A patient pass pays three passes later, and a
 * back line is only as good as what the other side can do about it. So these are learned by lab/evolve.ts the hard way:
 * sides that lean a little differently meet thousands of times, and the leanings that win are kept. Every player starts
 * from them; his own habits, character and orders come on top.
 */
export const WAYS = {
  /** Leaning towards short, as a log: what the odds alone do not tell him. */
  like_short: 0.7165,
  /** Leaning towards long, as a log: what the odds alone do not tell him. */
  like_long: 0.111,
  /** Leaning towards switch, as a log: what the odds alone do not tell him. */
  like_switch: -0.1634,
  /** Leaning towards through, as a log: what the odds alone do not tell him. */
  like_through: 0.3195,
  /** Leaning towards cross, as a log: what the odds alone do not tell him. */
  like_cross: 0.7223,
  /** Leaning towards throw, as a log: what the odds alone do not tell him. */
  like_throw: -0.3972,
  /** Leaning towards carry, as a log: what the odds alone do not tell him. */
  like_carry: 0.439,
  /** Leaning towards takeOn, as a log: what the odds alone do not tell him. */
  like_takeOn: -0.09533,
  /** Leaning towards hold, as a log: what the odds alone do not tell him. */
  like_hold: -0.1307,
  /** Leaning towards trap, as a log: what the odds alone do not tell him. */
  like_trap: 0.2547,
  /** Leaning towards shot, as a log: what the odds alone do not tell him. */
  like_shot: 0.3533,
  /** Leaning towards far, as a log: what the odds alone do not tell him. */
  like_far: -0.05275,
  /** Leaning towards header, as a log: what the odds alone do not tell him. */
  like_header: -0.08266,
  /** Leaning towards headerPass, as a log: what the odds alone do not tell him. */
  like_headerPass: 0.0006306,
  /** Leaning towards clear, as a log: what the odds alone do not tell him. */
  like_clear: -0.1377,
  /** How much more a big promise tempts him than it has proved to mean. */
  bold: 0.1976,
  /** How much more he makes of a promise where the ball is already worth a lot. */
  settle: 0.1076,
  /** How much more he makes of getting further up the pitch than it is worth. */
  forward: 0.337,
  /** How much he minds losing it, as a log. */
  wary: 0.5654,
  /** Going to the man on the ball, as a log. */
  press: 1.496,
  /** Backing up the man who goes. */
  cover: -0.9294,
  /** Picking a man up. */
  mark: -0.1333,
  /** Minding the place he would leave. */
  hole: -1.224,
  /** How far off its own goal the back line stands, in metres. */
  lineBase: 5.879,
  /** And how much further for each metre the ball is away. */
  lineRise: 0.5111,
  /** How far goal side of the ball the midfield gets. */
  behind: 11.65,
  /** How much of the way back the forwards come. */
  front: 0.9282,
  /** Metres from the back line to the front one. */
  depth: 32.97,
  /** Metres across the lot of them. */
  width: 37.62,
  /** How hard a man runs who is the wrong side of the ball. */
  hurry: 0.777,
  /** What it is worth to be there for a pass, wherever it is. */
  pocket: 0.006137,
  /** Getting into the box, as a log. */
  box: 1.773,
  /** Running in behind, as a log. */
  run: 0.1415,
  /** Minding his place when his side has it, as a log. */
  leave: 0.5829,
  /** How many metres further up everyone goes with the ball. */
  up: 6.005,
  /** How much wider they stand with it. */
  spread: -0.05324,
};
export type Ways = typeof WAYS;
/** What each side plays by. The same for both, except in the lab. */
export const ways: [Ways, Ways] = [WAYS, WAYS];
