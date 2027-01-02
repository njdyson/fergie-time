/**
 * Ways of playing nobody can work out by judging one decision at a time. A patient pass pays three passes later, and a
 * back line is only as good as what the other side can do about it. So these are learned by lab/evolve.ts the hard way:
 * sides that lean a little differently meet thousands of times, and the leanings that win are kept. Every player starts
 * from them; his own habits, character and orders come on top.
 */
export const WAYS = {
  /** Leaning towards short, as a log: what the odds alone do not tell him. */
  like_short: 0.3852,
  /** Leaning towards long, as a log: what the odds alone do not tell him. */
  like_long: -0.08577,
  /** Leaning towards switch, as a log: what the odds alone do not tell him. */
  like_switch: -0.3422,
  /** Leaning towards through, as a log: what the odds alone do not tell him. */
  like_through: 0.1654,
  /** Leaning towards cross, as a log: what the odds alone do not tell him. */
  like_cross: 0.8044,
  /** Leaning towards throw, as a log: what the odds alone do not tell him. */
  like_throw: -0.5166,
  /** Leaning towards carry, as a log: what the odds alone do not tell him. */
  like_carry: 2.17,
  /** Leaning towards takeOn, as a log: what the odds alone do not tell him. */
  like_takeOn: -0.5578,
  /** Leaning towards hold, as a log: what the odds alone do not tell him. */
  like_hold: -0.007359,
  /** Leaning towards trap, as a log: what the odds alone do not tell him. */
  like_trap: 0.8791,
  /** Leaning towards shot, as a log: what the odds alone do not tell him. */
  like_shot: -0.2084,
  /** Leaning towards far, as a log: what the odds alone do not tell him. */
  like_far: -0.3776,
  /** Leaning towards header, as a log: what the odds alone do not tell him. */
  like_header: 0.06089,
  /** Leaning towards headerPass, as a log: what the odds alone do not tell him. */
  like_headerPass: 0.04,
  /** Leaning towards clear, as a log: what the odds alone do not tell him. */
  like_clear: -0.3335,
  /** How much more a big promise tempts him than it has proved to mean. */
  bold: 0.191,
  /** How much more he makes of a promise where the ball is already worth a lot. */
  settle: 0.1811,
  /** How much more he makes of getting further up the pitch than it is worth. */
  forward: 0.3977,
  /** How much sooner he wants rid of it with men round him, and how much longer he keeps it without, as a log. */
  release: 2.686,
  /** How much he minds losing it, as a log. */
  wary: 0.5195,
  /** Going to the man on the ball, as a log. */
  press: 1.567,
  /** Backing up the man who goes. */
  cover: -0.7278,
  /** Picking a man up. */
  mark: -0.04032,
  /** Minding the place he would leave. */
  hole: -1.143,
  /** How far off its own goal the back line stands, in metres. */
  lineBase: 5.946,
  /** And how much further for each metre the ball is away. */
  lineRise: 0.5383,
  /** How far goal side of the ball the midfield gets. */
  behind: 11.54,
  /** How much of the way back the forwards come. */
  front: 0.9922,
  /** Metres from the back line to the front one. */
  depth: 33.07,
  /** Metres across the lot of them. */
  width: 37,
  /** How hard a man runs who is the wrong side of the ball. */
  hurry: 0.7896,
  /** What it is worth to be there for a pass, wherever it is. */
  pocket: 0.005033,
  /** Getting into the box, as a log. */
  box: 1.462,
  /** Running in behind, as a log. */
  run: 0.5302,
  /** Minding his place when his side has it, as a log. */
  leave: 0.5752,
  /** How many metres further up everyone goes with the ball. */
  up: 6.969,
  /** How much wider they stand with it. */
  spread: -0.02357,
};
export type Ways = typeof WAYS;
/** What each side plays by. The same for both, except in the lab. */
export const ways: [Ways, Ways] = [WAYS, WAYS];
