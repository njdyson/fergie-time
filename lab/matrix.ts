/** Every style against every other: node lab/matrix.ts [matches per pairing]. Goal difference for the row. */
import { isMainThread } from 'node:worker_threads';
import { runAll } from './pool.ts';
import { labMatch, labTeam } from './setup.ts';
import { runMatch } from '../src/world/run.ts';
import { SCHOOLS } from '../src/world/clubs.ts';
import type { MatchSetup } from '../src/engine/types.ts';
export const job = (m: MatchSetup): [number, number, number, number] => { const r = runMatch(m); return [r.score[0], r.score[1], r.xg[0], r.xg[1]]; };
if (isMainThread) {
  const N = Number(process.argv[2] ?? 40), ks = Object.keys(SCHOOLS);
  const pairs = ks.flatMap((a, i) => ks.slice(i + 1).map((b) => [a, b] as const));
  const args = pairs.flatMap(([a, b]) => Array.from({ length: N }, (_, i) => {
    // same two squads for every pairing, swapping ends and squads so only the style differs
    const A = labTeam(`mA${i >> 2}`, 0.63, '4-4-2', SCHOOLS[i % 4 < 2 ? a : b]!.t), B = labTeam(`mB${i >> 2}`, 0.63, '4-3-3', SCHOOLS[i % 4 < 2 ? b : a]!.t);
    return labMatch(`mx${i}`, i % 2 ? A : B, i % 2 ? B : A, 0);
  }));
  const R = await runAll<MatchSetup, [number, number, number, number]>(import.meta.url, 'job', args);
  const g: Record<string, Record<string, number>> = {}, x: Record<string, number> = {};
  pairs.forEach(([a, b], j) => {
    let d = 0, e = 0;
    for (let i = 0; i < N; i++) { const r = R[j * N + i]!; const aIsA = i % 4 < 2, homeIsA = i % 2 === 1, s = aIsA === homeIsA ? 1 : -1; d += s * (r[0] - r[1]); e += s * (r[2] - r[3]); }
    (g[a] ??= {})[b] = (0.5 * d + 0.5 * e) / N; (g[b] ??= {})[a] = -(0.5 * d + 0.5 * e) / N; x[a] = (x[a] ?? 0) + e / N; x[b] = (x[b] ?? 0) - e / N;
  });
  console.log(''.padEnd(9) + ks.map((k) => k.padStart(9)).join('') + '     mean');
  for (const a of ks) { const v = ks.map((b) => g[a]?.[b]); const m = v.reduce<number>((s, y) => s + (y ?? 0), 0) / (ks.length - 1); console.log(a.padEnd(9) + v.map((y) => (y === undefined ? '.' : y.toFixed(2)).padStart(9)).join('') + `   ${m.toFixed(2)}   xg ${(x[a]! / (ks.length - 1)).toFixed(2)}`); }
}
