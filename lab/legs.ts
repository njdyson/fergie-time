import { createMatch, step } from '../src/engine/match.ts';
import { labMatch, labTeam } from './setup.ts';
const names = ['SHAPE','CARRY','HOLD','TAKE_ON','SUPPORT','RUN','BOX','PRESS','COVER','MARK','CHASE','KEEP','DIVE','DOWN','SETUP','KICK','CEL'];
const D: Record<string, number> = {}, T: Record<string, number> = {}, SP: Record<string, number> = {}; let n = 0;
for (let i = 0; i < 6; i++) { const S = createMatch(labMatch(`l${i}`, labTeam(`x${i}`, 0.62), labTeam(`y${i}`, 0.62, '4-3-3')));
  while (S.phase !== 'end') { step(S); for (const p of S.P) { if (p.off || p.pos === 'GK') continue; const v = Math.hypot(p.vx, p.vy); const k = names[p.act]!; D[k] = (D[k] ?? 0) + v * 0.1; T[k] = (T[k] ?? 0) + 0.1; if (v > 6.8) SP[k] = (SP[k] ?? 0) + v * 0.1; } S.events.length = 0; S.thoughts.length = 0; } n += 20; }
for (const k of Object.keys(D).sort((a, b) => D[b]! - D[a]!)) console.log(k.padEnd(9), `km ${(D[k]! / n / 1000).toFixed(2)}  min ${(T[k]! / n / 60).toFixed(1)}  avg m/s ${(D[k]! / T[k]!).toFixed(2)}  sprint m ${((SP[k] ?? 0) / n).toFixed(0)}`);
