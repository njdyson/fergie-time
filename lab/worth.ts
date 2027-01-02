/**
 * What is having the ball worth? Every second a man has it under control we note what the players think the spot is
 * worth, then wait and see: what his side goes on to make of it before it loses the ball. A shot counts for the chance of
 * it going in as it was struck, so nothing if it was wide or blocked.
 *   node --import tsx lab/worth.ts 200 [file]
 */
import { isMainThread } from 'node:worker_threads';
import { writeFileSync } from 'node:fs';
import { createMatch, step } from '../src/engine/match.ts';
import { feel, practice, spotValue, weighed } from '../src/engine/onball.ts';
import { CY, fx, fy, lossAt } from '../src/engine/pitch.ts';
import type { MatchState, Side } from '../src/engine/types.ts';
import { runAll } from './pool.ts';
import { labMatch, labTeam } from './setup.ts';

/** Where he is (attacking up the pitch), nearest opponent, opponents goal side of him, what they think it is worth, what losing it there would cost, seconds since the side won it, what came of it, for and against in the next possession, and the room and the way through as the players feel them. */
export type Row = [x: number, y: number, near: number, goalside: number, think: number, loss: number, age: number, got: number, gave: number, open: number, clear: number];
/** Something he chose to do: the sort of idea, how likely it looked, what it stood to gain and to lose; then whether his side kept it, and what came of it for and against. */
export type Deed = [sort: string, look: number, gain: number, risk: number, kept: number, got: number, gave: number, tried: number, x: number, y: number, stand: number, could: number, press: number];
/** Tenths of a second it takes to do what he had in mind, if he means to keep it: a run is six metres. */
const TAKES: Record<string, number> = { carry: 12, hold: 6, trap: 4 };
export const go = (i: number): Row[] => both(i).rows;
/** The same, with men now and then trying something to see what comes of it. */
export function trying(i: number): { rows: Row[]; deeds: Deed[] } { practice.rate = 0.1; try { return both(i); } finally { practice.rate = 0; } }
export function both(i: number): { rows: Row[]; deeds: Deed[] } {
  const deeds: Deed[] = [];
  let doing: [Deed, number][] = [], undone: Deed[] = [], last: Deed | null = null, by = -1, at = 0, gone = false, told = 0, keeping: [Deed, number, number][] = [];
  const S: MatchState = createMatch(labMatch('w' + i, labTeam('wa' + i, 0.5 + (i % 5) * 0.05), labTeam('wb' + i, 0.5 + (i % 7) * 0.035))), rows: Row[] = [];
  // xG of the possession under way, rows waiting to hear, rows whose side has just lost it
  let holder = -1, since = 0, xg = 0, hot = 0, n = 0, open: [Row, number][] = [], lost: Row[] = [];
  const turn = (to: number): void => {
    for (const r of lost) r[8] = xg;
    for (const [r, at] of open) r[7] = xg - at;
    for (const d of undone) d[6] = xg;
    for (const [d, was] of doing) d[5] = xg - was;
    undone = doing.map((o) => o[0]); doing = [];
    lost = open.map((o) => o[0]); rows.push(...lost); open = []; xg = 0; holder = to; since = S.tick;
  };
  while (S.phase !== 'end') {
    step(S);
    for (; n < S.events.length; n++) { const e = S.events[n]!; if (e.kind === 'shot') { hot = S.shotFrom?.hot ?? 0; if (e.side === holder) xg += hot; } if (e.kind === 'block' && e.side !== holder) { xg = Math.max(0, xg - hot); hot = 0; } if (e.kind === 'goal' || e.kind === 'penalty' as string) turn(-1); }
    const b = S.ball;
    // a ball struck is judged by who has it next; a ball kept by whether his side still has it once he has had time to do what he meant to
    if (b.own < 0) gone = true;
    const has = b.own >= 0 ? S.P[b.own]!.side : -1;
    if (S.phase !== 'play') {
      // given away for a throw, a goal kick or a free kick is given away
      if (S.restart && holder >= 0 && S.restart.side !== holder) turn(S.restart.side);
      const ok = S.restart && S.restart.side === by ? 1 : 0;
      if (last && last[4] < 0) last[4] = ok; last = null;
      for (const k of keeping) k[0][4] = S.restart && S.restart.side === k[2] ? 1 : 0; keeping = [];
    } else {
      if (last && has >= 0 && (gone || has !== by)) { last[4] = has === by ? 1 : 0; last = null; }
      keeping = keeping.filter((k) => { if (has >= 0 && has !== k[2]) k[0][4] = 0; else if (S.tick >= k[1]) k[0][4] = 1; else return true; return false; });
    }
    // headers and clearances are struck by men who never have it under control
    if (S.thoughts.length > told) {
      told = S.thoughts.length; const q = S.P[S.thoughts[told - 1]!.p]!;
      if (last && last[4] < 0) last[4] = q.side === by ? 1 : 0;
      last = null;
      if (q.side !== holder) turn(q.side);
      if (q.pos !== 'GK') {
        const e = S.events[n - 1]; last = [weighed.sort, weighed.look, weighed.gain, weighed.risk, -1, 0, 0, +weighed.tried, fx(S, q.side, q.x), Math.abs(q.y - CY), weighed.stand, +weighed.could, weighed.press]; by = q.side; at = S.tick; gone = false;
        deeds.push(last); const need = TAKES[last[0]]; doing.push([last, xg - (e && e.kind === 'shot' && e.t === S.tick && e.id === q.id ? hot : 0)]);
        if (need) { keeping.push([last, S.tick + need, q.side]); last = null; }
      }
    }
    if (S.phase !== 'play' || b.own < 0) continue;
    const p = S.P[b.own]!, s = p.side as Side;
    if (s !== holder) turn(s);
    if (S.tick % 10 || p.pos === 'GK') continue;
    const x = fx(S, s, p.x), y = fy(S, s, p.y); let near = 99, gs = 0;
    for (const q of S.P) if (q.side !== s && !q.off) { const ox = fx(S, s, q.x), oy = fy(S, s, q.y); near = Math.min(near, Math.hypot(ox - x, oy - y)); if (ox > x - 1 && q.pos !== 'GK') gs++; }
    const think = spotValue(S, s, p.x, p.y);
    open.push([[x, Math.abs(y - CY), near, gs, think, lossAt(S, s, p.x, p.y), (S.tick - since) / 10, 0, 0, feel.open, feel.clear], xg]);
  }
  return { rows, deeds };
}
if (isMainThread && process.argv[1]?.endsWith('worth.ts')) {
  const R = (await runAll<number, Row[]>(import.meta.url, 'go', Array.from({ length: Number(process.argv[2] ?? 200) }, (_, i) => i))).flat();
  if (process.argv[3]) writeFileSync(process.argv[3], JSON.stringify(R));
  const mean = (q: Row[], k: number): string => (q.reduce((s, r) => s + r[k]!, 0) / Math.max(1, q.length)).toFixed(4);
  const say = (name: string, q: Row[]): void => { if (q.length > 50) console.log(name.padEnd(26), String(q.length).padStart(7), '| think', mean(q, 4), 'got', mean(q, 7), '| loss thought', mean(q, 5), 'gave', mean(q, 8)); };
  const cut = (k: number, at: number[], name: string, unit = ''): void => { console.log(''); at.slice(1).forEach((b, i) => say(`${name} ${at[i]} to ${b}${unit}`, R.filter((r) => r[k]! >= at[i]! && r[k]! < b))); };
  say('all', R); cut(0, [0, 15, 30, 45, 60, 70, 80, 90, 105], 'up the pitch', ' m'); cut(4, [0, 0.003, 0.006, 0.01, 0.015, 0.025, 0.04, 0.07, 0.12, 1], 'thought worth');
  console.log(''); for (const [a, b] of [[70, 80], [80, 90], [90, 105]] as const) for (const [c, d] of [[0, 9], [9, 20], [20, 34]] as const) say(`${a} to ${b}, ${c} to ${d} off centre`, R.filter((r) => r[0] >= a && r[0] < b && r[1] >= c && r[1] < d));
}
