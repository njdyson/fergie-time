/**
 * What the people who work for me are like, what they remember, and how that leaves them feeling.
 *
 * The same idea as the players' minds (character.ts), about the things that matter in their job: whether I listen,
 * whether what they told me came off, and who they work with. His manner and his nerve are known from the day he comes.
 * These traits are not. How he feels changes how he talks, a little of how well he works, and whether he stays.
 * See docs/MINDS.md.
 */
import { clamp } from '../engine/pitch.ts';
import { news } from './news.ts';
import { lot, type Player } from './player.ts';
import type { Report } from './report.ts';
import { coachOf, scoutsOf, type Manner, type Staff } from './staff.ts';
import type { Fixture, World } from './types.ts';

const TRAITS = ['ego', 'patience', 'loyalty', 'ambition', 'warmth', 'open'] as const;
export type Side = (typeof TRAITS)[number];
const WORD: Record<Side, [string, string]> = {
  ego: ['modest', 'proud'], patience: ['impatient', 'patient'], loyalty: ['restless', 'loyal'], ambition: ['content where he is', 'ambitious'], warmth: ['private', 'kind'], open: ['set in his ways', 'curious'],
};
/** His manner hints at some of it. */
const HINT: Record<Manner, Partial<Record<Side, number>>> = { warm: { warmth: 0.6 }, blunt: { warmth: -0.3, ego: 0.25 }, dry: { patience: 0.3, warmth: -0.2 }, keen: { patience: -0.35, open: 0.2 } };
/** -1..1, and 0 is an ordinary man. */
export const bent = (s: Staff, t: Side): number => clamp(lot(s, `staff ${t}`) * 2 - 1 + (HINT[s.manner][t] ?? 0), -1, 1);
/** Two or three words, the strongest first. */
export const natureOf = (s: Staff): Array<{ t: Side; word: string }> => TRAITS.map((t) => ({ t, v: bent(s, t) })).sort((a, b) => Math.abs(b.v) - Math.abs(a.v)).filter((x, i) => i < 2 || (i < 3 && Math.abs(x.v) > 0.5)).map(({ t, v }) => ({ t, word: WORD[t][v > 0 ? 1 : 0] }));

/** What a thing is about: how I treat him, how his own work goes, or the club. */
export type About = 'boss' | 'work' | 'club';
export type Event = 'heeded' | 'ignored' | 'paid' | 'flop' | 'signed' | 'proved' | 'misfit' | 'charge' | 'passed' | 'trusted' | 'overruled' | 'debut' | 'gone' | 'joined' | 'losing' | 'winning' | 'trophy' | 'up' | 'down';
export interface Mark { k: Event; s: number; md: number; v: number; x?: string; n?: number }
export interface Within {
  mem: Mark[]; shown: Partial<Record<Side, number>>;
  /** what he last suggested, until the next match settles it. `lead` is how far ahead we were at the time */
  said?: { name: string; s: number; md: number; taken: boolean; lead: number };
  /** suggestions let go by in a row, and weeks in a row that were his own or were changed */
  spurned?: number; own?: number; changed?: number;
  /** players signed on his word who have not shown yet what they are worth */
  found?: Array<{ id: string; x: string }>;
  /** he has told me that he is close to leaving */
  warned?: boolean;
}
export const MEANT: Record<Event, { about: About; base: number; by: Partial<Record<Side, number>>; /** matchdays until half of it has faded */ half: number; /** some take it well and some badly */ either?: true }> = {
  heeded: { about: 'boss', base: 0.28, by: { ego: 0.1 }, half: 6 },
  ignored: { about: 'boss', base: -0.25, by: { ego: -0.22, patience: 0.15 }, half: 7 },
  paid: { about: 'work', base: 0.4, by: { ego: 0.12 }, half: 8 },
  flop: { about: 'work', base: -0.28, by: { ego: 0.14, warmth: -0.1 }, half: 5 },
  signed: { about: 'boss', base: 0.42, by: { ambition: 0.1 }, half: 14 },
  proved: { about: 'work', base: 0.5, by: { ego: 0.12 }, half: 20 },
  misfit: { about: 'work', base: -0.35, by: { ego: 0.14, patience: 0.1 }, half: 14 },
  charge: { about: 'boss', base: 0.55, by: { ambition: 0.25 }, half: 24 },
  passed: { about: 'boss', base: -0.5, by: { ego: -0.25, ambition: -0.15, loyalty: 0.15 }, half: 18 },
  trusted: { about: 'boss', base: 0.25, by: { loyalty: 0.1 }, half: 10 },
  overruled: { about: 'boss', base: -0.25, by: { ego: -0.22, open: 0.2 }, half: 8 },
  debut: { about: 'work', base: 0.32, by: { warmth: 0.2 }, half: 12 },
  gone: { about: 'club', base: -0.3, by: { warmth: -0.25, loyalty: -0.1 }, half: 12 },
  joined: { about: 'work', base: 0, by: { ego: -0.25, warmth: 0.2, open: 0.2 }, half: 8, either: true },
  losing: { about: 'club', base: -0.25, by: { ambition: -0.12, patience: 0.15 }, half: 5 },
  winning: { about: 'club', base: 0.28, by: { ambition: 0.08 }, half: 5 },
  trophy: { about: 'club', base: 0.8, by: { ambition: 0.12 }, half: 40 },
  up: { about: 'club', base: 0.6, by: { ambition: 0.15 }, half: 30 },
  down: { about: 'club', base: -0.45, by: { ambition: -0.25, loyalty: 0.25 }, half: 20 },
};
export function takesIt(s: Staff, k: Event): number {
  const m = MEANT[k];
  let v = m.base;
  for (const t in m.by) v += m.by[t as Side]! * bent(s, t as Side);
  if (!m.either) v = m.base > 0 ? Math.max(0.05, v) : Math.min(-0.02, v);
  return Math.round(clamp(v, -1, 1) * 100) / 100;
}

type Now = Pick<World, 'season' | 'md'>;
const YEAR = 36, MOST = 10, SAME = 6;
const r3 = (v: number): number => Math.round(v * 1000) / 1000;
const left = (s: Staff, m: Mark, now: Now): number => m.v * 0.5 ** (Math.max(0, (now.season - m.s) * YEAR + now.md - m.md) / (MEANT[m.k].half * (m.v < 0 ? 1 - 0.35 * bent(s, 'warmth') : 1)));
/** How he feels about me, his work and the club, each -1..1. */
export function feelsOn(s: Staff, now: Now): Record<About, number> {
  const f = { boss: 0, work: 0, club: 0 };
  for (const m of s.inner?.mem ?? []) f[MEANT[m.k].about] += left(s, m, now);
  for (const a in f) f[a as About] = Math.tanh(f[a as About]);
  return f;
}
export function spirits(s: Staff, now: Now): number { const f = feelsOn(s, now); return 0.55 * f.boss + 0.25 * f.work + 0.2 * f.club; }
/** What he would bring up, strongest first. */
export const onMind = (s: Staff, now: Now): Mark[] => (s.inner?.mem ?? []).map((m) => ({ m, w: Math.abs(left(s, m, now)) })).filter((x) => x.w >= 0.08).sort((a, b) => b.w - a.w).map((x) => x.m);
/** What we have got to know about him. */
export const knownOf = (s: Staff): Array<{ t: Side; word: string }> => natureOf(s).filter((x) => (s.inner?.shown[x.t] ?? 0) >= 1);

const within = (s: Staff): Within => (s.inner ??= { mem: [], shown: {} });
const shows = (s: Staff, t: Side, by: number): void => { const k = within(s).shown, v = k[t] ?? 0; if (v < 1) k[t] = r3(Math.min(1, v + by)); };
/** Something happens to one of mine. */
export function marks(w: Now, s: Staff, k: Event, o: { x?: string; n?: number } = {}): void {
  // somebody helping out is not here long enough to mind
  if (s.standIn) return;
  const I = within(s), v = takesIt(s, k), old = I.mem.find((m) => m.k === k && m.s === w.season && w.md - m.md <= SAME && m.x === o.x);
  if (old) I.mem.splice(I.mem.indexOf(old), 1);
  if (Math.abs(v) >= 0.05) I.mem.push({ k, s: w.season, md: w.md, v, ...(o.x ? { x: o.x } : {}), ...(o.n ? { n: o.n } : {}) });
  if (I.mem.length > MOST) I.mem.splice(I.mem.reduce((a, m, i) => (Math.abs(m.v) < Math.abs(I.mem[a]!.v) ? i : a), 0), 1);
  for (const t in MEANT[k].by) { const d = Math.abs(MEANT[k].by[t as Side]! * bent(s, t as Side)); if (d > 0.07) shows(s, t as Side, 2.5 * d); }
}
export const allOfThem = (w: World, k: Event, x?: string): void => { for (const s of w.staff ?? []) marks(w, s, k, { x }); };

// ── What I do ───────────────────────────────────────────────────────────────

/** He puts a change in front of me. What I do with it is settled after the next match. */
export function suggests(w: World, s: Staff, name: string, lead = 0): void { const I = within(s); if (I.said?.taken && I.said.s === w.season && I.said.md === w.md) return; I.said = { name, s: w.season, md: w.md, taken: false, lead }; }
export function goesWith(w: World, s: Staff, name: string, lead = 0): void { within(s).said = { name, s: w.season, md: w.md, taken: true, lead }; }
/** A player arrives. Whoever found him is pleased, and will be judged by him. */
export function signedOn(w: World, p: Player): void {
  const b = (w.briefs ?? []).find((y) => y.finds.some((f) => f.player === p.id)), d = (w.dossiers ?? []).find((y) => y.player === p.id), seen = w.spotted?.[p.id]?.by, s = b ? scoutsOf(w)[b.scout] : scoutsOf(w).find((y) => (d ? y.last === d.by : y.id === seen));
  if (!s || s.standIn) return;
  marks(w, s, 'signed', { x: p.last });
  const I = within(s); I.found = [...(I.found ?? []).filter((f) => f.id !== p.id), { id: p.id, x: p.last }].slice(-5);
}
/** The week's training is over. `mine` is whether I changed what the coach had planned. */
export function weekWas(w: World, mine: boolean): void {
  if (!w.staff?.length) return;
  const s = coachOf(w), I = within(s), his = I.said?.taken && I.said.s === w.season && I.said.md === w.md;
  if (mine && !his) { I.own = 0; I.changed = (I.changed ?? 0) + 1; if (I.changed % 4 === 3) marks(w, s, 'overruled', { n: I.changed }); }
  else { I.changed = 0; I.own = (I.own ?? 0) + 1; if (I.own % 10 === 6) marks(w, s, 'trusted', { n: I.own }); }
}

// ── What a match does ───────────────────────────────────────────────────────

/** Matches before anybody can say whether a signing was a good one, and what counts as one: about the best quarter and the worst sixth of regulars. */
const PROVES = 8, GOOD = 7.05, POOR = 6.45;
/** What a bad or a good mood takes off or adds to his work: see `effort` in staff.ts. */
export const HEART = 0.06;
/** Below this he says so, and above the other he has put it behind him. A loyal man puts up with more. */
const ENOUGH = -0.3, BETTER = -0.1;
const tooMuch = (s: Staff): number => ENOUGH - 0.1 * bent(s, 'loyalty');

export function staffAfterMatch(w: World, f: Fixture, rep: Report): void {
  const side = f.home === w.me ? 0 : 1, c = w.clubs.find((x) => x.id === w.me)!, by = rep.score[side] - rep.score[1 - side]!;
  const run = (x: string, n: number): boolean => c.form.slice(-n) === x.repeat(n) && c.form.slice(-n - 1) !== x.repeat(n + 1), lost = run('L', 4), won = run('W', 5);
  for (const s of w.staff ?? []) {
    if (s.standIn) continue;
    const I = within(s), said = I.said;
    if (said) {
      delete I.said;
      if (said.taken) {
        I.spurned = 0; marks(w, s, 'heeded', { x: said.name });
        // a week of training shows in no one match, but a change to the side does
        if (s.job === 'assistant' && by !== said.lead) marks(w, s, by > said.lead ? 'paid' : 'flop', { x: said.name });
      } else { I.spurned = (I.spurned ?? 0) + 1; if (I.spurned % 3 === 0) marks(w, s, 'ignored', { n: I.spurned }); }
    }
    for (const x of [...(I.found ?? [])]) {
      const p = w.players[x.id], at = p && c.squad.includes(p.id) ? p.lines.filter((l) => l.club === c.id && l.season >= (p.joined ?? 0)) : [], apps = at.reduce((a, l) => a + l.apps, 0);
      if (p && c.squad.includes(p.id) && apps < PROVES) continue;
      I.found = I.found!.filter((y) => y !== x);
      const mark = at.reduce((a, l) => a + l.rating * l.apps, 0) / Math.max(1, apps);
      if (apps >= PROVES && (mark >= GOOD || mark <= POOR)) marks(w, s, mark >= GOOD ? 'proved' : 'misfit', { x: x.x });
    }
    if (s.job === 'coach') for (const l of rep.lines) { const p = w.players[l.id]; if (l.side === side && p && p.age <= 20 && p.lines.filter((y) => y.club === c.id).reduce((a, y) => a + y.apps, 0) === 1) marks(w, s, 'debut', { x: p.last }); }
    if (lost) marks(w, s, 'losing'); if (won) marks(w, s, 'winning');
    for (const x of natureOf(s)) shows(s, x.t, 0.025);
    takeStock(w, s);
  }
}
/** His warning wants nothing more from me: he has come round, or he has gone. */
export function settled(w: World, s: Staff): void { for (const m of w.inbox) if (m.from === s.id && m.desk === 'now') m.read = true; }
/** Where all of it leaves him, and whether it is time to say so. */
function takeStock(w: World, s: Staff): void {
  const I = within(s), v = spirits(s, w);
  s.heart = r3(HEART * v);
  if (!I.warned && v < tooMuch(s)) { I.warned = true; news(w, 'coach', `${s.first} ${s.last} is thinking of leaving`, `${why(s, w)} If nothing changes, this will be my last season here.`, { from: s.id, desk: 'now' }); }
  else if (I.warned && v > BETTER) { delete I.warned; settled(w, s); news(w, 'coach', `${s.first} ${s.last} is staying`, 'I said some things when I was angry. I am glad to be here, and I want to get on with it.', { from: s.id }); }
}
/** Those who have had enough by the summer. */
export const walksOut = (w: World): Staff[] => (w.staff ?? []).filter((s) => !s.standIn && s.inner?.warned && spirits(s, w) < BETTER);

// ── How he would put it ─────────────────────────────────────────────────────

const NUMBER = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const many = (n = 3): string => NUMBER[n] ?? 'more than ten';
/** What happened, for a list. */
export const factOf = (m: Mark): string => ({
  heeded: `You went with his idea: ${m.x}`, ignored: `You passed on ${many(m.n)} of his ideas in a row`, paid: `His idea came off: ${m.x}`, flop: `His idea did not come off: ${m.x}`, signed: `You signed ${m.x} on his word`, proved: `${m.x}, who he found, is doing well`, misfit: `${m.x}, who he found, has not worked out`,
  charge: 'Put in charge of training', passed: `Training was handed to ${m.x}`, trusted: `You left the training to him for ${many(m.n)} weeks running`, overruled: `You changed his training ${many(m.n)} weeks running`, debut: `${m.x}, a youngster he works with, made his debut`, gone: `${m.x} left the staff`, joined: `${m.x} joined the staff`,
  losing: 'Four defeats in a row', winning: 'Five wins in a row', trophy: `Won the ${m.x}`, up: 'Promoted', down: 'Relegated',
} satisfies Record<Event, string>)[m.k];
const SAYS: Record<Event, { bad?: string; good?: string }> = {
  heeded: { good: 'You listened to me, and I noticed.' }, ignored: { bad: 'I keep putting ideas to you and they keep going nowhere. I wonder why I bother.' }, paid: { good: 'We had a plan and it worked. That is why I do this.' }, flop: { bad: 'That last idea of mine did not work, and I keep going over it.' },
  signed: { good: 'You signed a man on my word. That means a lot.' }, proved: { good: 'I told you about {x}, and look at him now.' }, misfit: { bad: 'I thought {x} would do better than this. That one is on me.' }, charge: { good: 'You gave me the training to run. I will not let you down.' }, passed: { bad: 'You took the training off me and gave it to {x}. I am still sore about it.' },
  trusted: { good: 'You let me get on with my job. I like working that way.' }, overruled: { bad: 'I plan the week and then it gets changed. Tell me what I am here for.' }, debut: { good: 'Seeing {x} get his first match made my month.' }, gone: { bad: 'It is not the same without {x}.' }, joined: { good: 'I like having {x} about. We can learn from each other.', bad: 'Nobody asked me about bringing {x} in.' },
  losing: { bad: 'This run is hard on everybody, me included.' }, winning: { good: 'Everybody comes in smiling when we win like this.' }, trophy: { good: 'We won something together. I still cannot quite believe it.' }, up: { good: 'Going up with this lot is as good as it gets.' }, down: { bad: 'Going down hurt. I go over it every night.' },
};
const aside = (m: Mark): string => { const of = SAYS[m.k]; return ((m.v < 0 ? of.bad : of.good) ?? of.bad ?? of.good)!.replace('{x}', m.x ?? 'him'); };
const why = (s: Staff, now: Now): string => { const m = onMind(s, now).find((x) => x.v < 0); return m ? aside(m) : 'I am not happy here.'; };
/** How things are for him, in a sentence or two. The built-in lines. */
export function saysOf(s: Staff, now: Now): string[] {
  const top = onMind(s, now), one = top[0], two = top.find((m) => m !== one && MEANT[m.k].about !== MEANT[one!.k].about), tail = s.inner?.warned ? ['If nothing changes, I will be off in the summer.'] : [];
  return [...(one ? [aside(one), ...(two ? [aside(two)] : [])] : [s.fresh ? 'I am still finding my feet, but so far so good.' : 'No complaints. I like the work.']), ...tail];
}
const FEELS: Record<About, [string, string, string, string]> = {
  boss: ['He feels you do not listen to him', 'He is not sure you value him', 'He feels you value him', 'He would follow you anywhere'],
  work: ['He has lost faith in his own work', 'He doubts his own work at the moment', 'He is pleased with his work', 'He has never been prouder of his work'],
  club: ['He has had enough of how things are going here', 'He is worried about how things are going here', 'He likes how things are going here', 'He loves being at this club'],
};
export function showsIt(s: Staff, now: Now): Array<{ text: string; tone: 'good' | 'warn' | 'bad' }> {
  const f = feelsOn(s, now);
  return (Object.keys(FEELS) as About[]).filter((a) => Math.abs(f[a]) >= 0.18).sort((a, b) => Math.abs(f[b]) - Math.abs(f[a])).map((a) => ({ text: FEELS[a][f[a] < -0.55 ? 0 : f[a] < 0 ? 1 : f[a] < 0.65 ? 2 : 3], tone: f[a] < -0.55 ? 'bad' : f[a] < 0 ? 'warn' : 'good' }));
}
