import type { Rng } from './rng.ts';

/** 0 = home, 1 = away. */
export type Side = 0 | 1;

// ── Who a player is ─────────────────────────────────────────────────────────

/** What a player CAN do. All 0..1. */
export interface Skills {
  // body
  pace: number; accel: number; agility: number; strength: number; stamina: number; jumping: number;
  // ball
  passing: number; technique: number; dribbling: number; finishing: number; longShots: number;
  crossing: number; heading: number; tackling: number; marking: number;
  // head
  vision: number; anticipation: number; positioning: number; concentration: number;
  // hands
  reflexes: number; handling: number; command: number; oneOnOne: number; kicking: number;
}
export type SkillKey = keyof Skills;

/**
 * Who a player IS. All 0..1, all neutral at 0.5.
 * These never decide an action directly. They bend how options are valued.
 */
export interface Mind {
  /** Discounts the cost of losing the ball. */
  risk: number;
  /** Values ground gained over ball kept. */
  directness: number;
  /** Notices and fancies the unobvious pass. */
  creativity: number;
  /** Fancies beating a man. */
  dribble: number;
  /** Fancies scoring it himself. */
  ego: number;
  /** Runs when it is not his ball to win. */
  workRate: number;
  /** Keeps his place in the shape. */
  discipline: number;
  /** Goes into the challenge. */
  aggression: number;
  /** Plays it early rather than waiting. */
  tempo: number;
  /** Thinks clearly with someone on his back. */
  composure: number;
  /** Gets better, not worse, when it matters. */
  nerve: number;
  /** How quickly frustration boils over. */
  temper: number;
}
export type MindKey = keyof Mind;

/**
 * Habits are learned. Each is -1..1 and drifts with what works for a player,
 * so two identical teenagers become different footballers.
 */
export const HABITS = [
  'short', 'long', 'through', 'switch', 'cross', 'carry', 'takeOn',
  'shootBox', 'shootFar', 'hold', 'runBehind', 'dropShort',
] as const;
export type Habit = (typeof HABITS)[number];
export const HABIT_INDEX = Object.fromEntries(HABITS.map((h, i) => [h, i])) as Record<Habit, number>;

/** A player as the match engine needs him. The career layer owns the rest. */
export interface Squaddie {
  id: string;
  name: string;
  num: number;
  /** Positions he is comfortable in, best first. */
  pos: Pos[];
  /** How at home he is in each position, 0..1. Left out, it is worked out from `pos`: see atHome in roles.ts. */
  feel?: Feel;
  skills: Skills;
  mind: Mind;
  habits: number[];
  /** -1 left footed, 1 right footed. */
  foot: -1 | 1;
  /** 0..1 quality of the other foot. */
  weakFoot: number;
  /** metres */
  height: number;
  /** 0..1 at kick-off. */
  energy: number;
  /** -1..1 at kick-off. */
  morale: number;
  /** Understanding with team-mates: id to 0..1. */
  bonds: Record<string, number>;
  /** Opponents he remembers, -1 (owns him) .. 1 (dreads him). */
  foes?: Record<string, number>;
}

export type Feel = Partial<Record<Pos, number>>;
export type Pos = 'GK' | 'CB' | 'LB' | 'RB' | 'DM' | 'CM' | 'AM' | 'LM' | 'RM' | 'LW' | 'RW' | 'ST';

// ── What a manager asks for ─────────────────────────────────────────────────

export type RoleId =
  | 'keeper' | 'sweeperKeeper'
  | 'stopper' | 'ballPlayer'
  | 'fullBack' | 'wingBack' | 'invertedBack'
  | 'anchor' | 'deepPlaymaker' | 'boxToBox' | 'carrier' | 'playmaker'
  | 'winger' | 'insideForward' | 'wideMid'
  | 'targetMan' | 'poacher' | 'falseNine' | 'pressForward';

export interface Slot {
  pos: Pos;
  role: RoleId;
  /** In possession. x: 0 own goal .. 1 opponent goal. y: 0 left .. 1 right, facing the opponent goal. */
  x: number; y: number;
  /** Out of possession. */
  ox: number; oy: number;
}

export type Focus = 'mixed' | 'left' | 'centre' | 'right';
export type CornerPlan = 'near' | 'far' | 'short' | 'crowd';

export interface Tactic {
  name: string;
  slots: Slot[];
  /** All levers 0..1, 0.5 neutral. */
  mentality: number;
  line: number;
  press: number;
  counterPress: number;
  width: number;
  tempo: number;
  direct: number;
  compact: number;
  /** Tight man-orientation (1) against zonal shape (0). */
  marking: number;
  focus: Focus;
  corners: CornerPlan;
  offsideTrap: boolean;
  wasteTime: boolean;
}

export interface TeamSheet {
  id: string;
  name: string;
  tactic: Tactic;
  /** Eleven, matching tactic.slots by index. */
  xi: Squaddie[];
  bench: Squaddie[];
  /** If true the engine's own manager makes changes for this side. */
  autoManage: boolean;
  /** 0..1, how readily the auto manager gambles. */
  managerBoldness: number;
  /** who takes the penalties, first choice first. Left out, they settle it among themselves. */
  takers?: string[];
}

export interface RefereeProfile {
  name: string;
  /** 0 lets it flow .. 1 whistle happy */
  strict: number;
  /** 0 .. 1, reaches for the pocket */
  cards: number;
  /** 0 blows on the dot .. 1 lets an attack finish, adds every second */
  generous: number;
}

export interface MatchSetup {
  seed: string;
  home: TeamSheet;
  away: TeamSheet;
  referee: RefereeProfile;
  /** 0..1, crowd backing for the home side. */
  crowd: number;
  /** Cup ties cannot end level. */
  extraTime?: boolean;
}

// ── Match state (plain data, structured-clone safe) ─────────────────────────

/** What a player is up to. Numeric so frames stay small. */
export const Act = {
  SHAPE: 0, CARRY: 1, HOLD: 2, TAKE_ON: 3, SUPPORT: 4, RUN: 5, BOX: 6,
  PRESS: 7, COVER: 8, MARK: 9, CHASE: 10, KEEP: 11, DIVE: 12, DOWN: 13,
  SETUP: 14, KICK: 15, CELEBRATE: 16,
} as const;
export type Act = (typeof Act)[keyof typeof Act];

export interface PlayerStats {
  ticks: number;
  touches: number;
  passes: number; passesOk: number;
  progressive: number; keyPasses: number; crosses: number; crossesOk: number;
  through: number; longBalls: number; switches: number; firstTime: number;
  shots: number; onTarget: number; goals: number; assists: number; ownGoals: number;
  xg: number; xa: number;
  /** Threat added by moving the ball. */
  threat: number;
  carries: number; carryDist: number;
  takeOns: number; takeOnsOk: number;
  tackles: number; tacklesOk: number; interceptions: number; blocks: number; clearances: number;
  aerials: number; aerialsOk: number;
  fouls: number; fouled: number; offsides: number; lost: number; won: number;
  saves: number; claims: number; conceded: number;
  /** How much better his shots were once struck than most men make of the same chances, in goals: by foot in the box, by foot from further out, and with his head. */
  close: number; range: number; head: number;
  /** How many shots were from range, and how many were headers. */
  ranged: number; headed: number;
  /** A keeper's shots on target: how many, how many an ordinary keeper would have let in, and how many fewer he did. */
  tested: number; faced: number; kept: number;
  dist: number; sprint: number;
  sumX: number; sumY: number; nPos: number;
}

export interface MP {
  idx: number;
  id: string;
  name: string;
  num: number;
  side: Side;
  slot: number;
  pos: Pos;
  /** 0..1 how at home he is in the position he is playing. */
  fit: number;
  /** the map that comes from, and the position he knows best */
  feel: Feel;
  base: Pos;
  /** ticks played in each position, as far as his last change */
  spells: Feel;
  /** his skills today. In a strange position he reads the game less well, so the reading ones are lower than in `own`. */
  sk: Skills;
  own: Skills;
  md: Mind;
  hab: number[];
  habStart: number[];
  foot: number;
  weak: number;
  height: number;
  bonds: Record<string, number>;
  foes: Record<string, number>;

  x: number; y: number; vx: number; vy: number;
  /** radians */
  face: number;
  vmax: number;
  tx: number; ty: number;
  /** how the spot he is going to is moving, when it is a man and not a place */
  gx: number; gy: number;
  /** 0..1 of top speed wanted */
  urg: number;

  energy: number;
  wind: number;
  conf: number;
  morale: number;
  frus: number;
  /** Learned wariness of each opponent slot, -1..1. */
  respect: number[];

  /** how far from his own goal he thinks the back line should be, if he is in it */
  line: number;

  act: Act;
  /** Index of the player he is dealing with, -1 none. */
  who: number;
  think: number;
  busy: number;
  /** until when he is on his heels, with the other man gone past him */
  beat: number;
  /** until when he is bursting away from a man he has just beaten */
  away: number;
  down: number;
  runUntil: number;
  /** tick the ball came under control */
  gotAt: number;
  /** pending kick */
  kickAt: number;
  kick: KickPlan | null;

  /** last team-mate to find him, and until what tick that still counts as making the chance */
  ax: number; ay: number;

  yellow: number;
  off: boolean;
  hurt: number;
  /** tick he came on */
  since: number;
  st: PlayerStats;
}

export type KickKind =
  | 'short' | 'long' | 'through' | 'switch' | 'cross'
  | 'shot' | 'header' | 'headerPass' | 'clear' | 'throw';

export interface KickPlan {
  kind: KickKind;
  x: number; y: number; z: number;
  who: number;
  /** believed chance */
  p: number;
  first: boolean;
}

export interface BallState {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  curl: number;
  /** player index in control, -1 if free */
  own: number;
  last: number;
  lastSide: Side;
  /** previous deliberate passer of the same side, for assists */
  kicker: number;
  kickedAt: number;
  kind: KickKind | '';
  target: number;
  fromX: number; fromY: number;
  /** bitmask of players in an offside position when it was played */
  offs: number;
  /** xG of the shot in flight, 0 if not a shot */
  xg: number;
  /** believed chance of the pass in flight */
  p: number;
  /** 1 while a keeper has it in his hands */
  hands: number;
  /** chance the keeper gets to the shot in flight, -1 when not a live shot */
  sp: number;
  touched: number;
  /** running with it: who knocked it on last, when, how long until he catches it up, and how far it gets from him */
  toucher: number; touchAt: number; touchFor: number; knock: number; touchDir: number;
}

export type RestartKind = 'kickoff' | 'throw' | 'goalKick' | 'corner' | 'freeKick' | 'penalty' | 'drop';

export interface RestartState {
  kind: RestartKind;
  side: Side;
  x: number; y: number;
  taker: number;
  /** earliest tick it can be taken */
  ready: number;
  since: number;
  /** direct shot is on */
  direct: boolean;
  /** set once he has made up his mind where it is going and starts his run-up */
  aim?: { x: number; y: number };
}

export type Phase = 'play' | 'dead' | 'break' | 'end';

export interface TeamState {
  id: string;
  name: string;
  side: Side;
  tactic: Tactic;
  bench: Squaddie[];
  subs: number;
  pendingSubs: Array<{ out: number; on: string }>;
  auto: boolean;
  bold: number;
  takers: string[];
  /** where the back line is, metres from own goal: the average of what its members think */
  lineX: number;
  nextManage: number;
  poss: number;
  /** what they make of each man on the other side: how much he can hurt them, against the men beside him */
  sharp: number[];
  /** current push from the auto manager or bench, added to mentality */
  push: number;
  used: string[];
}

export type EventKind =
  | 'kickoff' | 'goal' | 'ownGoal' | 'shot' | 'save' | 'post' | 'miss' | 'block'
  | 'foul' | 'yellow' | 'red' | 'offside' | 'corner' | 'penalty' | 'penMiss'
  | 'sub' | 'injury' | 'takeOn' | 'tackle' | 'intercept' | 'keyPass' | 'pass' | 'clear' | 'claim'
  | 'halfTime' | 'fullTime' | 'added' | 'tactic' | 'freeKick' | 'throw' | 'goalKick' | 'aerial' | 'lost' | 'whistle' | 'got';

export interface MatchEvent {
  t: number;
  kind: EventKind;
  side: Side;
  p: number;
  /** player id, so events survive substitutions */
  id: string;
  q: number;
  qid: string;
  x: number; y: number;
  /** destination or secondary point */
  x2: number; y2: number;
  v: number;
  note: string;
}

/** What a player weighed up. Kept so the viewer can show his thinking. */
export interface Thought {
  t: number;
  p: number;
  id: string;
  pressure: number;
  options: Array<{ kind: string; x: number; y: number; who: number; ok: number; u: number }>;
}

export interface MatchState {
  v: 1;
  tick: number;
  /** seconds played in this half */
  clock: number;
  half: 1 | 2;
  phase: Phase;
  resumeAt: number;
  rng: Rng;
  /** attack direction of each side this half */
  dir: [1 | -1, 1 | -1];
  score: [number, number];
  P: MP[];
  ball: BallState;
  teams: [TeamState, TeamState];
  /** side in possession for shape purposes */
  poss: Side;
  /** tick possession last changed side */
  turnover: number;
  /** Where the ball was when it last went anywhere, and when. */
  still: { x: number; y: number; t: number };
  restart: RestartState | null;
  ref: RefereeProfile;
  crowd: number;
  /** seconds lost this half that the referee has noted */
  stoppage: number;
  /** announced added time in seconds, -1 before it is announced */
  added: number;
  /** predicted free ball path, one sample per tick */
  path: { from: number; n: number; x: number[]; y: number[]; z: number[] };
  events: MatchEvent[];
  thoughts: Thought[];
  /** 0..1 threat now, per side */
  danger: [number, number];
  passChain: number;
  /** the shot in flight or just taken, for crediting what happens next */
  shotFrom: { shooter: number; id: string; passer: number; xg: number; header: boolean; on: boolean; /** how often an ordinary keeper would let it in, now that it is struck */ hot: number } | null;
  benched: Array<{ id: string; side: Side; energy: number; conf: number; hurt: number; yellow: number; off: boolean; hab: number[]; st: PlayerStats; spells: Feel; name: string; num: number; pos: Pos; bonds: Record<string, number>; foes: Record<string, number>; from: number }>;
}
