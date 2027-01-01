/** A match decided by dice, for tests that need whole seasons in seconds and do not care how the football looked. */
import { rate, blankTrace } from '../src/world/player.ts';
import { blankStats } from '../src/engine/manager.ts';
import { makeRng, gauss, rand } from '../src/engine/rng.ts';
import type { MatchSetup, Side } from '../src/engine/types.ts';
import type { Line, Report } from '../src/world/report.ts';

export function dice(seed: string): (m: MatchSetup) => Report {
  const R = makeRng(seed);
  const pois = (m: number): number => { let k = 0, p = Math.exp(-m), s = p; const u = rand(R); while (u > s && k < 9) { k++; p *= m / k; s += p; } return k; };
  return (m: MatchSetup): Report => {
    const q = (s: Side): number => { const t = s ? m.away : m.home; return t.xi.reduce((a, p) => a + rate(p), 0) / 11; };
    const d = (q(0) - q(1)) * 13 + 0.17, score: [number, number] = [pois(Math.exp(0.32 + d / 2)), pois(Math.exp(0.32 - d / 2))];
    const lines: Line[] = [];
    for (const side of [0, 1] as const) (side ? m.away : m.home).xi.forEach((p, i) => {
      const tr = blankTrace(); tr.n = 40; tr.short = 30; tr.nPos = 100; tr.x = 5000; tr.y = 3400;
      lines.push({ id: p.id, name: p.name, num: p.num, pos: (side ? m.away : m.home).tactic.slots[i]!.pos, side, mins: 88, started: true, off: false, sub: false, rating: 6.7 + gauss(R) * 0.6, energy: 0.62, conf: 0, hurt: rand(R) < 0.02 ? 0.3 + 0.7 * rand(R) : 0, yellow: rand(R) < 0.14 ? 1 : 0, red: false, st: { ...blankStats(), goals: 0 }, hab: p.habits, bonds: {}, foes: {}, trace: tr, heat: [] });
    });
    const pens: [number, number] | null = m.extraTime && score[0] === score[1] ? (rand(R) < 0.5 ? [4, 3] : [3, 5]) : null;
    return { score, pens, kicks: [], xg: score, poss: [50, 50], goals: [], shots: [], moments: [], lines, links: [], flow: [], motm: lines[0]!.id, added: [0, 0], ticks: 57000 };
  };
}
