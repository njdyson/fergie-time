/**
 * Is the scout right about the side we play next, and does it help?  (src/world/rivals.ts)
 *
 * node --import tsx lab/rivals.ts world <seed> <matchdays> <file>    play the start of a season and keep it (16 matchdays: three minutes)
 * node --import tsx lab/rivals.ts claims <file>...                   seconds. For each thing he can say: how many matches it
 *                                                                    takes to settle, and how often it is still so in matches he did not see
 * node --import tsx lab/rivals.ts orders <file> <matches> <out>      a random club with random orders against a random club playing
 *                                                                    its own way. Three or four matches a second on four cores
 * node --import tsx lab/rivals.ts read <file:out>...                 which orders pay more against which kind of side
 * node --import tsx lab/rivals.ts act <file> <fixtures> <out>        sides clearly better or worse than their opponent: their usual
 *                                                                    tactics, bolder or more careful to suit, and the opposite.
 *                                                                    Three matches a fixture. Prints the answer as it goes
 */
import { deserialize, serialize } from 'node:v8';
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { isMainThread } from 'node:worker_threads';
import { runAll } from './pool.ts';
import { fit } from './sums.ts';
import { makeRng, pick, rand } from '../src/engine/rng.ts';
import type { MatchSetup } from '../src/engine/types.ts';
import { pickBench, pickEleven, sheet, squadOf } from '../src/world/brains.ts';
import { allTurns, landGround } from '../src/world/growing.ts';
import { hold, type Held, type Turn } from '../src/world/ground.ts';
import { cell, DIALS, views, type View } from '../src/world/numbers.ts';
import type { Report } from '../src/world/report.ts';
import { rate } from '../src/world/player.ts';
import { SIGNS, value } from '../src/world/rivals.ts';
import { runMatch } from '../src/world/run.ts';
import type { World } from '../src/world/types.ts';
import { closeMatchday, openMatchday } from '../src/world/week.ts';
import { createWorld, friendlies, landFriendlies, takeCharge } from '../src/world/world.ts';

export const play = (m: MatchSetup): Report => runMatch(m);
export const train = (ts: Turn[]): Held[] => ts.map((t) => hold(t));
const read = (f: string): World => deserialize(readFileSync(f)) as World;
const mean = (xs: number[]): number => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length), sd = (xs: number[]): number => { const m = mean(xs); return Math.sqrt(mean(xs.map((x) => (x - m) ** 2))) || 1e-9; };

async function world(seed: string, days: number, out: string): Promise<void> {
  const w = createWorld(seed, 'Lab');
  landFriendlies(w, await runAll<MatchSetup, Report>(import.meta.url, 'play', friendlies(w)));
  takeCharge(w, [...w.clubs].sort((a, b) => a.rep - b.rep)[0]!.id); w.settings.autoSubs = true;
  while (w.md < days) {
    w.state = 'playing'; w.board.confidence = 60;
    const d = openMatchday(w), reps = await runAll<MatchSetup, Report>(import.meta.url, 'play', d.setups.map((x) => x.setup));
    closeMatchday(w, d.setups.map((x, i) => ({ id: x.id, report: reps[i]! })));
    for (const who of ['them', 'us'] as const) {
      const lots = new Map<string, Turn[]>(); for (const t of allTurns(w, who)) lots.set(t.club, [...(lots.get(t.club) ?? []), t]);
      landGround(w, (await runAll<Turn[], Held[]>(import.meta.url, 'train', [...lots.values()])).flat(), [...lots.values()].flat(), who);
    }
  }
  writeFileSync(out, serialize(w));
}

// ── Is he right? ────────────────────────────────────────────────────────────

/** Half of each side's matches against the other half. */
function claims(files: string[]): void {
  const sides = files.flatMap((f) => { const w = read(f); return ([0, 1] as const).map((d) => w.clubs.filter((c) => c.div === d).map((c) => views(w.numbers!.now, c.id))); });
  console.log('thing said            agree  settles in   in the rules   said, still so');
  for (const s of SIGNS) {
    const a: number[] = [], b: number[] = []; let n = 0, said = 0, held = 0;
    for (const div of sides) {
      const half = [0, 1].map((k) => div.map((vs) => value(s.of, vs.filter((_, i) => i % 2 === k))?.v ?? NaN)), ok = div.map((_, i) => half.every((h) => !Number.isNaN(h[i]!))), z = half.map((h) => { const xs = h.filter((_, i) => ok[i]), m = mean(xs), q = sd(xs); return xs.map((x) => (x - m) / q); });
      n = div[0]!.length / 2; a.push(...z[0]!); b.push(...z[1]!);
      z[0]!.forEach((v, i) => { const u = v * (n / (n + s.settles)); if ((u > 0.7 && s.hi) || (u < -0.7 && s.lo)) { said++; if (Math.sign(z[1]![i]!) === Math.sign(v)) held++; } });
    }
    const r = mean(a.map((v, i) => v * b[i]!));
    console.log(`${s.key.padEnd(20)} ${r.toFixed(2).padStart(6)} ${(r > 0.02 ? (n * (1 - r)) / r : Infinity).toFixed(1).padStart(11)} ${s.settles.toFixed(1).padStart(14)} ${`${held} of ${said}`.padStart(16)}`);
  }
}

// ── What to do about it ─────────────────────────────────────────────────────

const ORDERS = [...DIALS, 'left, not right', 'middle', 'either wing'];
interface Row { own: string; opp: string; home: boolean; d: number[]; focus: string; xg: [number, number] }
const kept = new Map<string, World>();
const rested = (f: string): World => { let w = kept.get(f); if (!w) { w = read(f); for (const p of Object.values(w.players)) { p.energy = 0.95; p.injury = 0; p.ban = 0; } w.me = ''; kept.set(f, w); } return w; };
export const order = ({ f, seed }: { f: string; seed: string }): Row => {
  const w = rested(f), r = makeRng(seed), c = pick(r, w.clubs); let o = pick(r, w.clubs); while (o === c) o = pick(r, w.clubs);
  for (const x of [c, o]) { x.xi = pickEleven(squadOf(w, x), x.tactic.slots); x.bench = pickBench(squadOf(w, x), x.xi); }
  const t = { ...structuredClone(c.tactic), offsideTrap: false, wasteTime: false }, d = DIALS.map(() => Math.round(1000 * (0.1 + 0.8 * rand(r))) / 1000);
  DIALS.forEach((k, i) => { t[k] = d[i]!; }); t.focus = pick(r, ['mixed', 'left', 'centre', 'right'] as const);
  const us = sheet(w, c, t, false), them = sheet(w, o, structuredClone(o.tactic), true), home = rand(r) < 0.5;
  const m = runMatch({ seed, home: home ? us : them, away: home ? them : us, referee: w.refs[0]!, crowd: 0.7 }), k = home ? 0 : 1;
  return { own: c.id, opp: o.id, home, d, focus: t.focus, xg: [m.xg[k], m.xg[1 - k]!] };
};
async function orders(f: string, n: number, out: string): Promise<void> {
  const from = Date.now().toString(36);
  for (let i = 0; i < n; i += 200) appendFileSync(out, `${(await runAll<object, Row>(import.meta.url, 'order', Array.from({ length: Math.min(200, n - i) }, (_, j) => ({ f, seed: `${from}${i + j}` })))).map((x) => JSON.stringify(x)).join('\n')}\n`);
}
function reading(pairs: string[]): void {
  const got = new Map<string, Array<[number, number]>>(), each = new Map<string, Array<[number, number]>>(), put = (k: string, b: number, se: number): void => { got.set(k, [...(got.get(k) ?? []), [b, se]]); };
  for (const pair of pairs) {
    const [file, out] = pair.split(':') as [string, string], w = read(file), rows = readFileSync(out, 'utf8').trim().split('\n').map((l) => JSON.parse(l) as Row), ids = w.clubs.map((c) => c.id);
    const level = new Map(w.clubs.map((c) => [c.id, mean(squadOf(w, c).map((p) => rate(p)).sort((a, b) => b - a).slice(0, 14))]));
    const say = (r: Row): number[] => [...r.d.map((v) => v - 0.5), Number(r.focus === 'left') - Number(r.focus === 'right'), Number(r.focus === 'centre') - 0.25, Number(r.focus === 'left' || r.focus === 'right') - 0.5];
    const X = rows.map((r) => [Number(r.home), level.get(r.own)!, level.get(r.opp)!, ...say(r), ...r.d.map((v) => (v - 0.5) ** 2), ...ids.slice(1).map((id) => Number(r.opp === id))]), y = rows.map((r) => r.xg[0] - r.xg[1]), q = fit(X, y), m = X[0]!.map((_, j) => mean(X.map((x) => x[j]!))), my = mean(y);
    const left = y.map((v, i) => v - my - X[i]!.reduce((a, x, j) => a + (x - m[j]!) * q.b[j]!, 0));
    ORDERS.forEach((o, j) => put(`${o} | anybody`, q.b[3 + j]!, q.se[3 + j]!));
    // whatever it is about them: the same order weighed against each opponent on its own
    ORDERS.forEach((o, j) => { for (const id of ids) { const at = rows.map((r, i) => ({ x: say(r)[j]!, y: left[i]!, o: r.opp })).filter((r) => r.o === id), t = at.length > 30 ? fit(at.map((r) => [r.x]), at.map((r) => r.y)) : null; if (t) each.set(o, [...(each.get(o) ?? []), [t.b[0]!, t.se[0]!]]); } });
    for (const s of SIGNS) {
      const by = new Map(w.clubs.map((c) => [c.id, value(s.of, views(w.numbers!.now, c.id) as View[])?.v ?? NaN])), xs = [...by.values()].filter((v) => !Number.isNaN(v)), mid = mean(xs), q2 = sd(xs), z = (r: Row): number => { const v = by.get(r.opp)!; return Number.isNaN(v) ? 0 : (v - mid) / q2; };
      const t = fit(rows.map((r) => say(r).map((v) => v * z(r))), left);
      ORDERS.forEach((o, j) => put(`${o} | ${s.key}`, t.b[j]!, t.se[j]!));
    }
  }
  const all = [...got].map(([k, xs]) => { const wt = xs.map(([, se]) => 1 / se ** 2), t = wt.reduce((a, b) => a + b, 0), b = xs.reduce((a, [v], i) => a + v * wt[i]!, 0) / t; return { k, b, se: 1 / Math.sqrt(t), each: xs.map(([v, se]) => (v / se).toFixed(1)).join(' ') }; });
  console.log('expected goals for moving an order from 10 to 90, against anybody, and the extra against a side one spread above ordinary');
  const line = (x: (typeof all)[number]): string => `${x.k.padEnd(28)} ${(0.8 * x.b).toFixed(2).padStart(6)} give or take ${(0.8 * x.se).toFixed(2)}   ${(x.b / x.se).toFixed(1).padStart(5)}   each world ${x.each}`;
  for (const x of all.filter((a) => a.k.endsWith('anybody'))) console.log(line(x));
  console.log('\nhow much the same change is worth from one opponent to the next, luck taken out (a spread, in expected goals)');
  for (const [o, xs] of each) { const wt = xs.map(([, se]) => 1 / se ** 2), t = wt.reduce((a, b) => a + b, 0), m = xs.reduce((a, [b], i) => a + b * wt[i]!, 0) / t, Q = xs.reduce((a, [b], i) => a + wt[i]! * (b - m) ** 2, 0), k = xs.length - 1, c = t - wt.reduce((a, b) => a + b * b, 0) / t; console.log(`${o.padEnd(20)} ${(0.8 * Math.sqrt(Math.max(0, (Q - k) / c))).toFixed(2)}   at most about ${(0.8 * Math.sqrt(Math.max(0, (Q - k + 2 * Math.sqrt(2 * k)) / c))).toFixed(2)}`); }
  const rest = all.filter((a) => !a.k.endsWith('anybody')).sort((a, b) => Math.abs(b.b / b.se) - Math.abs(a.b / a.se));
  console.log(`\n${rest.length} questions. By luck alone about ${Math.round(rest.length * 0.0027)} would pass 3 standard errors and ${Math.round(rest.length * 0.046)} would pass 2. Spread of the answers, where 1 is nothing but luck: ${Math.sqrt(mean(rest.map((x) => (x.b / x.se) ** 2))).toFixed(2)}`);
  for (const x of rest.slice(0, 20)) console.log(line(x));
}

// ── Is it worth doing? ──────────────────────────────────────────────────────

interface Tried { g: number; res: Array<[xg: number, points: number]> }
const held = (v: number, m: number): number => Math.max(-m, Math.min(m, v));
export const suited = ({ f, seed }: { f: string; seed: string }): Tried => {
  const w = rested(f), r = makeRng(seed), made = (id: string): number => mean(views(w.numbers!.now, id).slice(-8).map((v) => cell(v.own, 'xg') - cell(v.opp, 'xg')));
  let c = w.clubs[0]!, o = c, g = 0;
  for (let n = 0; n < 50 && Math.abs(g) < 0.7; n++) { c = pick(r, w.clubs); const ds = w.clubs.filter((x) => x.div === c.div); o = pick(r, ds.filter((x) => x !== c)); g = (made(c.id) - made(o.id)) / sd(ds.map((x) => made(x.id))); }
  for (const x of [c, o]) { x.xi = pickEleven(squadOf(w, x), x.tactic.slots); x.bench = pickBench(squadOf(w, x), x.xi); }
  const home = rand(r) < 0.5, k = home ? 0 : 1, by = { mentality: held(0.15 * g, 0.25), line: held(0.08 * g, 0.13) };
  return { g, res: [0, 1, -1].map((way) => {
    const t = structuredClone(c.tactic); for (const d of ['mentality', 'line'] as const) t[d] = Math.max(0.05, Math.min(0.95, t[d] + way * by[d]));
    const us = sheet(w, c, t, true), them = sheet(w, o, structuredClone(o.tactic), true), m = runMatch({ seed, home: home ? us : them, away: home ? them : us, referee: w.refs[0]!, crowd: 0.7 }), d = m.score[k] - m.score[1 - k]!;
    return [m.xg[k] - m.xg[1 - k]!, d > 0 ? 3 : d ? 0 : 1];
  }) };
};
async function act(f: string, n: number, out: string): Promise<void> {
  const from = Date.now().toString(36);
  for (let i = 0; i < n; i += 100) {
    appendFileSync(out, `${(await runAll<object, Tried>(import.meta.url, 'suited', Array.from({ length: Math.min(100, n - i) }, (_, j) => ({ f, seed: `${from}${i + j}` })))).map((x) => JSON.stringify(x)).join('\n')}\n`);
    const all = readFileSync(out, 'utf8').trim().split('\n').map((l) => JSON.parse(l) as Tried);
    for (const [name, xs] of [['the better side', all.filter((x) => x.g > 0)], ['the weaker side', all.filter((x) => x.g < 0)]] as const) for (const [way, a, b] of [['to suit, over usual', 1, 0], ['the opposite, over usual', 2, 0]] as const) console.log(`${name}, ${xs.length}: ${way}`.padEnd(52), ...[0, 1].map((u) => { const ds = xs.map((x) => x.res[a]![u]! - x.res[b]![u]!); return `${u ? 'points' : 'expected goals'} ${mean(ds).toFixed(2)} give or take ${(sd(ds) / Math.sqrt(ds.length)).toFixed(2)}  `; }));
  }
}

if (isMainThread) {
  const [what, ...a] = process.argv.slice(2);
  if (what === 'world') await world(a[0]!, Number(a[1]), a[2]!); else if (what === 'claims') claims(a); else if (what === 'orders') await orders(a[0]!, Number(a[1]), a[2]!); else if (what === 'read') reading(a); else if (what === 'act') await act(a[0]!, Number(a[1]), a[2]!); else console.log('world, claims, orders, read or act: see the top of the file');
}
