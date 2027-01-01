/** Workers, and a queue of matches for them. */
import type { Held, Turn } from '../world/ground.ts';
import type { Reel } from './reel.ts';
import type { DrillAsk, Try } from '../world/drills.ts';
import type { MatchSetup, MatchState } from '../engine/types.ts';
import type { Footage } from './scoutfilm.ts';
import type { Kit } from './pitchview.ts';
import type { Report } from '../world/report.ts';
import type { Chunk, Glimpse, Op, Outcome } from './live.ts';
import type { Ask, Tell } from './worker.ts';

type Loose<T> = T extends { id: number } ? Omit<T, 'id'> : never;
interface Job { ask: Loose<Ask>; ok: (t: Tell) => void; bad: (e: Error) => void }

const make = (): Worker => new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });

class Pool {
  private free: Worker[] = [];
  private made = 0;
  private queue: Job[] = [];
  /** work nobody is waiting for: it runs only when the queue is empty, on half the workers */
  private spare: Job[] = [];
  private idle = 0;
  private ids = 1;
  private readonly max = Math.max(1, Math.min(8, (navigator.hardwareConcurrency || 4) - 1));

  private send(ask: Loose<Ask>, first = false): Promise<Tell> {
    return new Promise((ok, bad) => { const j = { ask, ok, bad }; if (first) this.queue.unshift(j); else this.queue.push(j); this.pump(); });
  }
  private pump(): void {
    while (this.queue.length || (this.spare.length && this.idle < Math.max(1, Math.floor(this.max / 2)))) {
      let w = this.free.pop();
      if (!w) { if (this.made >= this.max) return; w = make(); this.made++; }
      const slow = !this.queue.length, j = (slow ? this.spare : this.queue).shift()!, id = this.ids++, wk = w;
      if (slow) this.idle++;
      wk.onmessage = (ev: MessageEvent<Tell>) => {
        if (ev.data.id !== id) return;
        this.free.push(wk);
        if (slow) this.idle--;
        if ('error' in ev.data) j.bad(new Error(ev.data.error)); else j.ok(ev.data);
        this.pump();
      };
      wk.onerror = (e) => { wk.terminate(); this.made--; if (slow) this.idle--; j.bad(new Error(e.message || 'The match engine stopped')); this.pump(); };
      wk.postMessage({ ...j.ask, id });
    }
  }
  async run(setup: MatchSetup): Promise<Report> { return (await this.send({ do: 'run', setup }) as { report: Report }).report; }
  /** One squad's training. Players learn from this, so unlike a drill it is never dropped. */
  async train(turns: Turn[]): Promise<Held[]> { return (await this.send({ do: 'train', turns }) as { held: Held[] }).held; }
  /** The same drill again, to watch. */
  async reel(turn: Turn): Promise<Reel> { return (await this.send({ do: 'reel', turn }, true) as { reel: Reel }).reel; }
  /** A match with a scout in the stand. */
  async film(setup: MatchSetup, men: string[], kits: [Kit, Kit], seed: number): Promise<{ report: Report; footage: Footage[] }> { return await this.send({ do: 'film', setup, men, kits, seed }) as { report: Report; footage: Footage[] }; }
  /** The same, but it gives way to everything else and survives `clear`. */
  background(setup: MatchSetup): Promise<Report> { return this.later({ do: 'run', setup }).then((t) => (t as { report: Report }).report); }
  /** A drill, also in the background. */
  drill(ask: DrillAsk): Promise<Try[]> { return this.later({ do: 'drill', ask }).then((t) => (t as { tries: Try[] }).tries); }
  private later(ask: Loose<Ask>): Promise<Tell> { return new Promise((ok, bad) => { this.spare.push({ ask, ok, bad }); this.pump(); }); }
  async glimpse(from: MatchState | MatchSetup, seed: string, ops: Op[]): Promise<Glimpse> { return (await this.send({ do: 'glimpse', from, seed, ops }) as { glimpse: Glimpse }).glimpse; }
  /** Forget the imagined matches nobody has started on. Real ones stay in the queue. */
  clear(): void { const idle = this.queue.filter((j) => j.ask.do === 'glimpse'); this.queue = this.queue.filter((j) => j.ask.do !== 'glimpse'); for (const j of idle) j.bad(new Error('cancelled')); }
}
let shared: Pool | null = null;
export const pool = (): Pool => (shared ??= new Pool());

/** The one match you are watching has a worker to itself. */
export class LiveLink {
  private w = make();
  private id = 1;
  private waiting = new Map<number, (s: MatchState) => void>();
  private onChunk: (c: Chunk) => void;
  private onDone: (o: Outcome) => void;
  constructor(setup: MatchSetup, onChunk: (c: Chunk) => void, onDone: (o: Outcome) => void, onError: (m: string) => void, first: Op[] = []) {
    this.onChunk = onChunk; this.onDone = onDone;
    this.w.onmessage = (ev: MessageEvent<Tell>) => {
      const m = ev.data;
      if ('chunk' in m) this.onChunk(m.chunk);
      else if ('outcome' in m) this.onDone(m.outcome);
      else if ('state' in m) { this.waiting.get(m.id)?.(m.state); this.waiting.delete(m.id); } else if ('error' in m) onError(m.error);
    };
    this.w.onerror = (e) => onError(e.message || 'The match engine stopped');
    this.w.postMessage({ do: 'live', id: this.id++, setup, ops: first });
  }
  change(t: number, ops: Op[]): void { this.w.postMessage({ do: 'change', id: this.id++, t, ops }); }
  state(t: number): Promise<MatchState> { const id = this.id++; return new Promise((ok) => { this.waiting.set(id, ok); this.w.postMessage({ do: 'state', id, t }); }); }
  close(): void { this.w.terminate(); }
}
