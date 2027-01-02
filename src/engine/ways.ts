/**
 * Ways of playing nobody can work out by judging one decision at a time. A patient pass pays three passes later, and a
 * back line is only as good as what the other side can do about it. So these are learned by lab/evolve.ts the hard way:
 * sides that lean a little differently meet thousands of times, and the leanings that win are kept. Every player starts
 * from them; his own habits, character and orders come on top.
 */
export const WAYS = {
  /** Leaning towards short, as a log: what the odds alone do not tell him. */
  like_short: 0.4808,
  /** Leaning towards long, as a log: what the odds alone do not tell him. */
  like_long: 0.3489,
  /** Leaning towards switch, as a log: what the odds alone do not tell him. */
  like_switch: -0.006967,
  /** Leaning towards through, as a log: what the odds alone do not tell him. */
  like_through: -0.2727,
  /** Leaning towards cross, as a log: what the odds alone do not tell him. */
  like_cross: 3.5,
  /** Leaning towards throw, as a log: what the odds alone do not tell him. */
  like_throw: 0.3427,
  /** Leaning towards carry, as a log: what the odds alone do not tell him. */
  like_carry: 1.3,
  /** Leaning towards running at goal when the way is open, as a log: what the odds alone do not tell him. */
  like_drive: 0,
  /** Leaning towards takeOn, as a log: what the odds alone do not tell him. */
  like_takeOn: -0.12,
  /** Leaning towards hold, as a log: what the odds alone do not tell him. */
  like_hold: 0.039,
  /** Leaning towards trap, as a log: what the odds alone do not tell him. */
  like_trap: 0.4597,
  /** Leaning towards shot, as a log: what the odds alone do not tell him. */
  like_shot: 0.055,
  /** Leaning towards far, as a log: what the odds alone do not tell him. */
  like_far: 0.4077,
  /** Leaning towards header, as a log: what the odds alone do not tell him. */
  like_header: -0.48,
  /** Leaning towards headerPass, as a log: what the odds alone do not tell him. */
  like_headerPass: -0.8144,
  /** Leaning towards clear, as a log: what the odds alone do not tell him. */
  like_clear: 0.878,
  /** How much more a big promise tempts him than it has proved to mean. */
  bold: 0.2488,
  /** How much more he makes of a promise where the ball is already worth a lot. */
  settle: -0.1576,
  /** How much more he makes of getting further up the pitch than it is worth. */
  forward: 0.5858,
  /** How much sooner he wants rid of it with men round him, and how much longer he keeps it without, as a log. */
  release: 2.523,
  /** How much he minds losing it, as a log. */
  wary: 1.446,
  /** Going to the man on the ball, as a log. */
  press: 1.248,
  /** Backing up the man who goes. */
  cover: -0.08258,
  /** Picking a man up. */
  mark: -0.2,
  /** Minding the place he would leave. */
  hole: 0.9981,
  /** How far off its own goal the back line stands, in metres. */
  lineBase: 4.915,
  /** And how much further for each metre the ball is away. */
  lineRise: 0.6229,
  /** How far goal side of the ball the midfield gets. */
  behind: 11.89,
  /** How much of the way back the forwards come. */
  front: 0.9658,
  /** Metres from the back line to the front one. */
  depth: 35.19,
  /** Metres across the lot of them. */
  width: 33.22,
  /** How hard a man runs who is the wrong side of the ball. */
  hurry: 0.7671,
  /** What it is worth to be there for a pass, wherever it is. */
  pocket: 0.01219,
  /** Getting into the box, as a log. */
  box: 2.136,
  /** Running in behind, as a log. */
  run: -0.2785,
  /** Minding his place when his side has it, as a log. */
  leave: -0.6285,
  /** How many metres further up everyone goes with the ball. */
  up: 4.209,
  /** How much wider they stand with it. */
  spread: 0.1899,
  /** How much more he looks for a team-mate who has the beating of his man, as a log. */
  mismatch: 0.3,
  /** How much more he looks to the side his manager wants to attack down, as a log. */
  ordered: 0.4,
  /** How much closer an eye they keep on the man who can hurt them most. */
  marked: 3,
  /** How much less he fancies hanging on for each second after the first few, with somebody near, as a log. */
  linger: 1.2,
};
export type Ways = typeof WAYS;
/** What each side plays by. The same for both, except in the lab. */
export const ways: [Ways, Ways] = [WAYS, WAYS];
