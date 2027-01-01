/**
 * Weighing plans up by playing each out many times. The assistant used to advise like this. Now he goes by the
 * figures anybody can see (src/talk), and this is kept to measure advice against: see docs/SKILL.md.
 */
import type { Side, Tactic } from '../src/engine/types.ts';
import type { Staff } from '../src/world/staff.ts';
import type { Glimpse, Op } from '../src/match/live.ts';

/** `dir` is how adventurous the plan is next to what we do now, -1 to 1. */
export interface Plan { key: string; name: string; dir: number; tactic: Tactic | null }
/** Play one imagined match. The same seed is the same evening. */
export type Imagine = (seed: string, tactic: Tactic | null) => Promise<Glimpse>;
export interface Scene {
  side: Side;
  /** the score already on the board, home first */
  score: [number, number];
  knockout: boolean;
  /** minutes played, 0 before kick-off */
  minute: number;
  /** ids of my men on the pitch, and of theirs */
  ours: string[]; theirs: string[];
  /** everybody on my team sheet, bench included */
  squad: string[];
  names: Record<string, string>;
}

/** In his head somebody sensible makes the changes, whoever does it on the day. */
export const headOps = (side: Side, tactic: Tactic | null): Op[] => [{ kind: 'auto', side, auto: true }, ...(tactic ? [{ kind: 'tactic' as const, side, tactic }] : [])];

/** Play every plan out a few times, then settle on ours and the best of the others and think harder about those two. */
export async function imagine(plans: Plan[], play: Imagine, sc: Scene, s: Staff): Promise<Glimpse[][]> {
  const seen: Glimpse[][] = plans.map(() => []);
  const go = async (which: number[], from: number, to: number): Promise<void> => {
    await Promise.all(which.flatMap((i) => Array.from({ length: to - from }, (_, k) => play(`head-${from + k}`, plans[i]!.tactic).then((g) => { seen[i]![from + k] = g; }))));
  };
  // a better assistant has thought about it for longer
  const first = 6, last = first + Math.round(8 + 16 * s.eye);
  await go(plans.map((_, i) => i), 0, first);
  await go([0, judge(plans, seen, sc, s).rival], first, last);
  return seen;
}

// ── What he makes of it ─────────────────────────────────────────────────────

export type Sure = 'clear' | 'lean' | 'even';
export interface Change { made: number; allowed: number; legs: number }
export interface Verdict {
  /** index of the plan he would go with; 0 is what we do now */
  pick: number;
  /** the best of the others */
  rival: number;
  /** how sure he is that `pick` beats the alternative */
  sure: Sure;
  /** points he expects from the plan he picked, 0 to 3 */
  hope: number;
  /** for each plan, what it changes: -1 less, 0 about the same, 1 more */
  change: Change[];
  /** ours who will be spent, worst first */
  spent: string[];
  /** the man most of their chances fall to, if there is one, and the same for us */
  danger: string | null; hero: string | null;
}

const mean = (xs: number[]): number => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);
/** Mean difference between two plans over the evenings both were played on, and how many standard errors that is. */
function versus(a: number[], b: number[]): { d: number; z: number; se: number } {
  const n = Math.min(a.length, b.length), ds = Array.from({ length: n }, (_, i) => a[i]! - b[i]!), d = mean(ds);
  if (n < 3) return { d, z: 0, se: Infinity };
  const se = Math.sqrt(ds.reduce((s, x) => s + (x - d) ** 2, 0) / (n - 1) / n);
  return { d, z: d / Math.max(se, 1e-6), se };
}
const few = (rate: number): number[] => { const out = [Math.exp(-rate)]; for (let k = 1; k < 10; k++) out.push((out[k - 1]! * rate) / k); return out; };
/**
 * What a match was worth, from the chances and not the goals that happened to
 * go in. That steadies it: one evening tells you as much as five results would.
 */
export function worth(lead: number, us: number, them: number, knockout: boolean): number {
  const o = odds(lead, us, them);
  return 3 * o.win + (knockout ? 1.5 : 1) * o.level;
}
/** How often chances like these win it, leave it level or lose it. */
export function odds(lead: number, us: number, them: number): { win: number; level: number; lose: number } {
  const a = few(us), b = few(them), o = { win: 0, level: 0, lose: 0 };
  for (let i = 0; i < a.length; i++) for (let j = 0; j < b.length; j++) { const d = lead + i - j; o[d > 0 ? 'win' : d === 0 ? 'level' : 'lose'] += a[i]! * b[j]!; }
  const all = o.win + o.level + o.lose;
  return { win: o.win / all, level: o.level / all, lose: o.lose / all };
}
const sign = (x: { d: number; z: number }, least: number): number => (Math.abs(x.d) >= least && Math.abs(x.z) >= 1.3 ? Math.sign(x.d) : 0);

/**
 * The idea that looked best after the first few evenings looked good partly by luck. So once he has thought harder
 * about one, only the evenings since count for it. Says which plan that was, and how many evenings to leave out.
 */
function studied(seen: Glimpse[][]): { plan: number; skip: number } | null {
  const skip = Math.min(...seen.map((g) => g.length)), plan = seen.findIndex((g, i) => i > 0 && g.length > skip);
  return plan > 0 && seen[plan]!.length - skip >= 3 ? { plan, skip } : null;
}

export function judge(plans: Plan[], seen: Glimpse[][], sc: Scene, s: Staff): Verdict {
  const me = sc.side, it = 1 - me, lead = sc.score[me] - sc.score[it]!, hard = studied(seen);
  const pts = seen.map((gs) => gs.map((g) => worth(lead, g.xg[me], g.xg[it]!, sc.knockout)));
  const fresh = (g: Glimpse): number => mean(sc.ours.filter((id) => id in g.legs).map((id) => g.legs[id]!));
  const vs = plans.map((p, i) => { const from = hard?.plan === i ? hard.skip : 0, x = versus(pts[i]!.slice(from), pts[0]!.slice(from)); return { ...x, liked: x.d + 0.16 * (s.bold - 0.5) * p.dir }; });
  let rival = hard?.plan ?? 1;
  if (!hard) vs.forEach((x, i) => { if (i > 0 && x.liked > vs[rival]!.liked) rival = i; });
  const r = vs[rival]!, sure: Sure = r.liked > 0.12 ? (r.z > 2.2 && r.d > 0.2 ? 'clear' : r.z > 0.9 ? 'lean' : 'even') : r.z < -1.3 && r.d < -0.12 ? 'clear' : r.d < -0.06 ? 'lean' : 'even';
  const pick = r.liked > 0.12 && sure !== 'even' ? rival : 0;
  const change = seen.map((gs): Change => {
    const f = (get: (g: Glimpse) => number, least: number): number => sign(versus(gs.map(get), seen[0]!.map(get)), least);
    return { made: f((g) => g.xg[me], 0.12), allowed: f((g) => g.xg[it]!, 0.12), legs: f(fresh, 0.02) };
  });
  const mine = seen[pick]!, legs = sc.ours.map((id) => ({ id, v: mean(mine.filter((g) => id in g.legs).map((g) => g.legs[id]!)) }));
  const main = (us: boolean): string | null => {
    const t = shooters(mine, sc, us), all = t.reduce((a, x) => a + x.v, 0);
    return t[0] && (us ? sc.ours : sc.theirs).includes(t[0].id) && all > 0.25 && t[0].v > 0.3 * all && t[0].v > 1.35 * (t[1]?.v ?? 0) ? t[0].id : null;
  };
  return { pick, rival, sure, hope: mean(pts[pick]!), change, spent: legs.filter((x) => x.v > 0 && x.v < SPENT).sort((a, b) => a.v - b.v).slice(0, 2).map((x) => x.id), danger: main(false), hero: main(true) };
}
const SPENT = 0.5;
/** Who the chances fell to on one side, substitutes too, most first. */
function shooters(gs: Glimpse[], sc: Scene, us: boolean): Array<{ id: string; v: number }> {
  const ids = [...new Set(gs.flatMap((g) => Object.keys(g.by)))].filter((id) => sc.squad.includes(id) === us);
  return ids.map((id) => ({ id, v: mean(gs.map((g) => g.by[id] ?? 0)) })).sort((a, b) => b.v - a.v);
}
