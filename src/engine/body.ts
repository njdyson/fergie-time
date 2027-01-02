/**
 * What bodies can and cannot do. Nothing in here is anybody's choice. Some are fitted by lab/evolve.ts and some set by
 * hand (FIXED, in the same file), until matches between players who know what they are doing look like real ones.
 */
export const BODY = {
  /** How much a man on his toes spoils a pass. */
  pressPass: 0.331,
  /** How much wilder a pass gets for every metre past 18. */
  farPass: 0.1281,
  /** And a shot, for every metre past 20. */
  farShot: 0.07934,
  /** How much a man on his toes spoils a shot. */
  pressShot: 3.8,
  /** How much harder a cross is to place than a pass as long. */
  cross: 1.411,
  /** How much harder it is to put one in front of a man than to his feet. */
  thread: 1.2,
  /** How much a man on his toes spoils a first touch. */
  pressTouch: 0.2057,
  /** How much harder it is to bring down a ball out of the air. */
  dropTouch: 0.2774,
  /** How often a man cuts out a ball that comes straight at him. */
  read: 0.9067,
  /** How much less for every metre it is away. */
  readReach: 0.9396,
  /** And for every metre a second it is moving. */
  readPace: 0.03695,
  /** How much less cleanly he takes what he has to reach for. */
  stretch: 0.7663,
  /** How often a man in the way of a shot stops it. */
  block: 0.2335,
  /** How often he can, stood right on top of the shooter. */
  blockNear: 0.5,
  /** How readily a man goes in for the ball. */
  goIn: 0.0095,
  /** How often a tackle that misses the ball is a foul. */
  foul: 0.22,
  /** How much harder it is to go past a man than he thinks. */
  beaten: 1.6,
  /** How well a man does who just sticks a foot in. */
  standing: 0.1,
  /** How much it helps to be nearer the ball. */
  nearer: 1.6,
  /** How much slower a man sets off the way he is not facing. */
  hips: 0.5,
  /** How often a ball over the top comes off, next to how it looks. */
  overTop: 0.6,
  /** How far short of the spot a ball over the top is made to land, metres. */
  dropShort: 11,
  /** How far a man standing over the ball keeps one opponent from it with his body. */
  shield: 1.2,
  /** How often a touch too far is punished. */
  nick: 0.4,
  /** How far a running man knocks it ahead of himself. */
  heavy: 0.7,
  /** Share of his own pace a man keeps with the ball at his feet, before his dribbling is added. */
  withBall: 0.27,
  /** How often a man on his back gets a foot to a pass before he does. */
  poke: 0.05,
  /** The same in front of his own goal, where he goes for everything: anywhere will do. */
  pokeDeep: 0.5,
  /** Tenths of a second it takes an unhurried man to take a touch and look up, at the least. */
  settle: 12,
  /** How much wilder a ball is struck the moment it comes to him than once it is set. */
  unset: 0.6,
  /** How much more of it he keeps with nobody near. */
  openField: 0.39,
  /** How far a man stood in front of him stops a runner in his tracks. */
  inTheWay: 0.75,
  /** Tenths of a second he runs free with it once he has gone past somebody: he has knocked it on beyond him. */
  burst: 12,
  /** How much of his running a beaten man keeps while he gets his feet sorted out. */
  stranded: 0.1,
};
