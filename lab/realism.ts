/**
 * npm run lab: is it football?
 *
 * Targets checked against published figures (Dec 2026): goals (2.93 a game in 2024/25), passes (899 to 941 per
 * 90 since 2021/22), ball in play (55 to 58 min), yellows (4.2 in 2023/24), distance (10 to 13 km), sprint
 * distance (about 200 m above 25 km/h), throw-in and goal-kick delays. The rest are general knowledge of the
 * game and should be treated as a loose guide.
 */
import { runAll } from './pool.ts';
import type { Summary } from './play.ts';
import { labMatch, labTeam } from './setup.ts';
import { makeRng, pick, rand } from '../src/engine/rng.ts';
import { FORMATIONS } from '../src/engine/roles.ts';

const N = Number(process.argv[2] ?? 200);
const mod = new URL('./play.ts', import.meta.url).href;
const forms = Object.keys(FORMATIONS);
const args = Array.from({ length: N }, (_, i) => {
  const r = makeRng(`rl${i}`);
  // as good, and as unevenly matched, as the sides that meet in a season (measured: mean 0.658, gap between opponents 0.036)
  const league = 0.502 + rand(r) * 0.09, lv = (): number => league + rand(r) * 0.09;
  const style = () => ({ press: 0.25 + rand(r) * 0.5, line: 0.3 + rand(r) * 0.4, tempo: 0.3 + rand(r) * 0.4, direct: 0.3 + rand(r) * 0.4, width: 0.3 + rand(r) * 0.4, mentality: 0.35 + rand(r) * 0.3 });
  return labMatch(`m${i}`, labTeam(`h${i}`, lv(), pick(r, forms), style()), labTeam(`a${i}`, lv(), pick(r, forms), style()));
});
const t0 = performance.now();
const R = await runAll<typeof args[0], Summary>(mod, 'job', args);
const secs = (performance.now() - t0) / 1000;
const sum = (f: (s: Summary) => number): number => R.reduce((a, s) => a + f(s), 0);
const per = (f: (s: Summary) => number): number => sum(f) / N;
const T = (k: string): number => per((s) => (s.team[0]![k] ?? 0) + (s.team[1]![k] ?? 0));
const all = R.flatMap((s) => s.shots);
const rows: Array<[string, number, number, number]> = [];
const row = (n: string, v: number, lo: number, hi: number): void => { rows.push([n, v, lo, hi]); };
const goals = per((s) => s.score[0] + s.score[1]);
row('goals per match', goals, 2.4, 3.2);
row('home win %', per((s) => +(s.score[0] > s.score[1])) * 100, 39, 48);
row('draw %', per((s) => +(s.score[0] === s.score[1])) * 100, 20, 29);
row('away win %', per((s) => +(s.score[0] < s.score[1])) * 100, 26, 37);
row('0-0 %', per((s) => +(s.score[0] + s.score[1] === 0)) * 100, 4, 10);
row('5+ goals %', per((s) => +(s.score[0] + s.score[1] >= 5)) * 100, 10, 24);
row('shots', T('shots'), 22, 29);
row('on target', T('onTarget'), 7.5, 10.5);
row('blocked', T('blocks'), 5, 9);
row('xG per shot', T('xg') / T('shots'), 0.09, 0.13);
row('goals minus xG', goals - T('xg'), -0.3, 0.3);
row('shots outside box %', 100 * all.filter((s) => s.d > 18).length / all.length, 28, 45);
row('headed shots %', 100 * all.filter((s) => s.header).length / all.length, 11, 20);
row('passes', T('passes'), 780, 1050);
row('completion %', 100 * T('passesOk') / T('passes'), 77, 86);
row('long + switch % of passes', 100 * (T('longBalls') + T('switches')) / T('passes'), 8, 17);
row('through balls', T('through'), 6, 30);
row('crosses', T('crosses'), 22, 42);
row('cross completion %', 100 * T('crossesOk') / T('crosses'), 18, 33);
row('take-ons', T('takeOns'), 25, 45);
row('take-on success %', 100 * T('takeOnsOk') / T('takeOns'), 40, 58);
row('tackles won', T('tacklesOk'), 18, 34);
row('passes cut out', T('interceptions'), 30, 95);
row('aerial duels', T('aerials') / 2, 20, 45);
row('fouls', T('fouls'), 18, 26);
row('yellows', per((s) => s.events.yellow ?? 0), 2.8, 4.8);
row('reds', per((s) => s.events.red ?? 0), 0.05, 0.25);
row('penalties', per((s) => s.events.penalty ?? 0), 0.15, 0.4);
row('corners', per((s) => s.events.corner ?? 0), 8, 12);
row('throw-ins', per((s) => s.events.throw ?? 0), 30, 48);
row('goal kicks', per((s) => s.events.goalKick ?? 0), 12, 20);
row('offsides', T('offsides'), 2.5, 5.5);
row('ball in play, min', per((s) => s.play), 51, 61);
row('match length, min', per((s) => s.mins), 95, 103);
const outf = R.flatMap((s) => s.players.filter((p) => p.pos !== 'GK' && p.st.ticks > 54000));
row('km per outfielder', outf.reduce((a, p) => a + p.st.dist, 0) / outf.length / 1000, 9.4, 11.3);
row('sprint metres (>25 km/h)', outf.reduce((a, p) => a + p.st.sprint, 0) / outf.length, 150, 450);
row('final energy', outf.reduce((a, p) => a + p.energy, 0) / outf.length, 0.5, 0.72);
row('possession length, s', R.flatMap((s) => s.chains).reduce((a, b) => a + b, 0) / R.reduce((a, s) => a + s.chains.length, 0), 12, 24);
row('spells of 8 s on the ball', per((s) => s.spells), 0, 15);
row('on the ball by a touchline %', per((s) => s.edge), 8, 22);
const late = R.flatMap((s) => s.goalMins);
row('goals after 75 min %', 100 * late.filter((m) => m > 75).length / late.length, 20, 31);
row('subs', per((s) => s.events.sub ?? 0), 5, 10);
let bad = 0;
for (const [n, v, lo, hi] of rows) {
  const ok = v >= lo && v <= hi; if (!ok) bad++;
  console.log(`${ok ? '  ' : v < lo ? '- ' : '+ '} ${n.padEnd(28)} ${v.toFixed(2).padStart(8)}   ${lo} to ${hi}`);
}
console.log(`${rows.length - bad}/${rows.length} in range. ${N} matches in ${secs.toFixed(0)}s, ${per((s) => s.ms).toFixed(0)} ms each.`);
