import { createMatch, step } from '../src/engine/match.ts';
import type { MatchSetup, MatchState, PlayerStats, Side } from '../src/engine/types.ts';
import { fx, fy, W, CY } from '../src/engine/pitch.ts';

export interface Summary {
  score: [number, number];
  team: [Record<string, number>, Record<string, number>];
  play: number; mins: number; ms: number;
  goalMins: number[];
  shots: Array<{ d: number; xg: number; goal: boolean; header: boolean; side: Side; kind: string }>;
  events: Record<string, number>;
  /** seconds per possession */
  chains: number[];
  /** how often one man kept it for eight seconds, and the share of the time on the ball spent within four metres of a touchline */
  spells: number; edge: number;
  players: Array<{ id: string; side: Side; pos: string; st: PlayerStats; hab: number[]; energy: number; conf: number }>;
}

export function playOut(m: MatchSetup, tweak?: (S: MatchState) => void, hear?: (e: MatchState['events'][number], S: MatchState) => void): Summary {
  const t0 = performance.now();
  const S = createMatch(m);
  tweak?.(S);
  const ev: Record<string, number> = {}, shots: Summary['shots'] = [], goalMins: number[] = [], chains: number[] = [];
  let play = 0, lastTurn = 0, man = -1, since = 0, spells = 0, held = 0, near = 0;
  while (S.phase !== 'end' && S.tick < 90000) {
    step(S);
    if (S.phase === 'play') play++;
    const has = S.phase === 'play' && !S.ball.hands ? S.ball.own : -1;
    if (has !== man) { man = has; since = S.tick; }
    if (has >= 0) { held++; if (Math.min(S.ball.y, 2 * CY - S.ball.y) < 4) near++; if (S.tick - since === 80) spells++; }
    if (S.turnover !== lastTurn) { chains.push((S.turnover - lastTurn) / 10); lastTurn = S.turnover; }
    for (const e of S.events) {
      hear?.(e, S);
      ev[e.kind] = (ev[e.kind] ?? 0) + 1;
      if (e.kind === 'shot') shots.push({ d: Math.hypot(W - fx(S, e.side, e.x), fy(S, e.side, e.y) - CY), xg: e.v, goal: false, header: e.note === 'header', side: e.side, kind: e.note });
      if (e.kind === 'goal') { goalMins.push((S.half === 2 ? 45 : 0) + Math.min(S.clock / 60, 47)); const l = shots[shots.length - 1]; if (l) l.goal = true; }
      if (e.kind === 'ownGoal') goalMins.push((S.half === 2 ? 45 : 0) + S.clock / 60);
    }
    S.events.length = 0; S.thoughts.length = 0;
  }
  const team: Summary['team'] = [{}, {}];
  const players: Summary['players'] = [];
  for (const p of [...S.P, ...S.benched]) {
    const t = team[p.side]!;
    for (const [k, v] of Object.entries(p.st)) t[k] = (t[k] ?? 0) + (v as number);
    players.push({ id: p.id, side: p.side, pos: p.pos, st: p.st, hab: p.hab, energy: p.energy, conf: p.conf });
  }
  team[0]!.poss = S.teams[0].poss; team[1]!.poss = S.teams[1].poss;
  return { score: [...S.score] as [number, number], team, play: play / 600, mins: S.tick / 600, ms: performance.now() - t0, goalMins, shots, events: ev, chains, spells, edge: (100 * near) / Math.max(1, held), players };
}
export const job = (m: MatchSetup): Summary => playOut(m);
