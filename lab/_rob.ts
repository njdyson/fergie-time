import { isMainThread } from 'node:worker_threads';
import { createMatch, step } from '../src/engine/match.ts';
import { fx } from '../src/engine/pitch.ts';
import { Act } from '../src/engine/types.ts';
import { runAll } from './pool.ts';
import { labMatch, labTeam } from './setup.ts';
const names = Object.fromEntries(Object.entries(Act).map(([k, v]) => [v, k]));
export function go(i: number): any[] {
  const S: any = createMatch(labMatch('w' + i, labTeam('wa' + i, 0.5 + (i % 5) * 0.05), labTeam('wb' + i, 0.5 + (i % 7) * 0.035)) as any), out: any[] = []; let n = 0, got = 0, o = -1, last: any = null, prevRob = -99, prevMan = -1;
  while (S.phase !== 'end') {
    const b = S.ball; if (b.own >= 0) { const p = S.P[b.own]; if (b.own !== o) { o = b.own; got = S.tick; } last = { v: Math.hypot(p.vx, p.vy), held: (S.tick - got) / 10, act: p.kick ? 'KICKING' : names[p.act], x: fx(S, p.side, p.x), g: Math.hypot(b.x - p.x, b.y - p.y), id: p.id }; }
    step(S);
    for (; n < S.events.length; n++) { const e = S.events[n]; if (e.kind === 'tackle' && last) { out.push({ ...last, again: S.tick - prevRob < 30, back: prevMan === e.id }); prevRob = S.tick; prevMan = last.id; } }
  }
  return out;
}
if (isMainThread) { const R = (await runAll<number, any[]>(import.meta.url, 'go', Array.from({ length: 12 }, (_, i) => i))).flat(), tab = (n: string, f: (r: any) => any) => { const h: any = {}; for (const r of R) h[f(r)] = (h[f(r)] ?? 0) + 1; console.log(n, Object.entries(h).sort().map(([k, v]: any) => k + ': ' + (v / 12).toFixed(0)).join(', ')); };
  tab('held s', (r) => r.held < 0.5 ? '0-.5' : r.held < 1 ? '.5-1' : r.held < 2 ? '1-2' : '2+'); tab('speed', (r) => Math.min(7, Math.floor(r.v))); tab('doing', (r) => r.act); tab('within 3 s of the last', (r) => r.again); tab('wins back off the same man', (r) => r.back && r.again); tab('third', (r) => Math.floor(r.x / 35)); tab('ball ahead', (r) => Math.round(r.g * 2) / 2); }
