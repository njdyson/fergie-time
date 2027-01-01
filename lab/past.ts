/**
 * Learns what sort of season each sort of player has, for the years before a career that are never played.
 * First play some years: node --import tsx lab/year.ts <folder> a b c t t:2   (a few minutes each)
 * Then:                  node --import tsx lab/past.ts <folder> a,b,c [t,t-2] [write]
 * With two tellings of one world it shows how well a made-up season agrees with a played one, beside how well the two played ones agree.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { deserialize } from 'node:v8';
import { COUNTS, expected, groupIn, invent, sizeUp, traits, type Count, type Form, type Shape, type Time } from '../src/world/past.ts';
import { levelFor } from '../src/world/clubs.ts';
import { makeRng } from '../src/engine/rng.ts';
import { seasonTotal } from '../src/world/week.ts';
import type { Player, SeasonLine } from '../src/world/player.ts';
import type { Group } from '../src/world/style.ts';
import type { World } from '../src/world/types.ts';

interface Row { id: string; p: Player; l: SeasonLine; x: number[]; tac: number[] }
const [dir, learn, test, write] = process.argv.slice(2) as [string, string, string?, string?];
const rowsOf = (name: string): Row[] => {
  const w = deserialize(readFileSync(`${dir}/${name}.year`)) as World, mid = ([0, 1] as const).map((d) => { const cs = w.clubs.filter((c) => c.div === d); return cs.reduce((a, c) => a + levelFor(c.rep), 0) / cs.length; });
  return w.clubs.flatMap((c) => c.squad.map((id) => w.players[id]!).filter((p) => p.lines.length === 1 && p.lines[0]!.club === c.id && p.lines[0]!.mins >= 450).map((p): Row => ({ id: p.id, p, l: seasonTotal(p, 0), x: traits(p, p.skills, levelFor(c.rep), mid[c.div]!), tac: [c.tactic.mentality, c.tactic.line, c.tactic.press, c.tactic.tempo, c.tactic.direct, c.tactic.width] })));
};
const solve = (A: number[][], b: number[]): number[] => {
  const n = b.length, M = A.map((r, i) => [...r, b[i]!]);
  for (let i = 0; i < n; i++) { let p = i; for (let j = i + 1; j < n; j++) if (Math.abs(M[j]![i]!) > Math.abs(M[p]![i]!)) p = j; [M[i], M[p]] = [M[p]!, M[i]!]; for (let j = i + 1; j < n; j++) { const f = M[j]![i]! / M[i]![i]!; if (f) for (let k = i; k <= n; k++) M[j]![k]! -= f * M[i]![k]!; } }
  const x = new Array<number>(n).fill(0);
  for (let i = n - 1; i >= 0; i--) { let s = M[i]![n]!; for (let k = i + 1; k < n; k++) s -= M[i]![k]! * x[k]!; x[i] = s / M[i]![i]!; }
  return x;
};
/** Ridge regression with a log link for counts, and a plain one for the average rating. What tactics do is taken out first, because nobody knows the tactics of ten years ago. */
function fit(rows: Row[], y: number[], e: number[], log: boolean, ridge: number): Shape {
  const X = rows.map((r) => [...r.x, ...r.tac]), n = X[0]!.length, W = e.reduce((a, v) => a + v, 0);
  const mu = X[0]!.map((_, j) => X.reduce((a, r, i) => a + e[i]! * r[j]!, 0) / W), sd = mu.map((m, j) => Math.sqrt(X.reduce((a, r, i) => a + e[i]! * (r[j]! - m) ** 2, 0) / W) || 1), Z = X.map((r) => [1, ...r.map((v, j) => (v - mu[j]!) / sd[j]!)]);
  const mean = log ? y.reduce((a, v) => a + v, 0) / W : y.reduce((a, v, i) => a + v * e[i]!, 0) / W;
  let b = new Array<number>(n + 1).fill(0), disp = 1; b[0] = log ? Math.log(Math.max(mean, 1e-5)) : mean;
  for (let it = 0; it < (log ? 15 : 1); it++) {
    const eta = Z.map((z) => z.reduce((a, v, j) => a + v * b[j]!, 0)), m = eta.map((v, i) => (log ? e[i]! * Math.exp(Math.min(6, v)) : v)), wt = m.map((v, i) => (log ? v : e[i]!) / disp), g = b.map((_, j) => Z.reduce((a, z, i) => a + z[j]! * (log ? (y[i]! - m[i]!) / disp : (y[i]! - m[i]!) * wt[i]!), 0) - (j ? ridge * b[j]! : 0));
    const H = b.map((_, j) => b.map((__, k) => Z.reduce((a, z, i) => a + z[j]! * z[k]! * wt[i]!, 0) + (j === k && j ? ridge : 0))), d = solve(H, g);
    b = b.map((v, j) => v + Math.max(-1, Math.min(1, d[j]!)));
    if (log) disp = Math.max(1, m.reduce((a, v, i) => a + (y[i]! - v) ** 2 / Math.max(v, 0.05), 0) / rows.length);
  }
  const pred = Z.map((z) => z.reduce((a, v, j) => a + v * b[j]!, 0));
  // how far men differ for reasons not in the list, once the luck of counting is taken away
  const tau = log ? Math.sqrt(Math.max(0, rows.reduce((a, _, i) => { const m = e[i]! * Math.exp(pred[i]!); return a + (y[i]! - m) ** 2 - m; }, 0) / rows.reduce((a, _, i) => a + (e[i]! * Math.exp(pred[i]!)) ** 2, 0))) : Math.sqrt(rows.reduce((a, _, i) => a + e[i]! * (y[i]! - pred[i]!) ** 2, 0) / W);
  // without what his tactics added
  const k = rows[0]!.x.length, bare = Z.map((z) => z.slice(0, k + 1).reduce((a, v, j) => a + v * b[j]!, 0)).sort((p, q) => p - q), edge = { lo: Number(bare[Math.floor(0.01 * bare.length)]!.toPrecision(4)), hi: Number(bare[Math.floor(0.99 * (bare.length - 1))]!.toPrecision(4)) };
  const raw = b.slice(1, k + 1).map((v, j) => v / sd[j]!), r4 = (v: number): number => Number(v.toPrecision(4));
  return { a: r4(b[0]! - raw.reduce((a, v, j) => a + v * mu[j]!, 0)), b: raw.map(r4), t: r4(Math.min(tau, 0.6)), ...edge };
}
const G: Group[] = ['GK', 'CB', 'FB', 'DM', 'CM', 'AM', 'W', 'ST'], all = learn.split(',').flatMap(rowsOf), form = {} as Form;
for (const g of G) {
  const rs = all.filter((r) => groupIn(r.p) === g), e = rs.map((r) => r.l.mins / 90);
  form[g] = { ...Object.fromEntries(COUNTS.map((c) => [c, fit(rs, rs.map((r) => r.l[c]), e, true, 12)])), rating: fit(rs, rs.map((r) => r.l.rating), rs.map((r) => r.l.apps), false, 150) } as Form[Group];
}
// minutes an appearance, from everybody who got on at all: a line against how often he played
const time = {} as Time, everyone = learn.split(',').flatMap((name) => Object.values((deserialize(readFileSync(`${dir}/${name}.year`)) as World).players).filter((p) => p.lines.length === 1 && p.lines[0]!.apps > 0).map((p) => ({ g: groupIn(p), apps: p.lines[0]!.apps, each: p.lines[0]!.mins / p.lines[0]!.apps })));
for (const g of G) {
  const rs = everyone.filter((r) => r.g === g), n = rs.length, x = rs.reduce((a, r) => a + r.apps, 0) / n, y = rs.reduce((a, r) => a + r.each, 0) / n, b = rs.reduce((a, r) => a + (r.apps - x) * (r.each - y), 0) / rs.reduce((a, r) => a + (r.apps - x) ** 2, 0), a = y - b * x, r3 = (v: number): number => Number(v.toPrecision(3));
  time[g] = { a: r3(a), b: r3(b), sd: r3(Math.sqrt(rs.reduce((s, r) => s + (r.each - a - b * r.apps) ** 2, 0) / n)) };
}
const corr = (a: number[], b: number[]): number => { const m = (x: number[]): number => x.reduce((p, q) => p + q, 0) / x.length, p = m(a), q = m(b); return a.reduce((s, v, i) => s + (v - p) * (b[i]! - q), 0) / Math.sqrt(a.reduce((s, v) => s + (v - p) ** 2, 0) * b.reduce((s, v) => s + (v - q) ** 2, 0)); };
if (test) {
  const [A, B] = test.split(',').map(rowsOf) as [Row[], Row[] | undefined], R = makeRng('check');
  console.log('agreement within a position, for men who played 1200 minutes: played again | made up from who he is | made up, told how the played season went | two made up; then the spread, played and made up');
  for (const k of ['goals', 'assists', 'shots', 'keyPasses', 'passes', 'tackles', 'takeOnsOk', 'cleanSheets', 'saves', 'yellows', 'rating'] as Array<Count | 'rating'>) {
    const t = [0, 0, 0, 0], n = [0, 0, 0, 0]; let sa = 0, sc = 0;
    for (const g of G) {
      if ((k === 'saves') !== (g === 'GK') && k !== 'rating' && k !== 'passes' && k !== 'cleanSheets') continue;
      if (k === 'goals' && !['ST', 'W', 'AM', 'CM'].includes(g)) continue;
      const a = A.filter((r) => groupIn(r.p) === g && r.l.mins >= 1200), v = (l: SeasonLine): number => (k === 'rating' ? l.rating : (90 * l[k]) / l.mins);
      const made = (told: boolean): number[] => a.map((r) => v({ ...invent(R, form, g, r.x, told ? sizeUp(form, g, r.x, r.l) : {}, r.l.apps, r.l.mins), season: 0, club: '' })), real = a.map((r) => v(r.l)), c = made(false), d = made(true), c2 = made(false), pair = a.flatMap((r, i) => { const q = B?.find((x) => x.id === r.id && x.l.mins >= 1200); return q ? [[i, v(q.l)] as const] : []; });
      const put = (i: number, r: number, m: number): void => { if (Number.isFinite(r)) { t[i]! += r * m; n[i]! += m; } };
      // the told one is judged against the other telling, or it would be marking its own work
      if (pair.length > 7) { const o = pair.map((x) => x[1]); put(0, corr(pair.map(([i]) => real[i]!), o), pair.length); put(1, corr(pair.map(([i]) => c[i]!), o), pair.length); put(2, corr(pair.map(([i]) => d[i]!), o), pair.length); }
      put(3, corr(c, c2), a.length);
      const s = (x: number[]): number => { const m = x.reduce((p, q) => p + q, 0) / x.length; return Math.sqrt(x.reduce((p, q) => p + (q - m) ** 2, 0) / x.length); };
      sa += s(real) * a.length; sc += s(c) * a.length;
    }
    console.log(k.padEnd(12), ...t.map((x, i) => (x / n[i]!).toFixed(2).padStart(6)), ' |', (sc / sa).toFixed(2));
  }
  void expected;
}
if (write) writeFileSync(new URL('../src/world/past.data.ts', import.meta.url), `/** Learned from ${learn.split(',').length} played seasons by lab/past.ts, then lab/level.ts. Do not edit by hand. */\nimport type { Form, Level, Time } from './past.ts';\nexport const LEVEL = {} as Level;\nexport const TIME: Time = ${JSON.stringify(time)};\nexport const FORM: Form = JSON.parse('${JSON.stringify(form)}') as Form;\n`);
