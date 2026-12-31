/**
 * Is the football emergent, readable and fair?  npm run lab:audit [effects|dials|plans|all] [matches]
 *
 * effects  Every skill, trait and setting of both sides is drawn at random for every match, so one batch measures all of
 *          them at once: what each is worth, and how many matches it takes to see it in a man's own numbers. Then it
 *          builds the plan the numbers recommend and plays it against every style, to see if one plan beats them all.
 * dials    Same men, random settings: does each setting have a price, or is more always better?
 * plans    Does a plan pay more against the opponent it is meant to beat?
 */
import { isMainThread } from 'node:worker_threads';
import { runAll } from './pool.ts';
import { playOut } from './play.ts';
import { FORMATIONS, labMatch, labTeam } from './setup.ts';
import { fit } from './sums.ts';
import { makeRng, pick, rand } from '../src/engine/rng.ts';
import { clamp } from '../src/engine/pitch.ts';
import type { MatchSetup, MindKey, PlayerStats, SkillKey, Tactic, TeamSheet } from '../src/engine/types.ts';
import { SCHOOLS } from '../src/world/clubs.ts';
import { MIND_KEYS, SKILL_KEYS } from '../src/world/player.ts';

const DIALS = ['mentality', 'line', 'press', 'counterPress', 'width', 'tempo', 'direct', 'compact', 'marking'] as const;
const FOCI = ['mixed', 'left', 'centre'] as const;
const NAMES = [...SKILL_KEYS, ...MIND_KEYS, ...DIALS, 'left', 'centre'];
const KEEPING = new Set<string>(['reflexes', 'handling', 'command', 'oneOnOne', 'kicking']);

// ── Everything at once ──────────────────────────────────────────────────────

/** A side with a random lean in everything. `lean` is in units of the change reported: 20 points of a skill, 30 of a trait, a dial from 10 to 90. */
function randomSide(seed: string): { sheet: TeamSheet; lean: number[] } {
  const r = makeRng(seed), dials = DIALS.map(() => rand(r)), focus = pick(r, FOCI), form = pick(r, Object.keys(FORMATIONS));
  const tac: Partial<Tactic> = { focus };
  DIALS.forEach((k, i) => { tac[k] = 0.1 + 0.8 * dials[i]!; });
  const sheet = labTeam(seed, 0.6, form, tac, false);
  const flip = (): number => (rand(r) < 0.5 ? -0.5 : 0.5);
  const sk = SKILL_KEYS.map(flip), md = MIND_KEYS.map(flip);
  for (const p of sheet.xi) {
    SKILL_KEYS.forEach((k, i) => { p.skills[k] = clamp(p.skills[k] + 0.2 * sk[i]!, 0.02, 0.98); });
    MIND_KEYS.forEach((k, i) => { p.mind[k] = clamp(p.mind[k] + 0.3 * md[i]!, 0.02, 0.98); });
  }
  return { sheet, lean: [...sk, ...md, ...dials, Number(focus === 'left'), Number(focus === 'centre')] };
}
const over = (a: number, b: number): number => (b > 0 ? a / b : NaN);
/** What a manager could read off a match report. */
const SIGNS: Record<string, (s: PlayerStats) => number> = {
  'pass %': (s) => over(s.passesOk, s.passes), 'through balls': (s) => s.through, 'first-time %': (s) => over(s.firstTime, s.passes), 'long %': (s) => over(s.longBalls, s.passes), 'forward passes': (s) => s.progressive, crosses: (s) => s.crosses, 'chances made': (s) => s.keyPasses,
  shots: (s) => s.shots, goals: (s) => s.goals, 'finishing gain a shot': (s) => over(s.close, s.shots - s.ranged - s.headed), 'goals over chances': (s) => over(s.goals - s.xg, s.shots), 'on target %': (s) => over(s.onTarget, s.shots), 'men taken on': (s) => s.takeOns, 'beaten %': (s) => over(s.takeOnsOk, s.takeOns),
  tackles: (s) => s.tackles, 'tackle %': (s) => over(s.tacklesOk, s.tackles), interceptions: (s) => s.interceptions, blocks: (s) => s.blocks, 'header %': (s) => over(s.aerialsOk, s.aerials), headers: (s) => s.aerials, fouls: (s) => s.fouls, 'lost %': (s) => over(s.lost, s.touches),
  distance: (s) => s.dist, sprints: (s) => s.sprint, 'save %': (s) => over(s.saves, s.saves + s.conceded), 'goals kept out': (s) => s.kept, 'shots on target saved %': (s) => over(s.saves, s.tested), 'finishing gain': (s) => s.close, 'long shot gain': (s) => s.range, 'heading gain': (s) => s.head, claims: (s) => s.claims, offsides: (s) => s.offsides, touches: (s) => s.touches,
};
interface Seen { group: string; who: number[]; signs: number[] }
interface Trial { gap: number[]; gd: number; xgd: number; men: Seen[] }
const GROUP: Record<string, string> = { LB: 'FB', RB: 'FB', LM: 'W', RM: 'W', LW: 'W', RW: 'W', DM: 'MF', CM: 'MF', AM: 'MF' };
export const trial = (seed: string): Trial => {
  const A = randomSide(`${seed}A`), B = randomSide(`${seed}B`), s = playOut(labMatch(seed, A.sheet, B.sheet, 0));
  const all = new Map([...A.sheet.xi, ...B.sheet.xi].map((p) => [p.id, p]));
  return {
    gap: A.lean.map((v, i) => v - B.lean[i]!), gd: s.score[0] - s.score[1], xgd: s.team[0]!.xg! - s.team[1]!.xg!,
    men: s.players.map((p, i) => {
      const q = (i < 11 ? A.sheet.xi : B.sheet.xi).find((x) => x.id === p.id) ?? all.get(p.id)!;
      return { group: GROUP[p.pos] ?? p.pos, who: [...SKILL_KEYS.map((k) => q.skills[k]), ...MIND_KEYS.map((k) => q.mind[k]), q.height], signs: Object.values(SIGNS).map((f) => f(p.st)) };
    }),
  };
};

async function effects(N: number): Promise<void> {
  const T = await runAll<string, Trial>(import.meta.url, 'trial', Array.from({ length: N }, (_, i) => `aud${i}`));
  const g = fit(T.map((t) => t.gap), T.map((t) => t.gd)), x = fit(T.map((t) => t.gap), T.map((t) => t.xgd));
  const f = (v: number): string => (v >= 0 ? '+' : '') + v.toFixed(2);
  const show = (title: string, keys: readonly string[]): void => {
    console.log(`\n${title}`.padEnd(46) + 'goals      xG');
    for (const k of [...keys].sort((a, b) => x.b[NAMES.indexOf(b)]! - x.b[NAMES.indexOf(a)]!)) {
      const i = NAMES.indexOf(k), sure = Math.max(Math.abs(g.b[i]! / g.se[i]!), Math.abs(x.b[i]! / x.se[i]!)) > 2.5;
      console.log(`  ${k.padEnd(16)}${''.padEnd(24)}${f(g.b[i]!)}  ${f(x.b[i]!)}${sure ? '' : '   not told from luck'}`);
    }
  };
  console.log(`What each thing is worth a match, over ${N} matches. Give or take ${(2 * g.se[0]!).toFixed(2)} goals and ${(2 * x.se[0]!).toFixed(2)} xG for skills, ${(2 * x.se[NAMES.indexOf('line')]!).toFixed(2)} xG for dials.`);
  show('Whole side 20 points better', SKILL_KEYS); show('Whole side 30 points more', MIND_KEYS); show('Dial from 10 to 90', [...DIALS, 'left', 'centre']);

  console.log('\nHow it shows in one man: matches needed to tell apart two men 30 points different');
  const signs = Object.keys(SIGNS), men = T.flatMap((t) => t.men), cols = [...SKILL_KEYS, ...MIND_KEYS];
  for (const grp of ['GK', 'CB', 'FB', 'MF', 'W', 'ST']) {
    const M = men.filter((m) => m.group === grp), best = new Map<string, { t: number; n: number; s: string }>();
    signs.forEach((s, j) => {
      const ok = M.filter((m) => Number.isFinite(m.signs[j]!)); if (ok.length < 200) return;
      const r = fit(ok.map((m) => m.who), ok.map((m) => m.signs[j]!)); if (!(r.sd > 0)) return;
      cols.forEach((k, i) => { const t = Math.abs(r.b[i]! / r.se[i]!); if (t > 3.5 && t > (best.get(k)?.t ?? 0)) best.set(k, { t, n: Math.ceil((8 * r.sd ** 2) / (0.3 * r.b[i]!) ** 2 / (ok.length / M.length)), s }); });
    });
    const keys = cols.filter((k) => (grp === 'GK' ? KEEPING.has(k) || ['agility', 'passing'].includes(k) : !KEEPING.has(k)));
    console.log(`  ${grp}  ` + keys.filter((k) => best.has(k)).sort((a, b) => best.get(a)!.n - best.get(b)!.n).map((k) => `${k} ${best.get(k)!.n} (${best.get(k)!.s})`).join(', '));
    console.log(`      nothing clear: ${keys.filter((k) => !best.has(k)).join(', ') || 'none'}`);
  }

  // follow the numbers and see how far they get you
  const plan: Partial<Tactic> = {}, lean = (k: string): number => x.b[NAMES.indexOf(k)]! / x.se[NAMES.indexOf(k)]!;
  for (const k of DIALS) plan[k] = lean(k) > 1.5 ? 0.85 : lean(k) < -1.5 ? 0.15 : 0.5;
  plan.focus = lean('centre') > 1.5 ? 'centre' : 'mixed';
  console.log(`\nThe plan these numbers recommend: ${Object.entries(plan).filter(([, v]) => v !== 0.5 && v !== 'mixed').map(([k, v]) => `${k} ${v}`).join(', ') || 'none, the defaults are as good as anything'}`);
  await rivals(plan, Math.round(N / 8));
}
async function rivals(plan: Partial<Tactic>, n: number): Promise<void> {
  for (const [k, s] of Object.entries(SCHOOLS)) { const r = await versus({ tac: plan }, { tac: s.t }, n); console.log(`  against ${k.padEnd(9)} ${r.gd.toFixed(2).padStart(6)} goals ${r.xgd.toFixed(2).padStart(6)} xG  ±${(2 * r.se).toFixed(2)}`); }
}

// ── What each setting costs ─────────────────────────────────────────────────

/** Even sides, random settings. Returns each side's settings, and the xG difference. */
export const mixed = (i: number): { a: number[]; b: number[]; xgd: number } => {
  const r = makeRng(`mix${i}`), form = pick(r, Object.keys(FORMATIONS));
  const side = (id: string): { v: number[]; sheet: TeamSheet } => { const v = DIALS.map(() => rand(r)); return { v, sheet: labTeam(`${id}${i}`, 0.62, form, Object.fromEntries(DIALS.map((k, j) => [k, v[j]!])), false) }; };
  const A = side('ma'), B = side('mb'), s = playOut(labMatch(`mix${i}`, A.sheet, B.sheet, 0));
  return { a: A.v, b: B.v, xgd: s.team[0]!.xg! - s.team[1]!.xg! };
};
async function dials(N: number): Promise<void> {
  const T = await runAll<number, ReturnType<typeof mixed>>(import.meta.url, 'mixed', Array.from({ length: N }, (_, i) => i));
  // a straight line and a hump for each: the hump says there is such a thing as too much
  const row = (v: number[]): number[] => [...v.map((x) => x - 0.5), ...v.map((x) => (x - 0.5) ** 2)];
  const r = fit(T.map((t) => { const a = row(t.a), b = row(t.b); return a.map((x, i) => x - b[i]!); }), T.map((t) => t.xgd)), K = DIALS.length;
  console.log(`\nWhat each setting is worth against the middle one, in xG, over ${N} matches (±${(2 * r.se[0]! * 0.4).toFixed(2)})\n${''.padEnd(16)}    at 10    at 30    at 70    at 90`);
  DIALS.forEach((k, i) => console.log(`  ${k.padEnd(14)}${[-0.4, -0.2, 0.2, 0.4].map((x) => (r.b[i]! * x + r.b[K + i]! * x * x).toFixed(2).padStart(9)).join('')}`));
}

// ── Plans against opponents ─────────────────────────────────────────────────

interface Twist { tac?: Partial<Tactic>; sk?: Partial<Record<SkillKey, number>>; md?: Partial<Record<MindKey, number>>; pos?: string[]; tall?: number; level?: number }
export const duel = (m: MatchSetup & { me: 0 | 1 }): [number, number, number, number] => { const s = playOut(m), a = s.team[m.me]!, b = s.team[1 - m.me]!; return [s.score[m.me]!, s.score[1 - m.me]!, a.xg!, b.xg!]; };
async function versus(a: Twist, b: Twist, n: number): Promise<{ gd: number; xgd: number; se: number; xga: number; xgf: number }> {
  const side = (id: string, form: string, t: Twist): TeamSheet => {
    const s = labTeam(id, t.level ?? 0.62, form, t.tac ?? {});
    for (const p of [...s.xi, ...s.bench]) {
      if (t.pos && !t.pos.includes(p.pos[0]!)) continue;
      for (const [k, d] of Object.entries(t.sk ?? {})) p.skills[k as SkillKey] = clamp(p.skills[k as SkillKey] + d!, 0.02, 0.98);
      for (const [k, d] of Object.entries(t.md ?? {})) p.mind[k as MindKey] = clamp(p.mind[k as MindKey] + d!, 0.02, 0.98);
      p.height += t.tall ?? 0;
    }
    return s;
  };
  const args = Array.from({ length: n }, (_, i) => { const A = side(`vA${i}`, i % 2 ? '4-3-3' : '4-4-2', a), B = side(`vB${i}`, i % 4 < 2 ? '4-3-3' : '4-4-2', b), home = i % 8 < 4; return { ...labMatch(`v${i}`, home ? A : B, home ? B : A, 0), me: (home ? 0 : 1) as 0 | 1 }; });
  const R = await runAll<typeof args[0], [number, number, number, number]>(import.meta.url, 'duel', args), mean = (f: (r: typeof R[0]) => number): number => R.reduce((s, r) => s + f(r), 0) / n;
  const xgd = mean((r) => r[2] - r[3]);
  return { gd: mean((r) => r[0] - r[1]), xgd, xgf: mean((r) => r[2]), xga: mean((r) => r[3]), se: Math.sqrt(mean((r) => (r[2] - r[3] - xgd) ** 2) / n) };
}
const FRONT = ['ST', 'LM', 'RM', 'LW', 'RW'], BACK = ['CB', 'LB', 'RB'];
/** [question, plan without, plan with, opponent it should not trouble, opponent it should] */
const QUESTIONS: Array<[string, Twist, Twist, Twist, Twist]> = [
  ['Fast forwards v a high line', { sk: { pace: -0.2, accel: -0.2 }, pos: FRONT }, { sk: { pace: 0.2, accel: 0.2 }, pos: FRONT }, { tac: { line: 0.1 } }, { tac: { line: 0.9 } }],
  ['Direct passing v a high press', { tac: { direct: 0.1 } }, { tac: { direct: 0.9 } }, { tac: { press: 0.1, line: 0.2, counterPress: 0.2 } }, { tac: { press: 0.9, line: 0.85, counterPress: 0.85 } }],
  ['Width v men weak in the air', { tac: { width: 0.1 } }, { tac: { width: 0.9 } }, { sk: { heading: 0.2, jumping: 0.2 }, pos: BACK, tall: 0.05 }, { sk: { heading: -0.25, jumping: -0.25 }, pos: BACK, tall: -0.08 }],
  ['Pressing v men poor on the ball', { tac: { press: 0.1, counterPress: 0.1 } }, { tac: { press: 0.9, counterPress: 0.9 } }, { sk: { passing: 0.2, technique: 0.2 }, md: { composure: 0.2 } }, { sk: { passing: -0.2, technique: -0.2 }, md: { composure: -0.2 } }],
  ['Width v a narrow block', { tac: { width: 0.1 } }, { tac: { width: 0.9 } }, { tac: { compact: 0.1 } }, { tac: { compact: 0.9 } }],
  ['Sitting deep v fast forwards', { tac: { line: 0.9 } }, { tac: { line: 0.15 } }, { sk: { pace: -0.2, accel: -0.2 }, pos: FRONT }, { sk: { pace: 0.2, accel: 0.2 }, pos: FRONT }],
];
async function plans(N: number, only = ''): Promise<void> {
  const n = Math.round(N / 4), d = (v: number): string => v.toFixed(2).padStart(6);
  console.log(`Is a plan worth more against the opponent it is meant for? xG a match, ${n} matches a case`);
  for (const [name, off, on, hard, soft] of QUESTIONS.filter((q) => q[0].toLowerCase().includes(only))) {
    const [a, b, c, e] = [await versus(off, hard, n), await versus(on, hard, n), await versus(off, soft, n), await versus(on, soft, n)] as const;
    console.log(`  ${name.padEnd(33)} usually ${d(b.xgd - a.xgd)}   against them ${d(e.xgd - c.xgd)}   extra ${d(e.xgd - c.xgd - b.xgd + a.xgd)} ±${(2 * Math.hypot(a.se, b.se, c.se, e.se)).toFixed(2)}`);
  }
  // the same bold plan, in different hands
  if (!only || only === 'hands') {
    console.log(`\nWho should go for it? Attack, press, keep it quick and tight, against sitting in and countering. xG against playing it straight`);
    const bold: Partial<Tactic> = { mentality: 0.85, press: 0.85, tempo: 0.85, compact: 0.85, marking: 0.85, focus: 'centre' }, spring: Partial<Tactic> = { line: 0.35, compact: 0.7, direct: 0.7, tempo: 0.65, mentality: 0.6 };
    const HANDS: Array<[string, Twist, Twist]> = [['An even game', {}, {}], ['Men who can run all day', { sk: { stamina: 0.3 } }, {}], ['Men who tire', { sk: { stamina: -0.35 } }, {}], ['Much the weaker side', { level: 0.56 }, { level: 0.68 }]];
    for (const [name, us, them] of HANDS) {
      const [o, b, c] = [await versus(us, them, n), await versus({ ...us, tac: bold }, them, n), await versus({ ...us, tac: spring }, them, n)] as const;
      console.log(`  ${name.padEnd(26)} going for it ${d(b.xgd - o.xgd)}   countering ${d(c.xgd - o.xgd)}   ±${(2 * Math.hypot(o.se, b.se)).toFixed(2)}`);
    }
    console.log('');
  }
  const mid = await versus({}, {}, n), deep = await versus({ tac: { line: 0.15, compact: 0.85, mentality: 0.3, press: 0.3 } }, {}, n);
  console.log(`  A deep block lets in chances worth ${deep.xga.toFixed(2)} and makes ${deep.xgf.toFixed(2)}. Ordinary settings: ${mid.xga.toFixed(2)} and ${mid.xgf.toFixed(2)}.`);
}
if (isMainThread) {
  const what = process.argv[2] ?? 'all', N = Number(process.argv[3] ?? 1200);
  if (what === 'effects' || what === 'all') await effects(N);
  if (what === 'dials' || what === 'all') await dials(N);
  if (what === 'plans' || what === 'all') await plans(Math.min(N, 1000), process.argv[4]);
}
