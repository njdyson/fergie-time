import { isMainThread } from 'node:worker_threads';
import { runAll } from './pool.ts';
import { labMatch, labTeam } from './setup.ts';
import { createMatch, step } from '../src/engine/match.ts';
import { fx, CY } from '../src/engine/pitch.ts';
export function go(i: number) { const S: any = createMatch(labMatch('w' + i, labTeam('wa' + i, 0.5 + (i % 5) * 0.05), labTeam('wb' + i, 0.5 + (i % 7) * 0.035))), out: any[] = []; let n = 0, last: any = null;
  while (S.phase !== 'end') { step(S); for (; n < S.events.length; n++) { const e = S.events[n]; if (e.kind === 'shot') { last = { d: Math.hypot(105 - fx(S, e.side, S.ball.fromX), S.ball.fromY - CY), hot: S.shotFrom?.hot ?? 0, b: 0, g: 0 }; out.push(last); } if (e.kind === 'block' && last) last.b = 1; if (e.kind === 'goal' && last) last.g = 1; } } return out; }
if (isMainThread) { const N = Number(process.argv[2]), R = (await runAll<number, any[]>(import.meta.url, 'go', Array.from({ length: N }, (_, i) => i))).flat(); for (const [a, b] of [[0, 11], [11, 16], [16, 20], [20, 25], [25, 30], [30, 60]] as const) { const q = R.filter((r) => r.d >= a && r.d < b), m = (f: any) => (100 * q.reduce((s, r) => s + f(r), 0) / q.length).toFixed(1); console.log(a, b, q.length, 'hot', m((r: any) => r.hot), 'hot unblocked', m((r: any) => r.b ? 0 : r.hot), 'goal', m((r: any) => r.g)); } }
