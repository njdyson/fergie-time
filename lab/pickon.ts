/**
 * Can a weak man be picked on? One of their full backs (left or right in turn) is made 25 points worse at defending, and we
 * attack his side, the other side, or neither. What it is worth, and how much of the play goes his way.
 *   node --import tsx lab/pickon.ts 120 [from] [number=value,...] [weak|same]
 */
import { isMainThread } from 'node:worker_threads';
import { BODY } from '../src/engine/body.ts';
import { clamp } from '../src/engine/pitch.ts';
import type { Focus, SkillKey } from '../src/engine/types.ts';
import { ways, WAYS } from '../src/engine/ways.ts';
import { playOut } from './play.ts';
import { runAll } from './pool.ts';
import { labMatch, labTeam } from './setup.ts';

type Aim = 'at him' | 'away' | 'mixed';
interface Job { i: number; gap: number; aim: Aim; nums: Record<string, number> }
const LIKE: SkillKey[] = ['tackling', 'positioning', 'marking', 'pace', 'accel', 'anticipation'];
export function job({ i, gap, aim, nums }: Job): number[] {
  const w: Record<string, number> = { ...WAYS };
  for (const [k, v] of Object.entries(nums)) if (k in BODY) (BODY as Record<string, number>)[k] = v; else w[k] = v;
  ways[0] = ways[1] = w as typeof WAYS;
  // their right back plays on our left
  const right = i % 2 === 0, focus: Focus = aim === 'mixed' ? 'mixed' : (aim === 'at him') === right ? 'left' : 'right';
  const us = labTeam(`pu${i}`, 0.62, '4-3-3', { focus }), them = labTeam(`pt${i}`, 0.62, i % 4 < 2 ? '4-3-3' : '4-4-2');
  const bad = them.xi[them.tactic.slots.findIndex((s) => s.pos === (right ? 'RB' : 'LB'))]!;
  for (const k of LIKE) bad.skills[k] = clamp(bad.skills[k] - gap, 0.02, 0.98);
  const k = i % 8 < 4 ? 0 : 1, s = playOut(labMatch(`p${i}`, k ? them : us, k ? us : them, 0));
  const of = (pos: string, what: 'takeOns' | 'takeOnsOk' | 'touches'): number => s.players.find((p) => p.side === k && p.pos === pos)?.st[what] ?? 0;
  const [a, b] = right ? ['LW', 'RW'] : ['RW', 'LW'];
  return [s.team[k]!.xg! - s.team[1 - k]!.xg!, s.team[k]!.xg!, of(a!, 'takeOns'), of(a!, 'takeOnsOk'), of(a!, 'touches'), of(b!, 'takeOns'), of(b!, 'takeOnsOk'), of(b!, 'touches')];
}
if (isMainThread) {
  const n = Number(process.argv[2] ?? 120), from = Number(process.argv[3] ?? 0), nums = Object.fromEntries((process.argv[4] ?? '').split(',').filter((x) => x.includes('=')).map((x) => [x.split('=')[0]!, Number(x.split('=')[1])])), gap = process.argv[5] === 'same' ? 0 : 0.25;
  const cases: Aim[] = ['at him', 'away'];
  const R = await runAll<Job, number[]>(import.meta.url, 'job', cases.flatMap((aim) => Array.from({ length: n }, (_, j) => ({ i: from + j, gap, aim, nums }))));
  const rows = cases.map((_, c) => R.slice(c * n, (c + 1) * n)), m = (r: number[][], k: number): number => r.reduce((t, x) => t + x[k]!, 0) / n;
  cases.forEach((aim, c) => { const r = rows[c]!; console.log(`${aim.padEnd(7)} balance ${m(r, 0).toFixed(2)} ours ${m(r, 1).toFixed(2)} | winger on his side: taken on ${m(r, 2).toFixed(1)} won ${m(r, 3).toFixed(1)} touches ${m(r, 4).toFixed(0)} | other winger: ${m(r, 5).toFixed(1)} ${m(r, 6).toFixed(1)} ${m(r, 7).toFixed(0)}`); });
  const gain = (k: number): string => { const d = rows[0]!.map((x, j) => x[k]! - rows[1]![j]![k]!), a = d.reduce((t, x) => t + x, 0) / n; return `${a.toFixed(2)} ±${(2 * Math.sqrt(d.reduce((t, x) => t + (x - a) ** 2, 0)) / n).toFixed(2)}`; };
  console.log(`aiming at him gains: balance ${gain(0)}, ours ${gain(1)}`);
}
