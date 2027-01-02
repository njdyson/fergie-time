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
import { LiveLink } from './pool.ts';
import { Tape } from './tape.ts';
import { pickClips, type Clip, type Watch } from './highlights.ts';
import { marksOf, type Mark } from './marks.ts';
import { commentate, type Words } from './words.ts';
import type { Op, Outcome, Sample } from './live.ts';

export type Stage = 'waiting' | 'play' | 'half' | 'full';

const FPS = 10;
/** How fast the clock runs between the parts worth seeing. */
const RUN = 62;
/** How long before a goal to pick the play up when hurrying on, in ticks. */
const LEAD = 50;
/** And how fast while I am talking to my staff, when the match does not wait: a question costs a minute or two. */
const STROLL = 6, SLOW = 0.5;

export class Session {
  readonly setup: MatchSetup;
  readonly side: Side;
  readonly tape = new Tape();
  private link: LiveLink;
  outcome: Outcome | null = null;
  clips: Clip[] = [];
  /** the parts worth skipping to, which when every minute is shown are not the same as the clips */
  private moments: Clip[] = [];
  words: Words[] = [];
  /** the clock, in ticks */
  t = 1;
  /** furthest point seen; nothing before this can change */
  seen = 1;
  cur: Clip | null = null;
  stage: Stage = 'waiting';
  playing = true;
  pace = 1;
  /** I am talking to the assistant. The match goes on, slowly enough to follow, and cannot be paused. */
  talking = false;
  watch: Watch;
  error = '';
  /** bumped a few times a second so panels redraw */
  readonly beat = signal(0);
  /** set when a goal goes in, for the big letters */
  readonly flash = signal<{ n: number; side: Side; name: string; own: boolean } | null>(null);
  /** everybody booked or sent off so far, and when it came up on the screen, in real time */
  readonly cards = signal<Array<{ m: Mark; at: number; left: number }>>([]);
  private lastBeat = 0;
  private stopAt = 0;
  private halfDone = false;
  private hurry: 'clip' | 'break' | null = null;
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
    this.pick(o.ticks);
    this.words = commentate(this.tape.events, this.setup, o.half, o.report.flow, o.report);
    if (this.stage === 'waiting') { this.stage = 'play'; this.ready(); }
    this.beat.value++;
  }
  private pick(ticks: number): void {
    this.clips = pickClips(this.tape.events, ticks, this.watch);
    this.moments = this.watch === 'full' ? pickClips(this.tape.events, ticks, 'extended') : this.clips;
  }
  private wanted = 0;
  /** called once, when the first telling of the match is on tape */
  ready: () => void = () => undefined;

  setWatch(w: Watch): void {
    this.watch = w;
    if (this.outcome) this.pick(this.outcome.ticks);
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
    const upTo = (cs: Clip[]): Clip[] => cs.filter((c) => c.a < at).map((c) => ({ ...c, b: Math.min(c.b, at) }));
    this.clips = upTo(this.clips); this.moments = upTo(this.moments);
    this.words = this.words.filter((w) => w.t <= at);
    this.link.change(at, ops);
    this.beat.value++;
  }

  say(talk: Talk, weight: number): void { this.send([{ kind: 'talk', side: this.side, talk, weight }]); }

  sub(out: string, on: string): void { this.asked.push({ out, on }); this.send([{ kind: 'sub', side: this.side, out, on }]); }

  secondHalf(): void { this.halfDone = true; this.stage = 'play'; this.playing = true; this.t += 1; this.beat.value++; }

  /** Watch the last passage again. */
  replay(): void {
    const c = [...this.moments].reverse().find((x) => x.a < this.seen) ?? null;
    if (!c || !this.outcome) return;
    this.t = c.a; this.cur = c; this.playing = true; this.hurry = null; this.beat.value++;
  }
  /** On the way to somewhere else, with no time for anything in between. */
  get hurrying(): boolean { return this.hurry !== null; }
  get replaying(): boolean { return this.t < this.seen - 2; }
  skip(to: 'clip' | 'break'): void {
    if (this.replaying) { this.t = this.seen; this.cur = null; }
    this.hurry = to; this.cur = null;
    this.playing = true; this.beat.value++;
  }
  /** Where "next moment" leads: the start of the next one, but never past a goal nobody has seen yet. */
  private upNext(): number {
    const next = this.moments.find((c) => c.a > this.t)?.a ?? Infinity, goal = this.tape.events.find((e) => e.t > this.t && (e.kind === 'goal' || e.kind === 'ownGoal'));
    return goal ? Math.min(next, Math.max(this.t, goal.t - LEAD)) : next;
  }
  jump(t: number): void { this.t = Math.max(1, Math.min(t, this.seen)); this.cur = this.clips.find((c) => this.t >= c.a && this.t < c.b) ?? null; this.beat.value++; }

  /** Turn to the assistant, or back to the match. */
  talk(on: boolean): void { if (this.talking === on) return; this.talking = on; if (on && this.stage === 'play') this.playing = true; this.beat.value++; }
  pause(): void { if (this.talking && this.playing) return; this.playing = !this.playing; this.beat.value++; }
  /** How far the match has got, as far as anybody in the ground knows. Everything on tape after this has not happened yet. */
  reached(): number { return Math.floor(Math.max(this.seen, this.t)); }

  score(at = this.t): [number, number] {
    const s: [number, number] = [0, 0];
    for (const e of this.tape.events) { if (e.t > at) break; if (e.kind === 'goal' || e.kind === 'ownGoal') s[e.side]++; }
    return s;
  }
  clock(at = this.t): string { return minuteLabel(Math.max(1, Math.floor(at)), this.half()).label; }
  /** Tick of half-time if it has been reached on tape. */
  half(): number { return this.outcome?.half ?? this.tape.events.find((e) => e.kind === 'halfTime')?.t ?? Infinity; }
  sample(): Sample | null { return this.tape.sampleAt(Math.floor(this.t)); }

  /** What there has been so far that somebody might want to find again. */
  marks(to = this.t): Mark[] { return marksOf(this.tape.events, (_, id) => this.nameOf(id), 0, to); }
  nameOf(id: string): string { for (const t of [this.setup.home, this.setup.away]) for (const q of [...t.xi, ...t.bench]) if (q.id === id) return q.name; return ''; }

  /** Move the clock on by dt seconds of real time. */
  advance(dt: number): void {
    if (this.stage !== 'play' || !this.playing) return;
    const before = this.t, was = this.cur;
    if (!this.outcome && this.t >= this.stopAt - 1) return this.nudge();
    const half = this.half(), end = this.outcome?.ticks ?? this.tape.n;
    if (this.hurry === 'clip' && this.upNext() <= this.t) this.hurry = null;
    if (!this.cur && !this.hurry) this.cur = this.clips.find((c) => this.t >= c.a && this.t < c.b) ?? null;
    if (this.cur && !this.hurry) {
      const dull = this.watch === 'full' && this.dull(Math.floor(this.t));
      this.t += dt * FPS * (this.talking ? Math.min(SLOW, this.pace) : this.pace) * (dull ? 9 : 1);
      if (this.t >= this.cur.b) { this.t = Math.max(this.t, this.cur.b); this.cur = null; }
    } else {
      const next = this.hurry === 'break' ? Infinity : this.hurry ? this.upNext() : this.clips.find((c) => c.a > this.t)?.a ?? Infinity, v = FPS * (this.hurry ? RUN * Math.max(0.6, this.pace) * 14 : this.talking ? STROLL : RUN * Math.max(0.6, this.pace));
      this.t += dt * v;
      if (this.t >= next) { this.t = next; this.hurry = null; this.cur = this.clips.find((c) => next >= c.a && next < c.b) ?? null; }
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
    const shown = marksOf(this.tape.events.filter((e) => e.t > before && e.t <= this.t && (e.kind === 'yellow' || e.kind === 'red')), (_, id) => this.nameOf(id));
    if (shown.length) this.cards.value = [...this.cards.value, ...shown.map((m) => ({ m, at: performance.now(), left: this.tape.sampleAt(m.t)?.men.slice(m.side * 11, m.side * 11 + 11).filter((x) => !x.off).length ?? 11 }))];
    this.nudge(shown.length > 0 || this.stage !== 'play' || this.cur !== was);
  }
  private nudge(now = false): void { const n = performance.now(); if (now || n - this.lastBeat > 180) { this.lastBeat = n; this.beat.value++; } }
  /** The ball has been dead a while and will be for a while yet. */
  private dull(t: number): boolean { return t > 30 && !this.tape.playing(t) && !this.tape.playing(t - 25) && !this.tape.playing(Math.min(this.tape.n, t + 18)); }

  report(): Report | null { return this.outcome?.report ?? null; }
  close(): void { this.link.close(); }
}
