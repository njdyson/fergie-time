/** npm run lab:small -- [games]: does it still look like football on a small pitch? */
import { createMatch, step } from '../src/engine/match.ts';
import { onPitch } from '../src/engine/pitch.ts';
import { makeTactic } from '../src/engine/roles.ts';
import { lad, SMALL } from '../src/world/ground.ts';
import type { MatchSetup } from '../src/engine/types.ts';

const N = Number(process.argv[2] ?? 8), MIN = 20, KEYS = ['touches', 'passes', 'shots', 'goals', 'tackles', 'interceptions'] as const;
const IN: Record<number, number[]> = { 11: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 7: [0, 2, 3, 5, 6, 8, 9], 5: [0, 2, 5, 8, 10] };
for (const [men, w, h, goal] of [[11, 105, 68, 7.32], [SMALL.side, SMALL.w, SMALL.h, SMALL.goal], [5, 40, 28, 4.9]] as const) onPitch(w, h, goal, () => {
  const t = makeTactic('4-4-2'), sum: Record<string, number> = {}, lens: number[] = [];
  let live = 0, all = 0, ok = 0, dist = 0;
  for (let k = 0; k < N; k++) {
    const side = (s: number) => ({ id: `s${s}`, name: '', tactic: t, xi: t.slots.map((q, i) => lad(s * 11 + i, q.pos)), bench: [], autoManage: false, managerBoldness: 0.5 });
    const S = createMatch({ seed: `small${k}`, home: side(0), away: side(1), referee: { name: '', strict: 0.2, cards: 0, generous: 0.5 }, crowd: 0 } satisfies MatchSetup);
    S.P.forEach((p, i) => { if (!IN[men]!.includes(i % 11)) { p.off = true; p.x = p.y = -20; } });
    let was = -1;
    while (S.tick < MIN * 600) {
      step(S); all++; if (S.phase === 'play') live++;
      const b = S.ball, p = S.P[b.own];
      if (p && b.own !== was) { if (was >= 0 && b.kicker === was && S.P[was]!.side === p.side) lens.push(Math.hypot(p.x - b.fromX, p.y - b.fromY)); was = b.own; }
      S.events.length = 0; S.thoughts.length = 0;
    }
    for (const p of S.P) if (!p.off) { for (const x of KEYS) sum[x] = (sum[x] ?? 0) + p.st[x]; ok += p.st.passesOk; dist += p.st.dist; }
  }
  const each = 10 / (N * MIN * men * 2);
  console.log(`${men} a side on ${w} x ${h}: in play ${Math.round((100 * live) / all)}%, passes ${(lens.reduce((a, b) => a + b, 0) / lens.length).toFixed(1)} m on average, ${Math.round((100 * ok) / sum.passes!)}% find a man`);
  console.log(`  each man in ten minutes: ${KEYS.map((x) => `${x} ${(each * sum[x]!).toFixed(1)}`).join(', ')}, ${(each * dist / 1000).toFixed(2)} km`);
});
