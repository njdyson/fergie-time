/** What a deep block gives up and what it gets: the chances it faces, by kind. `tsx lab/block.ts [matches]` */
import { isMainThread } from 'node:worker_threads';
import { runAll } from './pool.ts';
import { labMatch, labTeam } from './setup.ts';
import type { MatchSetup, Tactic } from '../src/engine/types.ts';
import { createMatch, step } from '../src/engine/match.ts';
import { CY, W, dist, fx, fy } from '../src/engine/pitch.ts';

type Tally = Record<string, number>;
export const job = (m: MatchSetup & { me: 0 | 1 }): Tally => {
  const S = createMatch(m), t: Tally = {}, me = m.me, op = (1 - me) as 0 | 1, add = (k: string, v = 1): void => { t[k] = (t[k] ?? 0) + v; };
  let ck = -999;
  while (S.phase !== 'end') {
    step(S);
    for (const e of S.events) {
      if (e.kind === 'corner') { ck = S.tick; if (e.side === op) add('corners'); }
      if (e.kind === 'pass' && e.side === op && e.note === 'cross') add('crosses');
      if (e.kind === 'shot' && e.side === op) {
        if (e.note === 'header') { const g = S.P.filter((q) => q.side === me && !q.off && q.pos !== 'GK').map((q) => Math.hypot(q.x - e.x, q.y - e.y)).sort((a, b) => a - b); add('hd n'); add('hd gap', g[0]!); add('hd free', g[0]! > 1.5 ? 1 : 0); add('hd dist', Math.hypot(W - fx(S, op, e.x), fy(S, op, e.y) - CY)); }
        const d = Math.hypot(W - fx(S, op, e.x), fy(S, op, e.y) - CY), k = e.note === 'header' ? (S.tick - ck < 260 ? 'cornerhead' : 'header') : e.note === 'free' || e.note === 'pen' ? e.note : d > 18 ? 'far' : S.tick - S.turnover < 100 ? 'break' : 'close';
        add(`${k} n`); add(`${k} xg`, e.v);
      }
      if (e.kind === 'shot' && e.side === me) add('own xg', e.v);
    }
    S.events.length = 0; S.thoughts.length = 0;
    if (S.phase !== 'play' || S.tick % 10) continue;
    if (S.poss === op) { add('they have it'); const x = fx(S, op, S.ball.x); if (x > 70) { add('near us'); add('men back', S.P.filter((p) => p.side === me && !p.off && fx(S, op, p.x) > x - 2).length); add('line', S.teams[me].lineX); }
      if (x > 80) for (const p of S.P) if (p.side === op && !p.off && fx(S, op, p.x) > 88 && Math.abs(fy(S, op, p.y) - CY) < 14) { add('in box'); add('gap', Math.min(...S.P.filter((q) => q.side === me && !q.off && q.pos !== 'GK').map((q) => dist(p, q)))); } }
  }
  return t;
};
if (isMainThread) {
  const N = Number(process.argv[2] ?? 100);
  const plans: Record<string, Partial<Tactic>> = { ordinary: {}, 'low line': { line: 0.15 }, 'low, compact': { line: 0.15, compact: 0.85 }, 'low, cautious': { line: 0.15, mentality: 0.3 }, 'low, passive': { line: 0.15, press: 0.3 }, 'deep, counter': { line: 0.15, compact: 0.85, press: 0.4, direct: 0.7, tempo: 0.7, mentality: 0.5 }, 'deep block': { line: 0.15, compact: 0.85, mentality: 0.3, press: 0.3 } };
  for (const [k, tac] of Object.entries(plans).filter(([k]) => !process.argv[3] || process.argv[3].split(';').includes(k))) {
    const R = await runAll<MatchSetup & { me: 0 | 1 }, Tally>(import.meta.url, 'job', Array.from({ length: N }, (_, i) => { const A = labTeam(`vA${i}`, 0.62, i % 2 ? '4-3-3' : '4-4-2', tac, false), B = labTeam(`vB${i}`, 0.62, i % 4 < 2 ? '4-3-3' : '4-4-2', {}, false), h = i % 8 < 4; return { ...labMatch(`v${i}`, h ? A : B, h ? B : A, 0), me: (h ? 0 : 1) as 0 | 1 }; }));
    const s = (q: string): number => R.reduce((a, r) => a + (r[q] ?? 0), 0) / N;
    console.log(k.padEnd(14), ['close', 'break', 'far', 'header', 'cornerhead', 'free', 'pen'].map((q) => `${q} ${s(`${q} n`).toFixed(1)} (${s(`${q} xg`).toFixed(2)})`).join('  '), `| headers: ${(s('hd gap') / s('hd n')).toFixed(1)}m to a defender, ${(100 * s('hd free') / s('hd n')).toFixed(0)}% free, from ${(s('hd dist') / s('hd n')).toFixed(1)}m | corners ${s('corners').toFixed(1)} crosses ${s('crosses').toFixed(1)} | faced ${['close', 'break', 'far', 'header', 'cornerhead', 'free', 'pen'].reduce((a, q) => a + s(`${q} xg`), 0).toFixed(2)} made ${s('own xg').toFixed(2)}`);
    console.log(''.padEnd(14), `they have it ${(s('they have it') / 60).toFixed(0)} min, near us ${(s('near us') / 60).toFixed(1)} min, men back ${(s('men back') / s('near us')).toFixed(1)}, line ${(s('line') / s('near us')).toFixed(1)}m, box attackers ${(s('in box') / s('near us')).toFixed(2)} with ${(s('gap') / s('in box')).toFixed(1)}m of room`);
  }
}
