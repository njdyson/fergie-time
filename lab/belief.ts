/** Do players judge their chances honestly? Believed vs actual, by action. */
import { runAll } from './pool.ts';
import { createMatch, step } from '../src/engine/match.ts';
import { labMatch, labTeam } from './setup.ts';
import type { MatchSetup } from '../src/engine/types.ts';
import { fx, fy, W, CY } from '../src/engine/pitch.ts';

type Row = Record<string, [number, number, number]>;
export function job(m: MatchSetup): Row {
  const S = createMatch(m); const out: Row = {};
  const add = (k: string, p: number, ok: boolean): void => { const r = (out[k] ??= [0, 0, 0]); r[0]++; r[1] += p; if (ok) r[2]++; };
  let pend: { k: string; p: number; who: number; t: number } | null = null, ok0 = 0;
  let shot: { d: number; xg: number; k: string } | null = null;
  while (S.phase !== 'end') {
    step(S);
    for (const e of S.events) {
      if (pend && (S.P[pend.who]!.st.passesOk > ok0)) { add(pend.k, pend.p, true); pend = null; }
      if (e.kind === 'pass' || e.kind === 'shot' || S.phase === 'dead' || e.kind === 'clear') { if (pend) { add(pend.k, pend.p, S.P[pend.who]!.st.passesOk > ok0); pend = null; } }
      if (e.kind === 'pass') { const d = Math.hypot(e.x2 - e.x, e.y2 - e.y); const third = fx(S, e.side, e.x) < 35 ? 'D' : fx(S, e.side, e.x) < 70 ? 'M' : 'A'; pend = { k: e.note + (e.note === 'short' ? `:${third}` : '') + (e.note === 'short' && d > 15 ? '+' : ''), p: e.v, who: e.p, t: S.tick }; ok0 = S.P[e.p]!.st.passesOk; }
      if (e.kind === 'shot') { const d = Math.hypot(W - fx(S, e.side, e.x), fy(S, e.side, e.y) - CY); const b = e.note === 'header' ? 'head' : e.note === 'pen' ? 'pen' : e.note === 'free' ? 'free' : d < 8 ? 's00-8' : d < 13 ? 's08-13' : d < 18 ? 's13-18' : d < 24 ? 's18-24' : 's24+'; shot = { d, xg: e.v, k: b }; add(`${b} ON?`, 0, false); }
      if (shot && (e.kind === 'save' || e.kind === 'goal')) { const r = out[`${shot.k} ON?`]!; r[2]++; }
      if (shot && e.kind === 'block') { const r = (out[`${shot.k} BLK`] ??= [0, 0, 0]); r[2]++; }
      if (shot && (e.kind === 'goal' || e.kind === 'miss' || e.kind === 'save' || e.kind === 'block' || e.kind === 'post')) { add(`${shot.k} goal`, shot.xg, e.kind === 'goal'); shot = null; }
      if (e.kind === 'takeOn') add('takeOn', 0.5, true);
      if (e.kind === 'tackle' && e.note === 'takeOn') add('takeOn', 0.5, false);
    }
    S.events.length = 0; S.thoughts.length = 0;
  }
  return out;
}
import { isMainThread } from 'node:worker_threads';
if (isMainThread) {
  const N = Number(process.argv[2] ?? 80);
  const R = await runAll<MatchSetup, Row>(import.meta.url, 'job', Array.from({ length: N }, (_, i) => labMatch(`b${i}`, labTeam(`bh${i}`, 0.63, i % 2 ? '4-3-3' : '4-4-2'), labTeam(`ba${i}`, 0.63, i % 3 ? '4-2-3-1' : '3-5-2'))));
  const T: Row = {};
  for (const r of R) for (const [k, v] of Object.entries(r)) { const t = (T[k] ??= [0, 0, 0]); t[0] += v[0]; t[1] += v[1]; t[2] += v[2]; }
  for (const k of Object.keys(T).sort()) { const t = T[k]!; const n = k.endsWith('BLK') ? T[k.replace('BLK', 'ON?')]![0] : t[0]; console.log(k.padEnd(14), `n/m ${(n / N).toFixed(1).padStart(6)}  believed ${(t[1] / (t[0] || 1)).toFixed(2)}  actual ${(t[2] / n).toFixed(2)}`); }
}
