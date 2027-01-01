/**
 * What the assistant thinks, and how he puts it.
 *
 * He plays each plan out in his head many times (real matches in the real
 * engine), and `judge` boils them down to a handful of facts with a sense of
 * how sure he can be. `speak` turns those facts into his words. Nothing in the
 * words is made up: a line is only there if the matches showed it. The two are
 * kept apart so that something cleverer could do the talking one day.
 */
import type { Side, Tactic } from '../engine/types.ts';
import type { Staff } from '../world/staff.ts';
import type { Glimpse, Op } from './live.ts';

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

/** The numbers under his advice, for a manager who would sooner judge for himself. */
export interface Figures {
  plans: Array<{ plan: number; matches: number; win: number; level: number; lose: number; made: number; allowed: number; /** what our men have left, 0 to 1 */ legs: number; /** points a match against what we do now, and how far out that could easily be */ gain: number; give: number }>;
  /** under the plan he picked: expected goals a match, substitutes too, and what our men on the pitch have left */
  ours: Array<{ id: string; xg: number; legs: number | null }>;
  theirs: Array<{ id: string; xg: number }>;
}
export function figures(seen: Glimpse[][], sc: Scene, pick: number): Figures {
  const me = sc.side, it = 1 - me, lead = sc.score[me] - sc.score[it]!, avg = (gs: Glimpse[], f: (g: Glimpse) => number): number => mean(gs.map(f));
  const left = (gs: Glimpse[], id: string): number => mean(gs.filter((g) => id in g.legs).map((g) => g.legs[id]!)), pts = seen.map((gs) => gs.map((g) => worth(lead, g.xg[me], g.xg[it]!, sc.knockout)));
  const best = seen[pick]!, mine = shooters(best, sc, true).map((x) => ({ id: x.id, xg: x.v })), quiet = sc.ours.filter((id) => !mine.some((x) => x.id === id)).map((id) => ({ id, xg: 0 })), hard = studied(seen);
  return {
    plans: seen.map((gs, plan) => {
      const o = gs.map((g) => odds(lead, g.xg[me], g.xg[it]!)), from = hard?.plan === plan ? hard.skip : 0, v = versus(pts[plan]!.slice(from), pts[0]!.slice(from));
      return { plan, matches: gs.length, win: mean(o.map((x) => x.win)), level: mean(o.map((x) => x.level)), lose: mean(o.map((x) => x.lose)), made: avg(gs, (g) => g.xg[me]), allowed: avg(gs, (g) => g.xg[it]!), legs: mean(sc.ours.map((id) => left(gs, id)).filter((x) => x > 0)), gain: plan ? v.d : 0, give: plan ? 2 * v.se : 0 };
    }),
    ours: [...mine, ...quiet].map((x) => ({ ...x, legs: sc.ours.includes(x.id) ? left(best, x.id) : null })), theirs: shooters(best, sc, false).map((x) => ({ id: x.id, xg: x.v })),
  };
}

// ── How he puts it ──────────────────────────────────────────────────────────

export interface Speech {
  /** what he would do */
  say: string;
  /** why, and what else is on his mind */
  because: string[];
  /** a line on each of the other plans */
  others: Array<{ plan: number; text: string }>;
}
type Said = Record<Staff['manner'], string[]>;

const CLEAR: Said = {
  warm: ['I have been turning this over, gaffer, and I really think we should {plan}.', 'Trust me on this one: we should {plan}.'],
  blunt: ['We should {plan}. I would not think twice.', 'Change it. We should {plan}.'],
  dry: ['I would {plan}. I do not often say that so plainly.', 'If anyone asks, it was my idea: we should {plan}.'],
  keen: ['I can see it, gaffer! We should {plan}!', 'Let them have it. We should {plan}, no question!'],
};
const LEAN: Said = {
  warm: ['I have a feeling we would do a bit better if we {plan}. Your call, though.', 'It is close, but I would be tempted to {plan}.'],
  blunt: ['Just about, I would {plan}. Not by much.', 'It is tight. Push me and I say we should {plan}.'],
  dry: ['On balance, and only on balance, I would {plan}.', 'I would {plan}. I would not bet the house on it.'],
  keen: ['I fancy it if we {plan}! Not certain, but I fancy it.', 'Something tells me we should {plan}.'],
};
const KEEP: Said = {
  warm: ['Leave it as it is, gaffer. You have got this one right.', 'I would not touch a thing. The lads know what they are doing.'],
  blunt: ['Leave it alone. Anything else makes us worse.', 'Do not change it. This is our best way.'],
  dry: ['We have it right, which worries me. Leave it be.', 'For once I have nothing to add. Keep it as it is.'],
  keen: ['This is the one, gaffer! Do not change a thing!', 'We are set up right. Let us get on with it!'],
};
const SOFT: Said = {
  warm: ['I went through a few ideas and kept coming back to ours. Stay with it, gaffer.', 'I would stick with what we have. Nothing else looked better to me.'],
  blunt: ['Nothing better out there. Stay as we are.', 'I would leave it. The other ideas are no improvement.'],
  dry: ['I looked for something better and did not find it. Stay as we are.', 'I had other ideas. Ours was still the best of them, just about.'],
  keen: ['I had a few ideas, but ours is still the one I like! Stick with it.', 'I would stay as we are, gaffer. Let us just do it well!'],
};
const EVEN: Said = {
  warm: ['Honestly, I cannot split them. I would stay with what we have and trust the lads.', 'There is not much in it. Go with your own eyes on this one.'],
  blunt: ['No difference worth talking about. Stay as we are.', 'I cannot tell you one is better. So leave it.'],
  dry: ['I could argue it any way you like, which tells you something. Stay as we are.', 'Nothing I would swear to. I would leave it.'],
  keen: ['Any of them could work! I would stay as we are and go at it properly.', 'I keep changing my mind, gaffer. Let us stay as we are.'],
};
/** the most he hopes for, and what that sounds like: before the match, then during it */
const HOPE: Array<[number, string, string]> = [
  [0.7, 'They are better than us, so a point would be a good day.', 'We need something special from here.'],
  [1.15, 'It will be hard. We will have to take what comes.', 'It is slipping away from us, but it is not gone.'],
  [1.6, 'It could go either way.', 'This could still go either way.'],
  [2.05, 'We are a little better than they are, if we show it.', 'We are in a good place. Now finish it.'],
  [3.1, 'We should win this.', 'This is ours to throw away.'],
];

const fill = (t: string, x: Record<string, string>): string => t.replace(/\{(\w+)\}/g, (_, k: string) => x[k] ?? '');
/** What a plan changed, in a sentence. Null if he could see no difference. */
function effect(c: Change): string | null {
  const { made: m, allowed: a } = c;
  const s = m > 0 && a < 0 ? 'We make more and they get less.' : m > 0 && a > 0 ? 'We make more, but so do they.' : m < 0 && a < 0 ? 'It is quieter at both ends.' : m < 0 && a > 0 ? 'We make less and they get more.'
    : m > 0 ? 'We make more chances.' : m < 0 ? 'We make fewer chances.' : a > 0 ? 'They get more chances at our end.' : a < 0 ? 'They get fewer chances at our end.' : null;
  const l = c.legs < 0 ? 'It takes more out of our legs.' : c.legs > 0 ? 'It saves our legs.' : null;
  return s && l ? `${s} ${l}` : s ?? l;
}

/** `turn` picks between ways of saying the same thing, so that he does not repeat himself every week. */
export function speak(v: Verdict, plans: Plan[], sc: Scene, s: Staff, turn: number): Speech {
  const from = (v.pick > 0 ? (v.sure === 'clear' ? CLEAR : LEAN) : v.sure === 'clear' ? KEEP : v.sure === 'lean' ? SOFT : EVEN)[s.manner];
  const name = plans[v.pick]!.name, who = (id: string): string => sc.names[id] ?? '';
  const because: string[] = [], live = sc.minute > 0;
  if (v.pick > 0) { const e = effect(v.change[v.pick]!); if (e) because.push(e); }
  because.push(HOPE.find((h) => v.hope <= h[0])![live ? 2 : 1]);
  if (v.danger) because.push(`Watch ${who(v.danger)}. More of their chances fall to him than to anybody.`);
  if (v.hero) because.push(`Look for ${who(v.hero)}. He is the one our chances keep falling to.`);
  if (v.spent.length) because.push(`${v.spent.map(who).join(' and ')} will not have much left ${live && sc.minute >= 70 ? 'by the end' : 'in the last twenty minutes'}. Have somebody ready.`);
  const others = plans.flatMap((_, i) => (i === v.pick ? [] : [{ plan: i, text: i === 0 ? v.sure === 'clear' ? 'What we do now. I think we can do better.' : 'What we do now. It would still do a job.' : effect(v.change[i]!) ?? 'I do not see it changing much.' }]));
  return { say: fill(from[turn % from.length]!, { plan: name[0]!.toLowerCase() + name.slice(1) }), because, others };
}
