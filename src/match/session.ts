/**
 * One match as you live it. Owns the tape, the clock you see and the messages
 * you send. The screens only look at this and press its buttons.
 *
 * The rule about messages: anything you order while a passage of play is on
 * lands when that passage ends. You cannot take back a chance by shouting
 * after you have seen it start.
 */
import { signal } from '@preact/signals';
import type { MatchSetup, Side, Tactic } from '../engine/types.ts';
import type { Talk } from '../engine/manager.ts';
import type { Report } from '../world/report.ts';
import { minuteLabel } from '../world/report.ts';
import { LiveLink, pool } from './pool.ts';
import { Tape } from './tape.ts';
import { pickClips, type Clip, type Watch } from './highlights.ts';
import { commentate, type Words } from './words.ts';
import type { Op, Outcome, Sample } from './live.ts';

export type Stage = 'waiting' | 'play' | 'half' | 'full';
export interface Plan { key: string; name: string; tactic: Tactic | null }
export interface Forecast { key: string; name: string; n: number; w: number; d: number; l: number; gf: number; ga: number }

const FPS = 10;
/** How fast the clock runs between the parts worth seeing. */
const RUN = 62;

export class Session {
  readonly setup: MatchSetup;
  readonly side: Side;
  readonly tape = new Tape();
  private link: LiveLink;
  outcome: Outcome | null = null;
  clips: Clip[] = [];
  words: Words[] = [];
  /** the clock, in ticks */
  t = 1;
  /** furthest point seen; nothing before this can change */
  seen = 1;
  cur: Clip | null = null;
  stage: Stage = 'waiting';
  playing = true;
  pace = 1;
  watch: Watch;
  error = '';
  /** bumped a few times a second so panels redraw */
  readonly beat = signal(0);
  /** set when a goal goes in, for the big letters */
  readonly flash = signal<{ n: number; side: Side; name: string; own: boolean } | null>(null);
  private lastBeat = 0;
  private stopAt = 0;
  private halfDone = false;
  private hurry: 'clip' | 'break' | null = null;
  private lastTalk = -99999;
  plan: Tactic;
  /** changes asked for, whether or not they have happened yet */
  asked: Array<{ out: string; on: string }> = [];

  constructor(setup: MatchSetup, side: Side, watch: Watch, first: Op[]) {
    this.setup = setup; this.side = side; this.watch = watch;
    this.plan = structuredClone((side === 0 ? setup.home : setup.away).tactic);
    this.link = new LiveLink(setup, (c) => { if (c.epoch === this.wanted) this.tape.add(c); }, (o) => this.done(o), (m) => { this.error = m; this.beat.value++; }, first);
  }

  private done(o: Outcome): void {
    if (o.epoch !== this.wanted) return;
    this.outcome = o;
    this.clips = pickClips(this.tape.events, o.ticks, this.watch);
    this.words = commentate(this.tape.events, this.setup, o.half, o.report.flow, o.report);
    if (this.stage === 'waiting') { this.stage = 'play'; this.ready(); }
    this.beat.value++;
  }
  private wanted = 0;
  /** called once, when the first telling of the match is on tape */
  ready: () => void = () => undefined;

  setWatch(w: Watch): void {
    this.watch = w;
    if (this.outcome) this.clips = pickClips(this.tape.events, this.outcome.ticks, w);
    if (w === 'full' || (this.cur && this.cur.b - this.cur.a > 20000)) this.cur = null;
    this.beat.value++;
  }

  /** When an order given now would reach the players. */
  landsAt(): number {
    if (this.stage === 'half') return this.t;
    const from = Math.max(this.seen, Math.ceil(this.t));
    if (this.watch === 'full') return this.tape.nextPause(from + 1);
    return this.cur ? Math.max(from, this.cur.b) : from;
  }

  send(ops: Op[], at = this.landsAt()): void {
    if (this.stage === 'full' || !ops.length) return;
    if (this.outcome && at >= this.outcome.ticks - 1) return;
    this.wanted++;
    this.outcome = null;
    this.tape.cut(at);
    this.stopAt = at;
    this.clips = this.clips.filter((c) => c.a < at).map((c) => ({ ...c, b: Math.min(c.b, at) }));
    this.words = this.words.filter((w) => w.t <= at);
    this.link.change(at, ops);
    this.beat.value++;
  }

  /** Minutes before they will listen again. */
  talkWait(): number { return this.stage === 'half' ? 0 : Math.max(0, Math.ceil((this.lastTalk + 6000 - this.t) / 600)); }
  say(talk: Talk, weight: number): void { this.lastTalk = this.t; this.send([{ kind: 'talk', side: this.side, talk, weight }]); }

  sub(out: string, on: string): void { this.asked.push({ out, on }); this.send([{ kind: 'sub', side: this.side, out, on }]); }

  secondHalf(): void { this.halfDone = true; this.stage = 'play'; this.playing = true; this.t += 1; this.lastTalk = this.t - 3000; this.beat.value++; }

  /** Watch the last passage again. */
  replay(): void {
    const c = [...this.clips].reverse().find((x) => x.a < this.seen && x.kind !== 'flow') ?? null;
    if (!c || !this.outcome) return;
    this.t = c.a; this.cur = c; this.playing = true; this.hurry = null; this.beat.value++;
  }
  get replaying(): boolean { return this.t < this.seen - 2; }
  skip(to: 'clip' | 'break'): void {
    if (this.replaying) { this.t = this.seen; this.cur = null; }
    this.hurry = to; if (this.cur && to === 'clip') { this.t = this.cur.b; this.cur = null; }
    this.playing = true; this.beat.value++;
  }
  jump(t: number): void { this.t = Math.max(1, Math.min(t, this.seen)); this.cur = this.clips.find((c) => this.t >= c.a && this.t < c.b) ?? null; this.beat.value++; }

  score(at = this.t): [number, number] {
    const s: [number, number] = [0, 0];
    for (const e of this.tape.events) { if (e.t > at) break; if (e.kind === 'goal' || e.kind === 'ownGoal') s[e.side]++; }
    return s;
  }
  clock(at = this.t): string { return minuteLabel(Math.max(1, Math.floor(at)), this.half()).label; }
  /** Tick of half-time if it has been reached on tape. */
  half(): number { return this.outcome?.half ?? this.tape.events.find((e) => e.kind === 'halfTime')?.t ?? Infinity; }
  sample(): Sample | null { return this.tape.sampleAt(Math.floor(this.t)); }

  /** Move the clock on by dt seconds of real time. */
  advance(dt: number): void {
    if (this.stage !== 'play' || !this.playing) return;
    const before = this.t, was = this.cur;
    if (!this.outcome && this.t >= this.stopAt - 1) return this.nudge();
    const half = this.half(), end = this.outcome?.ticks ?? this.tape.n;
    if (!this.cur) this.cur = this.clips.find((c) => this.t >= c.a && this.t < c.b) ?? null;
    if (this.cur && this.hurry !== 'break') {
      const dull = this.watch === 'full' && this.dull(Math.floor(this.t));
      this.t += dt * FPS * this.pace * (dull ? 9 : 1);
      if (this.t >= this.cur.b) { this.t = Math.max(this.t, this.cur.b); this.cur = null; }
    } else {
      const next = this.clips.find((c) => c.a > this.t), v = RUN * FPS * Math.max(0.6, this.pace) * (this.hurry ? 14 : 1);
      this.t += dt * v;
      if (this.hurry !== 'break' && next && this.t >= next.a) { this.t = next.a; this.cur = next; if (this.hurry === 'clip') this.hurry = null; }
    }
    if (!this.outcome) this.t = Math.min(this.t, this.stopAt - 1);
    if (!this.halfDone && this.t >= half) { this.t = half; this.stage = 'half'; this.playing = false; this.cur = null; this.hurry = null; }
    else if (this.outcome && this.t >= end) { this.t = end; this.stage = 'full'; this.playing = false; this.cur = null; this.hurry = null; }
    this.seen = Math.max(this.seen, this.t);
    // did one go in?
    for (const e of this.tape.events) {
      if (e.t > this.t) break;
      if (e.t > before && (e.kind === 'goal' || e.kind === 'ownGoal') && this.t - before < 400) this.flash.value = { n: e.t, side: e.side, name: e.id, own: e.kind === 'ownGoal' };
    }
    this.nudge(this.stage !== 'play' || this.cur !== was);
  }
  private nudge(now = false): void { const n = performance.now(); if (now || n - this.lastBeat > 180) { this.lastBeat = n; this.beat.value++; } }
  /** The ball has been dead a while and will be for a while yet. */
  private dull(t: number): boolean { return t > 30 && !this.tape.playing(t) && !this.tape.playing(t - 25) && !this.tape.playing(Math.min(this.tape.n, t + 18)); }

  /** Ask the assistant to play the rest out in his head, several times for each plan. */
  async forecast(plans: Plan[], each: number, tell: (f: Forecast[]) => void): Promise<Forecast[]> {
    const from = await this.link.state(Math.floor(Math.max(this.seen, this.t))), s = this.side;
    return imagine(plans, each, s, (seed, p) => pool().glimpse(from, seed, p.tactic ? [{ kind: 'tactic', side: s, tactic: p.tactic }] : []), tell);
  }
  report(): Report | null { return this.outcome?.report ?? null; }
  close(): void { this.link.close(); }
}

export async function imagine(plans: Plan[], each: number, s: Side, play: (seed: string, p: Plan) => Promise<{ score: [number, number] }>, tell: (f: Forecast[]) => void): Promise<Forecast[]> {
  const out = plans.map((p): Forecast => ({ key: p.key, name: p.name, n: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0 }));
  const jobs: Promise<void>[] = [];
  // the same imagined evenings for every plan, so the plans are what differs
  const salt = Math.random().toString(36).slice(2);
  for (let k = 0; k < each; k++) plans.forEach((p, i) => jobs.push(play(`${salt}${k}`, p).then((g) => {
    const f = out[i]!, a = g.score[s], b = g.score[1 - s]!;
    f.n++; f.gf += a; f.ga += b; if (a > b) f.w++; else if (a < b) f.l++; else f.d++;
    tell(out.map((x) => ({ ...x })));
  })));
  await Promise.all(jobs);
  return out;
}
