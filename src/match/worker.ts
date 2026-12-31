/// <reference lib="webworker" />
/** Runs off the main thread: one match you are watching, or any number you are not. */
import { hold, type Held, type Turn } from '../world/ground.ts';
import { reelOf, type Reel } from './reel.ts';
import { runDrill, type DrillAsk, type Try } from '../world/drills.ts';
import type { MatchSetup, MatchState } from '../engine/types.ts';
import { filmMatch, type Footage } from './scoutfilm.ts';
import type { Kit } from './pitchview.ts';
import { runMatch } from '../world/run.ts';
import type { Report } from '../world/report.ts';
import { glimpse, LiveMatch, type Chunk, type Glimpse, type Op, type Outcome } from './live.ts';

export type Ask =
  | { do: 'drill'; id: number; ask: DrillAsk }
  | { do: 'train'; id: number; turns: Turn[] }
  | { do: 'reel'; id: number; turn: Turn }
  | { do: 'run'; id: number; setup: MatchSetup }
  | { do: 'film'; id: number; setup: MatchSetup; men: string[]; kits: [Kit, Kit]; seed: number }
  | { do: 'glimpse'; id: number; from: MatchState | MatchSetup; seed: string; ops: Op[] }
  | { do: 'live'; id: number; setup: MatchSetup; ops: Op[] }
  | { do: 'change'; id: number; t: number; ops: Op[] }
  | { do: 'state'; id: number; t: number };
export type Tell =
  | { id: number; tries: Try[] }
  | { id: number; held: Held[] }
  | { id: number; reel: Reel }
  | { id: number; report: Report }
  | { id: number; report: Report; footage: Footage[] }
  | { id: number; glimpse: Glimpse }
  | { id: number; chunk: Chunk }
  | { id: number; outcome: Outcome }
  | { id: number; state: MatchState }
  | { id: number; error: string };

let live: LiveMatch | null = null;
const say = (m: Tell, move: Transferable[] = []): void => { (self as unknown as DedicatedWorkerGlobalScope).postMessage(m, move); };

self.onmessage = (ev: MessageEvent<Ask>) => {
  const a = ev.data;
  try {
    const roll = (): void => { say({ id: a.id, outcome: live!.play((c) => say({ id: a.id, chunk: c }, [c.pos.buffer as ArrayBuffer, c.meta.buffer as ArrayBuffer])) }); };
    switch (a.do) {
      case 'drill': say({ id: a.id, tries: runDrill(a.ask) }); break;
      case 'train': say({ id: a.id, held: a.turns.map((t) => hold(t)) }); break;
      case 'reel': say({ id: a.id, reel: reelOf(a.turn) }); break;
      case 'run': say({ id: a.id, report: runMatch(a.setup) }); break;
      case 'film': { const f = filmMatch(a.setup, a.men, a.kits, a.seed); say({ id: a.id, ...f }, f.footage.map((x) => x.data.buffer)); break; }
      case 'glimpse': say({ id: a.id, glimpse: glimpse(a.from, a.seed, a.ops) }); break;
      case 'live': live = new LiveMatch(a.setup, a.ops); roll(); break;
      case 'change': if (live) { live.change(a.t, a.ops); roll(); } break;
      case 'state': if (live) say({ id: a.id, state: live.stateAt(a.t) }); break;
    }
  } catch (e) { say({ id: a.id, error: e instanceof Error ? e.message : String(e) }); }
};
