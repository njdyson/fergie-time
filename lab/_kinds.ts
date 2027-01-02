import { isMainThread } from 'node:worker_threads';
import { runAll } from './pool.ts';
import { labMatch, labTeam } from './setup.ts';
import { createMatch, step } from '../src/engine/match.ts';
import { fx } from '../src/engine/pitch.ts';
import { BODY } from '../src/engine/body.ts';
export function go(a: [number, any]) { const i = a[0]; Object.assign(BODY, a[1]); const S: any = createMatch(labMatch('w' + i, labTeam('wa' + i, 0.56), labTeam('wb' + i, 0.56))); const o: any = {}; let kt = -1, T: any = null; const W: any[] = [];
  const end = (ok: number, x: number) => { const e = (o[T.k] ??= [0, 0, 0, 0, 0, 0]); e[0]++; e[1] += ok; e[2] += T.p; e[3] += x - T.x; if (ok) W.push({ k: T.k, s: T.s, t: S.tick }); T = null; };
  while (S.phase !== 'end') { const n0 = S.events.length; step(S); const b = S.ball;
    for (let n = n0; n < S.events.length; n++) { const e: any = S.events[n]; if (e.kind === 'shot') for (const w of W) if (w.s === e.side && S.tick - w.t < 100 && !w.d) { w.d = 1; o[w.k][4] += e.v; } }
    while (W.length && S.tick - W[0].t > 100) W.shift();
    if (T && (S.phase !== 'play' || (b.own >= 0) || b.kickedAt !== kt)) { const who = b.own >= 0 ? S.P[b.own] : b.kicker >= 0 ? S.P[b.kicker] : null; end(S.phase === 'play' && who && who.side === T.s && who.idx !== T.f ? 1 : 0, who ? fx(S, T.s, who.x) : T.x); }
    if (b.kickedAt !== kt) { kt = b.kickedAt; if (b.kicker >= 0 && S.phase === 'play' && ['short', 'long', 'through', 'switch', 'cross'].includes(b.kind)) { const c = S.P[b.kicker]; T = { s: c.side, f: c.idx, k: (c.pos === 'GK' ? 'gk ' : '') + b.kind + (b.vz > 1 ? ' air' : ' ground'), p: b.p, x: fx(S, c.side, b.fromX) }; } } }
  return o; }
if (isMainThread) { const N = 50, R = await runAll<any, any>(import.meta.url, 'go', Array.from({ length: N }, (_, i) => [i, JSON.parse(process.env.B ?? '{}')])), o: any = {}; for (const r of R) for (const k in r) { const e = (o[k] ??= [0, 0, 0, 0, 0]); r[k].forEach((v: number, j: number) => (e[j] += v / N)); } for (const k of Object.keys(o).sort()) { const e = o[k]; console.log(k.padEnd(18), e[0].toFixed(1).padStart(6), 'ok', (e[1] / e[0]).toFixed(2), 'believed', (e[2] / e[0]).toFixed(2), 'gained', (e[3] / e[0]).toFixed(1), 'xg in 10s, each tried', (e[4] / e[0]).toFixed(4)); } }
