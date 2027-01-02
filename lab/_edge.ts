import { labMatch, labTeam } from './setup.ts';
import { createMatch, step } from '../src/engine/match.ts';
const H = new Array(9).fill(0), near = [0, 0, 0, 0], who: any = {}; let n = 0, own = 0;
for (let g = 0; g < 6; g++) { const S: any = createMatch(labMatch('ed' + g, labTeam('ea' + g, 0.6, '4-3-3'), labTeam('eb' + g, 0.6, g % 2 ? '4-4-2' : '4-2-3-1')));
  while (S.phase !== 'end') { step(S); if (S.phase !== 'play') continue; const e = Math.min(S.ball.y, 68 - S.ball.y); H[Math.min(8, Math.floor(e / 4))]++; n++; if (S.ball.own >= 0 && !S.ball.hands) { own++; if (e < 4) { near[0]!++; const k = S.P[S.ball.own].act; who[k] = (who[k] ?? 0) + 1; const x = S.ball.x, d = S.ball.own < 11 ? x : 105 - x; near[1 + Math.min(2, Math.floor(d / 35))]!++; } } } }
console.log('ball, 4 m strips from touchline to middle %', H.map((h) => (100 * h / n).toFixed(0)).join(' '), '| held by edge, share of held time', (100 * near[0]! / own).toFixed(0), 'by third', near.slice(1).map((x) => (100 * x / own).toFixed(1)).join(' '), 'min a match', (near[0]! / 600 / 6).toFixed(1), JSON.stringify(who));
