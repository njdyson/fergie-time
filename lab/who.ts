/** Who is doing what, and how fast: share of the time in each job, and metres sprinted in it. `tsx lab/who.ts [matches]` */
import { createMatch, step } from '../src/engine/match.ts';
import { labMatch, labTeam } from './setup.ts';
import { Act } from '../src/engine/types.ts';
import { dist, fx } from '../src/engine/pitch.ts';
const N = Number(process.argv[2] ?? 6), t: Record<string, number> = {}, s: Record<string, number> = {}, starts: Record<string, number> = {}, name = Object.fromEntries(Object.entries(Act).map(([k, v]) => [v, k]));
let box = 0, loose = 0, gap = 0, all = 0;
for (let i = 0; i < N; i++) {
  const S = createMatch(labMatch(`w${i}`, labTeam(`wA${i}`, 0.62, '4-3-3'), labTeam(`wB${i}`, 0.62))), was = S.P.map((p) => p.act);
  while (S.phase !== 'end') {
    step(S); S.events.length = 0; S.thoughts.length = 0;
    if (S.phase !== 'play') continue;
    for (const p of S.P) {
      if (p.off || p.pos === 'GK') continue;
      const k = (p.side === S.poss ? 'with ' : 'w/out ') + name[p.act]!, v = Math.hypot(p.vx, p.vy); all++;
      t[k] = (t[k] ?? 0) + 1;
      if (v > 7) s[k] = (s[k] ?? 0) + v * 0.1;
      if (p.act !== was[p.idx]) { starts[k] = (starts[k] ?? 0) + 1; was[p.idx] = p.act; }
      if (p.side === S.poss && S.tick % 10 === 0 && fx(S, p.side, p.x) > 90 && fx(S, p.side, S.ball.x) > 75) { box++; const d = Math.min(...S.P.filter((q) => q.side !== p.side && !q.off && q.pos !== 'GK').map((q) => dist(p, q))); gap += d; if (d > 3) loose++; }
    }
  }
}
for (const k of Object.keys(t).sort((a, b) => t[b]! - t[a]!)) console.log(k.padEnd(14), `${((100 * t[k]!) / all).toFixed(1)}% of time`.padEnd(16), `${((starts[k] ?? 0) / N).toFixed(0)} starts a match`.padEnd(24), `${((s[k] ?? 0) / N / 20).toFixed(0)}m sprinted each`);
console.log(`Attackers near goal: nearest defender ${(gap / box).toFixed(1)}m away, unmarked ${((100 * loose) / box).toFixed(0)}% of the time`);
