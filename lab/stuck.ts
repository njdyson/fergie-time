/**
 * Does the ball ever get stuck? Plays many matches and lists any spell of open
 * play in which it stayed within three metres for twenty seconds or more.
 *
 *   npm run lab:stuck -- 0 300      first match, how many
 */
import { isMainThread } from 'node:worker_threads';
import { createMatch, step } from '../src/engine/match.ts';
import { Act, type MatchState } from '../src/engine/types.ts';
import { runAll } from './pool.ts';
import { labMatch, labTeam } from './setup.ts';

const F = ['4-4-2', '4-3-3', '4-2-3-1', '3-5-2'];
const LONG = 200;
interface Row { i: number; longest: number; spells: string[] }

export function go(i: number): Row {
  const S: MatchState = createMatch(labMatch('sl' + i, labTeam('sla' + i, 0.45 + (i % 7) * 0.05, F[i % 4]), labTeam('slb' + i, 0.45 + (i % 5) * 0.06, F[(i >> 1) % 4])));
  const spells: string[] = [];
  let x = 0, y = 0, at = 0, longest = 0, told = false;
  while (S.phase !== 'end' && S.tick < 90000) {
    step(S); S.events.length = 0; S.thoughts.length = 0;
    const b = S.ball;
    if (S.phase !== 'play' || !(Math.hypot(b.x - x, b.y - y) <= 3)) { x = b.x; y = b.y; at = S.tick; told = false; continue; }
    longest = Math.max(longest, S.tick - at);
    if (S.tick - at < LONG || told) continue;
    told = true;
    const near = S.P.filter((p) => !p.off).map((p) => ({ p, d: Math.hypot(p.x - b.x, p.y - b.y) })).sort((m, n) => m.d - n.d).slice(0, 4);
    spells.push(`match ${i} tick ${S.tick}: ball ${b.kind || 'loose'} at ${b.x.toFixed(1)},${b.y.toFixed(1)}, ${b.own < 0 ? 'nobody has it' : `${S.P[b.own]!.pos} has it`}; near it ${near.map((n) => `${n.p.side}${n.p.pos} ${Object.entries(Act).find(([, v]) => v === n.p.act)?.[0]} ${n.d.toFixed(1)}m`).join(', ')}`);
  }
  return { i, longest: longest / 10, spells };
}

if (isMainThread) {
  const a = Number(process.argv[2] ?? 0), n = Number(process.argv[3] ?? 300);
  const R = await runAll<number, Row>(import.meta.url, 'go', Array.from({ length: n }, (_, i) => a + i));
  console.log(`${n} matches, ${R.filter((r) => r.spells.length).length} with the ball stuck for ${LONG / 10} s or more. Longest spells, s: ${R.map((r) => r.longest).sort((p, q) => q - p).slice(0, 6).join(' ')}`);
  for (const r of R) for (const s of r.spells.slice(0, 1)) console.log(s);
}
