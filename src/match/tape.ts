/** What the viewer holds: everything that has been played, indexed by tick. */
import type { MatchEvent, Thought } from '../engine/types.ts';
import { META, POS, type Chunk, type Sample } from './live.ts';

export class Tape {
  pos: Int16Array;
  meta: Uint8Array;
  /** last tick on tape */
  n = 0;
  epoch = 0;
  events: MatchEvent[] = [];
  thoughts: Thought[] = [];
  samples: Sample[] = [];
  /** room for a whole match unless told otherwise; it grows if it has to */
  constructor(room = 62000) { this.pos = new Int16Array(room * POS); this.meta = new Uint8Array(room * META); }

  add(c: Chunk): void {
    if (c.epoch < this.epoch) return;
    if (c.epoch > this.epoch || c.from <= this.n) this.cut(c.from - 1);
    this.epoch = c.epoch;
    const need = c.from + c.n + 1;
    if (need * POS > this.pos.length) {
      const p = new Int16Array(Math.ceil(need * 1.25) * POS); p.set(this.pos); this.pos = p;
      const m = new Uint8Array(Math.ceil(need * 1.25) * META); m.set(this.meta); this.meta = m;
    }
    this.pos.set(c.pos.subarray(0, c.n * POS), c.from * POS);
    this.meta.set(c.meta.subarray(0, c.n * META), c.from * META);
    this.n = c.from + c.n - 1;
    for (const e of c.events) this.events.push(e);
    for (const t of c.thoughts) this.thoughts.push(t);
    for (const s of c.samples) this.samples.push(s);
  }

  /** Forget everything after tick t. */
  cut(t: number): void {
    this.n = Math.min(this.n, t);
    this.events = this.events.filter((e) => e.t <= t);
    this.thoughts = this.thoughts.filter((e) => e.t <= t);
    this.samples = this.samples.filter((e) => e.t <= t);
  }

  owner(t: number): number { const o = this.meta[t * META + 22]!; return o === 255 ? -1 : o; }
  act(t: number, i: number): number { return this.meta[t * META + i]!; }
  playing(t: number): boolean { return (this.meta[t * META + 23]! & 1) === 1; }
  poss(t: number): 0 | 1 { return ((this.meta[t * META + 23]! >> 1) & 1) as 0 | 1; }
  second(t: number): boolean { return (this.meta[t * META + 23]! & 4) !== 0; }
  /** does the home side attack left to right */
  homeRight(t: number): boolean { return (this.meta[t * META + 23]! & 8) !== 0; }

  sampleAt(t: number): Sample | null {
    const s = this.samples;
    let lo = 0, hi = s.length - 1, a = -1;
    while (lo <= hi) { const m = (lo + hi) >> 1; if (s[m]!.t <= t) { a = m; lo = m + 1; } else hi = m - 1; }
    return s[Math.max(0, a)] ?? null;
  }

  /** What the man on the ball was last weighing up, if it is still fresh. */
  thoughtAt(t: number, within = 14): Thought | null {
    const s = this.thoughts;
    let lo = 0, hi = s.length - 1, a = -1;
    while (lo <= hi) { const m = (lo + hi) >> 1; if (s[m]!.t <= t) { a = m; lo = m + 1; } else hi = m - 1; }
    const x = s[a];
    return x && t - x.t <= within ? x : null;
  }

  /** The first moment at or after t when the ball is dead, so instructions can land. */
  nextPause(t: number): number {
    for (let k = Math.max(1, Math.floor(t)); k < this.n; k++) if (!this.playing(k)) return k;
    return this.n;
  }
}
