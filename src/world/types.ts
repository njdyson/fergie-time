import type { Rng } from '../engine/rng.ts';
import type { RefereeProfile, Tactic } from '../engine/types.ts';
import type { Player } from './player.ts';
import type { Report } from './report.ts';
import type { Taught } from './learning.ts';
import type { Numbers } from './numbers.ts';
import type { Brief } from './scouting.ts';
import type { Staff } from './staff.ts';
import type { Training } from './coaching.ts';
import type { Day, Mine, Pending, Steer, Recipe } from './plan.ts';
import type { Session } from './growing.ts';
import type { Academy } from './academy.ts';
import type { Spotted } from './talent.ts';

export type Comp = 'l0' | 'l1' | 'cup';

export interface Fixture {
  id: number;
  /** matchday index in the season calendar */
  md: number;
  comp: Comp;
  round: number;
  home: string; away: string;
  score: [number, number] | null;
  pens: [number, number] | null;
  /** compact scorers: side, label, player id, own goal */
  goals: Array<[0 | 1, string, string, 0 | 1]>;
  xg: [number, number] | null;
  gate: number;
}

export interface Matchday {
  md: number; kind: 'league' | 'cup'; round: number; day: number; label: string;
  /** which round it is in each division, where one plays more of them than the other. Nothing for a division with the week off: see `roundOn` */
  rounds?: [number | null, number | null];
}

/** How an AI manager sees the game. He learns, slowly, and some learn slower than others. */
export interface Boss {
  name: string;
  school: string;
  bold: number;
  stubborn: number;
  /** studies opponents */
  sly: number;
  trustsYouth: number;
  /** formations he believes in, and what experience has taught him about each */
  belief: Record<string, { v: number; n: number }>;
  /** recent results against expectation */
  mood: number;
  since: number;
}

/** In thousands. What is spent is kept as a positive number, apart from `other`, which is fees and pay-offs for staff and pay-offs for players, below nothing. */
export interface Books { gate: number; cupGate: number; tv: number; sponsors: number; /** from the cup */ prize: number; /** for where we finished */ league: number; wages: number; staff: number; upkeep: number; bought: number; sold: number; other: number }

export interface Club {
  id: string; name: string; short: string; nick: string; ground: string; seats: number;
  colours: [string, string];
  div: 0 | 1;
  rep: number;
  cash: number;
  squad: string[];
  tactic: Tactic;
  xi: string[]; bench: string[];
  boss: Boss;
  youth: number; coaching: number; scouting: number;
  /** last few results, newest last */
  form: string;
  history: Array<{ season: number; div: 0 | 1; pos: number; pts: number }>;
  honours: string[];
  /** money in and out this season, and in the one before */
  books: Books;
  lastBooks?: Books;
  /** what the board have done with the ground. Without one, nothing yet: see `homeOf` in money.ts */
  home?: Home;
}

export interface Home {
  /** the size of ground the people who follow the club would suit */
  fans: number;
  /** ticket prices beside what a club of this name usually charges */
  price: number;
  /** seats added since the career began, which cost less to look after */
  added: number;
  /** the season they last built for, and how many seats; the season prices last changed, and the ticket before that, in thousands */
  built?: number; last?: number; moved?: number; was?: number;
}

export type Drill = 'balanced' | 'possession' | 'smallSided' | 'finishing' | 'defending' | 'fitness' | 'running' | 'gym' | 'crossing' | 'setPieces' | 'penalties' | 'rest' | 'matchPrep';

export interface Offer {
  id: number;
  player: string;
  from: string; to: string;
  fee: number;
  md: number;
  /** last matchday it can be answered */
  until: number;
}

export type MsgKind = 'board' | 'offer' | 'injury' | 'result' | 'market' | 'player' | 'youth' | 'world' | 'cup' | 'award' | 'coach';
/** Where a message goes: `now` wants something from the manager, `club` is ours, `fit` and `left` are ours and told together, `league` is about other clubs. */
export type Desk = 'now' | 'club' | 'fit' | 'left' | 'league';
export interface Msg {
  id: number; season: number; md: number; kind: MsgKind; title: string; body: string; read: boolean; player?: string; club?: string; offer?: number; /** the member of staff who wrote it */ from?: string;
  /** without one it goes by its kind: see `deskOf` */
  desk?: Desk;
  /** a report that is waiting on another screen. The message only says so, and goes once the report has been looked at */
  at?: 'coach' | 'scouts';
}

export interface ScoutJob { player: string; weeks: number; /** which of the scouts went, by his place among them */ scout?: number }

export interface SeasonSummary { season: number; champion: string; second: string; cup: string; up: string[]; down: string[]; scorer: [string, string, number]; player: [string, string, number]; mine: { club: string; div: 0 | 1; pos: number; pts: number } }

export interface Goalpost { text: string; target: number; confidence: number; warned: boolean }

export interface World {
  v: 2;
  seed: string;
  rng: Rng;
  ids: number;
  serial: number;
  season: number;
  /** index into calendar of the next matchday to play */
  md: number;
  calendar: Matchday[];
  me: string;
  manager: string;
  /** the names that came with a world made from a file: its leagues, its cup, and clubs outside the two divisions: see real.ts */
  called?: { leagues: [string, string]; cup: string; others: Record<string, string> };
  clubs: Club[];
  players: Record<string, Player>;
  /** where everybody was when the year before the career began. Gone once it does: see prologue.ts */
  began?: Record<string, { club: string; joined: number }>;
  /** every portrait this career has used, retired men included */
  faces?: number[];
  /** faces of men nobody signed, and the season they left the market: see faces.ts */
  lent?: Array<[number, number]>;
  /** who works for me: see staff.ts */
  staff?: Staff[];
  /** coaches, scouts and assistants elsewhere who would listen to an offer: see backroom.ts */
  hands?: Staff[];
  /** every staff portrait this career has used, the one seen longest ago first */
  staffFaces?: number[];
  fixtures: Fixture[];
  cupIn: string[];
  refs: RefereeProfile[];
  /** what training I ask for, and the weeks I have planned myself, by how many days they have: see plan.ts */
  steer?: Steer;
  standing?: Record<number, Day[]>;
  /** sessions I have changed for good: the drills in each */
  recipes?: Partial<Record<Drill, Recipe>>;
  /** sessions of my own */
  sessions?: Mine[];
  board: Goalpost;
  offers: Offer[];
  /** which scale of prices this career is on: see `oldPrices` in market.ts */
  prices?: number;
  /** what my club had in the bank on each matchday of this season */
  balance?: Array<{ md: number; cash: number }>;
  scouts: ScoutJob[];
  /** finished reports on single players, the newest last, and who wrote each */
  dossiers?: Array<{ player: string; by: string }>;
  /** young players our talent scouts have noticed: see talent.ts */
  spotted?: Record<string, Spotted>;
  /** what the scouts have been asked to find */
  briefs?: Brief[];
  /** what the coach has seen of my own players in training: see coaching.ts */
  training?: Training | null;
  /** the lads the coach has shown me, who are nobody's players yet: see academy.ts */
  academy?: Academy;
  /** the training still to come before the next match, and my own squad's last session: see growing.ts */
  ground?: Pending | null;
  session?: Session | null;
  /** what the assistant talked me into, for one match only: see tacticFor in brains.ts */
  forToday?: { season: number; fixture: number; name: string; tactic: Tactic; usual: Tactic } | null;
  /** who was brought in where the side I picked could not play, for one match only: see patchSide in brains.ts */
  standIns?: { subs: Array<{ slot: number; out: string; on: string }>; /** the bench as I picked it, and as it was filled */ bench: string[]; filled: string[] } | null;
  /** who takes my penalties, first choice first. Missing until I choose. */
  takers?: string[];
  shortlist: string[];
  inbox: Msg[];
  past: SeasonSummary[];
  /** full reports of my recent matches, newest last */
  reports: Array<{ fixture: number; season: number; report: Report; /** what it left in my players' heads. Missing from older saves */ taught?: Taught }>;
  /** every figure of this season and the last, for the analysis room: see numbers.ts. Missing from older saves. */
  numbers?: Numbers;
  /** what the matchday did to me: 'sacked' forces a job hunt */
  state: 'playing' | 'sacked' | 'seasonEnd';
  jobs: string[];
  summary: SeasonSummary | null;
  /** matches managed, won, drawn, lost */
  career: { p: number; w: number; d: number; l: number; honours: string[] };
  /** players who joined or left me this season, for the board */
  settings: { autoSubs: boolean };
}

/** What the two divisions and the cup are called, unless this world has names of its own. */
export const leagues = (w: Pick<World, 'called'>): readonly [string, string] => w.called?.leagues ?? ['First Division', 'Second Division'];
export const cupName = (w: Pick<World, 'called'>): string => w.called?.cup ?? 'League Cup';
