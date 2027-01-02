/**
 * Ways of playing nobody can work out by judging one decision at a time. A patient pass pays three passes later, and a
 * back line is only as good as what the other side can do about it. So these are learned by lab/evolve.ts the hard way:
 * sides that lean a little differently meet thousands of times, and the leanings that win are kept. Every player starts
 * from them; his own habits, character and orders come on top.
 */
export const WAYS = {
  /** Leaning towards short, as a log: what the odds alone do not tell him. */
  like_short: 0.2152,
  /** Leaning towards long, as a log: what the odds alone do not tell him. */
  like_long: 0.262,
  /** Leaning towards switch, as a log: what the odds alone do not tell him. */
  like_switch: 0.236,
  /** Leaning towards through, as a log: what the odds alone do not tell him. */
  like_through: 0.2233,
  /** Leaning towards cross, as a log: what the odds alone do not tell him. */
  like_cross: 1.758,
  /** Leaning towards throw, as a log: what the odds alone do not tell him. */
  like_throw: -0.3234,
  /** Leaning towards carry, as a log: what the odds alone do not tell him. */
  like_carry: 2.052,
  /** Leaning towards takeOn, as a log: what the odds alone do not tell him. */
  like_takeOn: -0.832,
  /** Leaning towards hold, as a log: what the odds alone do not tell him. */
  like_hold: 0.06091,
  /** Leaning towards trap, as a log: what the odds alone do not tell him. */
  like_trap: 0.3659,
  /** Leaning towards shot, as a log: what the odds alone do not tell him. */
  like_shot: -0.3824,
  /** Leaning towards far, as a log: what the odds alone do not tell him. */
  like_far: -0.04573,
  /** Leaning towards header, as a log: what the odds alone do not tell him. */
  like_header: 0.2136,
  /** Leaning towards headerPass, as a log: what the odds alone do not tell him. */
  like_headerPass: -0.5055,
  /** Leaning towards clear, as a log: what the odds alone do not tell him. */
  like_clear: 1.383,
  /** How much more a big promise tempts him than it has proved to mean. */
  bold: 0.181,
  /** How much more he makes of a promise where the ball is already worth a lot. */
  settle: -0.2216,
  /** How much more he makes of getting further up the pitch than it is worth. */
  forward: 0.2602,
  /** How much sooner he wants rid of it with men round him, and how much longer he keeps it without, as a log. */
  release: 3.143,
  /** How much he minds losing it, as a log. */
  wary: 1.619,
  /** Going to the man on the ball, as a log. */
  press: 2.402,
  /** Backing up the man who goes. */
  cover: 0.3789,
  /** Picking a man up. */
  mark: -0.931,
  /** Minding the place he would leave. */
  hole: 0.3011,
  /** How far off its own goal the back line stands, in metres. */
  lineBase: 8.744,
  /** And how much further for each metre the ball is away. */
  lineRise: 0.6481,
  /** How far goal side of the ball the midfield gets. */
  behind: 12.06,
  /** How much of the way back the forwards come. */
  front: 0.8683,
  /** Metres from the back line to the front one. */
  depth: 32.74,
  /** Metres across the lot of them. */
  width: 31.97,
  /** How hard a man runs who is the wrong side of the ball. */
  hurry: 0.822,
  /** What it is worth to be there for a pass, wherever it is. */
  pocket: 0.002094,
  /** Getting into the box, as a log. */
  box: 1.815,
  /** Running in behind, as a log. */
  run: 1.109,
  /** Minding his place when his side has it, as a log. */
  leave: 0.1907,
  /** How many metres further up everyone goes with the ball. */
  up: 10.64,
  /** How much wider they stand with it. */
  spread: -0.04303,
};
export type Ways = typeof WAYS;
/** What each side plays by. The same for both, except in the lab. */
export const ways: [Ways, Ways] = [WAYS, WAYS];
