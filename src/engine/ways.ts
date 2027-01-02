/**
 * Ways of playing nobody can work out by judging one decision at a time. A patient pass pays three passes later, and a
 * back line is only as good as what the other side can do about it. So these are learned by lab/evolve.ts the hard way:
 * sides that lean a little differently meet thousands of times, and the leanings that win are kept. Every player starts
 * from them; his own habits, character and orders come on top.
 */
export const WAYS = {
  /** Leaning towards short, as a log: what the odds alone do not tell him. */
  like_short: 0.4389,
  /** Leaning towards long, as a log: what the odds alone do not tell him. */
  like_long: 0.3075,
  /** Leaning towards switch, as a log: what the odds alone do not tell him. */
  like_switch: -0.1373,
  /** Leaning towards through, as a log: what the odds alone do not tell him. */
  like_through: 0.3915,
  /** Leaning towards cross, as a log: what the odds alone do not tell him. */
  like_cross: 0.7716,
  /** Leaning towards throw, as a log: what the odds alone do not tell him. */
  like_throw: -0.4807,
  /** Leaning towards carry, as a log: what the odds alone do not tell him. */
  like_carry: 1.92,
  /** Leaning towards takeOn, as a log: what the odds alone do not tell him. */
  like_takeOn: -0.4752,
  /** Leaning towards hold, as a log: what the odds alone do not tell him. */
  like_hold: -0.03146,
  /** Leaning towards trap, as a log: what the odds alone do not tell him. */
  like_trap: 0.5876,
  /** Leaning towards shot, as a log: what the odds alone do not tell him. */
  like_shot: 0.02707,
  /** Leaning towards far, as a log: what the odds alone do not tell him. */
  like_far: -0.213,
  /** Leaning towards header, as a log: what the odds alone do not tell him. */
  like_header: 0.0873,
  /** Leaning towards headerPass, as a log: what the odds alone do not tell him. */
  like_headerPass: 0.1702,
  /** Leaning towards clear, as a log: what the odds alone do not tell him. */
  like_clear: 0.2343,
  /** How much more a big promise tempts him than it has proved to mean. */
  bold: 0.171,
  /** How much more he makes of a promise where the ball is already worth a lot. */
  settle: -0.03661,
  /** How much more he makes of getting further up the pitch than it is worth. */
  forward: 0.2659,
  /** How much sooner he wants rid of it with men round him, and how much longer he keeps it without, as a log. */
  release: 2.817,
  /** How much he minds losing it, as a log. */
  wary: 0.4241,
  /** Going to the man on the ball, as a log. */
  press: 1.576,
  /** Backing up the man who goes. */
  cover: -0.5716,
  /** Picking a man up. */
  mark: -0.6366,
  /** Minding the place he would leave. */
  hole: -0.6184,
  /** How far off its own goal the back line stands, in metres. */
  lineBase: 5.096,
  /** And how much further for each metre the ball is away. */
  lineRise: 0.5222,
  /** How far goal side of the ball the midfield gets. */
  behind: 11.85,
  /** How much of the way back the forwards come. */
  front: 0.9723,
  /** Metres from the back line to the front one. */
  depth: 32.33,
  /** Metres across the lot of them. */
  width: 35.27,
  /** How hard a man runs who is the wrong side of the ball. */
  hurry: 0.8551,
  /** What it is worth to be there for a pass, wherever it is. */
  pocket: 0.007253,
  /** Getting into the box, as a log. */
  box: 1.182,
  /** Running in behind, as a log. */
  run: 0.5172,
  /** Minding his place when his side has it, as a log. */
  leave: 0.2383,
  /** How many metres further up everyone goes with the ball. */
  up: 4.833,
  /** How much wider they stand with it. */
  spread: -0.03773,
};
export type Ways = typeof WAYS;
/** What each side plays by. The same for both, except in the lab. */
export const ways: [Ways, Ways] = [WAYS, WAYS];
