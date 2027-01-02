/**
 * How shots fare by distance: how many, how many on target, how many of those are kept out, how many go in.
 *   node --import tsx lab/range.ts 300
 */
import { isMainThread } from 'node:worker_threads';
import { createMatch, step } from '../src/engine/match.ts';
import { CY, W, fx } from '../src/engine/pitch.ts';
import { runAll } from './pool.ts';
import { labMatch, labTeam } from './setup.ts';

interface Row { d: number; xg: number; note: string; end: string }
export function go(i: number): Row[] {
  const S = createMatch(labMatch('lg' + i, labTeam('la' + i, 0.55 + (i % 5) * 0.03), labTeam('lb' + i, 0.55 + (i % 7) * 0.02))), rows: Row[] = [];
  let cur: Row | null = null, n = 0;
  while (S.phase !== 'end') {
    step(S);
    for (; n < S.events.length; n++) {
      const e = S.events[n]!;
      if (e.kind === 'shot') rows.push(cur = { d: Math.hypot(W - fx(S, e.side, e.x), e.y - CY), xg: e.v, note: e.note, end: '' });
      else if (cur && !cur.end && ['goal', 'save', 'miss', 'block', 'post'].includes(e.kind)) cur.end = e.kind;
      else if (cur?.end === 'block' && e.kind === 'goal') cur.end = 'goal';
    }
  }
  return rows;
}
if (isMainThread) {
  const N = Number(process.argv[2] ?? 300), A = (await runAll<number, Row[]>(import.meta.url, 'go', Array.from({ length: N }, (_, i) => i))).flat();
  const say = (name: string, q: Row[]): void => {
    const c = (f: (r: Row) => boolean): number => q.filter(f).length, pc = (a: number, b: number): string => `${((100 * a) / Math.max(1, b)).toFixed(1)}%`.padStart(7), goals = c((r) => r.end === 'goal');
    console.log(name.padEnd(14), (q.length / N).toFixed(2).padStart(6), 'a match | blocked', pc(c((r) => r.end === 'block'), q.length), '| on target', pc(goals + c((r) => r.end === 'save'), q.length), '| of those scored', pc(goals, goals + c((r) => r.end === 'save')), '| scored', pc(goals, q.length), '| xG', (q.reduce((s, r) => s + r.xg, 0) / Math.max(1, q.length)).toFixed(3));
  };
  const foot = A.filter((r) => r.note === 'box' || r.note === 'far');
  for (const [a, b] of [[0, 6], [6, 11], [11, 16], [16, 20], [20, 25], [25, 30], [30, 60]] as const) say(`${a} to ${b} m`, foot.filter((r) => r.d >= a && r.d < b));
  for (const k of ['header', 'free', 'pen']) say(k, A.filter((r) => r.note === k));
  say('all', A);
}
