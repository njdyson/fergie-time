import { labMatch, labTeam } from './setup.ts';
import { createMatch, step } from '../src/engine/match.ts';
let n = 0, long = 0; const sum = { T: 0, net: 0, fwd: 0, dist: 0, d: 0, k: 0 }; const by: any = {};
for (let g = 0; g < 4; g++) { const S: any = createMatch(labMatch('ed' + g, labTeam('ea' + g, 0.6, '4-3-3'), labTeam('eb' + g, 0.6, g % 2 ? '4-4-2' : '4-2-3-1')));
  let o = -1, tr: any[] = [];
  while (S.phase !== 'end') { step(S); const b = S.ball, now = S.phase === 'play' && !b.hands ? b.own : -1;
    if (now !== o) { const T = tr.length / 10; if (T >= 8 && tr.some((r) => Math.min(r.y, 68 - r.y) < 4)) { const a = tr[0], z = tr[tr.length - 1]; long++; sum.T += T; sum.net += Math.hypot(z.x - a.x, z.y - a.y); sum.fwd += z.x - a.x; sum.d += tr.reduce((s, r) => s + r.d, 0) / tr.length; by[S.P[o].pos] = (by[S.P[o].pos] ?? 0) + 1; if (n++ < 5) console.log(S.P[o].pos, T.toFixed(0) + 's', tr.filter((_, i) => i % 10 === 0).map((r) => `${r.x.toFixed(0)},${r.y.toFixed(0)} v${r.v}|${r.d.toFixed(1)} ${r.a}`).join(' ')); }
      o = now; tr = []; }
    if (o >= 0) { const s = o < 11 ? 0 : 1, f = S.dir[s], x = f > 0 ? b.x : 105 - b.x; let d = 99, c = 0; for (let i = (1 - s) * 11; i < (1 - s) * 11 + 11; i++) { const q = S.P[i]; if (q.off) continue; const e = Math.hypot(q.x - b.x, q.y - b.y); if (e < d) d = e; if (q.act === 7 || q.act === 6) c++; } let Q: any; for (let i = (1 - s) * 11; i < (1 - s) * 11 + 11; i++) { const q = S.P[i]; if (!q.off && Math.abs(Math.hypot(q.x - b.x, q.y - b.y) - d) < 1e-6) Q = q; } const me = S.P[o]; tr.push({ v: Math.hypot(me.vx, me.vy).toFixed(1), a: `#${Q.idx} a${Q.act} v${Math.hypot(Q.vx, Q.vy).toFixed(1)} u${Q.urg.toFixed(2)} e${Q.energy.toFixed(1)}`, x, y: b.y, d, n: c, w: S.P[o].want ?? '' }); } } }
console.log('spells over 8s by the edge, a match', long / 4, 'mean s', (sum.T / long).toFixed(1), 'net m', (sum.net / long).toFixed(1), 'forward', (sum.fwd / long).toFixed(1), 'nearest opp', (sum.d / long).toFixed(1), by);
