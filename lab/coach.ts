/** npm run lab:coach : how soon does each of the coach's drills tell him who in a squad is good at it? */
import { isMainThread } from 'node:worker_threads';
import { runAll } from './pool.ts';
import { howWell, runDrill, type DrillAsk } from '../src/world/drills.ts';
import { squadOf } from '../src/world/brains.ts';
import { createWorld } from '../src/world/world.ts';

const FEW = [30, 60, 120, 240], MANY = 600;
export const job = (a: DrillAsk): number[] => { const t = runDrill(a); return [...FEW.map((n) => howWell(t.slice(0, n))), howWell(t.slice(240))]; };
if (isMainThread) {
  const w = createWorld('coach-lab', 'Lab'), squads = [2, 12, 25].map((i) => squadOf(w, w.clubs[i]!));
  const corr = (a: number[], b: number[]): number => { const m = (x: number[]): number => x.reduce((p, q) => p + q, 0) / x.length, A = m(a), B = m(b); let s = 0, x = 0, y = 0; for (let i = 0; i < a.length; i++) { s += (a[i]! - A) * (b[i]! - B); x += (a[i]! - A) ** 2; y += (b[i]! - B) ** 2; } return s / Math.sqrt(x * y || 1); };
  console.log(`agreement with ${MANY} other attempts, among the outfield players of one squad, after ${FEW.join(' / ')}; and the attempts at which half of what he sees is the man`);
  for (const kind of ['pass', 'cross', 'shoot', 'beat', 'tackle'] as const) {
    const sq = squads.map((s) => s.filter((p) => p.pos[0] !== 'GK')), R = await Promise.all(sq.map((s) => runAll<DrillAsk, number[]>(import.meta.url, 'job', s.map((man) => ({ kind, man, times: 240 + MANY })))));
    const c = FEW.map((_, j) => R.reduce((t, r) => t + corr(r.map((x) => x[j]!), r.map((x) => x[4]!)), 0) / R.length);
    console.log(kind.padEnd(7), c.map((x) => x.toFixed(2)).join(' / '), ' settles', FEW.map((n, j) => (n * (1 / c[j]! ** 2 - 1)).toFixed(0)).join(' / '));
  }
}
