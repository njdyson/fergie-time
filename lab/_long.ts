import { isMainThread } from 'node:worker_threads';
import { createMatch, step } from '../src/engine/match.ts';
import { practice, weighed } from '../src/engine/onball.ts';
import { runAll } from './pool.ts';
import { labMatch, labTeam } from './setup.ts';
// a long ball tried at random: in the air or along the ground, who gets the first touch, who has it two seconds of control later
export function go(i: number): any[] { practice.rate = 0.07; const S: any = createMatch(labMatch('w' + i, labTeam('wa' + i, 0.55), labTeam('wb' + i, 0.55)) as any), out: any[] = []; let told = 0, w: any = null;
  while (S.phase !== 'end') { step(S); const b = S.ball;
    if (S.thoughts.length > told) { told = S.thoughts.length; const t = S.thoughts[told - 1], p = S.P[t.p]; if (w && !w.head) { w.head = p.side === w.side ? 'own head' : 'their head'; } if (weighed.tried && !w && (weighed.sort === 'long' || weighed.sort === 'switch' || weighed.sort === 'short') && p.pos !== 'GK') w = { side: p.side, sort: weighed.sort, t: S.tick, from: p.idx, flew: false, d: 0, x: p.x, y: p.y, target: t.options[0].who }; }
    if (!w) continue; if (b.own < 0 && !w.flew && b.kickedAt >= w.t) { w.flew = true; w.air = false; w.kx = b.x; w.ky = b.y; } if (w.flew && b.z > 1) w.air = true;
    const done = (r: string) => { if (w.flew) out.push({ ...w, r }); w = null; };
    if (S.phase !== 'play') { done(S.restart?.side === w.side ? 'out, ours' : 'out, theirs'); continue; }
    if (w.flew && b.own >= 0) { const q = S.P[b.own]; w.first ??= q.side === w.side ? (q.idx === w.target ? 'target' : 'team-mate') : 'opponent'; w.d ||= Math.hypot(q.x - w.kx, q.y - w.ky); done(w.first + (w.head ? ' after ' + w.head : '')); } else if (S.tick > w.t + 80) done('?'); }
  practice.rate = 0; return out; }
if (isMainThread) { const N = 40, R = (await runAll<number, any[]>(import.meta.url, 'go', Array.from({ length: N }, (_, i) => i + 300))).flat(); for (const k of ['short', 'long', 'switch']) for (const a of [false, true]) { const q = R.filter((r) => r.sort === k && r.air === a), h: any = {}; if (q.length < 20) continue; for (const r of q) h[r.r] = (h[r.r] ?? 0) + 1; console.log(k, a ? 'air' : 'ground', q.length, 'm ' + (q.reduce((s, r) => s + r.d, 0) / q.length).toFixed(0), Object.entries(h).sort((x: any, y: any) => y[1] - x[1]).map(([k, v]: any) => k + ' ' + (100 * v / q.length).toFixed(0) + '%').join(', ')); } }
