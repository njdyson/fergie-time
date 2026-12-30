import { createMatch, step } from '../src/engine/match.ts';
import { labMatch, labTeam } from './setup.ts';
import { fx } from '../src/engine/pitch.ts';
const names = ['SHAPE','CARRY','HOLD','TAKE_ON','SUPPORT','RUN','BOX','PRESS','COVER','MARK','CHASE','KEEP','DIVE','DOWN','SETUP','KICK','CEL'];
const seed = process.argv[2] ?? 'q1';
const S = createMatch(labMatch(seed, labTeam('a' + seed, 0.62), labTeam('b' + seed, 0.62)));
const own: Record<string, number> = {}; let last = 0, lastKey = ''; const gaps: string[] = [];
while (S.phase !== 'end' && S.tick < 80000) {
  step(S);
  const o = S.ball.own;
  const key = S.phase === 'dead' ? 'dead' : o >= 0 ? `${S.P[o]!.pos}${S.ball.hands ? '(h)' : ''}:${names[S.P[o]!.act]}` : `free:${S.ball.kind || 'loose'}`;
  own[key] = (own[key] ?? 0) + 1;
  const k2 = `${o}-${S.ball.kind}-${S.phase}`;
  if (k2 !== lastKey) { if (S.tick - last > 80 && lastKey && !lastKey.includes('dead')) gaps.push(`${last}+${S.tick - last} ${lastKey}`); last = S.tick; lastKey = k2; }
  S.events.length = 0; S.thoughts.length = 0;
}
console.log(Object.entries(own).sort((a, b) => b[1] - a[1]).slice(0, 34).map(([k, v]) => `${k} ${(v / 600).toFixed(1)}`).join('\n'));
console.log(gaps.length, gaps.slice(0, 30));
console.log(S.P.map((p) => `${p.pos}${p.side} ${names[p.act]} ${fx(S, p.side, p.x).toFixed(0)},${p.y.toFixed(0)} d${(p.st.dist / 1000).toFixed(1)}`).join(' | '));
