/**
 * Two ways of playing, head to head: each side of the draw gets both. What it makes in chances over the other, per match.
 *   node --import tsx lab/against.ts 200 '{"like_cross":1}' '{"box":1}'
 */
import { readFileSync } from "node:fs";
import { WAYS } from '../src/engine/ways.ts';
import { play } from './evolve.ts';
import { runAll } from './pool.ts';
import { isMainThread } from 'node:worker_threads';
export const go = (j: Parameters<typeof play>[0]): ReturnType<typeof play> => play(j);
if (isMainThread) {
  const N = Number(process.argv[2] ?? 200), names = ['goals', 'shots', 'on target', 'blocked', 'xg', 'passes', 'completion', 'long', 'through', 'crosses', 'takeOns', 'takeOn%', 'tackles', 'cutOut', 'aerials', 'fouls', 'corners', 'throws', 'gkicks'];
  for (const a of process.argv.slice(3).flatMap((a) => (a.startsWith("@") ? (JSON.parse(readFileSync(a.slice(1), "utf8")) as unknown[]).map((q) => JSON.stringify(q)) : [a]))) {
    const lean = JSON.parse(a) as Record<string, number>, way = Object.fromEntries(Object.entries(lean).map(([k, v]) => [k, (WAYS as Record<string, number>)[k]! + v]));
    const out = await runAll<Parameters<typeof play>[0], ReturnType<typeof play>>(import.meta.url, 'go', Array.from({ length: N }, (_, i) => ({ seed: 700000 + (i >> 1), body: JSON.parse(process.env.B ?? '{}'), home: i % 2 ? {} : way, away: i % 2 ? way : {} })));
    // the same two teams, the same seed, the leanings swapped round
    const d = Array.from({ length: N >> 1 }, (_, i) => (out[2 * i]!.won - out[2 * i + 1]!.won) / 2), m = d.reduce((x, y) => x + y, 0) / d.length, se = Math.sqrt(d.reduce((x, y) => x + (y - m) ** 2, 0) / d.length / d.length);
    console.log(a.padEnd(36), `${m > 0 ? '+' : ''}${m.toFixed(2)} ± ${se.toFixed(2)} |`, names.map((n, k) => `${n} ${(out.reduce((s, o) => s + o.stats[k]!, 0) / N).toFixed(1)}`).join(' '));
  }
}
