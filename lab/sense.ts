/** npm run lab:sense : does each thing about a player or a plan actually matter? */
import { isMainThread } from 'node:worker_threads';
import { runAll } from './pool.ts';
import { playOut, type Summary } from './play.ts';
import { labMatch, labTeam } from './setup.ts';
import type { MatchSetup, MindKey, SkillKey, Tactic } from '../src/engine/types.ts';
import { SCHOOLS } from '../src/world/clubs.ts';
import { clamp } from '../src/engine/pitch.ts';

export const job = (m: MatchSetup): Summary => playOut(m);
type Mod = { name: string; skill?: SkillKey[]; mind?: MindKey[]; by?: number; tac?: Partial<Tactic>; form?: string; level?: number };
const SK: Mod[] = [
  { name: 'nothing' }, { name: 'level +.05', level: 0.05 },
  { name: 'pace + accel', skill: ['pace', 'accel'] }, { name: 'strength', skill: ['strength'] }, { name: 'stamina', skill: ['stamina'] }, { name: 'agility', skill: ['agility'] },
  { name: 'passing', skill: ['passing'] }, { name: 'technique', skill: ['technique'] }, { name: 'vision', skill: ['vision'] }, { name: 'dribbling', skill: ['dribbling'] },
  { name: 'finishing', skill: ['finishing'] }, { name: 'longShots', skill: ['longShots'] }, { name: 'crossing', skill: ['crossing'] }, { name: 'heading + jump', skill: ['heading', 'jumping'] },
  { name: 'tackling', skill: ['tackling'] }, { name: 'marking', skill: ['marking'] }, { name: 'anticipation', skill: ['anticipation'] }, { name: 'positioning', skill: ['positioning'] }, { name: 'concentration', skill: ['concentration'] },
  { name: 'keeping', skill: ['reflexes', 'handling', 'command', 'oneOnOne'] },
];
const MD: Mod[] = (['risk', 'directness', 'creativity', 'dribble', 'ego', 'workRate', 'discipline', 'aggression', 'tempo', 'composure', 'nerve', 'temper'] as MindKey[]).flatMap((k) => [{ name: `${k} high`, mind: [k], by: 0.35 }, { name: `${k} low`, mind: [k], by: -0.35 }]);
const TC: Mod[] = [
  { name: 'nothing' },
  ...(['mentality', 'line', 'press', 'counterPress', 'width', 'tempo', 'direct', 'compact', 'marking'] as const).flatMap((k) => [{ name: `${k} .9`, tac: { [k]: 0.9 } }, { name: `${k} .1`, tac: { [k]: 0.1 } }]),
  { name: 'focus left', tac: { focus: 'left' } }, { name: 'focus centre', tac: { focus: 'centre' } }, { name: 'trap', tac: { offsideTrap: true } }, { name: 'corners near', tac: { corners: 'near' } }, { name: 'corners short', tac: { corners: 'short' } }, { name: 'corners crowd', tac: { corners: 'crowd' } },
  ...['4-3-3', '4-2-3-1', '3-5-2', '5-3-2', '4-1-4-1', '3-4-3', '4-4-2 diamond'].map((f) => ({ name: f, form: f })),
];
const SCH: Mod[] = [{ name: 'nothing' }, ...Object.entries(SCHOOLS).filter(([k]) => k !== 'plain').map(([k, v]) => ({ name: k, tac: v.t }))];
if (isMainThread) {
  const what = process.argv[2] ?? 'skills', N = Number(process.argv[3] ?? 60);
  const only = process.argv[4]?.split(',');
  const mods = (what === 'skills' ? SK : what === 'minds' ? MD : what === 'schools' ? SCH : TC).filter((m, i) => !only || i === 0 || only.some((o) => m.name.includes(o)));
  const args: MatchSetup[] = []; const mirror: number[] = [];
  for (const m of mods) for (let i = 0; i < N; i++) {
    // same squads for every variant, modified side alternates home and away
    const base = 0.63;
    const A = labTeam(`sA${i}`, base + (m.level ?? 0), m.form ?? '4-4-2', m.tac ?? {}, true), B = labTeam(`sB${i}`, base, i % 2 ? '4-4-2' : '4-3-3', {}, true);
    for (const p of [...A.xi, ...A.bench]) { for (const k of m.skill ?? []) p.skills[k] = clamp(p.skills[k] + (m.by ?? 0.15), 0.02, 0.98); for (const k of m.mind ?? []) p.mind[k] = clamp(p.mind[k] + (m.by ?? 0), 0.02, 0.98); }
    A.managerBoldness = 0.5; B.managerBoldness = 0.5;
    const home = i % 4 < 2;
    args.push(labMatch(`s${i}`, home ? A : B, home ? B : A, 0)); mirror.push(home ? 0 : 1);
  }
  const R = await runAll<MatchSetup, Summary>(import.meta.url, 'job', args);
  const cols = ['gd', '±', 'xGd', 'goals', 'poss%', 'pass', 'cmp%', 'shots', 'xG/s', 'far%', 'takeOn', 'thru', 'long%', 'cross', 'tkl', 'foul', 'km', 'enrg'];
  console.log('variant'.padEnd(18) + cols.map((c) => c.padStart(7)).join(''));
  mods.forEach((m, j) => {
    const v: Record<string, number[]> = {};
    const add = (k: string, x: number): void => { (v[k] ??= []).push(x); };
    for (let i = 0; i < N; i++) {
      const s = R[j * N + i]!, me = mirror[j * N + i]!, t = s.team[me]!, o = s.team[1 - me]!;
      add('gd', s.score[me]! - s.score[1 - me]!); add('xGd', t.xg! - o.xg!); add('goals', s.score[0] + s.score[1]); add('poss%', 100 * t.poss! / (t.poss! + o.poss!)); add('pass', t.passes!); add('cmp%', 100 * t.passesOk! / t.passes!);
      add('shots', t.shots!); add('xG/s', t.xg! / Math.max(1, t.shots!)); add('far%', 100 * s.shots.filter((x) => x.side === me && x.d > 18).length / Math.max(1, t.shots!)); add('takeOn', t.takeOns!); add('thru', t.through!); add('long%', 100 * (t.longBalls! + t.switches!) / t.passes!);
      add('cross', t.crosses!); add('tkl', t.tackles!); add('foul', t.fouls!); add('km', t.dist! / 11000); const mine = s.players.filter((p) => p.side === me && p.pos !== 'GK'); add('enrg', mine.reduce((a, p) => a + p.energy, 0) / mine.length);
    }
    const mean = (a: number[]): number => a.reduce((x, y) => x + y, 0) / a.length;
    const gd = v.gd!; const mu = mean(gd); v['±'] = [Math.sqrt(mean(gd.map((x) => (x - mu) ** 2)) / N)];
    console.log(m.name.padEnd(18) + cols.map((c) => mean(v[c]!).toFixed(['xG/s', 'gd', '±', 'xGd', 'enrg'].includes(c) ? 2 : 1).padStart(7)).join(''));
  });
}
