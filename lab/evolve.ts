/**
 * Learning to win. Each match, both sides lean a little differently from everyone else (src/engine/ways.ts), and whatever
 * goes with making better chances than the other lot is kept. In the same matches the numbers for what bodies can do
 * (src/engine/body.ts) are nudged to see what each one moves, and steered until the matches look like real football.
 * Nobody tells the players what to choose, and nobody tells the match what to produce.
 *   node --import tsx lab/evolve.ts 20 [matches a round, 320] [state file]
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { isMainThread } from 'node:worker_threads';
import { BODY } from '../src/engine/body.ts';
import { makeRng, pick, rand } from '../src/engine/rng.ts';
import { FORMATIONS } from '../src/engine/roles.ts';
import type { MatchState } from '../src/engine/types.ts';
import { WAYS, ways, type Ways } from '../src/engine/ways.ts';
import { playOut } from './play.ts';
import { runAll } from './pool.ts';
import { labMatch, labTeam } from './setup.ts';

type Nums = Record<string, number>;
/** How big a nudge is worth trying, and how far each may go. */
const WAY: Record<string, [sd: number, lo: number, hi: number]> = {
  ...Object.fromEntries(Object.keys(WAYS).filter((k) => k.startsWith('like_')).map((k) => [k, [0.3, -4, 4]])),
  bold: [0.1, -0.6, 1], settle: [0.1, -0.6, 1], forward: [0.2, -0.5, 2], wary: [0.35, -3, 3], release: [0.3, -1, 4], press: [0.4, -4, 4], cover: [0.4, -4, 4], mark: [0.4, -4, 4], hole: [0.5, -4, 4],
  lineBase: [1, 1, 12], lineRise: [0.03, 0.2, 0.7], behind: [2, 0, 22], front: [0.15, 0, 1], depth: [2.5, 14, 42], width: [2.5, 24, 50], hurry: [0.12, 0, 1.2],
  pocket: [0.004, 0, 0.06], box: [0.5, -4, 4], run: [0.4, -4, 4], leave: [0.4, -4, 4], up: [2, -12, 16], spread: [0.05, -0.25, 0.25], linger: [0.1, 0, 1.2],
} as never;
const FLESH: Record<keyof typeof BODY, [sd: number, lo: number, hi: number, log?: 1]> = {
  pressPass: [0.15, 0.2, 2.5, 1], farPass: [0.2, 0.02, 0.35, 1], farShot: [0.2, 0.02, 0.3, 1], pressShot: [0.15, 0.3, 3, 1], cross: [0.15, 0.4, 2.5, 1], thread: [0.15, 0.7, 3, 1], pressTouch: [0.2, 0.05, 1.5, 1], dropTouch: [0.2, 0.05, 1, 1], read: [0.04, 0.6, 1.08], readReach: [0.08, 0.1, 1.2], stretch: [0.1, 0, 1], readPace: [0.15, 0.01, 0.1, 1],
  block: [0.07, 0.02, 0.8], blockNear: [0.1, 0, 1], goIn: [0.25, 0.0003, 0.02, 1], foul: [0.03, 0.02, 0.5], beaten: [0.3, 0.5, 5], standing: [0.3, -3, 1.5], nearer: [0.25, 0, 3], nick: [0.12, 0, 1.3], heavy: [0.15, 0.12, 1.4, 1], withBall: [0.03, 0.28, 0.7], openField: [0.05, 0, 0.5], inTheWay: [0.1, 0, 1], poke: [0.06, 0, 0.8], settle: [4, 5, 40], unset: [0.12, 0, 1.5],
};
/** What a manager can order has to sit where it wins most, or the best order would be as far as it goes. Nothing leans on these but winning. */
const ORDERS = new Set(['lineBase', 'lineRise', 'up', 'depth', 'width', 'wary', 'forward', 'behind', 'front', 'mark']);
/** What changes how men play, and not just how it comes out, is set by hand: steered on what a nudge does today, it runs off the wrong way once they have got used to it. */
const FIXED = new Set<string>(['goIn', 'standing', 'nearer', 'shield', 'hips', 'dropShort', 'thread', 'overTop', 'nick', 'heavy', 'withBall', 'openField', 'inTheWay', 'poke', 'pokeDeep', 'settle', 'unset']);
/** What real matches look like, and how much each counts. Checked figures and loose guides alike are in lab/realism.ts. */
export const REAL: [name: string, lo: number, hi: number, weight: number, of: (t: Nums, e: Nums, s: ReturnType<typeof playOut>) => number][] = [
  ['goals', 2.4, 3.1, 4, (t, e, s) => s.score[0] + s.score[1]], ['shots', 22, 29, 3, (t) => t.shots!], ['onTarget', 7.5, 10.5, 1, (t) => t.onTarget!], ['blocked', 5, 9, 1.5, (t) => t.blocks!], ['xg', 2.4, 3.1, 2, (t) => t.xg!],
  ['passes', 780, 1050, 2.5, (t) => t.passes!], ['completion', 77, 86, 2, (t) => (100 * t.passesOk!) / t.passes!], ['long', 8, 17, 2, (t) => (100 * (t.longBalls! + t.switches!)) / t.passes!], ['through', 6, 30, 1, (t) => t.through!], ['crosses', 22, 42, 2, (t) => t.crosses!],
  ['takeOns', 25, 45, 2, (t) => t.takeOns!], ['takeOnPct', 40, 58, 1, (t) => (100 * t.takeOnsOk!) / Math.max(1, t.takeOns!)], ['tackles', 18, 34, 2, (t) => t.tacklesOk!], ['cutOut', 30, 95, 1.5, (t) => t.interceptions!], ['aerials', 20, 45, 1, (t) => t.aerials! / 2], ['fouls', 18, 26, 1, (t) => t.fouls!],
  ['corners', 8, 12, 1, (t, e) => e.corner ?? 0], ['throws', 30, 48, 1, (t, e) => e.throw ?? 0], ['goalKicks', 12, 20, 0.5, (t, e) => e.goalKick ?? 0], ['offsides', 2.5, 5.5, 1, (t) => t.offsides!], ['headed', 11, 20, 1, (t, e, s) => (100 * s.shots.filter((q) => q.header).length) / Math.max(1, s.shots.length)], ['outside', 28, 45, 1, (t, e, s) => (100 * s.shots.filter((q) => q.d > 18).length) / Math.max(1, s.shots.length)],
  ['possession', 12, 24, 1.5, (t, e, s) => s.chains.reduce((a, b) => a + b, 0) / Math.max(1, s.chains.length)], ['km', 9.6, 11, 3, (t) => t.dist! / 21000], ['sprint', 180, 430, 3, (t) => t.sprint! / 20],
  ['play', 51, 61, 0.5, (t, e, s) => s.play], ['spells', 0, 15, 3, (t, e, s) => s.spells], ['edge', 8, 22, 3, (t, e, s) => s.edge],
];
interface Job { seed: number; body: Nums; home: Nums; away: Nums }
interface Out { won: number; better: number; stats: number[] }
export function play(j: Job): Out {
  const r = makeRng(`ev${j.seed}`), league = 0.502 + rand(r) * 0.09, lh = league + rand(r) * 0.09, la = league + rand(r) * 0.09, forms = Object.keys(FORMATIONS), mild = (): number => 0.35 + rand(r) * 0.3;
  const style = (): Nums => ({ press: mild(), line: mild(), tempo: mild(), direct: mild(), width: mild(), mentality: mild() });
  const was = { ...BODY }; Object.assign(BODY, j.body); ways[0] = { ...WAYS, ...j.home } as Ways; ways[1] = { ...WAYS, ...j.away } as Ways;
  // a chance counts for how often it goes in as it was struck, and for nothing if it was blocked
  const got = [0, 0];
  const S0 = labMatch(`ev${j.seed}`, labTeam(`eh${j.seed}`, lh, pick(r, forms), style()), labTeam(`ea${j.seed}`, la, pick(r, forms), style()));
  try {
    let live: MatchState | null = null;
    const s = playOut(S0, (S) => { live = S; }, (e, S) => { if (e.kind === 'shot') got[e.side] += S.shotFrom?.hot ?? 0; if (e.kind === 'block' && S.shotFrom) got[1 - e.side] -= S.shotFrom.hot; });
    void live; const t: Nums = {}; for (const q of s.team) for (const k in q) t[k] = (t[k] ?? 0) + q[k]!;
    return { won: got[0]! - got[1]!, better: lh - la, stats: REAL.map((q) => q[4](t, s.events, s)) };
  } finally { Object.assign(BODY, was); ways[0] = ways[1] = WAYS; }
}
/** Ridge regression: what goes with what. */
export function ridge(X: number[][], Y: number[][], l: number): { B: number[][]; se: number[] } {
  const n = X[0]!.length, m = Y[0]!.length, A = Array.from({ length: n }, () => new Float64Array(2 * n)), G = Array.from({ length: n }, () => new Float64Array(m));
  X.forEach((x, q) => { for (let i = 0; i < n; i++) { for (let j = 0; j < n; j++) A[i]![j]! += x[i]! * x[j]!; for (let k = 0; k < m; k++) G[i]![k]! += x[i]! * Y[q]![k]!; } });
  for (let i = 0; i < n; i++) { A[i]![n + i] = 1; if (i > 0) A[i]![i]! += l; }
  for (let i = 0; i < n; i++) { const d = A[i]![i]!; for (let k = 0; k < 2 * n; k++) A[i]![k]! /= d; for (let j = 0; j < n; j++) if (j !== i) { const f = A[j]![i]!; if (f) for (let k = 0; k < 2 * n; k++) A[j]![k]! -= f * A[i]![k]!; } }
  return { B: Array.from({ length: n }, (_, i) => Array.from({ length: m }, (_, k) => G.reduce((s, g, j) => s + A[i]![n + j]! * g[k]!, 0))), se: Array.from({ length: n }, (_, i) => Math.sqrt(Math.max(0, A[i]![n + i]!))) };
}
if (isMainThread && process.argv[1]?.endsWith('evolve.ts')) {
  const rounds = Number(process.argv[2] ?? 10), N = Number(process.argv[3] ?? 320), file = process.argv[4] ?? '/tmp/evolve.json', still = process.argv[5] === 'still';
  const wk = Object.keys(WAY), bk = Object.keys(FLESH) as (keyof typeof BODY)[];
  const toZ = (k: keyof typeof BODY, v: number): number => (FLESH[k][3] ? Math.log(v) : v) / FLESH[k][0], ofZ = (k: keyof typeof BODY, z: number): number => { const [sd, lo, hi, lg] = FLESH[k]; return Math.min(hi, Math.max(lo, lg ? Math.exp(z * sd) : z * sd)); };
  interface State { round: number; ways: Nums; z: Nums; drift: Nums; past: [number[], number[]][]; pastW: [number[], number[]][] }
  const S: State = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) as State : { round: 0, ways: { ...WAYS }, z: Object.fromEntries(bk.map((k) => [k, toZ(k, BODY[k])])), drift: {}, past: [], pastW: [] };
  S.pastW ??= [];
  for (const k of wk) S.ways[k] ??= (WAYS as Nums)[k]!; for (const k of bk) S.z[k] ??= toZ(k, BODY[k]);
  const save = (): void => {
    writeFileSync(file, JSON.stringify(S));
    for (const [f, o] of [['ways', S.ways], ['body', Object.fromEntries(bk.map((k) => [k, ofZ(k, S.z[k]!)]))]] as [string, Nums][]) { const u = new URL(`../src/engine/${f}.ts`, import.meta.url); let s = readFileSync(u, 'utf8'); for (const k in o) s = s.replace(new RegExp(`^(  ${k}: )[^,]*,`, 'm'), `$1${Number(o[k]!.toPrecision(4))},`); writeFileSync(u, s); }
  };
  for (let g = 0; g < rounds; g++) {
    const t0 = performance.now(), r = makeRng(`round${S.round}`), flip = (): number => (rand(r) < 0.5 ? -1 : 1);
    const lean = (): number[] => wk.map(flip), put = (e: number[]): Nums => Object.fromEntries(wk.map((k, i) => { const [sd, lo, hi] = WAY[k]!; return [k, Math.min(hi, Math.max(lo, S.ways[k]! + e[i]! * sd))]; }));
    const plan = Array.from({ length: N }, (_, i) => ({ h: lean(), a: lean(), b: bk.map(flip), seed: S.round * N + i }));
    const out = await runAll<Job, Out>(import.meta.url, 'play', plan.map((p) => ({ seed: p.seed, home: put(p.h), away: put(p.a), body: Object.fromEntries(bk.map((k, i) => [k, ofZ(k, S.z[k]! + 0.7 * p.b[i]!)])) })));
    // what wins
    const fitW = ridge(plan.map((p, q) => [1, ...wk.map((_, i) => p.h[i]! - p.a[i]!), 20 * out[q]!.better]), out.map((o) => [Math.max(-3, Math.min(3, o.won))]), 20);
    const moved: [string, number][] = [];
    const was = wk.map((k) => S.ways[k]! / WAY[k]![0]);
    S.pastW.push(...plan.map((p, q): [number[], number[]] => [wk.map((_, i) => Number((was[i]! + (p.h[i]! + p.a[i]!) / 2).toFixed(3))), out[q]!.stats.map((v) => Number(v.toFixed(3)))])); S.pastW = S.pastW.slice(-8 * N);
    wk.forEach((k, i) => { const v = fitW.B[i + 1]![0]!; S.drift[k] = 0.7 * (S.drift[k] ?? 0) + 0.3 * v; const d = Math.max(-0.8, Math.min(0.8, (ORDERS.has(k) ? 4 : 2.5) * S.drift[k]!)), [sd, lo, hi] = WAY[k]!; S.ways[k] = Math.min(hi, Math.max(lo, S.ways[k]! + d * sd)); moved.push([k, d]); });
    // what looks like football
    S.past.push(...plan.map((p, q): [number[], number[]] => [bk.map((k, i) => Number((S.z[k]! + 0.7 * p.b[i]!).toFixed(3))), out[q]!.stats.map((v) => Number(v.toFixed(3)))])); S.past = S.past.slice(-8 * N);
    const mean = REAL.map((_, k) => out.reduce((t, o) => t + o.stats[k]!, 0) / N); let miss = 0;
    const off = REAL.map(([, lo, hi, w], k) => { const o = (mean[k]! - (lo + hi) / 2) / ((hi - lo) / 2); miss += w * Math.min(4, Math.max(0, Math.abs(o) - 1)); return Math.sign(o) * Math.max(0, Math.abs(o) - 0.6); });
    /** Which way from here towards real football? Gauss and Newton, kept on a short lead. */
    const towards = (past: [number[], number[]][], now: number[], lead: number): number[] => {
      const n = now.length, B = ridge(past.map(([z]) => [1, ...z.map((v, i) => v - now[i]!)]), past.map((q) => q[1]), 60).B, H = now.map((_, i) => now.map((_, j) => (i === j ? lead : 0))), G = now.map(() => 0);
      REAL.forEach(([, lo, hi, w], k) => { const half = (hi - lo) / 2, c = w / (1 + Math.abs(off[k]!) / 2); for (let i = 0; i < n; i++) { const a = B[i + 1]![k]! / half; G[i]! -= c * a * off[k]!; for (let j = 0; j < n; j++) H[i]![j]! += (c * a * B[j + 1]![k]!) / half; } });
      for (let i = 0; i < n; i++) { const d = H[i]![i]!; for (let j = 0; j < n; j++) if (j !== i) { const f = H[j]![i]! / d; for (let k = 0; k < n; k++) H[j]![k]! -= f * H[i]![k]!; G[j]! -= f * G[i]!; } }
      return G.map((g, i) => g / H[i]![i]!);
    };
    if (S.round > 1 && !still) towards(S.past, bk.map((k) => S.z[k]!), 3).forEach((g, i) => { const k = bk[i]!; if (FIXED.has(k)) return; const [sd, lo, hi, lg] = FLESH[k]; S.z[k] = Math.min((lg ? Math.log(hi) : hi) / sd, Math.max((lg ? Math.log(lo) : lo) / sd, S.z[k]! + Math.max(-0.5, Math.min(0.5, 0.8 * g)))); });
    // plenty of ways of playing do equally well. Among those, lean towards the ones football has settled on: it never outweighs winning, only breaks ties
    if (S.round > 1) towards(S.pastW, was, 4).forEach((g, i) => { const k = wk[i]!; if (ORDERS.has(k)) return; const [sd, lo, hi] = WAY[k]!, d = Math.max(-0.5, Math.min(0.5, 0.8 * g)); S.ways[k] = Math.min(hi, Math.max(lo, S.ways[k]! + d * sd)); moved[i]![1] += d; });
    S.round++; save();
    console.log(`round ${S.round} ${((performance.now() - t0) / 1000).toFixed(0)}s miss ${miss.toFixed(1)} | ${REAL.map(([n, lo, hi], k) => `${n} ${mean[k]! < 10 ? mean[k]!.toFixed(1) : mean[k]!.toFixed(0)}${mean[k]! < lo ? '-' : mean[k]! > hi ? '+' : ''}`).join(' ')}`);
    console.log('   leaning', moved.sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 9).map(([k, d]) => `${k} ${d > 0 ? '+' : ''}${d.toFixed(2)} (${S.ways[k]!.toFixed(2)})`).join(', '));
    // and now and then everyone looks again at what each spot has been worth
    if (S.round % 8 === 0) execFileSync('node', ['--import', 'tsx', new URL('./learn.ts', import.meta.url).pathname, '110', '0.3', String(50000 + S.round * 200), 'maps'], { stdio: 'ignore' });
  }
}
