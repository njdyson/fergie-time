/**
 * A match that can be watched, paused, argued with and rewound.
 *
 * The whole match is simulated ahead of the viewer and written to a tape. When
 * the manager changes something at a given moment, the nearest snapshot before
 * it is restored, replayed to that exact tick, changed, and played on. The
 * engine is deterministic, so everything the viewer already saw stays true.
 */
import { createMatch, setTactic, step } from '../engine/match.ts';
import { queueSub, talk, type Talk } from '../engine/manager.ts';
import { shootout, type SpotKick } from '../engine/shootout.ts';
import { makeRng } from '../engine/rng.ts';
import type { MatchEvent, MatchSetup, MatchState, PlayerStats, Pos, Side, Tactic, Thought } from '../engine/types.ts';
import { halfAt, makeReport, pulse, rateLine, type Line, type Report } from '../world/report.ts';
import { watch, type Notes } from '../world/watch.ts';

/** ball x, y, z then x, y for each of 22 players, centimetres */
export const POS = 47;
/** what each of 22 players is doing, then the ball owner (255 for nobody), then flags */
export const META = 24;
export const CHUNK = 3000;
const SNAP = 600, SAMPLE = 300;
const WORTH = new Set(['shot', 'goal', 'ownGoal', 'save', 'sub', 'yellow', 'red', 'injury', 'corner']);

export type Op =
  | { kind: 'tactic'; side: Side; tactic: Tactic }
  | { kind: 'sub'; side: Side; out: string; on: string }
  | { kind: 'unsub'; side: Side; out: string }
  | { kind: 'talk'; side: Side; talk: Talk; weight: number }
  | { kind: 'auto'; side: Side; auto: boolean };

export interface Man { id: string; name: string; num: number; pos: Pos; energy: number; conf: number; frus: number; hurt: number; yellow: number; off: boolean; rating: number; since: number; goals: number; assists: number; note: number }
export interface TeamCount { shots: number; on: number; xg: number; passes: number; ok: number; corners: number; fouls: number; tackles: number; poss: number; subs: number; pending: string[] }
/** How things stand, taken every thirty seconds. */
export interface Sample { t: number; min: number; score: [number, number]; men: Man[]; teams: [TeamCount, TeamCount]; flow: number }
export interface Chunk { epoch: number; from: number; n: number; pos: Int16Array; meta: Uint8Array; events: MatchEvent[]; thoughts: Thought[]; samples: Sample[] }
export interface Outcome { epoch: number; ticks: number; half: number; report: Report }

export class LiveMatch {
  epoch = 0;
  private S: MatchState;
  private snaps: Array<{ t: number; s: MatchState; ne: number; corners: [number, number]; sum: number; nf: number; notes: Notes }> = [];
  private ops: Array<{ t: number; op: Op }> = [];
  private events: MatchEvent[] = [];
  private flow: number[] = [];
  private notes: Notes = {};
  private sum = 0;
  private corners: [number, number] = [0, 0];
  private setup: MatchSetup;
  /** something happened that the panels should show at once */
  private notable = false;

  constructor(setup: MatchSetup, first: Op[] = []) { this.setup = setup; this.S = createMatch(setup); this.ops = first.map((op) => ({ t: this.S.tick, op })); }

  /** Play on from here to the end, handing over tape as it is made. */
  play(send: (c: Chunk) => void): Outcome {
    const S = () => this.S;
    let c = this.blank(S().tick);
    let e0 = this.events.length;
    const flush = (): void => {
      if (c.n === 0) return;
      c.events = this.events.slice(e0);
      e0 = this.events.length;
      send(c);
      c = this.blank(S().tick);
    };
    while (S().phase !== 'end' && S().tick < 90000) {
      this.tick(c.thoughts);
      write(S(), c);
      if (S().tick % SAMPLE === 0 || this.notable) { this.notable = false; c.samples.push(this.sample()); }
      if (c.n === CHUNK) flush();
    }
    c.samples.push(this.sample());
    flush();
    const s = S();
    let so: { score: [number, number]; kicks: SpotKick[] } | null = null;
    if (this.setup.extraTime && s.score[0] === s.score[1]) so = shootout(structuredClone(s));
    return { epoch: this.epoch, ticks: s.tick, half: halfAt(this.events), report: makeReport(s, this.events, this.flow, so, this.notes) };
  }

  private blank(from: number): Chunk {
    return { epoch: this.epoch, from: from + 1, n: 0, pos: new Int16Array(CHUNK * POS), meta: new Uint8Array(CHUNK * META), events: [], thoughts: [], samples: [] };
  }

  private tick(thoughts: Thought[] | null): void {
    const S = this.S;
    if (S.tick % SNAP === 0 && this.snaps[this.snaps.length - 1]?.t !== S.tick) this.snaps.push({ t: S.tick, s: structuredClone(S), ne: this.events.length, corners: [...this.corners], sum: this.sum, nf: this.flow.length, notes: structuredClone(this.notes) });
    for (const o of this.ops) if (o.t === S.tick) applyOp(S, o.op);
    step(S);
    watch(S, this.notes);
    if (S.events.length) {
      for (const e of S.events) { this.events.push(e); if (e.kind === 'corner') this.corners[e.side]++; if (WORTH.has(e.kind)) this.notable = true; }
      S.events = [];
    }
    if (S.thoughts.length) { if (thoughts) for (const t of S.thoughts) thoughts.push(tidy(t)); S.thoughts = []; }
    if (S.tick % 10 === 0) this.sum += pulse(S);
    if (S.tick % 600 === 0) { this.flow.push(Math.round(this.sum / 0.6) / 100); this.sum = 0; }
  }

  /** Go back to a tick that has already been played. */
  private rewind(t: number): void {
    while (this.snaps.length > 1 && this.snaps[this.snaps.length - 1]!.t > t) this.snaps.pop();
    const k = this.snaps[this.snaps.length - 1]!;
    this.S = structuredClone(k.s);
    this.events.length = k.ne; this.flow.length = k.nf; this.sum = k.sum; this.corners = [...k.corners]; this.notes = structuredClone(k.notes);
    this.snaps.pop();
    while (this.S.tick < t) this.tick(null);
  }

  /** Something changes at tick t; everything after it is up for grabs again. */
  change(t: number, ops: Op[]): void {
    this.rewind(t);
    this.ops = this.ops.filter((o) => o.t <= t);
    for (const op of ops) this.ops.push({ t: this.S.tick, op });
    this.epoch++;
  }

  /** A copy of the world as it stood, for asking what might happen next. */
  stateAt(t: number): MatchState {
    if (t >= this.S.tick) return structuredClone(this.S);
    let k = this.snaps[0]!;
    for (const x of this.snaps) if (x.t <= t) k = x;
    const S = structuredClone(k.s);
    while (S.tick < t) { for (const o of this.ops) if (o.t === S.tick) applyOp(S, o.op); step(S); S.events = []; S.thoughts = []; }
    for (const o of this.ops) if (o.t === S.tick) applyOp(S, o.op);
    return S;
  }

  private sample(): Sample {
    const S = this.S, sum = S.teams[0].poss + S.teams[1].poss || 1;
    const men = S.P.map((p): Man => {
      const base = { id: p.id, name: p.name, num: p.num, pos: p.pos, side: p.side, mins: Math.max(1, (S.tick - p.since) / 600), started: p.since === 0, off: false, sub: p.since > 0, energy: p.energy, conf: p.conf, hurt: p.hurt, yellow: p.yellow, red: p.off && p.hurt < 0.4, st: p.st, hab: p.hab, bonds: p.bonds, foes: p.foes } as unknown as Omit<Line, 'rating'>;
      return {
        id: p.id, name: p.name, num: p.num, pos: p.pos, energy: r2(p.energy), conf: r2(p.conf), frus: r2(p.frus), hurt: r2(p.hurt), yellow: p.yellow, off: p.off,
        rating: rateLine(base, S.score[p.side], S.score[1 - p.side]!), since: p.since, goals: p.st.goals, assists: p.st.assists, note: r2(Math.max(...p.respect)),
      };
    });
    const team = (s: Side): TeamCount => {
      const all: PlayerStats[] = [...S.P.filter((p) => p.side === s).map((p) => p.st), ...S.benched.filter((p) => p.side === s).map((p) => p.st)];
      const f = (k: keyof PlayerStats): number => all.reduce((a, st) => a + st[k], 0);
      return { shots: f('shots'), on: f('onTarget'), xg: r2(f('xg')), passes: f('passes'), ok: f('passesOk'), corners: this.corners[s], fouls: f('fouls'), tackles: f('tacklesOk'), poss: Math.round((100 * S.teams[s].poss) / sum), subs: S.teams[s].subs, pending: S.teams[s].pendingSubs.map((x) => S.P[x.out]!.id) };
    };
    return { t: S.tick, min: (S.half === 2 ? 45 : 0) + S.clock / 60, score: [S.score[0], S.score[1]], men, teams: [team(0), team(1)], flow: this.flow[this.flow.length - 1] ?? 0 };
  }
}
const r2 = (v: number): number => Math.round(v * 100) / 100;

export function applyOp(S: MatchState, op: Op): void {
  const T = S.teams[op.side];
  switch (op.kind) {
    case 'tactic': setTactic(S, op.side, op.tactic); break;
    case 'sub': { const p = S.P.find((q) => q.id === op.out && !q.off); if (p) queueSub(S, op.side, p.idx, op.on); break; }
    case 'unsub': T.pendingSubs = T.pendingSubs.filter((x) => S.P[x.out]!.id !== op.out); break;
    case 'talk': talk(S, op.side, op.talk, op.weight); break;
    case 'auto': T.auto = op.auto; break;
  }
}

export function write(S: MatchState, c: Chunk): void {
  let o = c.n * POS;
  const q = (v: number): number => Math.max(-3000, Math.min(13000, Math.round(v * 100)));
  const b = S.ball;
  c.pos[o++] = q(b.x); c.pos[o++] = q(b.y); c.pos[o++] = q(b.z);
  let m = c.n * META;
  for (const p of S.P) { c.pos[o++] = q(p.x); c.pos[o++] = q(p.y); c.meta[m++] = p.off ? 255 : p.act; }
  c.meta[m++] = b.own < 0 ? 255 : b.own;
  c.meta[m] = (S.phase === 'play' ? 1 : 0) | (S.poss << 1) | (S.half === 2 ? 4 : 0) | (S.dir[0] > 0 ? 8 : 0);
  c.n++;
}

function tidy(t: Thought): Thought {
  const o = [...t.options].sort((a, b) => b.u - a.u).slice(0, 5).map((x) => ({ kind: x.kind, x: Math.round(x.x * 10) / 10, y: Math.round(x.y * 10) / 10, who: x.who, ok: r2(x.ok), u: Math.round(x.u * 1000) / 1000 }));
  return { t: t.t, p: t.p, id: t.id, pressure: r2(t.pressure), options: o };
}

// ── What might happen ───────────────────────────────────────────────────────

export interface Glimpse {
  score: [number, number]; xg: [number, number];
  /** whose chances they were: expected goals by player */
  by: Record<string, number>;
  /** what each man had left with twenty minutes to go, or when he came off if that was sooner */
  legs: Record<string, number>;
}

/** Play one possible future. */
export function glimpse(from: MatchState | MatchSetup, seed: string, ops: Op[]): Glimpse {
  const S = 'P' in from ? structuredClone(from) : createMatch({ ...from, seed });
  if ('P' in from) S.rng = makeRng(seed);
  for (const o of ops) applyOp(S, o);
  const xg: [number, number] = [0, 0], by: Record<string, number> = {}, legs: Record<string, number> = {};
  const feel = (): void => { for (const p of [...S.P, ...S.benched]) if (!p.off) legs[p.id] = r2(p.energy); };
  let felt = false;
  while (S.phase !== 'end' && S.tick < 90000) {
    step(S);
    for (const e of S.events) { if (e.kind === 'shot') { xg[e.side] += e.v; by[e.id] = (by[e.id] ?? 0) + e.v; } }
    S.events.length = 0; S.thoughts.length = 0;
    if (!felt && S.half === 2 && S.clock >= 25 * 60) { felt = true; feel(); }
  }
  if (!felt) feel();
  return { score: [S.score[0], S.score[1]], xg: [r2(xg[0]), r2(xg[1])], by, legs };
}
