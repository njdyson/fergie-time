/**
 * Ways of playing nobody can work out by judging one decision at a time. A patient pass pays three passes later, and a
 * back line is only as good as what the other side can do about it. So these are learned by lab/evolve.ts the hard way:
 * sides that lean a little differently meet thousands of times, and the leanings that win are kept. Every player starts
 * from them; his own habits, character and orders come on top.
 */
export const WAYS = {
  /** Leaning towards short, as a log: what the odds alone do not tell him. */
  like_short: 0.2,
  /** Leaning towards long, as a log: what the odds alone do not tell him. */
  like_long: -0.1791,
  /** Leaning towards switch, as a log: what the odds alone do not tell him. */
  like_switch: -0.2547,
  /** Leaning towards through, as a log: what the odds alone do not tell him. */
  like_through: -0.1652,
  /** Leaning towards cross, as a log: what the odds alone do not tell him. */
  like_cross: -0.06621,
  /** Leaning towards throw, as a log: what the odds alone do not tell him. */
  like_throw: -0.1589,
  /** Leaning towards carry, as a log: what the odds alone do not tell him. */
  like_carry: 0.9627,
  /** Leaning towards takeOn, as a log: what the odds alone do not tell him. */
  like_takeOn: -0.1592,
  /** Leaning towards hold, as a log: what the odds alone do not tell him. */
  like_hold: -0.139,
  /** Leaning towards trap, as a log: what the odds alone do not tell him. */
  like_trap: 0.2093,
  /** Leaning towards shot, as a log: what the odds alone do not tell him. */
  like_shot: -0.0826,
  /** Leaning towards far, as a log: what the odds alone do not tell him. */
  like_far: 0.1446,
  /** Leaning towards header, as a log: what the odds alone do not tell him. */
  like_header: -0.1598,
  /** Leaning towards headerPass, as a log: what the odds alone do not tell him. */
  like_headerPass: 0.1074,
  /** Leaning towards clear, as a log: what the odds alone do not tell him. */
  like_clear: -0.0111,
  /** How much more a big promise tempts him than it has proved to mean. */
  bold: 0.0856,
  /** How much more he makes of a promise where the ball is already worth a lot. */
  settle: 0.02829,
  /** How much more he makes of getting further up the pitch than it is worth. */
  forward: 0.2875,
  /** How much he minds losing it, as a log. */
  wary: 0.1561,
  /** Going to the man on the ball, as a log. */
  press: 0.3304,
  /** Backing up the man who goes. */
  cover: -0.1172,
  /** Picking a man up. */
  mark: -0.09344,
  /** Minding the place he would leave. */
  hole: -0.7017,
  /** How far off its own goal the back line stands, in metres. */
  lineBase: 4.806,
  /** And how much further for each metre the ball is away. */
  lineRise: 0.4265,
  /** How far goal side of the ball the midfield gets. */
  behind: 13.22,
  /** How much of the way back the forwards come. */
  front: 0.9822,
  /** Metres from the back line to the front one. */
  depth: 29.28,
  /** Metres across the lot of them. */
  width: 37.36,
  /** How hard a man runs who is the wrong side of the ball. */
  hurry: 0.9242,
  /** What it is worth to be there for a pass, wherever it is. */
  pocket: 0.01173,
  /** Getting into the box, as a log. */
  box: 0.5185,
  /** Running in behind, as a log. */
  run: -0.2857,
  /** Minding his place when his side has it, as a log. */
  leave: 0.1014,
  /** How many metres further up everyone goes with the ball. */
  up: 2.101,
  /** How much wider they stand with it. */
  spread: 0.02005,
};
export type Ways = typeof WAYS;
/** What each side plays by. The same for both, except in the lab. */
export const ways: [Ways, Ways] = [WAYS, WAYS];
