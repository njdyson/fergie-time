/**
 * Does how you should play depend on who you play?
 *
 * Every match draws both sides at random: each setting low or high, and each
 * part of the squad weaker or stronger at one thing. So one batch of matches
 * answers every pairing at once. A pairing's figure is how much more a setting
 * is worth, in expected goals a match, against one kind of side than the other.
 *
 *   node --import tsx lab/clash.ts 4000 out.json     twenty minutes
 */
import { writeFileSync } from 'node:fs';
import { isMainThread } from 'node:worker_threads';
import { makeRng, rand } from '../src/engine/rng.ts';
import type { Skills, TeamSheet } from '../src/engine/types.ts';
import { runMatch } from '../src/world/run.ts';
import { runAll } from './pool.ts';
import { labMatch, labTeam } from './setup.ts';

export const DIALS = ['mentality', 'line', 'press', 'counterPress', 'width', 'tempo', 'direct', 'compact', 'marking'] as const;
const UP = new Set(['ST', 'LW', 'RW', 'AM', 'LM', 'RM']), BACK = new Set(['CB', 'LB', 'RB', 'LWB', 'RWB']);
export const TRAITS: Array<[string, (pos: string) => boolean, Array<keyof Skills>]> = [
  ['quick forwards', (p) => UP.has(p), ['pace', 'accel']],
  ['quick defenders', (p) => BACK.has(p), ['pace', 'accel']],
  ['defenders good on the ball', (p) => BACK.has(p) || p === 'DM', ['passing', 'technique']],
  ['forwards good in the air', (p) => p === 'ST', ['heading', 'strength', 'jumping']],
  ['defenders good in the air', (p) => BACK.has(p), ['heading', 'strength', 'jumping']],
  ['midfielders who can pass', (p) => p === 'CM' || p === 'DM' || p === 'AM', ['passing', 'vision']],
  ['fit players', () => true, ['stamina']],
];
const SHAPES = ['4-4-2', '4-3-3', '4-2-3-1', '3-5-2'];
export interface Job { i: number }
export interface Row { a: number[]; b: number[]; xg: number; goals: number }

function side(seed: string, shape: string): { sheet: TeamSheet; v: number[] } {
  const r = makeRng(`clash-${seed}`), v = [...DIALS, ...TRAITS].map(() => (rand(r) < 0.5 ? -1 : 1));
  const sheet = labTeam(seed, 0.6, shape, Object.fromEntries(DIALS.map((d, k) => [d, 0.5 + 0.35 * v[k]!])), false);
  TRAITS.forEach(([, who, what], k) => {
    for (const p of sheet.xi) if (who(p.pos[0]!)) for (const s of what) if (s in p.skills) p.skills[s] = Math.min(0.97, Math.max(0.05, p.skills[s] + 0.13 * v[DIALS.length + k]!));
  });
  return { sheet, v };
}
export function go({ i }: Job): Row {
  const a = side(`ca${i}`, SHAPES[i % 4]!), b = side(`cb${i}`, SHAPES[(i >> 2) % 4]!), r = runMatch(labMatch(`clash${i}`, a.sheet, b.sheet, 0));
  return { a: a.v, b: b.v, xg: r.xg[0] - r.xg[1], goals: r.score[0] - r.score[1] };
}

if (isMainThread) {
  const n = Number(process.argv[2] ?? 2000), from = Number(process.env.FROM ?? 0);
  const R = await runAll<Job, Row>(import.meta.url, 'go', Array.from({ length: n }, (_, i) => ({ i: from + i })));
  if (process.argv[3]) writeFileSync(process.argv[3], JSON.stringify(R));
  const names = [...DIALS, ...TRAITS.map((t) => t[0])], m = (f: (r: Row) => number): number => R.reduce((s, r) => s + f(r), 0) / n;
  // take out what each thing is worth whoever you play, so that only the pairing is left
  const own = names.map((_, k) => m((r) => r.xg * (r.a[k]! - r.b[k]!) / 2));
  const left = R.map((r) => r.xg - names.reduce((s, _, k) => s + own[k]! * (r.a[k]! - r.b[k]!), 0)), sd = Math.sqrt(left.reduce((s, x) => s + x * x, 0) / n);
  console.log(`${n} matches. Worth on its own, high against low:`, names.map((x, k) => `${x} ${(2 * own[k]!).toFixed(2)}`).join(', '));
  const out: Array<[number, string]> = [];
  for (let d = 0; d < DIALS.length; d++) for (let k = 0; k < names.length; k++) {
    if (k < DIALS.length && k === d) continue;
    const c = R.reduce((s, r, i) => s + left[i]! * (r.a[d]! * r.b[k]! - r.b[d]! * r.a[k]!) / 2, 0) / n;
    out.push([4 * c, `${DIALS[d]} v ${names[k]}`]);
  }
  console.log(`margin of error about ${(4 * sd / Math.sqrt(2 * n)).toFixed(2)}`);
  for (const [v, s] of out.sort((p, q) => Math.abs(q[0]) - Math.abs(p[0]))) console.log(`${v > 0 ? '+' : ''}${v.toFixed(2)}  ${s}`);
}
