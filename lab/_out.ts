import { isMainThread } from 'node:worker_threads';
import { BODY } from '../src/engine/body.ts';
import { runAll } from './pool.ts';
import { labMatch, labTeam } from './setup.ts';
import { createMatch, step } from '../src/engine/match.ts';
Object.assign(BODY, JSON.parse(process.env.B ?? '{}'));
// what put it out of play?
export function go(i: number) { const S: any = createMatch(labMatch('w' + i, labTeam('wa' + i, 0.5 + (i % 5) * 0.05), labTeam('wb' + i, 0.5 + (i % 7) * 0.035))), o: any = {}; let ev = '', live = false;
  while (S.phase !== 'end') { const was = S.phase, k = S.ball.kind, own = S.ball.own; step(S); for (const e of S.events) if (!/corner|throw|goalKick/.test(e.kind)) ev = e.kind; S.events.length = 0; S.thoughts.length = 0; if (S.phase === 'play') { live = true; } else if (live && was === 'play') { live = false; const r = S.restart; if (r && /corner|throw|goalKick/.test(r.kind)) { const key = `${r.kind} after ${k || (own >= 0 ? 'on foot' : 'loose, ' + ev)}`; o[key] = (o[key] ?? 0) + 1; } } }
  return o; }
if (isMainThread) { const R = await runAll<number, any>(import.meta.url, 'go', Array.from({ length: 32 }, (_, i) => i)), o: any = {}; for (const r of R) for (const k in r) o[k] = (o[k] ?? 0) + r[k] / 32; console.log(Object.keys(o).sort().map((k) => `${k}: ${o[k].toFixed(1)}`).join(' | ')); }
