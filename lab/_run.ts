import { isMainThread } from 'node:worker_threads';
import { createMatch, step } from '../src/engine/match.ts';
import { fx, fy } from '../src/engine/pitch.ts';
import { runAll } from './pool.ts';
import { labMatch, labTeam } from './setup.ts';
// one row for each spell a man has the ball: how far he took it up the pitch, how long, top speed share, men he went past, how it ended, nearest goal side opponent on average
export function go(i: number): any[] {
  const S: any = createMatch(labMatch('w' + i, labTeam('wa' + i, 0.5 + (i % 5) * 0.05), labTeam('wb' + i, 0.5 + (i % 7) * 0.035)) as any), out: any[] = []; let c: any = null, n = 0;
  const end = (how: string) => { if (c && !c.gk) out.push({ ...c, how, near: c.near / c.t, v: c.v / c.t, close: c.close / c.t, x1: c.x }); c = null; };
  while (S.phase !== 'end') {
    step(S); const b = S.ball; let shot = false;
    for (; n < S.events.length; n++) { const e = S.events[n]; if (e.kind === 'shot' && c && e.id === S.P[c.o].id) shot = true; }
    if (S.phase !== 'play') { end(shot ? 'shot' : 'dead'); continue; }
    if (b.own < 0) { if (c) { c.loose++; if (shot) end('shot'); else if (c.loose > 12) end('pass'); } continue; }
    const p = S.P[b.own];
    if (c && c.o !== b.own) end(p.side === c.s ? 'pass' : c.loose > 3 ? 'passlost' : 'robbed');
    const x = fx(S, p.side, p.x), y = fy(S, p.side, p.y), gs = S.P.filter((q: any) => q.side !== p.side && !q.off && q.pos !== 'GK' && fx(S, p.side, q.x) > x).length;
    if (!c) c = { o: b.own, s: p.side, gk: p.pos === 'GK', x0: x, x, t: 0, v: 0, near: 0, close: 0, gs0: gs, gs1: gs, loose: 0 };
    let near = 30; for (const q of S.P) if (q.side !== p.side && !q.off) near = Math.min(near, Math.hypot(q.x - p.x, q.y - p.y));
    c.t++; c.loose = 0; c.x = x; c.gs1 = gs; c.v += Math.hypot(p.vx, p.vy); c.near += near; if (near < 2) c.close++;
  }
  return out;
}
if (isMainThread) { const N = Number(process.argv[2] ?? 30), R = (await runAll<number, any[]>(import.meta.url, 'go', Array.from({ length: N }, (_, i) => i))).flat();
  for (const [n, f] of [['all', () => true], ['5-15 m up', (r: any) => r.x1 - r.x0 > 5 && r.x1 - r.x0 <= 15], ['15-30 m up', (r: any) => r.x1 - r.x0 > 15 && r.x1 - r.x0 <= 30], ['over 30 m up', (r: any) => r.x1 - r.x0 > 30]] as any) { const q = R.filter(f), m = (k: string) => (q.reduce((a: number, r: any) => a + r[k], 0) / q.length).toFixed(2), h: any = {}; for (const r of q) h[r.how] = (h[r.how] ?? 0) + 1;
    console.log(n.padEnd(13), (q.length / N).toFixed(1), 'a match | secs', (+m('t') / 10).toFixed(1), 'speed', m('v'), 'nearest', m('near'), 'share within 2 m', m('close'), 'men passed', (+m('gs0') - +m('gs1')).toFixed(2), Object.entries(h).map(([k, v]: any) => k + ' ' + (100 * v / q.length).toFixed(0) + '%').join(' ')); } }
