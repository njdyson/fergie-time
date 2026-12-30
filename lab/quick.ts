import { createMatch, step } from '../src/engine/match.ts';
import { labMatch, labTeam } from './setup.ts';
const t0 = performance.now();
const S = createMatch(labMatch('q1', labTeam('a', 0.62), labTeam('b', 0.62)));
let play = 0;
const k: Record<string, number> = {};
while (S.phase !== 'end' && S.tick < 80000) { step(S); if (S.phase === 'play') play++; for (const e of S.events) { k[e.kind] = (k[e.kind] ?? 0) + 1; if (process.argv[2] && e.kind !== 'pass') console.log(e.t, e.kind, e.id, e.x, e.y, e.v, e.note); } S.events.length = 0; S.thoughts.length = 0; }
console.log('ms', Math.round(performance.now() - t0), 'ticks', S.tick, 'in play min', (play / 600).toFixed(1), 'score', S.score, k);
const tot = (f: string): string => [0, 1].map((s) => [...S.P.filter((p) => p.side === s), ...S.benched.filter((b) => b.side === s)].reduce((a, p) => a + (p.st as unknown as Record<string, number>)[f]!, 0).toFixed(1)).join(' / ');
for (const f of ['passes', 'passesOk', 'shots', 'onTarget', 'xg', 'tackles', 'tacklesOk', 'interceptions', 'takeOns', 'takeOnsOk', 'crosses', 'crossesOk', 'through', 'longBalls', 'aerials', 'fouls', 'offsides', 'saves', 'blocks', 'clearances', 'claims']) console.log(f.padEnd(14), tot(f));
console.log('dist km', S.P.map((p) => (p.st.dist / 1000).toFixed(1)).join(' '));
console.log('energy', S.P.map((p) => p.energy.toFixed(2)).join(' '));
