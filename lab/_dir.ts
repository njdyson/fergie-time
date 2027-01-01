import { isMainThread } from 'node:worker_threads';
import { runAll } from './pool.ts';
import { labMatch, labTeam } from './setup.ts';
import { playOut } from './play.ts';
const V = [0, 0.5, 1];
export function go(i: number) { const d = V[i % 3]!, k = Math.floor(i / 3), h = k % 2, a = labTeam('la' + k, 0.6, '4-4-2', { direct: d } as any, false), b = labTeam('lb' + k, 0.6, '4-4-2', {}, false);
  const r = playOut(labMatch('l' + k, h ? b : a, h ? a : b, 0)), s = (q: number, f: any) => r.players.filter((p: any) => (p.side === 1) === (q !== h) ).reduce((t: number, p: any) => t + (f(p) || 0), 0), g = r.score;
  return { d, xd: s(1, (p: any) => 0) + (h ? -1 : 1) * (r.players.reduce((t: number, p: any) => t + (p.side === 0 ? 1 : -1) * p.st.xg, 0)), gd: (h ? -1 : 1) * (g[0] - g[1]) }; }
if (isMainThread) { const R = await runAll<number, any>(import.meta.url, 'go', Array.from({ length: Number(process.argv[2]) }, (_, i) => i)); for (const d of V) { const q = R.filter((r) => r.d === d), m = (k: string) => { const a = q.reduce((s, r) => s + r[k], 0) / q.length; return a.toFixed(2) + '±' + Math.sqrt(q.reduce((s, r) => s + (r[k] - a) ** 2, 0) / q.length / q.length).toFixed(2); }; console.log('direct', d, 'xg diff', m('xd'), 'goals', m('gd')); } }
