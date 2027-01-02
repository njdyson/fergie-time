/**
 * Published ratings say how good a man is at each thing, not how he plays. What he has really done in
 * matches does: how often he shoots, sets others up, passes, tackles and is booked, beside men like him.
 * From what the game gives men of every sort (src/world/past.data.ts), this finds the smallest change to
 * his nature, and a smaller one to his skills, that would have him differ from them by as much in here.
 * It never changes how good he is overall.
 */
import { clamp } from '../../src/engine/pitch.ts';
import { levelFor } from '../../src/world/clubs.ts';
import { FORM } from '../../src/world/past.data.ts';
import { groupIn, traits, type Count } from '../../src/world/past.ts';
import { MIND_KEYS, rate, SKILL_KEYS, type Player } from '../../src/world/player.ts';
import type { SkillKey } from '../../src/engine/types.ts';
import type { Pack, PackMan, Row } from './pack.ts';
import { settle, type Seated } from './seat.ts';

const KEEPER = new Set<SkillKey>(['reflexes', 'handling', 'command', 'oneOnOne', 'kicking']);
/** What is compared, and how it is counted in the file. Penalties say who takes them, not how he plays. */
export const SIGNS: Array<[Count, (at: (k: string) => number) => number, full: boolean]> = [
  ['goals', (at) => at('totalGoals') - at('penaltyKickGoals'), false], ['assists', (at) => at('goalAssists'), false], ['shots', (at) => at('totalShots') - at('penaltyKickShots'), false], ['keyPasses', (at) => at('shotAssists'), true],
  ['passes', (at) => at('totalPasses'), true], ['passesOk', (at) => at('accuratePasses'), true], ['tackles', (at) => at('totalTackles'), true], ['yellows', (at) => at('yellowCards'), false],
];
const AGO: Record<number, number> = { 2026: 1, 2025: 0.9, 2024: 0.5, 2023: 0.25 };
export const reader = (pack: Pack) => { const i = Object.fromEntries(pack.cols.map((c, n) => [c, 3 + n])); return (s: Row) => (k: string): number => s[i[k]!] as number; };
export const whole = (s: Row): boolean => s[s.length - 1] === 1;
const bucket = (league: string): string => (league === 'eng.1' || league === 'eng.2' ? league : 'away');

interface Seen { n: number; /** minutes, and the same counted by which league they were in */ m: number; in: Record<string, number> }
/** What he has done lately, the latest counting most. */
export function seenOf(m: PackMan, pack: Pack): Partial<Record<Count, Seen>> {
  const read = reader(pack), out: Partial<Record<Count, Seen>> = {};
  for (const s of m.seasons) {
    const k = AGO[s[1]], at = read(s), mins = at('minutes');
    if (!k || !mins) continue;
    for (const [c, of, full] of SIGNS) { if (full && !whole(s)) continue; const o = (out[c] ??= { n: 0, m: 0, in: {} }), b = bucket(s[0]); o.n += k * of(at); o.m += k * mins; o.in[b] = (o.in[b] ?? 0) + k * mins; }
  }
  return out;
}
const solve = (A: number[][], b: number[]): number[] => {
  const n = b.length, M = A.map((r, i) => [...r, b[i]!]);
  for (let i = 0; i < n; i++) { let p = i; for (let j = i + 1; j < n; j++) if (Math.abs(M[j]![i]!) > Math.abs(M[p]![i]!)) p = j; [M[i], M[p]] = [M[p]!, M[i]!]; for (let j = 0; j < n; j++) if (j !== i) { const f = M[j]![i]! / M[i]![i]!; for (let k = i; k <= n; k++) M[j]![k]! -= f * M[i]![k]!; } }
  return M.map((r, i) => r[n]! / r[i]!);
};
/** How far his nature and his skills may reasonably be from what the ratings say. */
const MAY = { mind: 0.22, skill: 0.035 };
export interface Gap { id: string; c: Count; /** how far he is from men like him, as a share, in life and as the game would have him */ life: number; here: number; sure: number }

/** `played` is how each man's rates came out when the season was played, if it has been: then only what was still out is put right. */
export function fitNatures({ w, who }: Seated, pack: Pack, played?: Map<string, Partial<Record<Count, { n: number; m: number }>>>): Gap[] {
  const mid = ([0, 1] as const).map((d) => { const cs = w.clubs.filter((c) => c.div === d); return cs.reduce((a, c) => a + levelFor(c.rep), 0) / cs.length; }), club = new Map(w.clubs.flatMap((c) => c.squad.map((id) => [id, c] as const)));
  const men = [...who].map(([id, m]) => ({ p: w.players[id]!, m, seen: seenOf(m, pack) })).filter((x) => x.p && x.m.pos[0] !== 'GK'), gaps: Gap[] = [];
  const x = new Map(men.map(({ p }) => { const c = club.get(p.id)!; return [p.id, traits(p, p.skills, levelFor(c.rep), mid[c.div]!)]; })), line = (p: Player, c: Count): number => { const s = FORM[groupIn(p)][c], t = x.get(p.id)!; return s.a + t.reduce((a, v, i) => a + v * s.b[i]!, 0); };
  const want = new Map<string, Array<{ c: Count; gap: number; sure: number }>>();
  for (const g of new Set(men.map((q) => groupIn(q.p)))) for (const [c] of SIGNS) {
    const here = men.filter((q) => groupIn(q.p) === g && q.seen[c]?.m), t2 = Math.max(0.12, FORM[g][c].t) ** 2 + 0.06;
    const game = (p: Player): number => { const l = line(p, c), q = played?.get(p.id)?.[c]; if (!q || !q.m) return l; const e = (Math.exp(l) * q.m) / 90, k = 1 / t2; return l + Math.log((q.n + k) / (e + k)); };
    // men like him: those who played in the same league, in the same sort of position
    const by = new Map<string, { n: number; m: number; l: number }>();
    for (const q of here) for (const [b, m] of Object.entries(q.seen[c]!.in)) { const o = by.get(b) ?? { n: 0, m: 0, l: 0 }; o.n += (q.seen[c]!.n * m) / q.seen[c]!.m; o.m += m; o.l += m * game(q.p); by.set(b, o); }
    for (const q of here) {
      const s = q.seen[c]!; let usual = 0, like = 0;
      for (const [b, m] of Object.entries(s.in)) { const o = by.get(b)!; usual += (m / s.m) * (o.n / o.m); like += (m / s.m) * (o.l / o.m); }
      const e = usual * s.m, k = 1 / t2, life = Math.log((s.n + k) / (e + k)), here_ = game(q.p) - like, sure = e / (e + k);
      want.set(q.p.id, [...(want.get(q.p.id) ?? []), { c, gap: life - sure * here_, sure }]); gaps.push({ id: q.p.id, c, life, here: here_, sure });
    }
  }
  for (const { p } of men) {
    const ws = want.get(p.id); if (!ws) continue;
    const level = rate(p), skills = SKILL_KEYS.filter((k) => !KEEPER.has(k)), n = skills.length, may = [...skills.map(() => MAY.skill ** 2), ...MIND_KEYS.map(() => MAY.mind ** 2)];
    const weight = skills.map((k) => { const q = { ...p.skills }; q[k] += 0.01; return (rate({ skills: q, pos: p.pos }) - level) * 100; });
    const rows = [...ws.map(({ c }) => FORM[groupIn(p)][c].b.slice(0, n + MIND_KEYS.length)), [...weight, ...MIND_KEYS.map(() => 0)]], r = [...ws.map((q) => q.gap), 0], loose = [...ws.map((q) => 0.03 / Math.max(0.05, q.sure)), 1e-7];
    const K = rows.map((a, i) => rows.map((b, j) => a.reduce((s, v, k) => s + v * may[k]! * b[k]!, 0) + (i === j ? loose[i]! : 0))), y = solve(K, r), d = may.map((v, k) => v * rows.reduce((s, a, i) => s + a[k]! * y[i]!, 0));
    skills.forEach((k, i) => { p.skills[k] = clamp(p.skills[k] + clamp(d[i]!, -0.08, 0.08), 0.03, 0.98); });
    MIND_KEYS.forEach((k, i) => { p.mind[k] = clamp(p.mind[k] + clamp(d[n + i]!, -0.35, 0.35), 0.05, 0.95); });
    settle(p, level);
  }
  return gaps;
}
