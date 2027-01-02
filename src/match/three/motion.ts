/**
 * Turns film into movement. The tape says where everybody was ten times a
 * second and little else, so this reads it the way a viewer would: that man
 * struck the ball here, this one rose to head it, the keeper went to his left.
 * Each of those becomes a Move, and everybody is nudged the last half metre so
 * that boot, head or glove is where the ball is when it changes direction.
 *
 * Where players and the ball go is the match as it happened. What is made up:
 * how their bodies move, the last half metre, where the ball goes once it is
 * dead, and how a goal is celebrated. Nothing here is ever fed back.
 */
import { Act, type Side } from '../../engine/types.ts';
import { clamp, FULL_H as H, FULL_W as W } from '../../engine/pitch.ts';
import { META, POS } from '../live.ts';
import type { Passage } from '../film.ts';
import { cycle } from './recorded.ts';

export type MoveKind = 'kick' | 'head' | 'trap' | 'chest' | 'lunge' | 'throw' | 'dive' | 'gather' | 'fall';
export interface Move {
  /** tick of contact */
  t: number; kind: MoveKind;
  /** the ball when it is met */
  x: number; y: number; z: number;
  /** which way the man faces to do it */
  face: number;
  /** speed the ball leaves at, metres a second */
  power: number;
  /** -1 left, 1 right: foot, or the side a keeper dives to */
  side: -1 | 1;
  /** how far over a keeper goes, in radians */
  tilt: number;
  /** did he get to it */
  got: boolean;
  /** what a keeper does with it: keeps hold of it, turns it away with a hand, or punches it clear */
  how: 'hold' | 'push' | 'punch';
  /** kicked out of a keeper's hands: he lets it drop and strikes it on the way down */
  punt: boolean;
  /** for a restart, when he was there and waiting to take it; otherwise the same as t */
  from: number;
  /** coming in, or going down, at a run: a tackle is a slide and a fall is headlong */
  fast: boolean;
}
export type Mood = 0 | 1 | 2; // nothing, delighted, dejected
/** How a goal is celebrated: arms round each other, a slide on the knees, a line in front of the stand, or a leap. */
export type Rite = 'huddle' | 'slide' | 'line' | 'leap';
const RITES: Rite[] = ['slide', 'line', 'leap', 'huddle'];
/** `mates` are the scorer's side, nearest first; the first CLOSE of them end up arm in arm with him. */
export interface Party { t: number; side: Side; hero: number; rite: Rite; mates: number[]; /** where he runs to */ x: number; y: number }
export const CLOSE: Record<Rite, number> = { huddle: 5, slide: 4, line: 4, leap: 5 };

/** the most ticks somebody is shown waiting over a dead ball */
const WAIT = 150;
const N = 22, LEAD = 160, TAIL = 160, WINDOW = 600, PARTY = 64;
export const angle = (a: number): number => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
const ease = (k: number): number => { const x = clamp(k, 0, 1); return x * x * (3 - 2 * x); };

/** One stretch of film, worked out. */
class Reach {
  a: number; n: number;
  x: Float32Array; y: Float32Array; face: Float32Array; phase: Float32Array; v: Float32Array; vx: Float32Array; vy: Float32Array;
  ball: Float32Array; here: Uint8Array;
  moves: Move[][] = Array.from({ length: N }, () => []);
  pangs: Pang[][] = Array.from({ length: N }, () => []);
  jolts: Jolt[][] = Array.from({ length: N }, () => []);
  /** where they are all looking: the ball, except that when it is put down for a restart their eyes take a moment to find it */
  seen: Float32Array;
  /** whether the game is going on, without a sudden edge to it */
  on: Float32Array;
  /** where each man is in his stride before it is fitted to his touches on the ball, to carry on from */
  base: Float32Array = new Float32Array(0);
  /** the referee: where he is, which way he faces, and what he is telling everybody */
  ref: Path; calls: Call[] = [];
  /** the assistants, one on each touchline with half a pitch each, and what they flag for */
  lines: [Path, Path]; flags: [Call[], Call[]] = [[], []];
  /** for each man: how hard he is up against an opponent, and that much of the way to him */
  rub: Float32Array;
  constructor(a: number, b: number) {
    this.a = a; this.n = b - a + 1;
    const f = (): Float32Array => new Float32Array(this.n * N);
    this.x = f(); this.y = f(); this.face = f(); this.phase = f(); this.v = f(); this.vx = f(); this.vy = f();
    this.ball = new Float32Array(this.n * 3); this.here = new Uint8Array(this.n * N); this.rub = new Float32Array(this.n * N * 3);
    this.seen = new Float32Array(this.n * 3); this.on = new Float32Array(this.n);
    const g = (): Float32Array => new Float32Array(this.n); const path = (): Path => ({ x: g(), y: g(), face: g(), phase: g(), v: g(), vx: g(), vy: g() }); this.ref = path(); this.lines = [path(), path()];
  }
}

/** How somebody takes what has just happened: his own chance gone, a friend's, a foul on one of his, or a foul he gave away. */
export interface Pang { t: number; to: number; kind: 'rue' | 'mate' | 'appeal' | 'plea' }
/** What an official signals: the referee may blow from t; then an arm goes out along (x, y) until `to`. `up` is how steeply, when it matters, and `hand` which arm, 1 for his right. */
export interface Call { t: number; to: number; x: number; y: number; blows: boolean; up?: number; hand?: 0 | 1 }
type Path = Record<'x' | 'y' | 'face' | 'phase' | 'v' | 'vx' | 'vy', Float32Array>;
/** Knocked off his stride: when, which way, and how hard. */
export interface Jolt { t: number; x: number; y: number; hard: number }
/** An opponent he is up against: how hard, from 0 to 1, and how far away along the pitch and across it. */
export interface Rub { k: number; x: number; y: number }
export interface Where { here: boolean; x: number; y: number; face: number; phase: number; v: number; vx: number; vy: number; /** how hard he is speeding up, forwards and to his right */ af: number; ar: number }

export class Motion {
  readonly p: Passage;
  /** each man's better foot */
  feet: Array<-1 | 1> = Array.from({ length: N }, () => 1);
  private now: Reach | null = null;
  /** the last few stretches, newest first: one picture can ask about both sides of where two of them meet */
  private kept: Reach[] = [];
  constructor(p: Passage) { this.p = p; }

  /** Work out the stretch around tick t, if that is not already done. */
  private at(t: number): Reach {
    const { a, b } = this.p, w = this.now;
    const long = b - a > WINDOW * 1.5, from = long ? a + Math.floor((clamp(t, a, b) - a) / WINDOW) * WINDOW : a, to = long ? Math.min(b, from + WINDOW) : b;
    const lo = Math.max(1, from - LEAD);
    if (w && w.a === lo) return w;
    const had = this.kept.find((x) => x.a === lo); if (had) return (this.now = had);
    const r = this.build(lo, Math.min(this.p.tape.n, to + TAIL));
    // carry on in step with the stretch before
    if (w && lo > w.a && from < w.a + w.n) for (let i = 0; i < N; i++) {
      const d = w.base[(from - w.a) * N + i]! - r.phase[(from - lo) * N + i]!;
      for (let k = i; k < r.phase.length; k += N) r.phase[k] = r.phase[k]! + d;
    }
    if (w && lo > w.a && from < w.a + w.n) for (const [was, now] of [[w.ref, r.ref], [w.lines[0], r.lines[0]], [w.lines[1], r.lines[1]]] as const) { const d = was.phase[from - w.a]! - now.phase[from - lo]!; for (let k = 0; k < r.n; k++) now.phase[k] = now.phase[k]! + d; }
    r.base = r.phase.slice(); this.dribble(r, this.touches(r)); this.attend(r);
    this.now = r; this.kept = [r, ...this.kept.slice(0, 2)];
    return r;
  }

  // ── Asking ────────────────────────────────────────────────────────────────

  man(i: number, t: number, o: Where): Where {
    const all = this.at(t), ref = i >= REF, r = ref ? { ...(i === REF ? all.ref : all.lines[i - REF - 1]!), n: all.n, a: all.a } : all, N_ = ref ? 1 : N, i_ = ref ? 0 : i, f = clamp(t - r.a, 0, r.n - 1), k = Math.min(r.n - 1, Math.floor(f)), q = Math.min(r.n - 1, k + 1), u = f - k, A = k * N_ + i_, B = q * N_ + i_;
    o.here = ref || (all.here[A] === 1 && all.here[B] === 1);
    const mix = (s: Float32Array): number => s[A]! + (s[B]! - s[A]!) * u, curve = (s: Float32Array, d: Float32Array): number => {
      if (Math.abs(s[B]! - s[A]!) > 2.5) return u < 0.5 ? s[A]! : s[B]!;
      const h = u * u, c = h * u; // through each point at the speed he was going
      return (2 * c - 3 * h + 1) * s[A]! + (c - 2 * h + u) * d[A]! * 0.1 + (3 * h - 2 * c) * s[B]! + (c - h) * d[B]! * 0.1;
    };
    o.x = curve(r.x, r.vx); o.y = curve(r.y, r.vy); o.phase = mix(r.phase); o.v = mix(r.v); o.vx = mix(r.vx); o.vy = mix(r.vy);
    o.face = r.face[A]! + angle(r.face[B]! - r.face[A]!) * u;
    const gain = (s: Float32Array, j: number): number => clamp((s[Math.min(r.n - 1, j + 1) * N_ + i_]! - s[Math.max(0, j - 1) * N_ + i_]!) / 0.2, -8, 8);
    const ax = gain(r.vx, k) * (1 - u) + gain(r.vx, q) * u, ay = gain(r.vy, k) * (1 - u) + gain(r.vy, q) * u, c = Math.cos(o.face), s = Math.sin(o.face);
    o.af = ax * c + ay * s; o.ar = -ax * s + ay * c;
    return o;
  }
  /** Where the ball is, unless somebody has it in his hands. */
  ball(t: number, o: [number, number, number] = [0, 0, 0]): [number, number, number] {
    const r = this.at(t), f = clamp(t - r.a, 0, r.n - 1), k = Math.floor(f), q = Math.min(r.n - 1, k + 1), jump = Math.hypot(r.ball[q * 3]! - r.ball[k * 3]!, r.ball[q * 3 + 1]! - r.ball[k * 3 + 1]!) > 6, u = jump ? 0 : f - k;
    for (let c = 0; c < 3; c++) o[c] = r.ball[k * 3 + c]! + (r.ball[q * 3 + c]! - r.ball[k * 3 + c]!) * u;
    return o;
  }
  /** Where everybody is looking goes into `o`; the answer is how much the game is going on, from 0 to 1. */
  watch(t: number, o: [number, number, number]): number {
    const r = this.at(t), f = clamp(t - r.a, 0, r.n - 1), k = Math.floor(f), q = Math.min(r.n - 1, k + 1), u = f - k;
    for (let c = 0; c < 3; c++) o[c] = r.seen[k * 3 + c]! * (1 - u) + r.seen[q * 3 + c]! * u;
    return r.on[k]! * (1 - u) + r.on[q]! * u;
  }
  /** How much the last answer from `move` has him to itself: nothing at the moment one thing gives way to the next. */
  sure = 1;
  /** What he is in the middle of: the move nearest to now, if it is near enough to show. */
  move(i: number, t: number): Move | null {
    this.sure = 1; if (i >= N) return null;
    let best: Move | null = null, second: Move | null = null, d = 1e9, next = 1e9;
    for (const m of this.at(t).moves[i]!) {
      const s = (t - m.t) / 10, [soon, usual] = SPAN[m.kind], slide = m.kind === 'lunge' && m.fast, hi = slide ? 1.3 : usual, lo = m.kind === 'throw' || m.kind === 'kick' ? Math.min(soon, (m.from - m.t) / 10) : slide ? -0.48 : m.kind === 'lunge' ? -0.42 : soon;
      if (s < lo || s > hi) continue;
      // a contact still to come matters more than one just gone, most of all a volley, which takes some getting up to; and one nearly over lets go by degrees
      const far = (s < 0 ? -s * (m.kind === 'kick' && m.z > 0.4 ? 0.6 : 0.8) : m.kind === 'chest' ? s * 2 : s) + Math.max(0, 0.2 - Math.min(s - lo, hi - s));
      if (far < d) { next = d; second = best; d = far; best = m; } else if (far < next) { next = far; second = m; }
    }
    // one gives way to the other over as long as there is between them, and no longer than it needs
    if (best && second) this.sure = ease((next - d) / clamp(Math.abs(best.t - second.t) * 0.07, 0.08, 0.3));
    return best;
  }
  /** What an official is signalling: the referee, or one of his assistants. */
  call(t: number, i = REF): Call | null { const r = this.at(t); return (i === REF ? r.calls : r.flags[i - REF - 1]!).find((c) => t >= c.t && t < c.to) ?? null; }
  /** Which hand an assistant has his flag in: the one he is about to need, or has just used. */
  flagHand(i: number, t: number): 0 | 1 {
    let best = SWAP, hand: 0 | 1 = 1;
    for (const c of this.at(t).flags[i - REF - 1]!) { const d = t < c.t ? c.t - t : Math.max(0, t - c.to); if (d < best) { best = d; hand = c.hand ?? 1; } }
    return hand;
  }
  pang(i: number, t: number): Pang | null { return i >= N ? null : this.at(t).pangs[i]!.find((p) => t >= p.t && t < p.to) ?? null; }
  /** The last knock he took, if he is still feeling it. */
  jolt(i: number, t: number): Jolt | null { return i >= N ? null : this.at(t).jolts[i]!.find((j) => t >= j.t - 1 && t < j.t + JOLT) ?? null; }
  /** Who he is up against, if anybody. */
  rub(i: number, t: number, o: Rub): Rub {
    if (i >= N) { o.k = o.x = o.y = 0; return o; }
    const r = this.at(t), f = clamp(t - r.a, 0, r.n - 1), k = Math.floor(f), q = Math.min(r.n - 1, k + 1), u = f - k, at = (c: number): number => r.rub[(k * N + i) * 3 + c]! * (1 - u) + r.rub[(q * N + i) * 3 + c]! * u;
    o.k = at(0); o.x = o.k > 1e-4 ? at(1) / o.k : 0; o.y = o.k > 1e-4 ? at(2) / o.k : 0; return o;
  }
  moves(i: number, t: number): readonly Move[] { return this.at(t).moves[i]!; }
  /** The man with the ball in his hands, or -1. */
  hands(t: number): number {
    const k = clamp(Math.floor(t), 1, this.p.tape.n), o = this.p.tape.owner(k);
    return o >= 0 && this.p.tape.pos[k * POS + 2]! > 60 ? o : -1;
  }
  live(t: number): boolean { return this.p.tape.playing(clamp(Math.floor(t), 1, this.p.tape.n)); }
  owner(t: number): number { return this.p.tape.owner(clamp(Math.floor(t), 1, this.p.tape.n)); }
  /** The goal being celebrated, if one is. */
  party(t: number): Party | null {
    for (const g of this.p.goals) if (t >= g.t && t < g.t + PARTY) return this.plan(g);
    return null;
  }
  private plans = new Map<number, Party>();
  private plan(g: Passage['goals'][number]): Party {
    const old = this.plans.get(g.t); if (old) return old;
    const { tape } = this.p, o = Math.max(1, g.t) * POS, hero = this.hero(g), at = (i: number, c: number): number => tape.pos[o + 3 + i * 2 + c]! / 100, right = this.goalAt(g.t), px = at(hero, 0), py = at(hero, 1);
    // the same goal is always celebrated the same way, and nobody slides on his knees for an own goal
    const rite = g.own ? 'huddle' as const : RITES[(hero * 7 + Math.round(px * 10) + Math.round(py * 10)) % 4]!;
    // towards the nearer corner, but no further than leaves time for the others to catch him up
    const cx = right ? W - 5 : 5, cy = py < H / 2 ? 4 : H - 4, run = Math.min(1, { slide: 14, line: 13, leap: 11, huddle: 9 }[rite] / Math.max(1, Math.hypot(cx - px, cy - py))), x = px + (cx - px) * run, y = py + (cy - py) * run, far = (i: number): number => Math.hypot(at(i, 0) - x, at(i, 1) - y);
    const mates = Array.from({ length: 10 }, (_, j) => g.side * 11 + 1 + j).filter((i) => i !== hero && at(i, 0) > -10).sort((a, b) => far(a) - far(b));
    const party: Party = { t: g.t, side: g.side, hero, mates, rite, x, y };
    this.plans.set(g.t, party); return party;
  }
  /** The man about to take a corner, a free kick or a penalty near the goal, and when he strikes it. */
  setPiece(t: number): { i: number; t: number } | null {
    const { tape, b } = this.p;
    for (let i = 0; i < N; i++) for (const m of this.at(t).moves[i]!) {
      const spot = Math.abs(Math.min(m.x, W - m.x) - 11) < 1 && Math.abs(m.y - H / 2) < 1; // a penalty is watched all the way in
      if (m.kind !== 'kick' || t > m.t + (spot ? 16 : 5) || t < m.t - 40 || m.t > b || tape.playing(Math.max(1, m.t - 2))) continue;
      if (Math.min(m.x, W - m.x) < 34) return { i, t: m.t };
    }
    return null;
  }
  mood(i: number, t: number): Mood { if (i >= N) return 0; const g = this.party(t); return !g || t < g.t + 2 ? 0 : (i < 11 ? 0 : 1) === g.side ? 1 : 2; }

  private hero(g: { t: number; side: Side; id: string; own: boolean }): number {
    const { men, tape } = this.p;
    let k = 0; while (k + 1 < men.length && men[k + 1]!.t <= g.t) k++;
    const i = g.own ? -1 : men[k]!.who.findIndex((m) => m[2] === g.id);
    if (i >= 0) return i;
    // nobody to thank for an own goal but the nearest man
    const gx = this.goalAt(g.t) ? W : 0, o = Math.max(1, g.t - 1) * POS;
    let best = g.side * 11 + 9, d = 1e9;
    for (let j = g.side * 11 + 1; j < g.side * 11 + 11; j++) { const q = Math.hypot(tape.pos[o + 3 + j * 2]! / 100 - gx, tape.pos[o + 4 + j * 2]! / 100 - H / 2); if (q < d) { d = q; best = j; } }
    return best;
  }
  /** Is it the goal on the right that the ball went into? */
  private goalAt(t: number): boolean { return this.p.tape.pos[Math.max(1, t - 1) * POS]! > (W / 2) * 100; }

  // ── Working it out ────────────────────────────────────────────────────────

  private build(a: number, b: number): Reach {
    const { tape } = this.p, r = new Reach(a, b), { n } = r, raw = (k: number, c: number): number => tape.pos[clamp(a + k, 1, tape.n) * POS + c]! / 100;
    for (let k = 0; k < n; k++) for (let i = 0; i < N; i++) {
      const x = raw(k, 3 + i * 2), o = k * N + i;
      r.x[o] = x; r.y[o] = raw(k, 4 + i * 2); r.here[o] = x < -10 || tape.meta[(a + k) * META + i] === 255 ? 0 : 1;
    }
    this.fly(r, raw);
    this.read(r, raw);
    this.punts(r);
    this.contest(r, raw);
    this.feel(r, raw);
    for (const ms of r.moves) ms.forEach((m) => { m.fast = this.fast(r, r.moves.indexOf(ms), m, raw); });
    for (const s of [r.x, r.y]) for (let pass = 0; pass < 2; pass++) smooth(s, r.here, n);
    // a ball out of the air is often hooked away across him: he need not get right round behind it first
    for (let i = 0; i < N; i++) for (const m of r.moves[i]!) if (m.kind === 'kick' && m.z > 0.4) { const o = clamp(m.t - r.a, 0, n - 1) * N + i, dx = m.x - r.x[o]!, dy = m.y - r.y[o]!; if (Math.hypot(dx, dy) > 0.15) m.face += clamp(angle(Math.atan2(dy, dx) - m.face), -1.25, 1.25); }
    for (let i = 0; i < N; i++) { this.wait(r, i); this.nudge(r, i); }
    this.spread(r);
    for (const g of this.p.goals) if (g.t < b && g.t + PARTY > a && g.t > a) this.celebrate(r, g);
    this.turn(r, raw);
    this.tussle(r);
    this.officiate(r, raw);
    this.assist(r, raw);
    return r;
  }

  /** On the tape a man is a dot, and two dots can be in the same place. Two bodies cannot, so each gives way by half, and never in a jerk. */
  private spread(r: Reach): void {
    const ox = new Float32Array(r.x.length), oy = new Float32Array(r.x.length);
    for (let go = 0; go < 3; go++) {
      const dx = new Float32Array(ox.length), dy = new Float32Array(ox.length);
      for (let k = 0; k < r.n; k++) for (let i = 0, a = k * N; i < N; i++, a++) for (let j = i + 1, b = a + 1; j < N; j++, b++) {
        if (!r.here[a] || !r.here[b]) continue;
        const ex = r.x[b]! + ox[b]! - r.x[a]! - ox[a]!; if (ex >= ROOM || ex <= -ROOM) continue;
        const ey = r.y[b]! + oy[b]! - r.y[a]! - oy[a]!, e = Math.sqrt(ex * ex + ey * ey); if (e >= ROOM || e < 1e-3) continue;
        const f = ((ROOM - e) / e) * 0.5; dx[a] = dx[a]! - ex * f; dy[a] = dy[a]! - ey * f; dx[b] = dx[b]! + ex * f; dy[b] = dy[b]! + ey * f;
      }
      for (const s of [dx, dy]) for (let pass = 0; pass < 2; pass++) smooth(s, r.here, r.n);
      for (let q = 0; q < ox.length; q++) { ox[q] = ox[q]! + dx[q]!; oy[q] = oy[q]! + dy[q]!; }
    }
    for (let q = 0; q < ox.length; q++) { r.x[q] = r.x[q]! + ox[q]!; r.y[q] = r.y[q]! + oy[q]!; }
  }

  /**
   * There is no referee on the tape, so he is made up: behind the play and to one side of it, seeing it a little late, and out of
   * everybody's way. Each place he is in depends only on the few seconds round it, so he is the same wherever the film is joined.
   */
  private officiate(r: Reach, raw: (k: number, c: number) => number): void {
    const { tape } = this.p, { x, y, v, vx, vy, face, phase } = r.ref, live = (k: number): boolean => tape.playing(clamp(r.a + k, 1, tape.n));
    const even = (s: Float32Array, w: number): void => { const o = s.slice(); let sum = 0, m = 0; for (let k = -w; k < r.n; k++) { if (k + w < r.n) { sum += o[k + w]!; m++; } if (k - w - 1 >= 0) { sum -= o[k - w - 1]!; m--; } if (k >= 0) s[k] = sum / m; } };
    for (let k = 0; k < r.n; k++) { x[k] = clamp(raw(k - 12, 0), 0, W); y[k] = clamp(raw(k - 12, 1), 0, H); }
    for (const s of [x, y]) for (let n = 0; n < 3; n++) even(s, 14);
    for (let k = 0; k < r.n; k++) { x[k] = W / 2 + (x[k]! - W / 2) * 0.72; y[k] = H / 2 + (y[k]! - H / 2) * 0.5 - 9; }
    // clear of the ball by a long way, and of everybody by an arm's length
    const give = (k: number, px: number, py: number, room: number, by: number): void => { const dx = x[k]! - px, dy = y[k]! - py, d = Math.hypot(dx, dy); if (d < room) { const f = ((room - d) * by) / Math.max(d, 0.3); x[k] = x[k]! + dx * f; y[k] = y[k]! + dy * f; } };
    for (let go = 0; go < 4; go++) {
      for (let k = 0; k < r.n; k++) { give(k, r.ball[k * 3]!, r.ball[k * 3 + 1]!, 7, 0.6); for (let i = 0; i < N; i++) if (r.here[k * N + i]) give(k, r.x[k * N + i]!, r.y[k * N + i]!, 2.2, 0.8); }
      for (const s of [x, y]) for (let n = 0; n < 2; n++) even(s, [9, 7, 6, 5][go]!);
    }
    for (let k = 0; k < r.n; k++) { give(k, r.ball[k * 3]!, r.ball[k * 3 + 1]!, 2, 0.8); for (let i = 0; i < N; i++) if (r.here[k * N + i]) give(k, r.x[k * N + i]!, r.y[k * N + i]!, 1.1, 0.9); }
    for (const s of [x, y]) { even(s, 2); even(s, 2); }
    // what he blows for, and which way he points: the way the side with the ball is going, at the corner or the goal kick, or back to the middle
    for (let k = 2; k < r.n - 2; k++) {
      if (live(k) || !live(k - 1)) continue;
      const t = r.a + k, goal = this.p.goals.some((g) => Math.abs(g.t - t) <= 2); let hurt = -1; for (let i = 0; i < N; i++) if (r.moves[i]!.some((m) => m.kind === 'fall' && Math.abs(m.t - t) < 4)) hurt = i;
      let back = k; while (back < r.n - 1 && !live(back)) back++;
      const bx = raw(back, 0), by = raw(back, 1), corner = Math.min(bx, W - bx) < 1.5 && Math.min(by, H - by) < 1.5, kick = Math.min(bx, W - bx) < 7 && Math.abs(by - H / 2) < 11; let dx = 0, dy = 0;
      if (goal) { dx = W / 2 - x[k]!; dy = H / 2 - y[k]!; } else if (hurt >= 0) { dx = (hurt < 11) === tape.homeRight(clamp(t - 1, 1, tape.n)) ? 1 : -1; } else if (corner || kick) { dx = bx - x[k]!; dy = by - y[k]!; } else continue;
      const d = Math.hypot(dx, dy) || 1; r.calls.push({ t: t + 1, to: t + (goal ? 30 : hurt >= 0 ? 28 : 22), x: dx / d, y: dy / d, blows: goal || hurt >= 0 });
    }
    let was = 0;
    for (let k = 0, first = true; k < r.n; k++) {
      const p = Math.max(0, k - 1), q = Math.min(r.n - 1, k + 1); vx[k] = ((x[q]! - x[p]!) * 10) / (q - p || 1); vy[k] = ((y[q]! - y[p]!) * 10) / (q - p || 1); v[k] = Math.hypot(vx[k]!, vy[k]!);
      const ball = Math.atan2(r.ball[k * 3 + 1]! - y[k]!, r.ball[k * 3]! - x[k]!), want = ball + angle(Math.atan2(vy[k]!, vx[k]!) - ball) * ease((v[k]! - 2.4) / 2);
      was = first ? want : was + clamp(angle(want - was) * 0.3, -0.45, 0.45); first = false; face[k] = was; phase[k] = (k ? phase[k - 1]! : 0.3) + 0.1 / cycle(v[k]!, v[k]! > 0.05 ? (vx[k]! * Math.cos(was) + vy[k]! * Math.sin(was)) / v[k]! : 1);
    }
  }

  /**
   * An assistant on each touchline, level with the last defender but one or with the ball if that is nearer the goal. He flags for
   * throw-ins on his side, corners and goal kicks at his end, and offside. Offside is not on the tape as such, so it is
   * read off it: play stops for the defenders where a man was who had been beyond them when the ball was played.
   */
  private assist(r: Reach, raw: (k: number, c: number) => number): void {
    const { tape } = this.p, live = (k: number): boolean => tape.playing(clamp(r.a + k, 1, tape.n)), right = (k: number): boolean => tape.homeRight(clamp(r.a + k, 1, tape.n));
    // how far up the pitch the last man but one is, for the side defending the goal at this end
    const last = (k: number, end: 1 | -1): number => { const off = right(k) === (end > 0) ? 11 : 0; let a = -1e9, b = -1e9; for (let j = off; j < off + 11; j++) { const x = raw(k, 3 + j * 2); if (x < -10) continue; const d = (x - W / 2) * end; if (d > a) { b = a; a = d; } else if (d > b) b = d; } return b; };
    r.lines.forEach((o, n) => {
      const end = n ? -1 : 1, top = n === 0, { x, y, v, vx, vy, face, phase } = o; let at = 0;
      for (let k = 0; k < r.n; k++) { const want = clamp(Math.max(last(Math.max(0, k - 3), end), (raw(Math.max(0, k - 3), 0) - W / 2) * end), 0, W / 2); at = k ? at + clamp(want - at, -0.72, 0.72) : want; x[k] = at; }
      for (const w of [5, 4, 3]) { const s = x.slice(); for (let k = 0; k < r.n; k++) { let sum = 0, m = 0; for (let q = Math.max(0, k - w); q <= Math.min(r.n - 1, k + w); q++) { sum += s[q]!; m++; } x[k] = sum / m; } }
      for (let k = 0; k < r.n; k++) {
        x[k] = W / 2 + x[k]! * end; let give = 0;
        // he steps back for whoever is taking a throw, or has run out of play
        for (let i = 0; i < N; i++) { const a = k * N + i, out = top ? r.y[a]! : H - r.y[a]!; if (r.here[a] && out < 1) give = Math.max(give, ease((2 - Math.abs(r.x[a]! - x[k]!)) / 1.4) * (1 - out)); }
        y[k] = give;
      }
      for (let pass = 0; pass < 2; pass++) { const s = y.slice(); for (let k = 0; k < r.n; k++) { let m = 0; for (let q = Math.max(0, k - 6); q <= Math.min(r.n - 1, k + 6); q++) m = Math.max(m * 0.999, s[q]! * (1 - Math.abs(q - k) / 9)); y[k] = m; } }
      for (let k = 0; k < r.n; k++) y[k] = top ? -0.9 - Math.min(2.2, y[k]!) : H + 0.9 + Math.min(2.2, y[k]!);
      let was = 0;
      for (let k = 0; k < r.n; k++) {
        const p = Math.max(0, k - 1), q = Math.min(r.n - 1, k + 1); vx[k] = ((x[q]! - x[p]!) * 10) / (q - p || 1); vy[k] = ((y[q]! - y[p]!) * 10) / (q - p || 1); v[k] = Math.hypot(vx[k]!, vy[k]!);
        // square on to the pitch, side-stepping to stay level, until he has to turn and run
        const on = top ? Math.PI / 2 : -Math.PI / 2, ball = Math.atan2(r.ball[k * 3 + 1]! - y[k]!, r.ball[k * 3]! - x[k]!), look = on + clamp(angle(ball - on), -0.7, 0.7), want = look + angle(Math.atan2(vy[k]!, vx[k]!) - look) * ease((v[k]! - 2.2) / 1.8);
        was = k ? was + clamp(angle(want - was) * 0.3, -0.4, 0.4) : want; face[k] = was; phase[k] = (k ? phase[k - 1]! : 0.6) + 0.1 / cycle(v[k]!, v[k]! > 0.05 ? (vx[k]! * Math.cos(was) + vy[k]! * Math.sin(was)) / v[k]! : 1);
      }
    });
    for (let k = 2; k < r.n - 2; k++) {
      if (live(k) || !live(k - 1)) continue;
      const t = r.a + k; if (this.p.goals.some((g) => Math.abs(g.t - t) <= 2)) continue;
      let back = k; while (back < r.n - 1 && !live(back)) back++;
      if (back >= r.n - 1) continue;
      const bx = raw(back, 0), by = raw(back, 1), side = tape.poss(clamp(r.a + back, 1, tape.n)), ahead = right(back) === (side === 0) ? 1 : -1, corner = Math.min(bx, W - bx) < 1.5 && Math.min(by, H - by) < 1.5, kick = Math.min(bx, W - bx) < 7 && Math.abs(by - H / 2) < 11;
      const flag = (n: 0 | 1, dx: number, dy: number, up: number, long: number): void => { const d = Math.hypot(dx, dy) || 1, f = r.lines[n].face[Math.min(r.n - 1, k + 4)]!, x = dx / d, y = dy / d; r.flags[n].push({ t: t + 2, to: t + long, x, y, blows: false, up, hand: -x * Math.sin(f) + y * Math.cos(f) < 0 ? 0 : 1 }); };
      if (corner || kick) { const n = bx > W / 2 ? 0 : 1, o = r.lines[n]; flag(n, bx - o.x[k]!, by - o.y[k]! || 0.1, corner ? -0.55 : 0.02, 20); }
      else if (Math.min(by, H - by) < 0.8) flag(by < H / 2 ? 0 : 1, ahead, 0, 1, 20);
      else if (this.offside(r, k, bx, by, side, raw, last)) { const n = ahead > 0 ? 1 : 0; flag(n, r.ball[k * 3]! - r.lines[n].x[k]! || 0.1, H / 2 - r.lines[n].y[k]!, 7, 34); }
    }
  }
  /** Was it stopped for offside? `side` has the ball next. */
  private offside(r: Reach, k: number, bx: number, by: number, side: 0 | 1, raw: (k: number, c: number) => number, last: (k: number, end: 1 | -1) => number): boolean {
    const other = side ? 0 : 11, t = r.a + k; if (r.moves.some((ms) => ms.some((m) => m.kind === 'fall' && Math.abs(m.t - t) < 4))) return false;
    let from = -1; for (let i = other; i < other + 11; i++) for (const m of r.moves[i]!) if ((m.kind === 'kick' || m.kind === 'head') && m.t < t - 3 && m.t > t - 60) from = Math.max(from, m.t - r.a);
    if (from < 0) return false;
    const end = this.p.tape.homeRight(clamp(r.a + from, 1, this.p.tape.n)) === (other === 0) ? 1 : -1, line = Math.max(0, last(from, end), (raw(from, 0) - W / 2) * end);
    for (let i = other; i < other + 11; i++) if ((raw(from, 3 + i * 2) - W / 2) * end > line - 0.1 && Math.hypot(raw(k, 3 + i * 2) - bx, raw(k, 4 + i * 2) - by) < 4) return true;
    return false;
  }

  /** Opponents shoulder to shoulder near the ball lean on each other, and a man who runs into one, or has the ball taken off him, is knocked off his stride. */
  private tussle(r: Reach): void {
    const { tape } = this.p, jolt = (i: number, k: number, x: number, y: number, hard: number): void => { const t = r.a + k, d = Math.hypot(x, y) || 1, js = r.jolts[i]!; if (!js.some((j) => Math.abs(j.t - t) < JOLT + 2) && !r.moves[i]!.some((m) => m.t > t - 4 && m.t < t + 6 && m.kind !== 'trap')) js.push({ t, x: x / d, y: y / d, hard }); };
    for (let i = 0; i < N; i++) for (const m of r.moves[i]!) {
      const k = m.t - r.a, was = m.kind === 'lunge' && m.got && k > 0 && k < r.n ? tape.owner(clamp(m.t - 1, 1, tape.n)) : -1;
      if (was >= 0 && (was < 11) !== (i < 11) && was % 11) jolt(was, k, r.x[k * N + was]! - r.x[k * N + i]!, r.y[k * N + was]! - r.y[k * N + i]!, 1);
    }
    for (let k = 1; k < r.n; k++) {
      if (!tape.playing(clamp(r.a + k, 1, tape.n)) || this.hands(r.a + k) >= 0) continue;
      const bx = r.ball[k * 3]!, by = r.ball[k * 3 + 1]!;
      for (let i = 1; i < 11; i++) { const a = k * N + i; if (!r.here[a]) continue; for (let j = 12; j < N; j++) {
        const b = k * N + j, x = r.x[b]! - r.x[a]!, y = r.y[b]! - r.y[a]!; if (!r.here[b] || Math.abs(x) > 1.2 || Math.abs(y) > 1.2) continue;
        const d = Math.hypot(x, y), far = Math.min(Math.hypot(bx - r.x[a]!, by - r.y[a]!), Math.hypot(bx - r.x[b]!, by - r.y[b]!)), s = ease((1.2 - d) / 0.45) * ease((6 - far) / 3); if (s <= 0) continue;
        for (const [o, g] of [[a, 1], [b, -1]] as const) if (s > r.rub[o * 3]!) { r.rub[o * 3] = s; r.rub[o * 3 + 1] = x * g * s; r.rub[o * 3 + 2] = y * g * s; }
        const close = d > 0.05 ? -((r.vx[b - N]! - r.vx[a - N]!) * x + (r.vy[b - N]! - r.vy[a - N]!) * y) / d : 0;
        if (d < 0.8 && close > 2.6) { const hard = clamp((close - 1.8) / 4, 0.25, 0.8); jolt(i, k, -x, -y, hard); jolt(j, k, x, y, hard); }
      } }
    }
    // nobody is up against somebody one moment and not the next
    for (let pass = 0; pass < 6; pass++) for (let c = 0; c < N * 3; c++) { let was = r.rub[c]!; for (let o = c + N * 3; o < r.rub.length - N * 3; o += N * 3) { const now = r.rub[o]!; r.rub[o] = was * 0.25 + now * 0.5 + r.rub[o + N * 3]! * 0.25; was = now; } }
  }

  /** The ball, and what becomes of it once it is out of play. */
  private fly(r: Reach, raw: (k: number, c: number) => number): void {
    const { tape, goals } = this.p, B = r.ball;
    for (let k = 0; k < r.n; k++) for (let c = 0; c < 3; c++) B[k * 3 + c] = raw(k, c);
    // brought down out of the air: the tape puts it straight on the grass
    for (let k = 1; k < r.n - 3; k++) { const z = raw(k - 1, 2); if (raw(k, 2) === 0 && z > 0.4 && tape.owner(r.a + k) >= 0) for (const [d, f] of [[0, 0.8], [1, 0.42], [2, 0.12]] as const) B[(k + d) * 3 + 2] = Math.max(raw(k + d, 2), z * f); }
    for (let k = 2; k < r.n; k++) {
      if (tape.playing(r.a + k) || !tape.playing(r.a + k - 1)) continue;
      const goal = goals.some((g) => Math.abs(g.t - (r.a + k)) <= 1), p = [raw(k - 1, 0), raw(k - 1, 1), raw(k - 1, 2)], v = [0, 1, 2].map((c) => (raw(k - 1, c) - raw(k - 2, c)) * 10), gx = p[0]! > W / 2 ? W : 0, d = gx ? 1 : -1;
      let caught = false;
      // it stays gone until somebody is about to take the restart
      let back = k; while (back < r.n && !tape.playing(r.a + back)) back++;
      const until = Math.min(r.n, k + (goal ? PARTY : clamp(back - k - 14, 4, 30)));
      for (let j = k; j < until; j++) {
        for (let s = 0; s < 5; s++) {
          const dt = 0.02, drag = 1 - 0.0133 * Math.hypot(v[0]!, v[1]!, v[2]!) * dt;
          for (let c = 0; c < 3; c++) { v[c] = v[c]! * drag; p[c] = p[c]! + v[c]! * dt; }
          v[2] = v[2]! - 9.81 * dt;
          if (p[2]! <= 0) { p[2] = 0; v[2] = v[2]! < -0.8 ? -v[2]! * 0.5 : 0; const f = v[2] ? 0.86 : 1 - 1.1 * dt; v[0] = v[0]! * f; v[1] = v[1]! * f; }
          if (goal) {
            // into the net, which gives and then drops it
            const deep = (p[0]! - gx) * d, back = 1.85 - 0.3 * p[2]!;
            if (deep > back) { p[0] = gx + d * back; v[0] = -d * Math.min(0.5, Math.abs(v[0]!) * 0.06); v[1] = v[1]! * 0.3; v[2] = v[2]! * 0.3; }
            if (deep > 0.5) caught = true;
            if (caught && deep < 0.45) { p[0] = gx + d * 0.45; v[0] = 0; }
            if (Math.abs(p[1]! - H / 2) > 3.5 && deep > 0) { p[1] = H / 2 + Math.sign(p[1]! - H / 2) * 3.5; v[1] = -v[1]! * 0.08; }
            if (p[2]! > 2.3 && deep > 0) { p[2] = 2.3; v[2] = Math.min(0, v[2]!); }
          } else {
            // the boards
            if (p[2]! < 1 && (p[0]! < -5 || p[0]! > W + 5)) { p[0] = clamp(p[0]!, -5, W + 5); v[0] = -v[0]! * 0.35; }
            if (p[2]! < 1 && (p[1]! < -4.5 || p[1]! > H + 4.5)) { p[1] = clamp(p[1]!, -4.5, H + 4.5); v[1] = -v[1]! * 0.35; }
          }
        }
        for (let c = 0; c < 3; c++) B[j * 3 + c] = p[c]!;
      }
    }
  }

  /** Who did what to the ball. */
  private read(r: Reach, raw: (k: number, c: number) => number): void {
    const { tape } = this.p, own = (k: number): number => tape.owner(clamp(r.a + k, 1, tape.n)), live = (k: number): boolean => tape.playing(clamp(r.a + k, 1, tape.n)), act = (k: number, i: number): number => tape.act(clamp(r.a + k, 1, tape.n), i);
    const gap = (k: number, i: number): number => Math.hypot(raw(k, 0) - raw(k, 3 + i * 2), raw(k, 1) - raw(k, 4 + i * 2));
    const here = (k: number, i: number): boolean => r.here[clamp(k, 0, r.n - 1) * N + i] === 1;
    const near = (k: number, side: -1 | 0 | 1, not = -1): number => { let b = -1, d = 2.3; for (let i = 0; i < N; i++) { if (i === not || !here(k, i) || (side >= 0 && (i < 11 ? 0 : 1) !== side)) continue; const q = gap(k, i); if (q < d) { d = q; b = i; } } return b; };
    const add = (i: number, k: number, kind: MoveKind, more: Partial<Move> = {}): void => {
      const list = r.moves[i]!, t = r.a + k;
      if (list.some((m) => Math.abs(m.t - t) < 2)) return;
      if (kind === 'kick' && raw(k, 2) > 1.4 && this.hands(t) !== i && this.hands(t - 1) !== i) kind = 'head'; // nobody's boot goes up there
      if (kind === 'head' && i % 11 === 0) { kind = 'gather'; more = { ...more, how: [1, 2, 3].some((n) => this.hands(t + n) === i) ? 'hold' : raw(k, 2) > 1.75 ? 'punch' : 'push' }; } // a keeper uses his hands
      const face = Math.atan2(raw(k, 1) - raw(k, 4 + i * 2), raw(k, 0) - raw(k, 3 + i * 2));
      list.push({ t, kind, x: raw(k, 0), y: raw(k, 1), z: raw(k, 2), face, power: 0, side: this.feet[i]!, tilt: 0, got: true, how: 'hold', from: t, fast: false, punt: false, ...more });
      list.sort((p, q) => p.t - q.t);
    };
    for (let k = 1; k < r.n - 1; k++) {
      const was = own(k - 1), is = own(k), ox = raw(k + 1, 0) - raw(k, 0), oy = raw(k + 1, 1) - raw(k, 1), out = Math.hypot(ox, oy), z = raw(k, 2);
      if (!live(k)) {
        // brought down: he had it at his feet, there was a man on him and the whistle went
        if (live(k - 1) && was >= 0 && raw(k - 1, 0) > 0.6 && raw(k - 1, 0) < W - 0.6 && raw(k - 1, 1) > 0.6 && raw(k - 1, 1) < H - 0.6) {
          const d = near(k - 1, was < 11 ? 1 : 0);
          if (d >= 0 && gap(k - 1, d) < 2 && Math.hypot(raw(k, 0) - raw(k - 1, 0), raw(k, 1) - raw(k - 1, 1)) < 3) { add(d, k - 1, 'lunge', { x: raw(k - 1, 0), y: raw(k - 1, 1), z: 0 }); add(was, k, 'fall', { x: r.x[k * N + was]!, y: r.y[k * N + was]!, z: 0 }); }
        }
        continue;
      }
      if (out > 4) continue;
      // he had it and struck it: it was still at his feet a tick ago, and may already be somebody else's
      const bx = raw(k, 0) - raw(k - 1, 0), by = raw(k, 1) - raw(k - 1, 1), sent = Math.hypot(bx, by);
      const kicked = was >= 0 && is !== was && live(k - 1) && sent > 0.5 && sent < 4 && (act(k - 1, was) === Act.KICK || act(k, was) === Act.KICK);
      if (kicked) {
        // met first time, which is one movement and not two
        r.moves[was] = r.moves[was]!.filter((m) => m.t < r.a + k - 2);
        add(was, k - 1, 'kick', { face: Math.atan2(by, bx), power: sent * 10 }); if (is < 0 && Math.hypot(ox - bx, oy - by) < 0.5) continue;
      }
      // he strikes it: the moment it leaves him while he is kicking
      let struck = -1;
      for (let i = 0; i < N; i++) if (!(kicked && i === was) && act(k, i) === Act.KICK && is !== i && (act(k - 1, i) !== Act.KICK || was === i) && gap(k, i) < 4.6 && (struck < 0 || gap(k, i) < gap(k, struck))) struck = i;
      // a throw or a header passed on does not count as a kick on the tape
      if (struck < 0 && !kicked && is < 0 && (!live(k - 1) || was >= 0) && out > 0.35) struck = was >= 0 && gap(k, was) < 1.6 ? was : live(k - 1) ? -1 : near(k, -1);
      if (struck >= 0 && out > 0.15) {
        const line = (raw(k, 1) < 1 || raw(k, 1) > H - 1) && raw(k, 0) > 1.5 && raw(k, 0) < W - 1.5, throwIn = !live(k - 1) && line;
        add(struck, k, throwIn ? 'throw' : z > 1.3 && own(k - 1) < 0 ? 'head' : 'kick', { face: Math.atan2(oy, ox), power: out * 10, });
        continue;
      }
      if (is >= 0 && was !== is) {
        const gk = is % 11 === 0 && act(k, is) === Act.DIVE;
        if (gk) this.stop(r, raw, k, is, true, add);
        else if (live(k - 1)) {
          const side = is < 11 ? 0 : 1, lost = was >= 0 && !kicked && (was < 11 ? 0 : 1) !== side, up = raw(k - 1, 2);
          add(is, k, lost ? 'lunge' : up > 0.95 && up < 1.7 ? 'chest' : 'trap', { z: lost ? 0 : Math.min(up, 1.25), face: Math.atan2(raw(k - 1, 1) - raw(k, 4 + is * 2), raw(k - 1, 0) - raw(k, 3 + is * 2)) });
        }
        continue;
      }
      // the ball changes its mind in mid-air, so somebody got something on it
      if (live(k - 1) && is < 0) {
        if (Math.hypot(ox - bx, oy - by) > 0.3) {
          const i = was >= 0 ? near(k, was < 11 ? 1 : 0) : near(k, -1);
          if (i < 0) continue;
          if (i % 11 === 0 && act(k, i) === Act.DIVE) this.stop(r, raw, k, i, true, add);
          else add(i, k, z > 1.3 ? 'head' : was >= 0 ? 'lunge' : z > 0.95 && out < 0.9 ? 'chest' : z > 0.7 && out < 0.9 ? 'trap' : 'kick', { face: Math.atan2(oy, ox), power: out * 10 });
        }
      }
    }
    // shots that beat the keeper, or missed: he goes for the ones he might have had
    for (const g of [0, 11]) for (let k = 1; k < r.n - 1; k++) {
      if (act(k, g) !== Act.DIVE || act(k - 1, g) === Act.DIVE || !here(k, g)) continue;
      const gx = raw(k, 3 + g * 2) > W / 2 ? W : 0;
      for (let j = k; j < Math.min(r.n - 1, k + 22); j++) {
        const t = r.a + j;
        if (r.moves[g]!.some((m) => m.t >= r.a + k && m.t <= t)) break;
        const d = raw(j, 3 + g * 2) - gx, past = Math.abs(r.ball[(j + 1) * 3]! - gx) < Math.abs(d) + 0.3 && Math.abs(raw(k, 0) - gx) > Math.abs(d) + 0.5;
        if (!past) continue;
        const lat = Math.abs(r.ball[j * 3 + 1]! - raw(j, 4 + g * 2)), goal = this.p.goals.some((q) => q.t >= t && q.t < t + 5);
        if (goal || (lat < 3.4 && Math.abs(r.ball[j * 3 + 1]! - H / 2) < 5.2 && r.ball[j * 3 + 2]! < 3)) this.stop(r, raw, j, g, false, add);
        break;
      }
      // two goes at the same ball are one movement
      r.moves[g] = r.moves[g]!.filter((m) => m.got || !r.moves[g]!.some((n) => n.got && Math.abs(n.t - m.t) < 7));
    }
  }

  private punts(r: Reach): void {
    for (const i of [0, 11]) for (const m of r.moves[i]!) {
      const k = m.t - r.a; if (m.kind !== 'kick' || k < 4 || ![0, 1, 2].some((n) => this.hands(m.t - n) === i)) continue;
      m.punt = true; m.z = 0.38; [0.38, 0.62, 0.82].forEach((z, n) => { r.ball[(k - n) * 3 + 2] = z; });
    }
  }

  /** Whoever is marking a man who heads it goes up with him, and gets there second. */
  private contest(r: Reach, raw: (k: number, c: number) => number): void {
    for (let i = 0; i < N; i++) for (const m of r.moves[i]!) {
      if (m.kind !== 'head' || !m.got || m.z < 1.85) continue;
      const k = m.t - r.a, at = (j: number): [number, number] => [raw(k, 3 + j * 2), raw(k, 4 + j * 2)], [x, y] = at(i); let rival = -1, d = 1.5;
      for (let j = i < 11 ? 12 : 1; j < (i < 11 ? N : 11); j++) { const [u, v] = at(j), q = Math.hypot(u - x, v - y); if (q < d && r.here[k * N + j] && !r.moves[j]!.some((n) => Math.abs(n.t - m.t) < 9)) { d = q; rival = j; } }
      if (rival < 0) continue;
      const [u, v] = at(rival); r.moves[rival]!.push({ ...m, face: Math.atan2(m.y - v, m.x - u), z: m.z - 0.14, power: 0, side: this.feet[rival]!, got: false }); r.moves[rival]!.sort((p, q) => p.t - q.t);
    }
  }

  /** What the last few seconds have done to them. Only what anybody in the ground could see. */
  private feel(r: Reach, raw: (k: number, c: number) => number): void {
    const { tape } = this.p, live = (k: number): boolean => tape.playing(clamp(r.a + k, 1, tape.n));
    const mates = (i: number, k: number, far: number): number[] => { const d = (j: number): number => Math.hypot(raw(k, 3 + j * 2) - raw(k, 3 + i * 2), raw(k, 4 + j * 2) - raw(k, 4 + i * 2)), own = i < 11 ? 0 : 11; return Array.from({ length: 10 }, (_, j) => own + 1 + j).filter((j) => j !== i && r.here[k * N + j] && d(j) < far).sort((a, b) => d(a) - d(b)); };
    const pang = (i: number, k: number, n: number, kind: Pang['kind']): void => { const t = r.a + k; if (!r.pangs[i]!.some((p) => t < p.to && t + n > p.t)) r.pangs[i]!.push({ t, to: t + n, kind }); };
    for (let i = 0; i < N; i++) for (const m of r.moves[i]!) {
      const k = m.t - r.a;
      if (m.kind === 'fall') {
        mates(i, k, 28).slice(0, 3).forEach((j, n) => pang(j, k + 3 + n * 2, 20 + n * 3, 'appeal'));
        for (let j = i < 11 ? 11 : 0; j < (i < 11 ? N : 11); j++) if (r.moves[j]!.some((n) => n.kind === 'lunge' && Math.abs(n.t - m.t) < 3)) pang(j, k + 9, 20, 'plea');
        continue;
      }
      if (i % 11 === 0 || !m.got || (m.kind !== 'kick' && m.kind !== 'head') || m.power < (m.kind === 'head' ? 8 : 13)) continue;
      // was it at goal?
      const c = Math.cos(m.face), gx = c > 0 ? W : 0, out = Math.abs(gx - m.x), wide = Math.abs(m.y + Math.tan(m.face) * (gx - m.x) - H / 2);
      if (out > 34 || Math.abs(c) < 0.25 || wide > 9) continue;
      const keeper = [0, 11].reduce((a, g) => (Math.abs(raw(k, 3 + g * 2) - gx) < Math.abs(raw(k, 3 + a * 2) - gx) ? g : a), 0);
      if ((keeper < 11) === (i < 11)) continue; // his own goal
      for (let j = k + 2; j < Math.min(r.n - 30, k + 26); j++) {
        if (this.p.goals.some((g) => g.t >= m.t && g.t < m.t + 40)) break;
        const gone = !live(j) && Math.min(raw(j - 1, 0), W - raw(j - 1, 0)) < 3, saved = r.moves[keeper]!.some((n) => n.t === r.a + j && n.got && (n.kind === 'dive' || n.kind === 'gather'));
        if (!gone && !saved) { if (!live(j) || (tape.owner(clamp(r.a + j, 1, tape.n)) >= 0 && tape.owner(clamp(r.a + j, 1, tape.n)) !== keeper)) break; continue; }
        pang(i, j + 2, gone ? 34 : 22, 'rue'); mates(i, j, 22).slice(0, 2).forEach((q, n) => pang(q, j + 5 + n * 3, 22, 'mate')); break;
      }
    }
  }

  /** A keeper going for a shot. */
  private stop(r: Reach, raw: (k: number, c: number) => number, k: number, i: number, got: boolean, add: (i: number, k: number, kind: MoveKind, more?: Partial<Move>) => void): void {
    const p = Math.max(0, k - 5), x0 = raw(p, 3 + i * 2), y0 = raw(p, 4 + i * 2), bx = r.ball[k * 3]!, by = r.ball[k * 3 + 1]!, z = got ? Math.max(0.12, raw(k - 1, 2)) : r.ball[k * 3 + 2]!;
    // square to where the shot came from
    const q = Math.max(0, k - 4), face = Math.atan2(r.ball[q * 3 + 1]! - y0, r.ball[q * 3]! - x0), lat = -(bx - x0) * Math.sin(face) + (by - y0) * Math.cos(face), far = Math.abs(lat), side = lat < 0 ? -1 : 1;
    const { tape } = this.p, keeps = [1, 2, 3].some((n) => this.hands(r.a + k + n) === i), busy = z > 1.75 && Array.from({ length: N }, (_, j) => j).some((j) => j !== i && tape.act(clamp(r.a + k, 1, tape.n), j) >= 0 && Math.hypot(raw(k, 3 + j * 2) - bx, raw(k, 4 + j * 2) - by) < 2.5);
    const how = !got || keeps ? 'hold' as const : busy && far < 1.4 ? 'punch' as const : 'push' as const;
    if (far < 0.75 || how === 'punch') { add(i, k, 'gather', { x: bx, y: by, z, face, side, got, how }); return; }
    const hip = clamp(0.5 + z * 0.3, 0.45, 1.05), tilt = Math.min(1.62, Math.acos(clamp((z - hip) / 1.15, -0.05, 0.95)), Math.asin(Math.min(1, (far + 0.35) / 1.15)) + (z < 0.7 ? 0.5 : 0.1));
    add(i, k, 'dive', { x: bx, y: by, z, face, side, tilt, got, how });
  }

  /**
   * A man about to take a dead ball is often on top of it on the tape, and stays there. He should be a couple of steps behind it,
   * looking where he means to send it, and come in to strike it. Film that has him there already is left alone.
   */
  private wait(r: Reach, i: number): void {
    const { tape } = this.p, { x, y } = r;
    for (const m of r.moves[i]!) {
      const k = m.t - r.a; if ((m.kind !== 'kick' && m.kind !== 'throw') || k < 2 || k >= r.n || tape.playing(Math.max(1, m.t - 1))) continue;
      const far = (q: number): number => Math.hypot(x[q * N + i]! - m.x, y[q * N + i]! - m.y);
      let from = k; while (from > 0 && k - from < WAIT && !tape.playing(r.a + from - 1) && r.here[(from - 1) * N + i] && far(from - 1) < 3.4) from--;
      for (const n of r.moves[i]!) if (n.t < m.t) from = Math.min(k, Math.max(from, n.t + 9 - r.a)); // he finishes what he was doing
      m.from = r.a + from; if (k - from < 8) continue;
      // how far back, and round to the side so that the foot he kicks with comes through it
      const back = m.kind === 'throw' ? 0.75 : clamp(0.9 + (m.power - 8) * 0.09, 0.9, 2.3), room = (turn: number): number => { let least = 9; for (const q of [0.5, 0.75, 1]) { const px = m.x - Math.cos(m.face + turn) * back * q, py = m.y - Math.sin(m.face + turn) * back * q; least = Math.min(least, Math.hypot(Math.min(px, W - px), Math.min(py, H - py))); } return least; };
      const turns = m.kind === 'throw' ? [0] : [0.5 * m.side, 0.95 * m.side, 0.1 * m.side, -0.4 * m.side, 1.3 * m.side], turn = turns.find((a) => room(a) > 0.5) ?? 0, tx = m.x - Math.cos(m.face + turn) * back, ty = m.y - Math.sin(m.face + turn) * back;
      const run = m.kind === 'throw' ? 9 : Math.round(4 + back * 3.4), before = Math.max(from, k - run - 2);
      if (far(before) > 0.9) continue;
      const settle = Math.min(18, (k - run - from) * 0.6); if (settle < 4) continue;
      const at = before * N + i, ox = tx - x[at]!, oy = ty - y[at]!;
const [ex, ey] = this.spot(m), z = k * N + i, cx = ex - x[z]!, cy = ey - y[z]!;
      for (let q = from; q < Math.min(r.n, k + 9); q++) {
        const g = q < k ? ease((q - from - 3) / settle) : ease((k + 9 - q) / 9), c = clamp((q - (k - run)) / run, 0, 1), on = c * c * (1.6 - 0.6 * c), o = q * N + i;
        x[o] = x[o]! + (ox + (cx - ox) * on) * g; y[o] = y[o]! + (oy + (cy - oy) * on) * g;
      }
    }
  }

  /** Was he running when he went in, and did he stop there? */
  private fast(r: Reach, i: number, m: Move, raw: (k: number, c: number) => number): boolean {
    if (m.kind !== 'lunge' && m.kind !== 'fall') return false;
    if (r.moves[i]!.some((n) => n.t > m.t && n.t < m.t + 10)) return false; // he has something else to do
    const k = m.t - r.a, went = (a: number, b: number): number => Math.hypot(raw(b, 3 + i * 2) - raw(a, 3 + i * 2), raw(b, 4 + i * 2) - raw(a, 4 + i * 2));
    return m.kind === 'fall' ? went(k - 5, k - 1) > 1.5 : i % 11 > 0 && went(k - 6, k - 2) > 2 && went(k + 2, k + 9) < 1.8;
  }

  private attend(r: Reach): void {
    const { tape } = this.p, { seen, ball, on } = r; seen.set(ball);
    for (let k = 1; k < r.n; k++) {
      const d = [0, 1, 2].map((c) => ball[k * 3 + c]! - ball[k * 3 - 3 + c]!); if (Math.hypot(d[0]!, d[1]!) < 4) continue;
      for (let j = -FIND; j < FIND; j++) { const q = k + j; if (q < 0 || q >= r.n) continue; const w = ease((j + 0.5 + FIND) / (FIND * 2)) - (j < 0 ? 0 : 1); for (let c = 0; c < 3; c++) seen[q * 3 + c] = seen[q * 3 + c]! + d[c]! * w; }
    }
    for (let k = 0; k < r.n; k++) { let s = 0; for (let j = -4; j <= 4; j++) s += tape.playing(clamp(r.a + k + j, 1, tape.n)) ? 1 : 0; on[k] = s / 9; }
  }

  /**
   * Where the tape has him really knock the ball on and catch it up, his stride is hurried or held back a little so that
   * there is a boot at the ball each time. Answers how much of each moment is like that.
   */
  private touches(r: Reach): Float32Array {
    const { tape } = this.p, real = new Float32Array(r.n), { ball } = r, off = (k: number, i: number): number => Math.hypot(ball[k * 3]! - r.x[k * N + i]!, ball[k * 3 + 1]! - r.y[k * N + i]!), pace = (k: number): number => Math.hypot(ball[k * 3]! - ball[k * 3 - 3]!, ball[k * 3 + 1]! - ball[k * 3 - 2]!) * 10;
    const all: Array<Array<{ k: number; d: number }>> = Array.from({ length: N }, () => []);
    for (let k = 2; k < r.n - 2; k++) {
      const i = tape.owner(clamp(r.a + k, 1, tape.n)); if (i < 0 || !tape.playing(clamp(r.a + k, 1, tape.n)) || ball[k * 3 + 2]! > 0.05 || r.v[k * N + i]! < 3) continue;
      const d = off(k, i); if (d > 0.95 || d > off(k - 1, i) || d >= off(k + 1, i) || pace(k + 1) < pace(k) + 1 || r.moves[i]!.some((m) => Math.abs(m.t - r.a - k) < 3)) continue;
      const list = all[i]!, last = list[list.length - 1], was = last && k - last.k < STRIDE * 2 ? last.d : 0, at = r.base[k * N + i]!;
      // either boot will do: whichever asks less of him, and never more than half a stride in all
      let by = was + ((((0.45 - at - was) % 0.5) + 0.75) % 0.5) - 0.25; if (by > 0.5) by -= 0.5; if (by < -0.5) by += 0.5;
      list.push({ k, d: by });
    }
    all.forEach((list, i) => list.forEach((c, j) => {
      const before = list[j - 1], after = list[j + 1], joined = before && c.k - before.k < STRIDE * 2, on = after && after.k - c.k < STRIDE * 2;
      const put = (k: number, d: number): void => { if (k >= 0 && k < r.n) r.phase[k * N + i] = r.base[k * N + i]! + d; };
      const mark = (k: number, w: number): void => { if (k >= 0 && k < r.n) real[k] = Math.max(real[k]!, w); };
      put(c.k, c.d); mark(c.k, 1);
      if (!joined) for (let q = 1; q < STRIDE; q++) { put(c.k - q, c.d * ease(1 - q / STRIDE)); mark(c.k - q, ease(1 - q / 8)); }
      if (on) for (let k = c.k + 1; k < after.k; k++) { put(k, c.d + (after.d - c.d) * ((k - c.k) / (after.k - c.k))); mark(k, 1); }
      else for (let q = 1; q < STRIDE; q++) { put(c.k + q, c.d * ease(1 - q / STRIDE)); mark(c.k + q, ease((14 - q) / 6)); }
    }));
    return real;
  }

  /** On the tape a man on the run has the ball a fixed way in front of him. He really pushes it on with one foot and catches it up. */
  private dribble(r: Reach, real: Float32Array): void {
    const { tape } = this.p, own = (k: number): number => tape.owner(clamp(r.a + k, 1, tape.n)), on = new Float32Array(r.n);
    for (let k = 0; k < r.n; k++) {
      const i = own(k); if (i < 0 || !tape.playing(clamp(r.a + k, 1, tape.n)) || r.ball[k * 3 + 2]! > 0.05) continue;
      let free = 6; for (let q = 1; q < 6; q++) if (own(k - q) !== i || own(k + q) !== i) { free = q; break; }
      for (const m of r.moves[i]!) free = Math.min(free, Math.abs(m.t - r.a - k));
      on[k] = ease((free - 1) / 5) * ease((r.v[k * N + i]! - 2) / 3) * (1 - real[k]!);
    }
    for (let k = 0; k < r.n; k++) {
      if (!on[k]) continue;
      const o = k * N + own(k), side = this.feet[own(k)]!, s = (((r.phase[o]! - (side > 0 ? 0.42 : 0.92)) % 1) + 1) % 1, far = on[k]! * (-0.1 + 0.34 * 4 * s * (1 - s)), a = r.face[o]!;
      r.ball[k * 3] = r.ball[k * 3]! + Math.cos(a) * far - Math.sin(a) * 0.05 * side * on[k]!; r.ball[k * 3 + 1] = r.ball[k * 3 + 1]! + Math.sin(a) * far + Math.cos(a) * 0.05 * side * on[k]!;
    }
  }

  /** Where he has to be to do it. */
  private spot(m: Move): [number, number] {
    const c = Math.cos(m.face), s = Math.sin(m.face); let tx = m.x, ty = m.y;
    if (m.kind === 'dive') { const q = Math.sin(m.tilt) * 1.15 + (m.got ? 0 : 0.3); tx += s * m.side * q; ty -= c * m.side * q; }
    else {
      // a ball up in the air is met at the end of a long leg
      const on = m.kind === 'kick' ? (m.punt ? 0.2 : 0.5 * ease((m.z - 0.35) / 0.5)) : m.kind === 'trap' ? 0.3 * ease((m.z - 0.35) / 0.5) : 0, f = { kick: 0.34, head: 0.16, trap: 0.42, chest: 0.14, lunge: 0.72, throw: 0.34, gather: 0.42, fall: 0 }[m.kind as Exclude<MoveKind, 'dive'>], a = m.kind === 'kick' || m.kind === 'trap' || m.kind === 'lunge' ? (0.13 + (m.kind === 'kick' ? clamp((m.z - 0.4) * 0.3, 0, 0.16) : 0)) * m.side : 0;
      tx -= c * (f + on) - s * a; ty -= s * (f + on) + c * a;
    }
    return [tx, ty];
  }

  /** The last half metre, so that he is where he has to be to touch the ball. */
  private nudge(r: Reach, i: number): void {
    const ms = r.moves[i]!, { x, y } = r, dx = new Float32Array(r.n), dy = new Float32Array(r.n);
    ms.forEach((m, j) => {
      const k = m.t - r.a, o = k * N + i;
      if (k < 0 || k >= r.n || m.kind === 'fall' || (m.kind === 'head' && !m.got)) return;
      const [tx, ty] = this.spot(m);
      let ox = tx - x[o]!, oy = ty - y[o]!;
      const d = Math.hypot(ox, oy), most = m.kind === 'dive' ? 2.6 : m.kind === 'kick' && m.z > 0.4 ? 2.2 : this.p.tape.playing(Math.max(1, m.t - 1)) ? 1.5 : 4.6;
      if (d > most) { ox *= most / d; oy *= most / d; }
      const wait = m.kind === 'dive' ? 5 : m.kind === 'throw' ? 7 : Math.max(4, Math.min(d, most) / 0.42), lo = Math.max(k - wait, (ms[j - 1]?.t ?? -1e9) - r.a), rest = m.kind === 'dive' ? 27 : Math.max(5, Math.min(d, most) / 0.3), hi = Math.min(k + rest, (ms[j + 1]?.t ?? 1e9) - r.a);
      for (let q = Math.max(0, Math.ceil(lo)); q <= Math.min(r.n - 1, hi); q++) {
        const w = q <= k ? ease((q - lo) / Math.max(1e-6, k - lo)) : ease((hi - q) / Math.max(1e-6, hi - k));
        dx[q] = dx[q]! + ox * (q === k ? 1 : w); dy[q] = dy[q]! + oy * (q === k ? 1 : w);
      }
    });
    for (let k = 0; k < r.n; k++) { const o = k * N + i; if (r.here[o]) { x[o] = x[o]! + dx[k]!; y[o] = y[o]! + dy[k]!; } }
  }

  /** The tape has everybody walking back to the halfway line. Nobody does that. */
  private celebrate(r: Reach, g: Passage['goals'][number]): void {
    const k0 = g.t - r.a, plan = this.plan(g), { hero, rite, mates } = plan, right = this.goalAt(g.t), gx = right ? W : 0, d = right ? 1 : -1;
    const px = new Float32Array(N), py = new Float32Array(N), vx = new Float32Array(N), vy = new Float32Array(N);
    for (let i = 0; i < N; i++) { const o = k0 * N + i, q = Math.max(0, k0 - 2) * N + i; px[i] = r.x[o]!; py[i] = r.y[o]!; vx[i] = clamp((r.x[o]! - r.x[q]!) * 5, -8, 8); vy[i] = clamp((r.y[o]! - r.y[q]!) * 5, -8, 8); }
    const stand = plan.y < H / 2 ? -1 : 1; let hx = plan.x, hy = plan.y;
    const near = CLOSE[rite], arm = new Set([hero, ...mates.slice(0, near)]), room = rite === 'line' ? 0.66 : 0.72;
    // shoulder to shoulder, looking up at the stand, all round him, or round the back of him so that he can be seen; each man takes the nearest place left
    const back = Math.PI + (rite === 'slide' ? Math.atan2(hy - py[hero]!, hx - px[hero]!) : stand * Math.PI / 2)
    const slots = Array.from({ length: near }, (_, j): [number, number] => { const a = rite === 'huddle' ? ((j + 0.5) / near) * 2 * Math.PI : back + (j / (near - 1) - 0.5) * 3.7; return rite === 'line' ? [(j % 2 ? -1 : 1) * 0.72 * (1 + (j >> 1)), 0] : [Math.cos(a) * 0.86, Math.sin(a) * 0.86]; });
    const spot: number[] = [], free = slots.map((_, j) => j);
    for (const i of mates.slice(0, near)) { const d = (j: number): number => Math.hypot(hx + slots[j]![0] - px[i]!, hy + slots[j]![1] - py[i]!), open = rite === 'line' ? free.slice(0, 2) : free, j = open.reduce((a, b) => (d(b) < d(a) ? b : a)); spot.push(j); free.splice(free.indexOf(j), 1); }
    for (let k = k0 + 1; k < Math.min(r.n, k0 + PARTY); k++) {
      const s = k - k0;
      if (rite === 'slide' && s === SLIDE) { hx = px[hero]! + vx[hero]! * 0.61; hy = py[hero]! + vy[hero]! * 0.61; }
      for (let i = 0; i < N; i++) {
        const o = k * N + i;
        if (!r.here[o]) continue;
        let tx = px[i]!, ty = py[i]!, top = 0, hard = 0.16;
        if (i === hero) { tx = hx; ty = hy; top = s < 4 ? 3 : 6.4; if (rite === 'slide' && s > SLIDE) { top = 0; hard = 0.14; } }
        else if ((i < 11 ? 0 : 1) === g.side) {
          const j = mates.indexOf(i);
          if (j >= 0 && s > 2 + j * 0.6) {
            if (j >= near) { const a = j * 2.4 + 0.5, q = 2.6 + j * 0.35; tx = hx + Math.cos(a) * q; ty = hy + (rite === 'huddle' ? stand : -stand) * Math.abs(Math.sin(a)) * q * 0.7; top = 5; }
            else { const [sx, sy] = slots[spot[j]!]!; const chase = rite === 'slide' && s < SLIDE + 10; tx = (chase ? px[hero]! : hx) + sx * (chase ? 1.7 : 1); ty = (chase ? py[hero]! : hy) + sy * (chase ? 1.7 : 1); top = 7.2; }
          }
        } else if (i % 11 === 0) { hard = 0.2; } // the beaten keeper stays where he is
        else { const away = Math.hypot(px[i]! - hx, py[i]! - hy) < 9; tx = px[i]! - d * 3; if (away && s > 6) { tx = px[i]! + (px[i]! - hx); ty = py[i]! - stand * 4; } top = away && s > 6 ? 2.9 : s > 14 + (i % 5) * 4 ? 0.9 : 0; hard = 0.12; }
        const ex = tx - px[i]!, ey = ty - py[i]!, e = Math.hypot(ex, ey), want = Math.min(top, e * 2.4), ux = e > 0.05 ? (ex / e) * want : 0, uy = e > 0.05 ? (ey / e) * want : 0;
        if (e < 4 && top > 5) hard = 0.3;
        vx[i] = vx[i]! + (ux - vx[i]!) * hard; vy[i] = vy[i]! + (uy - vy[i]!) * hard;
      }
      // nobody runs through anybody
      for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) { const ex = px[j]! - px[i]!, ey = py[j]! - py[i]!, e = Math.hypot(ex, ey), least = arm.has(i) && arm.has(j) ? room : 0.85; if (e < least && e > 1e-4) { const f = ((least - e) / e) * 1.6, a = i === hero ? 0.2 : 1, b = j === hero ? 0.2 : 1; vx[i] = vx[i]! - ex * f * a; vy[i] = vy[i]! - ey * f * a; vx[j] = vx[j]! + ex * f * b; vy[j] = vy[j]! + ey * f * b; } }
      for (let i = 0; i < N; i++) {
        const o = k * N + i;
        if (!r.here[o]) continue;
        px[i] = px[i]! + vx[i]! * 0.1; py[i] = py[i]! + vy[i]! * 0.1;
        // or through the net
        if ((px[i]! - gx) * d > -0.5 && Math.abs(py[i]! - H / 2) < 4.4 && i % 11) px[i] = gx - d * 0.5;
        r.x[o] = px[i]!; r.y[o] = py[i]!;
      }
    }
  }

  /** Speeds, which way each man is facing, and where he is in his stride. */
  private turn(r: Reach, raw: (k: number, c: number) => number): void {
    const { n, x, y } = r, { tape } = this.p;
    for (let i = 0; i < N; i++) {
      let face = 0, phase = (i * 0.37) % 1, first = true, next = 0;
      const ms = r.moves[i]!;
      for (let k = 0; k < n; k++) {
        const o = k * N + i, p = Math.max(0, k - 1) * N + i, q = Math.min(n - 1, k + 1) * N + i, span = (q - p) / N || 1;
        let vx = ((x[q]! - x[p]!) * 10) / span, vy = ((y[q]! - y[p]!) * 10) / span, v = Math.hypot(vx, vy);
        // somebody coming on takes the place of the man he replaces
        if (v > 14) { vx = vy = v = 0; }
        r.vx[o] = vx; r.vy[o] = vy; r.v[o] = v;
        const t = r.a + k, bx = r.ball[k * 3]!, by = r.ball[k * 3 + 1]!, toBall = Math.atan2(by - y[o]!, bx - x[o]!), along = v > 0.05 ? Math.atan2(vy, vx) : toBall, party = this.party(t), gk = i % 11 === 0;
        while (next < ms.length && ms[next]!.t + 4 < t) next++;
        const m = ms[next], close = m ? m.t - t : 99, has = tape.owner(t) === i;
        let want: number;
        if (party && t > party.t + 2) {
          const out = y[o]! < H / 2 ? -Math.PI / 2 : Math.PI / 2, hero = i === party.hero, lined = party.rite === 'line' && (hero || party.mates.indexOf(i) < CLOSE.line), ho = k * N + party.hero;
          want = v > 1.4 ? along : (i < 11 ? 0 : 1) !== party.side ? face : hero ? (party.rite === 'slide' ? face : out) : lined ? out : i % 11 ? Math.atan2(y[ho]! - y[o]!, x[ho]! - x[o]!) : face;
        }
        else if (m && m.kind !== 'fall' && close <= (m.kind === 'lunge' && m.fast ? 4 : m.kind === 'dive' || m.kind === 'gather' || (m.kind === 'kick' && (m.z > 0.4 || m.punt)) ? 6 : 2) && close >= (m.kind === 'dive' ? -20 : m.kind === 'lunge' && m.fast ? -8 : -2)) want = m.face;
        else if (m && m.from < m.t && t >= m.from && t < m.t) want = m.face; // about to take it
        else if (has) want = Math.atan2(raw(k, 1) - raw(k, 4 + i * 2), raw(k, 0) - raw(k, 3 + i * 2));
        else { const w = ease((v - (gk ? 3.5 : 1.6)) / 2.6); want = toBall + angle(along - toBall) * w; }
        if (first) { face = want; first = false; } else face += clamp(angle(want - face) * 0.42, -0.75, 0.75);
        r.face[o] = face;
        phase += 0.1 / cycle(v, v > 0.05 ? Math.cos(along - face) : 1); r.phase[o] = phase;
      }
    }
  }
}

/** how long he takes to fall into step with the ball, and out again */
const STRIDE = 12;
/** how long, either side, it takes them to find a ball that has been moved */
const FIND = 5;
/** how long after the goal he goes down on his knees */
/** how close two men can stand, in metres */
const ROOM = 0.6;
export const SLIDE = 20;
/** the referee, wherever a player's number would go, and after him his two assistants */
export const REF = 23, OFFICIALS = 3;
/** how long before he needs it an assistant has his flag in the right hand */
const SWAP = 40;
/** how long a knock lasts */
export const JOLT = 9;
/** Seconds before and after contact that a move shows for. */
export const SPAN: Record<MoveKind, [number, number]> = { kick: [-0.45, 0.6], head: [-0.5, 0.5], trap: [-0.25, 0.25], chest: [-0.3, 0.35], lunge: [-0.25, 0.45], throw: [-1.6, 0.4], dive: [-0.5, 2.7], gather: [-0.4, 0.6], fall: [-0.1, 3.2] };

/** A quarter, a half, a quarter, leaving jumps as jumps. */
function smooth(s: Float32Array, here: Uint8Array, n: number): void {
  for (let i = 0; i < N; i++) {
    let was = s[i]!;
    for (let k = 1; k < n - 1; k++) {
      const o = k * N + i, now = s[o]!, next = s[o + N]!;
      if (here[o] && here[o - N] && here[o + N] && Math.abs(next - now) < 2.6 && Math.abs(now - was) < 2.6) s[o] = was * 0.25 + now * 0.5 + next * 0.25;
      was = now;
    }
  }
}
