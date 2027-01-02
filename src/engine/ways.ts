/**
 * Ways of playing nobody can work out by judging one decision at a time. A patient pass pays three passes later, and a
 * back line is only as good as what the other side can do about it. So these are learned by lab/evolve.ts the hard way:
 * sides that lean a little differently meet thousands of times, and the leanings that win are kept. Every player starts
 * from them; his own habits, character and orders come on top.
 */
export const WAYS = {
  /** Leaning towards short, as a log: what the odds alone do not tell him. */
  like_short: 0.5,
  /** Leaning towards long, as a log: what the odds alone do not tell him. */
  like_long: 0.25,
  /** Leaning towards switch, as a log: what the odds alone do not tell him. */
  like_switch: 0.09993,
  /** Leaning towards through, as a log: what the odds alone do not tell him. */
  like_through: -0.3132,
  /** Leaning towards cross, as a log: what the odds alone do not tell him. */
  like_cross: 2.5,
  /** Leaning towards throw, as a log: what the odds alone do not tell him. */
  like_throw: 0.2671,
  /** Leaning towards carry, as a log: what the odds alone do not tell him. */
  like_carry: 1.6,
  /** Leaning towards takeOn, as a log: what the odds alone do not tell him. */
  like_takeOn: -0.3524,
  /** Leaning towards hold, as a log: what the odds alone do not tell him. */
  like_hold: 0.06693,
  /** Leaning towards trap, as a log: what the odds alone do not tell him. */
  like_trap: 0.4396,
  /** Leaning towards shot, as a log: what the odds alone do not tell him. */
  like_shot: 0.1821,
  /** Leaning towards far, as a log: what the odds alone do not tell him. */
  like_far: 0.3861,
  /** Leaning towards header, as a log: what the odds alone do not tell him. */
  like_header: 0.07998,
  /** Leaning towards headerPass, as a log: what the odds alone do not tell him. */
  like_headerPass: -0.6808,
  /** Leaning towards clear, as a log: what the odds alone do not tell him. */
  like_clear: 1.108,
  /** How much more a big promise tempts him than it has proved to mean. */
  bold: 0.2947,
  /** How much more he makes of a promise where the ball is already worth a lot. */
  settle: -0.1554,
  /** How much more he makes of getting further up the pitch than it is worth. */
  forward: 0.6176,
  /** How much sooner he wants rid of it with men round him, and how much longer he keeps it without, as a log. */
  release: 2.828,
  /** How much he minds losing it, as a log. */
  wary: 1.529,
  /** Going to the man on the ball, as a log. */
  press: 1.491,
  /** Backing up the man who goes. */
  cover: 0.5035,
  /** Picking a man up. */
  mark: -0.5037,
  /** Minding the place he would leave. */
  hole: 0.6509,
  /** How far off its own goal the back line stands, in metres. */
  lineBase: 4.294,
  /** And how much further for each metre the ball is away. */
  lineRise: 0.6376,
  /** How far goal side of the ball the midfield gets. */
  behind: 11.17,
  /** How much of the way back the forwards come. */
  front: 1,
  /** Metres from the back line to the front one. */
  depth: 36.38,
  /** Metres across the lot of them. */
  width: 33.3,
  /** How hard a man runs who is the wrong side of the ball. */
  hurry: 0.8,
  /** What it is worth to be there for a pass, wherever it is. */
  pocket: 0.009007,
  /** Getting into the box, as a log. */
  box: 2.3,
  /** Running in behind, as a log. */
  run: 0.1,
  /** Minding his place when his side has it, as a log. */
  leave: -0.4761,
  /** How many metres further up everyone goes with the ball. */
  up: 2.5,
  /** How much wider they stand with it. */
  spread: 0.2,
  /** How much less he fancies hanging on for each second after the first few, with somebody near, as a log. */
  linger: 0.55,
};
export type Ways = typeof WAYS;
/** What each side plays by. The same for both, except in the lab. */
export const ways: [Ways, Ways] = [WAYS, WAYS];
