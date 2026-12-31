/**
 * Do identical teenagers become different footballers?  node lab/twins.ts [twins] [matches together]
 *
 * One 18-year-old midfielder is copied. Each copy spends a season at a different club: other team-mates, another
 * style, other afternoons. Then every copy is put into the same side against the same opponents, and we count what
 * he does. Copies who never went anywhere show how much of the difference is only luck.
 */
import { isMainThread } from 'node:worker_threads';
import { runAll } from './pool.ts';
import { labMatch, labTeam } from './setup.ts';
import { makeRng, pick } from '../src/engine/rng.ts';
import { FORMATIONS } from '../src/engine/roles.ts';
import { HABITS, type MatchSetup } from '../src/engine/types.ts';
import { SCHOOLS } from '../src/world/clubs.ts';
import { commonLesson, takeHome } from '../src/world/learning.ts';
import { blankTrace, makePlayer, type Player, type Trace } from '../src/world/player.ts';
import type { Report } from '../src/world/report.ts';
import { runMatch } from '../src/world/run.ts';

export const job = (m: MatchSetup): Report => runMatch(m);
export const count = (m: MatchSetup): Trace => runMatch(m).lines.find((l) => l.id === 'twin')?.trace ?? blankTrace();
if (isMainThread) {
  const N = Number(process.argv[2] ?? 12), K = Number(process.argv[3] ?? 40), ROUNDS = 34, r = makeRng('twins');
  const kid = makePlayer(r, { level: 0.62, pos: 'CM', age: 18 }); kid.id = 'twin'; kid.habits = HABITS.map(() => 0);
  const names = Object.keys(SCHOOLS), forms = Object.keys(FORMATIONS).filter((f) => FORMATIONS[f]!.some((s) => s.pos === 'CM'));
  const place = (seed: string, school: string, p: Player): ReturnType<typeof labTeam> => {
    const t = labTeam(seed, 0.62, pick(makeRng(seed), forms), SCHOOLS[school]!.t), i = t.tactic.slots.findIndex((s) => s.pos === 'CM');
    t.xi[i] = { ...structuredClone(p), num: 8 }; t.autoManage = false; return t;
  };
  // everyone keeps his own habits between matches, as in a career
  const kids = Array.from({ length: N }, () => structuredClone(kid)), homes = kids.map((k, i) => place(`club${i}`, names[i % names.length]!, k)), foes = kids.map((_, i) => labTeam(`foe${i}`, 0.62, pick(r, Object.keys(FORMATIONS)), SCHOOLS[names[(i * 3 + 1) % names.length]!]!.t));
  for (let round = 0; round < ROUNDS; round++) {
    const ms = homes.map((h, i) => labMatch(`tw${round}-${i}`, h, foes[(i + round) % N]!)), reps = await runAll<MatchSetup, Report>(import.meta.url, 'job', ms);
    // the shared lesson is worked out over every man on every pitch, twins included under names of their own
    const all: Record<string, Player> = {}; reps.forEach((rep, i) => { for (const l of rep.lines) if (l.id === 'twin') l.id = `twin${i}`; for (const q of [...ms[i]!.home.xi, ...ms[i]!.home.bench, ...ms[i]!.away.xi, ...ms[i]!.away.bench]) all[q.id === 'twin' ? `twin${i}` : q.id] = q as Player; });
    const common = commonLesson(all, reps), next = new Map<string, number[]>();
    for (const rep of reps) for (const l of rep.lines) next.set(l.id, takeHome(all[l.id]!, l, common));
    for (const [id, h] of next) all[id]!.habits = h;
    homes.forEach((h, i) => { kids[i]!.habits = h.xi.find((p) => p.id === 'twin')!.habits.slice(); });
  }
  console.log(`After ${ROUNDS} matches apart (habits, -1 to 1):\n${'club style'.padEnd(18)}${HABITS.map((h) => h.slice(0, 8).padStart(9)).join('')}`);
  kids.forEach((k, i) => console.log(SCHOOLS[names[i % names.length]!]!.name.padEnd(18) + k.habits.map((h) => h.toFixed(2).padStart(9)).join('')));

  const KEYS = ['short', 'long', 'through', 'switch', 'carry', 'takeOn', 'shootBox', 'shootFar'] as const;
  const trial = async (who: Player[], tag: string): Promise<number[][][]> => {
    const args = who.flatMap((p, i) => Array.from({ length: K }, (_, m) => labMatch(`${tag}${i}-${m}`, place('neutral', names[0]!, p), labTeam(`rival${m % 10}`, 0.62))));
    const out = await runAll<MatchSetup, Trace>(import.meta.url, 'count', args);
    return who.map((_, i) => [0, 1].map((half) => { const ts = out.slice(i * K, i * K + K).filter((_, m) => m % 2 === half), n = ts.reduce((a, t) => a + t.n, 0); return KEYS.map((k) => (100 * ts.reduce((a, t) => a + t[k], 0)) / n); }));
  };
  const corr = (a: number[], b: number[]): number => { const m = (x: number[]): number => x.reduce((p, q) => p + q, 0) / x.length, A = m(a), B = m(b); let s = 0, x = 0, y = 0; for (let i = 0; i < a.length; i++) { s += (a[i]! - A) * (b[i]! - B); x += (a[i]! - A) ** 2; y += (b[i]! - B) ** 2; } return s / Math.sqrt(x * y || 1); };
  for (const [tag, who] of [['The twins', kids], ['Untouched copies', kids.map(() => structuredClone(kid))]] as const) {
    const t = await trial(who, tag);
    console.log(`\n${tag} in the same side, ${K} matches each. Share of his actions, lowest and highest twin, and how far two halves of the matches agree (1 = the difference is him, 0 = luck):`);
    KEYS.forEach((k, j) => { const all = t.map((h) => (h[0]![j]! + h[1]![j]!) / 2); console.log(`  ${k.padEnd(9)} ${Math.min(...all).toFixed(1).padStart(5)}% to ${Math.max(...all).toFixed(1).padStart(5)}%   ${corr(t.map((h) => h[0]![j]!), t.map((h) => h[1]![j]!)).toFixed(2).padStart(6)}`); });
  }
}
