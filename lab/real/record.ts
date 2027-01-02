/** What everybody really did, in the game's own columns. What nobody publishes is worked out from what the game gives men like him, and only that. */
import { clamp } from '../../src/engine/pitch.ts';
import { COLS, type Row, type Tally } from '../../src/world/numbers.ts';
import { FORM } from '../../src/world/past.data.ts';
import { COUNTS, expected, groupIn, traits, type Count } from '../../src/world/past.ts';
import type { Player, SeasonLine } from '../../src/world/player.ts';
import { reader, whole } from './fit.ts';
import { seasonIn, type Pack, type PackMan, type Row as Written } from './pack.ts';

const r2 = (v: number): number => Math.round(v * 100) / 100;
/** The columns of a season line that are written down everywhere, and those that are only counted in some leagues and years. */
const ALWAYS: Array<[keyof SeasonLine, string]> = [['apps', 'appearances'], ['mins', 'minutes'], ['goals', 'totalGoals'], ['assists', 'goalAssists'], ['shots', 'totalShots'], ['yellows', 'yellowCards'], ['reds', 'redCards'], ['cleanSheets', 'cleanSheet'], ['saves', 'saves']];
const SOMETIMES: Array<[Count, string]> = [['passes', 'totalPasses'], ['passesOk', 'accuratePasses'], ['tackles', 'totalTackles'], ['keyPasses', 'shotAssists']];
/** How much more or less of a thing is counted in life than in the game, for each sort of player. */
export type Scale = Record<string, number>;

export const clubIn = (pack: Pack, team: string): string => pack.ours[team] ?? `t${team}`;
/** One season at one club. */
export function lineOf(p: Player, s: Written, pack: Pack, scale: Scale): SeasonLine {
  const at = reader(pack)(s), g = groupIn(p), mins = at('minutes'), n = mins / 90, x = traits(p, p.skills, 0.58, 0.58), usual = (k: Count): number => n * expected(FORM, g, k, x) * (scale[g + k] ?? 1);
  const l = { season: seasonIn(s[1]), club: clubIn(pack, s[2]), ...Object.fromEntries(COUNTS.map((k) => [k, 0])), apps: 0, mins: 0, rating: 0 } as unknown as SeasonLine;
  for (const [k, c] of ALWAYS) (l[k] as number) = Math.round(at(c));
  if (g !== 'GK') l.saves = 0;
  l.apps = Math.max(l.apps, mins ? 1 : 0);
  // a defender's share of a clean sheet is only his if he played in it
  for (const [k, c] of SOMETIMES) l[k] = Math.round(whole(s) || (g === 'GK' && at(c) > 5 * n) ? at(c) : usual(k));
  l.passesOk = Math.min(l.passes, l.passesOk); l.keyPasses = Math.max(l.keyPasses, l.assists);
  l.takeOns = Math.round(usual('takeOns')); l.takeOnsOk = Math.min(l.takeOns, Math.round(usual('takeOnsOk')));
  // chances: as good as men like him get, pulled a little toward what he scored
  const each = clamp(expected(FORM, g, 'xg', x) / Math.max(1e-6, expected(FORM, g, 'shots', x)), 0.02, 0.35), pens = 0.78 * at('penaltyKickShots');
  l.xg = r2(Math.max(0, 0.65 * each * (l.shots - at('penaltyKickShots')) + 0.35 * (l.goals - at('penaltyKickGoals'))) + pens);
  const plain = FORM[g].rating, usualRating = clamp(plain.a + x.reduce((a, v, i) => a + v * plain.b[i]!, 0), plain.lo, plain.hi), over = (k: Count): number => (l[k] - usual(k)) / Math.max(1, n);
  l.rating = n ? r2(clamp(usualRating + (n / (n + 6)) * (0.7 * over('goals') + 0.5 * over('assists') + 0.06 * over('shots') + 0.1 * over('keyPasses') + 0.05 * over('tackles')), 5.6, 7.9)) : 0;
  l.motm = Math.min(l.apps, Math.round(usual('motm') * Math.exp(1.6 * (l.rating - usualRating))));
  return l;
}
export const pastOf = (p: Player, m: PackMan, pack: Pack, scale: Scale): SeasonLine[] => m.seasons.filter((s) => seasonIn(s[1]) <= 0).map((s) => lineOf(p, s, pack, scale)).sort((a, b) => a.season - b.season);

/** The figures of the analysis room that are published, and what they are called there. */
const SAME: Array<[(typeof COLS)[number], string, full: boolean]> = [
  ['goals', 'totalGoals', false], ['shots', 'totalShots', false], ['onTarget', 'shotsOnTarget', false], ['assists', 'goalAssists', false], ['offsides', 'offsides', false], ['fouls', 'foulsCommitted', false], ['fouled', 'foulsSuffered', false], ['saves', 'saves', false],
  ['keyPasses', 'shotAssists', true], ['passes', 'totalPasses', true], ['passesOk', 'accuratePasses', true], ['tackles', 'totalTackles', true], ['tacklesOk', 'effectiveTackles', true], ['interceptions', 'interceptions', true], ['blocks', 'blockedShots', true], ['clearances', 'totalClearance', true], ['crosses', 'totalCrosses', true], ['crossesOk', 'accurateCrosses', true], ['through', 'totalThroughBalls', true],
];
const AT = Object.fromEntries(COLS.map((c, i) => [c, i])) as Record<(typeof COLS)[number], number>;
/** What moves with what: if he shot twice as often in life, his chances and his shots from range double too. */
const WITH: Array<[string, string[]]> = [['shots', ['xg', 'farShots', 'close', 'range', 'head', 'closed', 'headed', 'ranged']], ['passes', ['progressive', 'switches', 'firstTime', 'fwd', 'far', 'len', 'kept', 'touches']], ['keyPasses', ['xa', 'threat']], ['saves', ['stopped', 'tested', 'faced', 'conceded']]];

export const lastYear = (m: PackMan): Written[] => m.seasons.filter((s) => s[1] === 2025);
/** His season in the analysis room, from one that was played with him in it: as many minutes as he really had, and the real count of everything that is published. */
export function tallyFor(t: Tally, rows: Written[], pack: Pack): Tally | null {
  const sum = (c: string, ok = rows): number => ok.reduce((a, s) => a + reader(pack)(s)(c), 0), mins = sum('minutes'), full = rows.filter(whole), counted = sum('minutes', full);
  if (mins < 1 || !t.n[AT.mins]) return null;
  const f = mins / t.n[AT.mins]!, k: Row = COLS.map(() => 1), set = (c: (typeof COLS)[number], real: number): void => { const was = (t.n[AT[c]] ?? 0) * f; k[AT[c]] = was > 0 ? real / was : 0; };
  const n: Row = t.n.map((v) => v * f), q: Row = t.q.map((v) => v * f);
  for (const [c, from, needs] of SAME) { if (needs && counted < 0.5 * mins) continue; const real = needs ? (sum(from, full) * mins) / counted : sum(from); set(c, real); if (k[AT[c]] === 0 && real > 0) { n[AT[c]] = real; q[AT[c]] = (real * 90) / mins; } }
  for (const [lead, rest] of WITH) for (const c of rest) k[AT[c as (typeof COLS)[number]]] = k[AT[lead as (typeof COLS)[number]]]!;
  const apps = Math.max(1, sum('appearances')); set('apps', apps); k[AT.topN] = k[AT.apps]!; k[AT.top] = k[AT.apps]!; k[AT.rating] = k[AT.apps]!; k[AT.starts] = 1;
  const round = (v: number): number => Math.round(v * 1000) / 1000, out = { n: n.map((v, i) => round(k[i] === 0 ? (t.n[i] ? 0 : v) : v * k[i]!)), q: q.map((v, i) => round(k[i] === 0 ? (t.n[i] ? 0 : v) : v * k[i]! ** 2)) };
  out.n[AT.mins] = Math.round(mins); out.n[AT.apps] = apps; out.n[AT.starts] = Math.min(apps, Math.round(mins / 84)); out.n[AT.valued] = out.n[AT.mins]!;
  for (const c of ['goals', 'shots', 'onTarget', 'assists', 'saves', 'passes', 'passesOk', 'tackles', 'tacklesOk', 'keyPasses', 'interceptions', 'blocks', 'clearances', 'crosses', 'crossesOk', 'takeOns', 'takeOnsOk', 'aerials', 'aerialsOk', 'fouls', 'fouled', 'offsides', 'touches'] as const) out.n[AT[c]] = Math.round(out.n[AT[c]]!);
  return out;
}
