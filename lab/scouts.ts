/**
 * Do the scouts know what they are talking about?
 *
 *   npm run lab:scouts                      how many matches each quality takes to settle
 *   npm run lab:scouts -- "a brief"         does the man he picks really do it?
 *
 * For a brief: play some of a season, let the scout work, then play every man on
 * a wider list many more times in our side, with opponents and luck he never saw.
 */
import { isMainThread } from 'node:worker_threads';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { runAll } from './pool.ts';
import type { MatchSetup } from '../src/engine/types.ts';
import type { Report } from '../src/world/report.ts';
import { runMatch } from '../src/world/run.ts';
import { createWorld, friendlies, landFriendlies, takeCharge } from '../src/world/world.ts';
import { landGround } from '../src/world/growing.ts';
import { closeMatchday, openMatchday } from '../src/world/week.ts';
import { readBrief } from '../src/world/brief.ts';
import { field, giveBrief, landTests, landTrials, testsFor, rankFinds, trialsFor, wanted, TRIED, type Trial } from '../src/world/scouting.ts';
import { addRows, LOOKS, mark, matchesIn, measure, rowOf, shiftsOf, traitsFor, usual, type Row } from '../src/world/seen.ts';
import { groupOf, type Group } from '../src/world/style.ts';
import { rate } from '../src/world/player.ts';
import { cameOff, runDrill } from '../src/world/drills.ts';
import type { World } from '../src/world/types.ts';

export const job = (m: MatchSetup): Report => runMatch(m);
const play = (ms: MatchSetup[]): Promise<Report[]> => runAll<MatchSetup, Report>(import.meta.url, 'job', ms);
const corr = (a: number[], b: number[]): number => { const n = a.length, ma = a.reduce((x, y) => x + y, 0) / n, mb = b.reduce((x, y) => x + y, 0) / n; let ab = 0, aa = 0, bb = 0; for (let i = 0; i < n; i++) { ab += (a[i]! - ma) * (b[i]! - mb); aa += (a[i]! - ma) ** 2; bb += (b[i]! - mb) ** 2; } return ab / Math.sqrt(aa * bb || 1); };

if (isMainThread) {
  const text = process.argv[2], DAYS = Number(process.argv[3] ?? (text ? 8 : 14)), keep = process.argv[4];
  let w: World;
  const odd = new Map<string, Row>(), even = new Map<string, Row>();
  if (keep && existsSync(keep)) w = JSON.parse(readFileSync(keep, 'utf8')) as World;
  else {
    w = createWorld('scouts', 'Lab');
    landFriendlies(w, await play(friendlies(w)));
    takeCharge(w, w.clubs[8]!.id); w.settings.autoSubs = true;
    for (let i = 0; i < DAYS; i++) {
      const d = openMatchday(w), reps = await play(d.setups.map((x) => x.setup));
      for (const r of reps) for (const l of r.lines) { const p = w.players[l.id], row = rowOf(l); if (p && row && groupOf(l.pos) === groupOf(p.pos[0]!)) (i % 2 ? odd : even).set(l.id, addRows((i % 2 ? odd : even).get(l.id), row)); }
      closeMatchday(w, d.setups.map((x, k) => ({ id: x.id, report: reps[k]! }))); landGround(w, []); w.state = 'playing'; w.board.confidence = 60;
    }
    if (keep) writeFileSync(keep, JSON.stringify(w));
  }
  if (!text) {
    console.log(`Odd against even matches, ${DAYS} matchdays. Agreement, then matches before half of it is the man.`);
    for (const g of ['GK', 'CB', 'FB', 'DM', 'CM', 'AM', 'W', 'ST'] as Group[]) for (const k of traitsFor(g)) LOOKS[k].parts.forEach((part, i) => {
      const a: number[] = [], b: number[] = []; let n = 0;
      for (const [id, x] of odd) { const y = even.get(id); if (!y || groupOf(w.players[id]?.pos[0] ?? 'GK') !== g || matchesIn(x) + matchesIn(y) < DAYS * 0.4) continue; const p = measure(k, i, x), q = measure(k, i, y); if (p === null || q === null) continue; a.push(p); b.push(q); n += (matchesIn(x) + matchesIn(y)) / 2; }
      const r = corr(a, b);
      console.log(g.padEnd(3), LOOKS[k].name.padEnd(22), i, `${a.length} men`.padStart(8), r.toFixed(2).padStart(6), (r > 0.02 ? ((n / a.length) * (1 - r) / r).toFixed(1) : 'never').padStart(6), `used ${part.by?.[g] ?? part.settles}`);
    });
  } else {
    const wish = readBrief(text), b = giveBrief(w, wish);
    if (!b) throw new Error('He did not follow that');
    const g = b.group!, nm = (id: string): string => `${w.players[id]!.last} (${w.players[id]!.pos[0]}, ${(100 * rate(w.players[id]!)).toFixed(0)})`;
    const pool = field(w, b).filter((p) => matchesIn(p.seen) >= 1);
    console.log(wanted(b), b.want.join(', '), JSON.stringify(b.limits), `${pool.length} men could be asked`);
    const ts = testsFor(w, b);
    if (ts.length) landTests(w, b.id, ts.map((t) => ({ k: t.k, id: t.id, v: cameOff(runDrill(t)) })));
    const paper = b.finds.map((f) => f.player);
    const t: Trial[] = trialsFor(w, b), t0 = performance.now(), reps = await play(t.map((x) => x.setup));
    console.log(`${t.length} practice matches in ${((performance.now() - t0) / 1000).toFixed(0)}s`);
    landTrials(w, b.id, t.map((x, i) => ({ men: x.men, report: reps[i]! })));
    console.log(w.inbox[0]!.title, '|', w.inbox[0]!.body);
    // the wider list: his men, and an even spread of the others
    const rest = pool.filter((p) => !paper.includes(p.id)), wide = [...paper, ...rest.filter((_, i) => i % Math.ceil(rest.length / 14) === 0).map((p) => p.id)];
    const truth = new Map<string, Row>(), all: Trial[] = [];
    const probe = { ...b, id: b.id + 1000, trials: {}, spots: {} };
    for (let from = 0; from < wide.length; from += TRIED) for (const goes of [4, 5, 6]) all.push(...trialsFor(w, { ...probe, goes, finds: wide.slice(from, from + TRIED).map((player) => ({ player, fit: 0, marks: [] })) }).filter((x) => from === 0 || x.men.some((m) => wide.includes(m))));
    const rs = await play(all.map((x) => x.setup));
    all.forEach((x, i) => { for (const m of x.men) { const l = rs[i]!.lines.find((q) => q.id === m), r = l && rowOf(l); if (r) truth.set(m, addRows(truth.get(m), r)); } });
    const u = usual(Object.values(w.players), g), ids = [...truth.keys()], shifts = shiftsOf(g, u, ids.map((id) => ({ seen: w.players[id]!.seen, trial: truth.get(id)!, spot: probe.spots[id]! })));
    const real = new Map(ids.map((id) => { const z = b.want.map((k) => mark(k, g, u, undefined, truth.get(id)!, shifts[probe.spots[id]!]).z); return [id, { z, v: 0.7 * z.reduce((p, q) => p + q, 0) / z.length + 0.3 * Math.min(...z) }]; }));
    const mean = (xs: string[]): string => (xs.reduce((s, id) => s + (real.get(id)?.v ?? 0), 0) / Math.max(1, xs.length)).toFixed(2);
    rankFinds(w, b, 999);
    const guessed = b.finds.filter((f) => real.has(f.player));
    console.log(`truth over ${(matchesIn(truth.get(wide[0]!)!)).toFixed(0)} fresh matches each, in spreads (higher is better)`);
    console.log('his men from watching alone ', mean(paper), '| first name', mean(paper.slice(0, 1)));
    const kept = guessed.filter((f) => b.trials[f.player]).map((f) => f.player);
    console.log('after picturing them: top 3 ', mean(kept.slice(0, 3)), '| first name', mean(kept.slice(0, 1)));
    console.log('others who could be asked   ', mean(wide.filter((id) => !paper.includes(id))));
    console.log('best rated six of the list  ', mean([...wide].sort((x, y) => rate(w.players[y]!) - rate(w.players[x]!)).slice(0, 6)));
    console.log('the best three there were   ', mean([...wide].sort((x, y) => (real.get(y)?.v ?? -9) - (real.get(x)?.v ?? -9)).slice(0, 3)), `of ${wide.length}`);
    console.log('our own', b.ours.map((id) => `${nm(id)} ${real.get(id)?.v.toFixed(2)}`).join(', '));
    console.log(`scout against truth, all ${guessed.length}: ${corr(guessed.map((f) => f.fit), guessed.map((f) => real.get(f.player)!.v)).toFixed(2)}`);
    for (const f of guessed) console.log(' ', nm(f.player).padEnd(28), b.trials[f.player] ? 'tried ' : 'seen  ', f.fit.toFixed(2).padStart(6), 'truth', real.get(f.player)!.v.toFixed(2).padStart(6), ' ', f.marks.map((m, i) => `${m.k} ${m.z.toFixed(1)}/${real.get(f.player)!.z[i]!.toFixed(1)}`).join('  '));
  }
}
