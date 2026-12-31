/** Twenty seasons in a minute, with dice for matches: does the world stay healthy? node lab/decades.ts [seasons] */
import { createWorld, landFriendlies, nextSeason, takeCharge } from '../src/world/world.ts';
import { closeMatchday, openMatchday } from '../src/world/week.ts';
import { landGround } from '../src/world/growing.ts';
import { clubOf, levelOf, selectSide, squadOf } from '../src/world/brains.ts';
import { agree, wageBill } from '../src/world/market.ts';
import { rate, blankTrace } from '../src/world/player.ts';
import { blankStats } from '../src/engine/manager.ts';
import { makeRng, gauss, rand } from '../src/engine/rng.ts';
import type { MatchSetup, Side } from '../src/engine/types.ts';
import type { Line, Report } from '../src/world/report.ts';

const N = Number(process.argv[2] ?? 12), R = makeRng(process.argv[3] ?? 'decades');
const pois = (m: number): number => { let k = 0, p = Math.exp(-m), s = p; const u = rand(R); while (u > s && k < 9) { k++; p *= m / k; s += p; } return k; };
function fake(m: MatchSetup): Report {
  const q = (s: Side): number => { const t = s ? m.away : m.home; return t.xi.reduce((a, p) => a + rate(p), 0) / 11; };
  const d = (q(0) - q(1)) * 13 + 0.17, score: [number, number] = [pois(Math.exp(0.32 + d / 2)), pois(Math.exp(0.32 - d / 2))];
  const lines: Line[] = [];
  for (const side of [0, 1] as const) (side ? m.away : m.home).xi.forEach((p, i) => {
    const tr = blankTrace(); tr.n = 40; tr.short = 30; tr.nPos = 100; tr.x = 5000; tr.y = 3400;
    lines.push({ id: p.id, name: p.name, num: p.num, pos: (side ? m.away : m.home).tactic.slots[i]!.pos, side, mins: 88, started: true, off: false, sub: false, rating: 6.7 + gauss(R) * 0.6, energy: 0.62, conf: 0, hurt: rand(R) < 0.02 ? 0.3 + 0.7 * rand(R) : 0, yellow: rand(R) < 0.14 ? 1 : 0, red: false, st: { ...blankStats(), goals: 0 }, hab: p.habits, bonds: {}, foes: {}, trace: tr, heat: [] });
  });
  const pens: [number, number] | null = m.extraTime && score[0] === score[1] ? (rand(R) < 0.5 ? [4, 3] : [3, 5]) : null;
  return { score, pens, kicks: [], xg: score, poss: [50, 50], goals: [], shots: [], moments: [], lines, links: [], flow: [], motm: lines[0]!.id, added: [0, 0], ticks: 57000 };
}
const w = createWorld(process.argv[3] ?? 'decades', 'Lab');
landFriendlies(w, []);
takeCharge(w, w.clubs[6]!.id);
const med = (xs: number[]): number => xs.sort((a, b) => a - b)[Math.floor(xs.length / 2)]!;
for (let s = 0; s < N; s++) {
  let trades = 0; const before = new Map(w.clubs.map((c) => [c.id, new Set(c.squad)]));
  while ((w.state as string) !== 'seasonEnd') {
    const me = clubOf(w, w.me); selectSide(w, me);
    if (w.md === 20) for (const p of squadOf(w, me)) if (p.contract <= 1) agree(w, p.id);
    const d = openMatchday(w);
    closeMatchday(w, d.setups.map((x) => ({ id: x.id, report: fake(x.setup) }))); landGround(w, []);
    if ((w.state as string) === 'sacked') { w.state = w.md >= w.calendar.length ? 'seasonEnd' : 'playing'; w.board.confidence = 50; }
  }
  for (const c of w.clubs) for (const id of c.squad) if (!before.get(c.id)!.has(id)) trades++;
  const L = (d: number): number[] => w.clubs.filter((c) => c.div === d).map((c) => levelOf(w, c)).sort((a, b) => b - a);
  const all = w.clubs.flatMap((c) => squadOf(w, c)), a = L(0), b = L(1);
  const avg = (xs: number[]): string => (100 * xs.reduce((x, y) => x + y, 0) / xs.length).toFixed(1);
  console.log(`S${String(w.season).padStart(2)} top ${avg(a)} (${(a[0]! * 100).toFixed(0)}-${(a[15]! * 100).toFixed(0)}) second ${avg(b)} | best ${(Math.max(...all.map((p) => rate(p))) * 100).toFixed(0)} age ${(all.reduce((x, p) => x + p.age, 0) / all.length).toFixed(1)} squad ${med(w.clubs.map((c) => c.squad.length))} (${Math.min(...w.clubs.map((c) => c.squad.length))}-${Math.max(...w.clubs.map((c) => c.squad.length))}) | cash ${(med(w.clubs.filter((c) => c.div === 0).map((c) => c.cash)) / 1000).toFixed(1)}m / ${(med(w.clubs.filter((c) => c.div === 1).map((c) => c.cash)) / 1000).toFixed(1)}m, poorest ${(Math.min(...w.clubs.map((c) => c.cash)) / 1000).toFixed(1)}m | wages ${med(w.clubs.filter((c) => c.div === 0).map((c) => wageBill(w, c)))} value ${(med(all.map((p) => p.value)) / 1000).toFixed(1)}m | moves ${trades} | free ${Object.keys(w.players).length - all.length} | json ${(JSON.stringify(w).length / 1e6).toFixed(1)}MB | wonderkids ${all.filter((p) => p.age < 22 && p.ceiling > 0.82).length}`);
  nextSeason(w);
}
