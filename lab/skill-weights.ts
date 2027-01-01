/**
 * The expert in the skill test (see managers.ts): which figures go with good players, learnt in every world but the one he will work in.
 * node --import tsx lab/skill-weights.ts <folder> <out.json> skill-a,skill-b,skill-c
 * Also prints how well each way of judging a player agrees with what he is really like, from 0 to 1.
 */
import { deserialize } from 'node:v8';
import { readFileSync, writeFileSync } from 'node:fs';
import { squadOf } from '../src/world/brains.ts';
import { rate, type Player } from '../src/world/player.ts';
import { cell, FIGS, tallyOf, valueOf } from '../src/world/numbers.ts';
import { groupOf, type Group } from '../src/world/style.ts';
import type { World } from '../src/world/types.ts';
import { columns, MANAGERS } from './managers.ts';

interface Man { y: number; x: number[]; by: Record<string, number> }
const [dir, out, seeds] = process.argv.slice(2) as [string, string, string], names = seeds.split(',');
const mean = (x: number[]): number => x.reduce((a, b) => a + b, 0) / Math.max(1, x.length), sd = (x: number[]): number => { const m = mean(x); return Math.sqrt(mean(x.map((v) => (v - m) ** 2))) || 1; };
const agree = (x: number[], y: number[]): number => { const a = mean(x), b = mean(y); return mean(x.map((v, i) => (v - a) * (y[i]! - b))) / sd(x) / sd(y); };
const WAYS = ['dear', 'cost', 'marks', 'scoreJob', 'scorePrice'];
const data: Record<string, Partial<Record<Group, Man[]>>> = {};
for (const seed of names) {
  const w = deserialize((deserialize(readFileSync(`${dir}/${seed}.world`)) as { start: Uint8Array }).start) as World, eyes = Object.fromEntries(WAYS.map((k) => [k, MANAGERS[k]!.buy!(w)])), cost = eyes.cost!, by: Partial<Record<Group, Man[]>> = (data[seed] = {});
  for (const c of w.clubs) {
    const sq = squadOf(w, c), club = mean(sq.map((p: Player) => cost(p)));
    for (const p of sq) { const t = tallyOf(w.numbers!.last!, p.id, ''); if (!t || cell(t.n, 'mins') < 900) continue; (by[groupOf(p.pos[0]!)] ??= []).push({ y: rate(p), x: [...FIGS.map((f) => valueOf(f, t.n) ?? NaN), cost(p), club], by: Object.fromEntries(WAYS.map((k) => [k, eyes[k]!(p)])) }); }
  }
}
/** In standard deviations of his own world, with nothing said where there is nothing to say. */
const even = (men: Man[]): number[][] => { const z = men[0]!.x.map((_, j) => { const c = men.map((m) => m.x[j]!).filter((v) => !Number.isNaN(v)); return [mean(c), sd(c)] as const; }); return men.map((m) => m.x.map((v, j) => (Number.isNaN(v) ? 0 : (v - z[j]![0]) / z[j]![1]))); };
function ridge(X: number[][], y: number[], r: number): number[] {
  const n = X[0]!.length, A = Array.from({ length: n }, (_, i) => [...Array.from({ length: n }, (_, j) => X.reduce((a, q) => a + q[i]! * q[j]!, 0) + (i === j ? r : 0)), X.reduce((a, q, k) => a + q[i]! * y[k]!, 0)]);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (j !== i) { const f = A[j]![i]! / A[i]![i]!; for (let k = i; k <= n; k++) A[j]![k]! -= f * A[i]![k]!; }
  return A.map((q, i) => q[n]! / q[i]!);
}
const save: Record<string, Record<string, number[]>> = {}, total: Record<string, number[]> = {};
for (const g of Object.keys(data[names[0]!]!) as Group[]) {
  const line: Record<string, number> = {};
  for (const t of names) {
    const from = names.filter((x) => x !== t), X = from.flatMap((x) => even(data[x]![g]!)), y = from.flatMap((x) => { const q = data[x]![g]!.map((m) => m.y), a = mean(q); return q.map((v) => v - a); }), b = ridge(X, y, 40);
    (save[t] ??= {})[g] = b;
    const men = data[t]![g]!, truth = men.map((m) => m.y);
    for (const [k, v] of [['expert', even(men).map((r) => r.reduce((a, q, j) => a + q * b[j]!, 0))] as const, ...WAYS.map((k) => [k, men.map((m) => m.by[k]!)] as const)]) line[k] = (line[k] ?? 0) + agree(v, truth) / names.length;
  }
  console.log(g.padEnd(3), Object.entries(line).map(([k, v]) => { (total[k] ??= []).push(v); return `${k} ${v.toFixed(2)}`; }).join('  '));
}
console.log('all', Object.entries(total).map(([k, v]) => `${k} ${mean(v).toFixed(2)}`).join('  '));
// and what all of them together say, for worlds that are in none of them
save.all = Object.fromEntries((Object.keys(data[names[0]!]!) as Group[]).map((g) => [g, ridge(names.flatMap((x) => even(data[x]![g]!)), names.flatMap((x) => { const q = data[x]![g]!.map((m) => m.y), a = mean(q); return q.map((v) => v - a); }), 40)]));
// the same again with everybody's record (the veteran), and how much better that agrees
for (const past of [false, true]) {
  const all = Object.fromEntries(names.map((t) => { const w = deserialize((deserialize(readFileSync(`${dir}/${t}.world`)) as { start: Uint8Array }).start) as World; return [t, columns(w, past).map((c) => ({ g: groupOf(c.p.pos[0]!), y: rate(c.p), x: c.x, by: {}, cost: MANAGERS.cost!.buy!(w)(c.p) }))]; }));
  const said: number[] = [], price: number[] = [];
  for (const g of Object.keys(save.all!) as Group[]) {
    const of = (t: string): Array<Man & { cost: number }> => all[t]!.filter((m) => m.g === g), learn = (from: string[]): number[] => ridge(from.flatMap((x) => even(of(x))), from.flatMap((x) => { const q = of(x).map((m) => m.y), a = mean(q); return q.map((v) => v - a); }), 40);
    for (const t of names) { const b = learn(names.filter((x) => x !== t)), y = of(t).map((m) => m.y); if (past) (save[`${t}+`] ??= {})[g] = b; said.push(agree(even(of(t)).map((r) => r.reduce((a, q, j) => a + q * b[j]!, 0)), y)); price.push(agree(of(t).map((m) => m.cost), y)); }
    if (past) (save['all+'] ??= {})[g] = learn(names);
  }
  console.log(past ? 'with his record, everybody' : 'last season only, 900 minutes', `${mean(said).toFixed(3)}, price alone ${mean(price).toFixed(3)}`);
}
writeFileSync(out, JSON.stringify(save));
