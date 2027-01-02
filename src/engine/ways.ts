/**
 * Ways of playing nobody can work out by judging one decision at a time. A patient pass pays three passes later, and a
 * back line is only as good as what the other side can do about it. So these are learned by lab/evolve.ts the hard way:
 * sides that lean a little differently meet thousands of times, and the leanings that win are kept. Every player starts
 * from them; his own habits, character and orders come on top.
 */
export const WAYS = {
  /** Leaning towards short, as a log: what the odds alone do not tell him. */
  like_short: 0.2565,
  /** Leaning towards long, as a log: what the odds alone do not tell him. */
  like_long: -0.2506,
  /** Leaning towards switch, as a log: what the odds alone do not tell him. */
  like_switch: 0.06025,
  /** Leaning towards through, as a log: what the odds alone do not tell him. */
  like_through: -0.2676,
  /** Leaning towards cross, as a log: what the odds alone do not tell him. */
  like_cross: 2.1,
  /** Leaning towards throw, as a log: what the odds alone do not tell him. */
  like_throw: 0.2051,
  /** Leaning towards carry, as a log: what the odds alone do not tell him. */
  like_carry: 1.927,
  /** Leaning towards takeOn, as a log: what the odds alone do not tell him. */
  like_takeOn: -0.3863,
  /** Leaning towards hold, as a log: what the odds alone do not tell him. */
  like_hold: 0.09098,
  /** Leaning towards trap, as a log: what the odds alone do not tell him. */
  like_trap: 0.4489,
  /** Leaning towards shot, as a log: what the odds alone do not tell him. */
  like_shot: 0.2197,
  /** Leaning towards far, as a log: what the odds alone do not tell him. */
  like_far: 0.1519,
  /** Leaning towards header, as a log: what the odds alone do not tell him. */
  like_header: 0.004675,
  /** Leaning towards headerPass, as a log: what the odds alone do not tell him. */
  like_headerPass: -0.5398,
  /** Leaning towards clear, as a log: what the odds alone do not tell him. */
  like_clear: 1.274,
  /** How much more a big promise tempts him than it has proved to mean. */
  bold: 0.2822,
  /** How much more he makes of a promise where the ball is already worth a lot. */
  settle: -0.1358,
  /** How much more he makes of getting further up the pitch than it is worth. */
  forward: 0.5097,
  /** How much sooner he wants rid of it with men round him, and how much longer he keeps it without, as a log. */
  release: 2.802,
  /** How much he minds losing it, as a log. */
  wary: 1.682,
  /** Going to the man on the ball, as a log. */
  press: 1.423,
  /** Backing up the man who goes. */
  cover: 0.5278,
  /** Picking a man up. */
  mark: -0.648,
  /** Minding the place he would leave. */
  hole: 0.4557,
  /** How far off its own goal the back line stands, in metres. */
  lineBase: 4.254,
  /** And how much further for each metre the ball is away. */
  lineRise: 0.6383,
  /** How far goal side of the ball the midfield gets. */
  behind: 11.99,
  /** How much of the way back the forwards come. */
  front: 0.9877,
  /** Metres from the back line to the front one. */
  depth: 36.65,
  /** Metres across the lot of them. */
  width: 32.78,
  /** How hard a man runs who is the wrong side of the ball. */
  hurry: 0.7786,
  /** What it is worth to be there for a pass, wherever it is. */
  pocket: 0.00873,
  /** Getting into the box, as a log. */
  box: 1.983,
  /** Running in behind, as a log. */
  run: 0.3553,
  /** Minding his place when his side has it, as a log. */
  leave: -0.302,
  /** How many metres further up everyone goes with the ball. */
  up: 5.792,
  /** How much wider they stand with it. */
  spread: 0.2443,
};
export type Ways = typeof WAYS;
/** What each side plays by. The same for both, except in the lab. */
export const ways: [Ways, Ways] = [WAYS, WAYS];
