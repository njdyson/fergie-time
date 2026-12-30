/** Who scores the goals? Shots and xG per 90 by position. */
import { runAll } from './pool.ts';
import type { Summary } from './play.ts';
import { labMatch, labTeam, FORMATIONS } from './setup.ts';
const N = Number(process.argv[2] ?? 100), forms = Object.keys(FORMATIONS);
const R = await runAll<unknown, Summary>(new URL('./play.ts', import.meta.url).href, 'job', Array.from({ length: N }, (_, i) => labMatch(`sh${i}`, labTeam(`sh${i}`, 0.62, forms[i % 8]), labTeam(`sa${i}`, 0.62, forms[(i * 3 + 1) % 8]))));
const G: Record<string, string> = { LB: 'FB', RB: 'FB', LM: 'W', RM: 'W', LW: 'W', RW: 'W' };
const g: Record<string, { m: number; s: number; x: number; g: number; a: number; tk: number }> = {};
for (const s of R) for (const p of s.players) { const k = G[p.pos] ?? p.pos, t = (g[k] ??= { m: 0, s: 0, x: 0, g: 0, a: 0, tk: 0 }); t.m += p.st.ticks / 54000; t.s += p.st.shots; t.x += p.st.xg; t.g += p.st.goals; t.a += p.st.assists; t.tk += p.st.takeOns; }
for (const [k, t] of Object.entries(g)) console.log(k.padEnd(3), 'shots/90', (t.s / t.m).toFixed(2), 'xg', (t.x / t.m).toFixed(2), 'goals', (t.g / t.m).toFixed(2), 'assists', (t.a / t.m).toFixed(2), 'takeOns', (t.tk / t.m).toFixed(2));
