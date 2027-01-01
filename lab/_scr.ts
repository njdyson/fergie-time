import { labMatch, labTeam } from './setup.ts';
import { createMatch, step } from '../src/engine/match.ts';
import { fx, CY } from '../src/engine/pitch.ts';
let n1 = 0, tot = 0, soon = 0; const after: any = {}, nextp: any = {};
for (let i = 0; i < 10; i++) { const S: any = createMatch(labMatch('w' + i, labTeam('wa' + i, 0.5), labTeam('wb' + i, 0.5))); let n = 0, lastShot = -999, wait = -1, side = 0;
  while (S.phase !== 'end') { step(S); for (; n < S.events.length; n++) { const e = S.events[n]; if (e.kind === 'shot') { tot++; if (S.tick - lastShot < 60) soon++; lastShot = S.tick; side = e.side; } if (e.kind === 'block' && S.tick - lastShot < 30) { n1++; wait = S.tick; } }
    if (wait >= 0) { const k = S.phase !== 'play' ? (S.restart?.kind + (S.restart?.side === side ? ' ours' : ' theirs')) : S.ball.own >= 0 ? (S.P[S.ball.own].side === side ? 'ours' : 'theirs') : ''; if (k && S.tick > wait) { after[k] = (after[k] ?? 0) + 1; wait = -1; } } } }
console.log('shots', tot / 10, 'within 6 s of the last', soon / 10, 'blocked', n1 / 10, after);
