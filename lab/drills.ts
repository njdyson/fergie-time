/** npm run lab:drills: how many attempts before a drill shows the man and not the luck? Optional: a world saved by lab:scouts, then the drills to run. */
import { isMainThread } from 'node:worker_threads';
import { existsSync, readFileSync } from 'node:fs';
import { runAll } from './pool.ts';
import { cameOff, howWell, runDrill, type DrillAsk, type DrillKind } from '../src/world/drills.ts';
import { createWorld } from '../src/world/world.ts';
import type { SkillKey } from '../src/engine/types.ts';
import type { World } from '../src/world/types.ts';

const ASK: Array<[DrillKind, string[], SkillKey[]]> = [
  ['shoot', ['ST'], ['finishing', 'technique']], ['save', ['GK'], ['reflexes', 'agility']], ['cross', ['LW', 'RW', 'LM', 'RM', 'LB', 'RB'], ['crossing']], ['pass', ['CM', 'DM', 'AM'], ['passing', 'technique', 'vision']],
  ['beat', ['LW', 'RW', 'LM', 'RM'], ['dribbling', 'agility', 'pace']], ['tackle', ['CB', 'LB', 'RB'], ['tackling', 'positioning', 'pace']], ['sprint', ['LB', 'RB', 'CM', 'LW', 'RW'], ['pace', 'accel', 'stamina']],
];
interface Score { off: number; well: number }
export const job = (a: DrillAsk): Score => { const t = runDrill(a); return { off: cameOff(t), well: howWell(t) }; };
const corr = (a: number[], b: number[]): number => { const n = a.length, ma = a.reduce((x, y) => x + y, 0) / n, mb = b.reduce((x, y) => x + y, 0) / n; let ab = 0, aa = 0, bb = 0; for (let i = 0; i < n; i++) { ab += (a[i]! - ma) * (b[i]! - mb); aa += (a[i]! - ma) ** 2; bb += (b[i]! - mb) ** 2; } return ab / Math.sqrt(aa * bb || 1); };
if (isMainThread) {
  const file = process.argv[2], w = file && existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) as World : createWorld('drills', 'Lab');
  const only = process.argv.slice(3);
  for (const [kind, pos, sks] of ASK) {
    if (only.length && !only.includes(kind)) continue;
    const men = Object.values(w.players).filter((p) => pos.includes(p.pos[0]!)).slice(0, 60), long = kind === 'sprint' ? 40 : 1500;
    const go = (from: number, times: number): Promise<Score[]> => runAll<DrillAsk, Score>(import.meta.url, 'job', men.map((man) => ({ kind, man, from, times })));
    const t0 = Date.now(), truth = await go(kind === 'sprint' ? 0 : 5000, long), ms = Date.now() - t0, is = kind === 'sprint' ? 'well' : 'off', best = truth.map((t) => t[is]), s = [...best].sort((a, b) => a - b), out: string[] = [];
    for (const n of kind === 'sprint' ? [5, 20] : [30, 100, 200, 300]) { const g = await go(0, n); out.push(`${n}: ${corr(g.map((x) => x[is]), best).toFixed(2)}/${corr(g.map((x) => x.well), best).toFixed(2)}`); }
    console.log(`${kind.padEnd(6)} ${men.length} men, ${(ms / 1000).toFixed(1)}s | worst ${s[0]!.toFixed(2)} middle ${s[s.length >> 1]!.toFixed(2)} best ${s[s.length - 1]!.toFixed(2)} | ${sks.map((k) => `${k} ${corr(best, men.map((p) => p.skills[k])).toFixed(2)}`).join(', ')} | agreement by result/quality after ${out.join(', ')}`);
  }
}
