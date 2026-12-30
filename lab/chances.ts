/** Where do shots come from? */
import { isMainThread } from 'node:worker_threads';
import { runAll } from './pool.ts';
import { createMatch, step } from '../src/engine/match.ts';
import { labMatch, labTeam } from './setup.ts';
import type { MatchSetup } from '../src/engine/types.ts';
import { fx } from '../src/engine/pitch.ts';
export function job(m: MatchSetup): Record<string, number> {
  const S = createMatch(m); const o: Record<string, number> = {};
  const add = (k: string, v = 1): void => { o[k] = (o[k] ?? 0) + v; };
  let last: { k: string; t: number; x: number; x2: number }[] = [], restart = '', rt = 0, turnX = 0, prev = S.turnover, lineSum = 0, ln = 0;
  let zone = 0;
  while (S.phase !== 'end') {
    step(S);
    if (S.turnover !== prev) { prev = S.turnover; turnX = fx(S, S.poss, S.ball.x); last = []; restart = S.restart ? S.restart.kind : 'open'; rt = S.tick; add('possessions'); add(`start ${restart}`); zone = 0; }
    if (S.phase === 'play') { const x = fx(S, S.poss, S.ball.x); if (zone < 1 && x > 70) { zone = 1; add('reach final third'); add(`F3 by ${S.ball.own >= 0 ? 'carry' : S.ball.kind || 'loose'}`); } if (zone < 2 && x > 88.5 && Math.abs(S.ball.y - 34) < 20) { zone = 2; add('reach box'); add(`BX by ${S.ball.own >= 0 ? 'carry' : S.ball.kind || 'loose'}`); } if (S.tick % 50 === 0) { lineSum += S.teams[1 - S.poss]!.lineX; ln++; } }
    for (const e of S.events) {
      if (e.kind === 'pass') last.push({ k: e.note, t: e.t, x: fx(S, e.side, e.x), x2: fx(S, e.side, e.x2) });
      if (e.kind === 'takeOn') last.push({ k: 'takeOn', t: e.t, x: 0, x2: 0 });
      if (e.kind === 'shot') {
        add('shots');
        const l = last[last.length - 1];
        const dt = l ? (e.t - l.t) / 10 : 99;
        add(`via ${l ? l.k : 'none'} ${dt > 4 ? 'then carry' : 'quick'}`);
        add(`from ${restart} ${S.tick - rt < 100 ? '<10s' : S.tick - rt < 250 ? '<25s' : '25s+'}`);
        add(`won ${turnX > 60 ? 'high' : turnX > 35 ? 'mid' : 'deep'}`);
        add('passes before', last.length);
      }
    }
    S.events.length = 0; S.thoughts.length = 0;
  }
  add('line', lineSum / ln);
  return o;
}
if (isMainThread) {
  const N = Number(process.argv[2] ?? 60);
  const R = await runAll<MatchSetup, Record<string, number>>(import.meta.url, 'job', Array.from({ length: N }, (_, i) => labMatch(`c${i}`, labTeam(`ch${i}`, 0.63, i % 2 ? '4-3-3' : '4-4-2'), labTeam(`ca${i}`, 0.63, i % 3 ? '4-2-3-1' : '3-5-2'))));
  const T: Record<string, number> = {};
  for (const r of R) for (const [k, v] of Object.entries(r)) T[k] = (T[k] ?? 0) + v / N;
  for (const [k, v] of Object.entries(T).sort((a, b) => a[0].localeCompare(b[0]))) console.log(k.padEnd(30), v.toFixed(1));
}
