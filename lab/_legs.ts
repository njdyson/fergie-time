import { isMainThread } from 'node:worker_threads';
import { runAll } from './pool.ts';
import { labMatch, labTeam } from './setup.ts';
import { playOut } from '../lab/play.ts';
export function go(i: number) { const e = [1, 0.75][i % 2]!, k = i >> 1, a = labTeam('la' + k, 0.55, '4-4-2', {}, false), b = labTeam('lb' + k, 0.55, '4-4-2', {}, false); for (const p of a.xi) p.energy = e;
  const r = playOut(labMatch('l' + k, a, b, 0)); const s = (q: number, f: any) => r.players.filter((p: any) => p.side === q).reduce((t: number, p: any) => t + (f(p) || 0), 0);
  return { e, d: s(0, (p: any) => p.st.xg) - s(1, (p: any) => p.st.xg), g: r.score[0] - r.score[1], end: s(0, (p: any) => p.energy) / 11, km: s(0, (p: any) => p.st.dist ?? p.st.km ?? p.st.ran) / 11 }; }
if (isMainThread) { const R = await runAll<number, any>(import.meta.url, 'go', Array.from({ length: Number(process.argv[2]) }, (_, i) => i)); for (const e of [1, 0.75]) { const q = R.filter((r) => r.e === e), m = (k: string) => (q.reduce((s, r) => s + r[k], 0) / q.length).toFixed(3); console.log(e, 'xg diff', m('d'), 'goals', m('g'), 'end', m('end'), 'km', m('km')); } }
