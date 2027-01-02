/**
 * npm run lab:odd [matches]: movement no real player would make. Two men standing
 * in the same place, one walking rings round another, a man with the ball gazing
 * at the crowd, a corner taker with his back to the goal. Counts for each match.
 */
import { isMainThread } from 'node:worker_threads';
import { createMatch, step } from '../src/engine/match.ts';
import { Act, type MatchState } from '../src/engine/types.ts';
import { H, W } from '../src/engine/pitch.ts';
import { runAll } from './pool.ts';
import { labMatch, labTeam } from './setup.ts';

const NAME = Object.fromEntries(Object.entries(Act).map(([k, v]) => [v, k])) as Record<number, string>;
const turnOf = (a: number): number => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
/** The first of anything worth a look: where it happened. */
export type Odd = { n: Record<string, number>; at: Record<string, string[]> };

export function watch(j: { i: number; over?: object }): Odd {
  const F = ['4-4-2', '4-3-3', '4-2-3-1'], seed = `odd${j.i}`, S: MatchState = createMatch(labMatch(seed, labTeam(`oa${j.i}`, 0.62, F[j.i % 3], j.over), labTeam(`ob${j.i}`, 0.62, F[(j.i + 1) % 3])));
  const n: Record<string, number> = {}, at: Record<string, string[]> = {};
  const add = (k: string, v = 1, note = ''): void => { n[k] = (n[k] ?? 0) + v; if (note && (at[k] ??= []).length < 3) at[k]!.push(`${j.i}@${S.tick} ${note}`); };
  const pair = new Map<number, { a: number; d: number[]; sum: number }>(), loop = Array.from({ length: 22 }, () => ({ h: 0, v: 0, d: [] as number[] }));
  let was = S.phase, face = S.P.map((p) => p.face), kind = '', taker = -1, crowd = 0;
  while (S.phase !== 'end' && S.tick < 80000) {
    if (S.restart) { kind = S.restart.kind; taker = S.restart.taker; }
    step(S);
    const b = S.ball, live = S.phase === 'play', P = S.P;
    // the man taking it: which way was he looking just before he struck it?
    if (was === 'dead' && live && taker >= 0) {
      const to = b.own >= 0 ? P[taker]!.face : Math.atan2(b.vy, b.vx), off = Math.abs(turnOf(to - face[taker]!));
      add(`taken ${kind}`); if (off > Math.PI / 2) add(`back turned at ${kind}`, 1, `${Math.round(off * 57)}deg`);
    }
    was = S.phase; face = P.map((p) => p.face);
    // three of them round a ball that is nowhere near their goal, the way small boys play
    const has = b.own >= 0 ? P[b.own]!.side : b.lastSide, away = S.dir[has] > 0 ? W - b.x : b.x;
    crowd = live && !b.hands && away > 25 && P.filter((q) => !q.off && q.side !== has && q.pos !== 'GK' && Math.hypot(q.x - b.x, q.y - b.y) < 5).length >= 3 ? crowd + 1 : 0;
    if (crowd === 10) add('three round the ball for a second', 1, `${b.x.toFixed(0)},${b.y.toFixed(0)}`);
    if (live && b.own >= 0 && !b.hands) {
      const p = P[b.own]!, c = Math.cos(p.face), s = Math.sin(p.face), out = Math.max(p.x < 4 ? -c : p.x > W - 4 ? c : 0, p.y < 4 ? -s : p.y > H - 4 ? s : 0);
      if (p.x < 4 || p.x > W - 4 || p.y < 4 || p.y > H - 4) { add('s on the ball by a line', 0.1); if (out > 0.5) { add('s facing the crowd', 0.1); add(`  facing the crowd, ${NAME[p.act]}`, 0.1, `${p.x.toFixed(0)},${p.y.toFixed(0)}`); } }
    }
    for (let i = 0; i < 22; i++) {
      const p = P[i]!; if (p.off) continue;
      // his own path, doubling back on itself
      const L = loop[i]!, v = Math.hypot(p.vx, p.vy), h = Math.atan2(p.vy, p.vx), d = v > 1 && L.v > 1 ? turnOf(h - L.h) : 0;
      L.d.push(d); if (L.d.length > 50) L.d.shift(); L.h = h; L.v = v;
      if (live && Math.abs(L.d.reduce((x, y) => x + y, 0)) > 2 * Math.PI) { add('men walking in a circle', 1, `${i} ${NAME[p.act]}`); add(`  in a circle, ${NAME[p.act]}`); L.d = []; }
      if (live && L.d.length > 6 && v > 2 && Math.abs(L.d.slice(-6).reduce((x, y) => x + y, 0)) > 2.3) { add('about turns on the run'); add(`  about turn, ${NAME[p.act]}`); }
      for (let k = i + 1; k < 22; k++) {
        const q = P[k]!; if (q.off) continue;
        const dx = q.x - p.x, dy = q.y - p.y, e = Math.hypot(dx, dy), key = i * 22 + k, other = p.side !== q.side;
        if (e < 0.45) { add(`s ${live ? 'in play' : 'stopped'}, two ${other ? 'opponents' : 'team-mates'} in one place`, 0.1); }
        if (e > 2.5) { if (pair.has(key)) pair.delete(key); continue; }
        const a = Math.atan2(dy, dx), x = pair.get(key);
        if (!x) { pair.set(key, { a, d: [], sum: 0 }); continue; }
        // from one side of him to the other through the middle is going past, not round; so is anything that takes its time
        const t = live && e > 0.5 ? turnOf(a - x.a) : 0; x.a = a; x.d.push(t); x.sum += t; if (x.d.length > 50) x.sum -= x.d.shift()!;
        // two men running about cross paths all the time; walking round a man who is hardly moving is the odd thing
        const calm = Math.min(p.vx * p.vx + p.vy * p.vy, q.vx * q.vx + q.vy * q.vy) < 1.5;
        if (Math.abs(x.sum) > 1.6 * Math.PI && calm) { const w = [NAME[p.act], NAME[q.act]].sort().join(' and '); add(`rings round ${other ? 'an opponent' : 'a team-mate'}`, 1, `${i},${k} ${w}`); add(`  ${w}`); x.sum = 0; x.d = []; }
      }
    }
  }
  return { n, at };
}
export async function table(N: number, over?: object): Promise<void> {
  const R = await runAll<unknown, Odd>(import.meta.url, 'watch', Array.from({ length: N }, (_, i) => ({ i, over }))), keys = [...new Set(R.flatMap((r) => Object.keys(r.n)))].sort();
  for (const k of keys) console.log(k.padEnd(52), (R.reduce((a, r) => a + (r.n[k] ?? 0), 0) / N).toFixed(2).padStart(8), ' ', k.startsWith('  ') ? '' : R.flatMap((r) => r.at[k] ?? []).slice(0, 4).join(' | '));
}
if (isMainThread && process.argv[1]?.endsWith('odd.ts')) await table(Number(process.argv[2] ?? 24));
