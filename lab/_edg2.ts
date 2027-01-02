import { labMatch, labTeam } from './setup.ts';
import { createMatch, step } from '../src/engine/match.ts';
const A: any = { edgeGot: [0,0,0], inCarriedOut: [0,0,0], inside: [0,0,0] }; const end: any = {}; const speed = [0,0];
let nx = 0;
for (let g = 0; g < 6; g++) { const S: any = createMatch(labMatch('ed' + g, labTeam('ea' + g, 0.6, '4-3-3'), labTeam('eb' + g, 0.6, g % 2 ? '4-4-2' : '4-2-3-1')));
  let o = -1, t0 = 0, y0 = 0, edge = 0, x0 = 0, press = 0, lx = 0, ly = 0, dist = 0;
  const near = (y: number) => Math.min(y, 68 - y) < 4;
  while (S.phase !== 'end') { step(S); const b = S.ball, now = S.phase === 'play' && !b.hands ? b.own : -1;
    if (now !== o) { if (o >= 0) { const T = (S.tick - t0) / 10, k = near(y0) ? 'edgeGot' : edge > 0 ? 'inCarriedOut' : 'inside'; A[k][0]++; A[k][1] += T; A[k][2] += dist; if (k !== 'inside') { const next = S.phase !== 'play' ? 'out' : now < 0 ? 'free/kicked' : 'taken'; end[k + ' ' + next] = (end[k + ' ' + next] ?? 0) + 1; } }
      o = now; if (o >= 0) { t0 = S.tick; y0 = b.y; x0 = b.x; edge = 0; lx = b.x; ly = b.y; dist = 0; } }
    else if (o >= 0) { if (near(b.y)) edge++; dist += Math.hypot(b.x - lx, b.y - ly); lx = b.x; ly = b.y; if (near(b.y)) { speed[0]!++; const q = S.P[o]; if (Math.hypot(q.vx, q.vy) < 1.5) speed[1]!++; } } } }
for (const k in A) console.log(k, 'spells a match', (A[k][0] / 6).toFixed(0), 's each', (A[k][1] / A[k][0]).toFixed(1), 'm each', (A[k][2] / A[k][0]).toFixed(1), 'min a match', (A[k][1] / 360).toFixed(1));
console.log(end, 'standing near edge', (speed[1]! / speed[0]!).toFixed(2));
