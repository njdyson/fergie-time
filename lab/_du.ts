// how each try in the one-on-one drills ends, and a quick read of both drills
import { isMainThread } from 'node:worker_threads';
import { runAll } from './pool.ts';
import { cameOff, runDrill } from '../src/world/drills.ts';
import { createWorld } from '../src/world/world.ts';
import { BODY } from '../src/engine/body.ts';
import { WAYS } from '../src/engine/ways.ts';
export const job = (a: any) => { for (const k in a.o) ((k in BODY ? BODY : WAYS) as any)[k] = a.o[k]; return cameOff(runDrill(a)); };
if (isMainThread) { const w = createWorld('drills', 'Lab');
  for (const v of process.argv.slice(2)) { const o = Object.fromEntries(v.split(',').filter((q) => q.includes('=')).map((q) => [q.split('=')[0], Number(q.split('=')[1])])), line: string[] = [];
    for (const [kind, pos, sk] of [['beat', ['LW', 'RW', 'LM', 'RM'], ['dribbling', 'pace']], ['tackle', ['CB', 'LB', 'RB'], ['tackling', 'pace', 'positioning']]] as any) { const men = Object.values(w.players).filter((p) => pos.includes(p.pos[0]!)).slice(0, 60);
      const t = await runAll<any, number>(import.meta.url, 'job', men.map((man) => ({ kind, man, from: 5000, times: 300, o }))), s = [...t].sort((a, b) => a - b), mean = (x: number[]) => x.reduce((a, b) => a + b, 0) / x.length;
      const c = (x: number[]) => { const a = mean(x), b = mean(t); let p = 0, q = 0, r = 0; x.forEach((u, i) => { p += (u - a) * (t[i]! - b); q += (u - a) ** 2; r += (t[i]! - b) ** 2; }); return p / Math.sqrt(q * r); }, sd = Math.sqrt(mean(t.map((x) => (x - mean(t)) ** 2))), noise = Math.sqrt(mean(t.map((x) => x * (1 - x))) / 300), real = Math.sqrt(Math.max(0, sd * sd - noise * noise)), n100 = Math.sqrt(mean(t.map((x) => x * (1 - x))) / 100);
      line.push(`${kind} ${s[0]!.toFixed(2)}/${s[30]!.toFixed(2)}/${s[59]!.toFixed(2)} agree100 ${(real / Math.hypot(real, n100)).toFixed(2)} ${sk.map((k: string) => `${k} ${c(men.map((m) => (m.skills as any)[k])).toFixed(2)}`).join(' ')}`); }
    console.log(v.padEnd(26), line.join(' | ')); } }
