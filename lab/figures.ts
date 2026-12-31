/**
 * After a season's worth of matches, how well does each figure find the men who really have the skill?
 * node --import tsx lab/figures.ts. One round of league matches, each played 30 times: about a minute and a half.
 */
import { runAll } from './pool.ts';
import type { MatchSetup } from '../src/engine/types.ts';
import type { Summary } from './play.ts';
import { createWorld, landFriendlies, takeCharge } from '../src/world/world.ts';
import { openMatchday } from '../src/world/week.ts';
const K = 30, tot = new Map<string, any>();
const w = createWorld('season', 'x'); landFriendlies(w, []); takeCharge(w, w.clubs[8]!.id);
const day = openMatchday(w).setups, args = day.flatMap((x) => Array.from({ length: K }, (_, i) => ({ ...x.setup, seed: `r${x.id}${i}` })));
const R = await runAll<MatchSetup, Summary>(new URL('./play.ts', import.meta.url).href, 'job', args);
let g = 0; for (const r of R) { g += r.score[0] + r.score[1]; for (const p of r.players) { const t = tot.get(p.id) ?? { id: p.id, pos: p.pos, n: 0 }; t.n++; for (const [k, v] of Object.entries(p.st)) t[k] = (t[k] ?? 0) + (v as number); tot.set(p.id, t); } }
const corr = (x: number[], y: number[]) => { const n = x.length, a = x.reduce((p, q) => p + q, 0)/n, b = y.reduce((p, q) => p + q, 0)/n; let u=0,v=0,z=0; x.forEach((_, i) => { const p=x[i]!-a,q=y[i]!-b; u+=p*q; v+=p*p; z+=q*q; }); return u/Math.sqrt(v*z||1); };
const M = [...tot.values()].map((t) => ({ t, s: (w.players as any)[t.id].skills }));
const say = (name: string, xs: typeof M, skill: (s: any) => number, f: Record<string, (t: any) => number>) => console.log(name.padEnd(22), String(xs.length).padStart(3), Object.entries(f).map(([k, h]) => `${k} ${corr(xs.map((x) => h(x.t)), xs.map((x) => skill(x.s))).toFixed(2)}`).join(', '));
console.log('matches', R.length, 'goals', (g/R.length).toFixed(2));
const min = 25*600*60; const ok = (ps: string[], f: (t: any) => boolean) => M.filter((x) => ps.includes(x.t.pos) && x.t.ticks > min && f(x.t));
const box = (t: any) => t.shots - t.headed - t.ranged;
say('finishing, ST', ok(['ST'], (t) => box(t) > 20), (s) => s.finishing, { 'added in box': (t) => t.close/box(t), goals: (t) => t.goals/t.ticks, 'goals less xG': (t) => (t.goals-t.xg)/t.ticks, 'on target': (t) => t.onTarget/t.shots });
say('finishing, 20+ in box', M.filter((x) => x.t.pos !== 'GK' && box(x.t) >= 20), (s) => s.finishing, { 'added in box': (t) => t.close/box(t), goals: (t) => t.goals/t.ticks, 'goals less xG': (t) => (t.goals-t.xg)/t.ticks, 'on target': (t) => t.onTarget/t.shots });
say('long shots, 15+', M.filter((x) => x.t.ranged >= 15), (s) => .75*s.longShots+.25*s.technique, { 'added from range': (t) => t.range/t.ranged });
say('heading, 15+', M.filter((x) => x.t.headed >= 15), (s) => .65*s.heading+.35*s.finishing, { 'added by head': (t) => t.head/t.headed });
say('shot stopping', M.filter((x) => x.t.pos === 'GK' && x.t.n > 20), (s) => 1.3*s.reflexes+.8*s.oneOnOne+.6*s.agility+.2*s.handling, { 'kept out': (t) => t.kept/t.n, 'saved %': (t) => t.saves/t.tested, saves: (t) => t.saves, conceded: (t) => t.conceded/t.n });
const sum = (k: string) => M.reduce((a, x) => a + (x.t[k] ?? 0), 0); console.log('mean gain a shot: box', (sum('close')/(sum('shots')-sum('headed')-sum('ranged'))).toFixed(3), 'range', (sum('range')/sum('ranged')).toFixed(3), 'head', (sum('head')/sum('headed')).toFixed(3));
