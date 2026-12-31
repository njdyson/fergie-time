/**
 * Reading a footballer. Nothing here is declared by the generator: it looks at
 * what a man actually did on the ball and compares him with others in his
 * position. Two players with the same archetype can read quite differently.
 */
import type { Habit, MindKey, Pos, RoleId, SkillKey } from '../engine/types.ts';
import { HABITS } from '../engine/types.ts';
import { c01, clamp } from '../engine/pitch.ts';
import type { Player, Trace } from './player.ts';

export type Group = 'GK' | 'CB' | 'FB' | 'DM' | 'CM' | 'AM' | 'W' | 'ST';
export const groupOf = (p: Pos): Group => (p === 'LB' || p === 'RB' ? 'FB' : p === 'LM' || p === 'RM' || p === 'LW' || p === 'RW' ? 'W' : p);

const KEYS = ['short', 'long', 'through', 'switch', 'cross', 'carry', 'takeOn', 'shootBox', 'shootFar'] as const;
type Key = (typeof KEYS)[number] | 'high' | 'inside';
export type Norms = Record<Group, Record<Key, { m: number; s: number }>>;

const share = (t: Trace, k: (typeof KEYS)[number]): number => t[k] / Math.max(1, t.n);
const height = (t: Trace): number => t.x / Math.max(1, t.nPos);
/** metres from the touchline toward the middle */
const inside = (t: Trace): number => { const y = t.y / Math.max(1, t.nPos); return y < 34 ? y : 68 - y; };

export function normsOf(players: Iterable<Player>): Norms {
  const acc = {} as Record<Group, Record<string, number[]>>;
  for (const p of players) {
    if (p.trace.n < 60) continue;
    const g = (acc[groupOf(p.pos[0]!)] ??= {});
    for (const k of KEYS) (g[k] ??= []).push(share(p.trace, k));
    (g.high ??= []).push(height(p.trace)); (g.inside ??= []).push(inside(p.trace));
  }
  const out = {} as Norms;
  for (const g of ['GK', 'CB', 'FB', 'DM', 'CM', 'AM', 'W', 'ST'] as Group[]) {
    out[g] = {} as Norms[Group];
    for (const k of [...KEYS, 'high', 'inside'] as Key[]) {
      const xs = acc[g]?.[k] ?? [];
      const m = xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0;
      const s = xs.length > 3 ? Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / xs.length) : 0;
      out[g][k] = { m, s: Math.max(s, k === 'high' || k === 'inside' ? 1.5 : 0.006) };
    }
  }
  return out;
}

export interface Reading { key: Key; z: number; text: string }

const SAY: Record<Key, { hi: string; lo: string; hiFor?: Partial<Record<Group, string>>; loFor?: Partial<Record<Group, string>> }> = {
  short: { hi: 'Keeps it short and simple', lo: 'Rarely settles for the easy ball' },
  long: { hi: 'Goes long at the first chance', lo: 'Hardly ever hits it long', hiFor: { GK: 'Launches it rather than playing out' }, loFor: { GK: 'Plays out from the back, whatever the risk' } },
  through: { hi: 'Always hunting the pass that splits a defence', lo: 'Seldom tries the killer ball' },
  switch: { hi: 'Loves to sweep it from one flank to the other', lo: 'Keeps the play on one side' },
  cross: { hi: 'Gets crosses in at every opportunity', lo: 'Reluctant to cross', loFor: { W: 'Would rather come inside than cross', FB: 'Gets forward but rarely delivers' } },
  carry: { hi: 'Carries the ball forward himself', lo: 'Moves it on instead of running with it', hiFor: { CB: 'Strides out of defence with the ball' } },
  takeOn: { hi: 'Takes people on all afternoon', lo: 'Avoids a one against one' },
  shootBox: { hi: 'Shoots the moment the box opens up', lo: 'Looks for a team-mate when he could shoot', hiFor: { CB: 'A threat in the other box' } },
  shootFar: { hi: 'Shoots on sight from distance', lo: 'Works it into the box before shooting' },
  high: { hi: 'Plays high up for his position', lo: 'Drops deep to find the ball', loFor: { CB: 'Sits deep and protects the space behind' } },
  inside: { hi: 'Drifts into the middle', lo: 'Hugs the touchline' },
};
const CARES: Record<Group, Key[]> = {
  GK: ['long', 'high'], CB: ['short', 'long', 'through', 'carry', 'shootBox', 'high'], FB: ['short', 'long', 'cross', 'carry', 'takeOn', 'high', 'inside', 'switch'],
  DM: ['short', 'long', 'through', 'switch', 'carry', 'shootFar', 'high'], CM: ['short', 'long', 'through', 'switch', 'carry', 'takeOn', 'shootFar', 'shootBox', 'high'],
  AM: ['short', 'through', 'carry', 'takeOn', 'shootFar', 'shootBox', 'high', 'switch'], W: ['cross', 'takeOn', 'shootBox', 'shootFar', 'inside', 'through', 'carry', 'high'],
  ST: ['shootBox', 'shootFar', 'takeOn', 'through', 'high', 'short', 'carry'],
};

export function readings(p: Player, norms: Norms): Reading[] {
  const t = p.trace;
  if (t.n < 90) return [];
  const g = groupOf(p.pos[0]!), nm = norms[g], out: Reading[] = [];
  for (const k of CARES[g]) {
    const v = k === 'high' ? height(t) : k === 'inside' ? inside(t) : share(t, k);
    // a handful of games proves little
    const z = ((v - nm[k].m) / nm[k].s) * (t.n / (t.n + 150));
    if (Math.abs(z) < 0.8) continue;
    const s = SAY[k];
    out.push({ key: k, z, text: z > 0 ? s.hiFor?.[g] ?? s.hi : s.loFor?.[g] ?? s.lo });
  }
  return out.sort((a, b) => Math.abs(b.z) - Math.abs(a.z));
}

/** Fingerprint for the profile chart, 0..1 with 0.5 the norm for the position. */
export function fingerprint(p: Player, norms: Norms): Array<{ key: string; label: string; v: number }> {
  const g = groupOf(p.pos[0]!), nm = norms[g], t = p.trace;
  const L: Record<(typeof KEYS)[number], string> = { short: 'Short passing', long: 'Long balls', through: 'Through balls', switch: 'Switches', cross: 'Crosses', carry: 'Carries', takeOn: 'Take-ons', shootBox: 'Shots in the box', shootFar: 'Shots from range' };
  return KEYS.map((k) => ({ key: k, label: L[k], v: t.n < 20 ? 0.5 : clamp(0.5 + ((share(t, k) - nm[k].m) / nm[k].s) * (t.n / (t.n + 150)) * 0.17, 0.02, 0.98) }));
}

const NATURE: Record<MindKey, [string, string]> = {
  risk: ['Safety first', 'Happy to gamble with the ball'],
  directness: ['Patient, never forces it', 'Always wants to go forward'],
  creativity: ['Plays what he has been told', 'Sees things others do not'],
  dribble: ['Gives it early rather than run with it', 'Wants the ball at his feet'],
  ego: ['Team first, always', 'Thinks he should be the one to finish it'],
  workRate: ['Picks his moments to run', 'Never stops running'],
  discipline: ['Wanders where he fancies', 'Holds his position'],
  aggression: ['Pulls out of the fifty-fifties', 'Goes in hard'],
  tempo: ['Likes to slow it down', 'Moves it on before you can close him'],
  composure: ['Can be rushed into mistakes', 'Calm with a man on his back'],
  nerve: ['Shrinks when it matters most', 'Made for the big moment'],
  temper: ['Nothing ruffles him', 'Short fuse'],
};
/** The strongest sides of his character. Shown only as well as he is known. */
export function nature(p: Player): Array<{ key: MindKey; text: string; w: number }> {
  return (Object.keys(NATURE) as MindKey[]).map((k) => {
    const v = p.mind[k] - 0.5;
    return { key: k, text: NATURE[k][v > 0 ? 1 : 0], w: Math.abs(v) };
  }).filter((x) => x.w > 0.13).sort((a, b) => b.w - a.w);
}
export const natureSeen = (p: Player): number => (p.known > 0.85 ? 5 : p.known > 0.6 ? 3 : p.known > 0.4 ? 2 : p.known > 0.25 ? 1 : 0);

const HABIT_SAY: Record<Habit, [string, string]> = {
  short: ['has gone off the simple pass', 'trusts the simple pass'], long: ['has stopped going long', 'has faith in his long ball'], through: ['has given up on the killer pass', 'believes he can thread it through'],
  switch: ['has stopped switching play', 'likes to change the angle'], cross: ['has lost faith in his crossing', 'fancies his delivery'], carry: ['has become wary of running with it', 'backs himself to carry it'],
  takeOn: ['has gone off taking men on', 'believes he can beat anyone'], shootBox: ['hesitates in front of goal', 'has the scent of goals'], shootFar: ['has been cured of shooting from range', 'thinks he can score from anywhere'],
  hold: ['hates dwelling on the ball', 'likes to put his foot on it'], runBehind: ['has stopped making the run', 'gambles on the run in behind'], dropShort: ['stays away from the ball', 'comes looking for the ball'],
};
/** What experience has taught him so far. */
export function lessons(p: Player): Array<{ habit: Habit; v: number; text: string }> {
  return HABITS.map((h, i) => ({ habit: h, v: p.habits[i]!, text: HABIT_SAY[h][p.habits[i]! > 0 ? 1 : 0] })).filter((x) => Math.abs(x.v) > 0.2).sort((a, b) => Math.abs(b.v) - Math.abs(a.v));
}

/** Two words that a coach would use. */
export function title(p: Player, norms: Norms | null): string {
  const m = p.mind, s = p.skills, g = groupOf(p.pos[0]!);
  const adj = ([
    [m.ego - 0.5, 'Single-minded'], [0.5 - m.ego, 'Unselfish'], [m.workRate - 0.5, 'Tireless'], [0.5 - m.workRate, 'Languid'], [m.temper - 0.52, 'Hot-headed'], [m.nerve - 0.52, 'Ice-cold'],
    [m.risk - 0.5, 'Daring'], [0.5 - m.risk, 'Careful'], [m.aggression - 0.5, 'Combative'], [m.creativity - 0.5, 'Inventive'], [m.composure - 0.52, 'Composed'], [m.directness - 0.5, 'Direct'],
    [s.pace - 0.75, 'Lightning'], [m.discipline - 0.52, 'Disciplined'], [0.46 - m.discipline, 'Roaming'],
  ] as Array<[number, string]>).sort((a, b) => b[0] - a[0])[0]!;
  const r = norms ? readings(p, norms).find((x) => x.z > 0.9 && x.key !== 'high' && x.key !== 'inside' && x.key !== 'short' && !((g === 'CB' || g === 'FB') && (x.key === 'shootBox' || x.key === 'shootFar'))) : undefined;
  const byAct: Partial<Record<Key, string>> = { long: 'long passer', through: 'playmaker', switch: 'distributor', cross: 'crosser', carry: 'ball carrier', takeOn: 'dribbler', shootBox: 'finisher', shootFar: 'long-range shooter' };
  const bySkill: Record<Group, Array<[SkillKey, string]>> = {
    GK: [['reflexes', 'shot-stopper'], ['command', 'commander'], ['kicking', 'sweeper']], CB: [['heading', 'stopper'], ['anticipation', 'reader of the game'], ['pace', 'recovery man'], ['passing', 'ball player']],
    FB: [['crossing', 'overlapper'], ['tackling', 'defender'], ['pace', 'runner']], DM: [['tackling', 'ball winner'], ['passing', 'metronome'], ['positioning', 'screen']],
    CM: [['passing', 'passer'], ['stamina', 'engine'], ['tackling', 'ball winner'], ['dribbling', 'carrier']], AM: [['vision', 'creator'], ['dribbling', 'dribbler'], ['finishing', 'second striker']],
    W: [['dribbling', 'winger'], ['crossing', 'crosser'], ['pace', 'flyer'], ['finishing', 'wide forward']], ST: [['finishing', 'finisher'], ['heading', 'target man'], ['pace', 'runner'], ['vision', 'link man']],
  };
  const noun = (r && byAct[r.key]) || bySkill[g].slice().sort((a, b) => s[b[0]] - s[a[0]])[0]![1];
  return `${adj[1]} ${noun}`;
}

// ── Roles ───────────────────────────────────────────────────────────────────

const ROLE_WANTS: Record<RoleId, { s: Partial<Record<SkillKey, number>>; m?: Partial<Record<MindKey, number>>; h?: Partial<Record<Habit, number>> }> = {
  keeper: { s: { reflexes: 2, handling: 2, command: 1 } }, sweeperKeeper: { s: { kicking: 2, passing: 2, pace: 1, oneOnOne: 1.5 }, m: { composure: 1, risk: 0.5 } },
  stopper: { s: { tackling: 2, marking: 2, heading: 1.5, strength: 1 }, m: { risk: -1 } }, ballPlayer: { s: { passing: 2, technique: 2, vision: 1, tackling: 1 }, m: { composure: 1.5 } },
  fullBack: { s: { tackling: 2, positioning: 1.5, stamina: 1 }, m: { discipline: 1 } }, wingBack: { s: { stamina: 2, crossing: 2, pace: 1.5 }, m: { workRate: 1.5 } }, invertedBack: { s: { passing: 2, technique: 1.5, positioning: 1 }, m: { composure: 1 } },
  anchor: { s: { positioning: 2, tackling: 2, anticipation: 1 }, m: { discipline: 2, risk: -0.5 } }, deepPlaymaker: { s: { passing: 2.5, vision: 2, technique: 1 }, m: { composure: 1.5 } }, boxToBox: { s: { stamina: 2.5, tackling: 1, finishing: 0.7 }, m: { workRate: 2 } },
  carrier: { s: { dribbling: 2.5, pace: 1.5, strength: 1 }, m: { dribble: 1.5 } }, playmaker: { s: { vision: 2.5, technique: 2, passing: 1.5 }, m: { creativity: 2 } },
  winger: { s: { crossing: 2, pace: 2, dribbling: 1.5 }, m: { ego: -0.5 }, h: { cross: 0.5 } }, insideForward: { s: { finishing: 2, dribbling: 1.5, pace: 1.5 }, m: { ego: 1 }, h: { shootBox: 0.5 } }, wideMid: { s: { stamina: 2, passing: 1.5, tackling: 1 }, m: { workRate: 1.5, discipline: 1 } },
  targetMan: { s: { heading: 2.5, strength: 2.5, jumping: 1.5 } }, poacher: { s: { finishing: 2.5, anticipation: 2, pace: 1 }, m: { ego: 1 }, h: { runBehind: 0.7 } }, falseNine: { s: { technique: 2, vision: 2.5, passing: 1.5 }, m: { creativity: 1, ego: -0.5 }, h: { dropShort: 0.7 } }, pressForward: { s: { stamina: 2.5, pace: 1.5, finishing: 1 }, m: { workRate: 2.5, aggression: 1 } },
};
/** 0..1 how naturally a role sits on him. */
export function roleFit(p: Pick<Player, 'skills' | 'mind' | 'habits' | 'height'>, role: RoleId): number {
  const w = ROLE_WANTS[role];
  let t = 0, v = 0;
  for (const k in w.s) { const x = w.s[k as SkillKey]!; t += x; v += x * p.skills[k as SkillKey]; }
  for (const k in w.m ?? {}) { const x = w.m![k as MindKey]!; t += Math.abs(x); v += Math.abs(x) * (x > 0 ? p.mind[k as MindKey] : 1 - p.mind[k as MindKey]); }
  for (const k in w.h ?? {}) { const x = w.h![k as Habit]!; t += x; v += x * (0.5 + 0.5 * p.habits[HABITS.indexOf(k as Habit)]!); }
  if (role === 'targetMan') v += t * (p.height - 1.84) * 0.9;
  return c01(v / t);
}
