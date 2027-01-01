/**
 * Ways of playing nobody can work out by judging one decision at a time. A patient pass pays three passes later, and a
 * back line is only as good as what the other side can do about it. So these are learned by lab/evolve.ts the hard way:
 * sides that lean a little differently meet thousands of times, and the leanings that win are kept. Every player starts
 * from them; his own habits, character and orders come on top.
 */
export const WAYS = {
  /** Leaning towards short, as a log: what the odds alone do not tell him. */
  like_short: -0.04122,
  /** Leaning towards long, as a log: what the odds alone do not tell him. */
  like_long: 0.001017,
  /** Leaning towards switch, as a log: what the odds alone do not tell him. */
  like_switch: -0.03226,
  /** Leaning towards through, as a log: what the odds alone do not tell him. */
  like_through: -0.03945,
  /** Leaning towards cross, as a log: what the odds alone do not tell him. */
  like_cross: 0.008963,
  /** Leaning towards throw, as a log: what the odds alone do not tell him. */
  like_throw: -0.01763,
  /** Leaning towards carry, as a log: what the odds alone do not tell him. */
  like_carry: 0.1345,
  /** Leaning towards takeOn, as a log: what the odds alone do not tell him. */
  like_takeOn: -0.001031,
  /** Leaning towards hold, as a log: what the odds alone do not tell him. */
  like_hold: -0.02216,
  /** Leaning towards trap, as a log: what the odds alone do not tell him. */
  like_trap: -0.02782,
  /** Leaning towards shot, as a log: what the odds alone do not tell him. */
  like_shot: -0.02592,
  /** Leaning towards far, as a log: what the odds alone do not tell him. */
  like_far: 0.01407,
  /** Leaning towards header, as a log: what the odds alone do not tell him. */
  like_header: 0.005588,
  /** Leaning towards headerPass, as a log: what the odds alone do not tell him. */
  like_headerPass: -0.05494,
  /** Leaning towards clear, as a log: what the odds alone do not tell him. */
  like_clear: -0.01406,
  /** How much more a big promise tempts him than it has proved to mean. */
  bold: 0.01344,
  /** How much more he makes of a promise where the ball is already worth a lot. */
  settle: 0.006226,
  /** How much more he makes of getting further up the pitch than it is worth. */
  forward: 0.2912,
  /** How much he minds losing it, as a log. */
  wary: 0.01745,
  /** Going to the man on the ball, as a log. */
  press: 0.02249,
  /** Backing up the man who goes. */
  cover: 0.02661,
  /** Picking a man up. */
  mark: 0.0004866,
  /** Minding the place he would leave. */
  hole: -0.03967,
  /** How far off its own goal the back line stands, in metres. */
  lineBase: 3.942,
  /** And how much further for each metre the ball is away. */
  lineRise: 0.3999,
  /** How far goal side of the ball the midfield gets. */
  behind: 13.62,
  /** How much of the way back the forwards come. */
  front: 1,
  /** Metres from the back line to the front one. */
  depth: 27.33,
  /** Metres across the lot of them. */
  width: 37.1,
  /** How hard a man runs who is the wrong side of the ball. */
  hurry: 0.9934,
  /** What it is worth to be there for a pass, wherever it is. */
  pocket: 0.0131,
  /** Getting into the box, as a log. */
  box: 0.004151,
  /** Running in behind, as a log. */
  run: -0.01511,
  /** Minding his place when his side has it, as a log. */
  leave: 0.002458,
  /** How many metres further up everyone goes with the ball. */
  up: 0.1676,
  /** How much wider they stand with it. */
  spread: 0.001913,
};
export type Ways = typeof WAYS;
/** What each side plays by. The same for both, except in the lab. */
export const ways: [Ways, Ways] = [WAYS, WAYS];
