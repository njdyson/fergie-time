/** Before the first day: what the board and the staff say to a new manager while the old season plays itself out. */
import { makeRng } from '../engine/rng.ts';
import { squadOf } from './brains.ts';
import { makeName } from './names.ts';
import { playedAs } from './numbers.ts';
import type { Player, SeasonLine } from './player.ts';
import { place } from './season.ts';
import type { Staff } from './staff.ts';
import { groupOf } from './style.ts';
import type { Club, World } from './types.ts';
import { ordinal, seasonTotal } from './week.ts';

/** Who you talk to upstairs. Always the same man at the same club. */
export function chairman(w: World, c: Club): string { const n = makeName(makeRng(`${w.seed}|chair|${c.id}`), 2); return `${n.first} ${n.last}`; }

// ── The board ───────────────────────────────────────────────────────────────

/** What a board can ask for, hardest first. */
const RUNGS: Array<[place: number, first: string, second: string]> = [[1, 'Win the league', 'Win the league'], [3, 'Challenge for the title', 'Win promotion'], [7, 'Finish in the top half', 'Finish in the top half'], [11, 'Finish in mid-table', 'Finish in mid-table'], [13, 'Avoid relegation', 'Keep off the bottom']];
export type Aim = -1 | 0 | 1;
export type Pot = 'players' | 'coaching' | 'youth' | 'scouting';
/** What you and the board agreed. */
export interface Deal { aim: Aim; pot: Pot }
export const USUAL_DEAL: Deal = { aim: 0, pot: 'players' };
const rungOf = (w: World, c: Club): number => { const rank = w.clubs.filter((x) => x.div === c.div).sort((a, b) => b.rep - a.rep).indexOf(c) + 1; return rank <= 1 ? 0 : rank <= 3 ? 1 : rank <= 7 ? 2 : rank <= 11 ? 3 : 4; };
/** Whether there is anything further to ask for, or less to promise. */
export const canAim = (w: World, c: Club, aim: Aim): boolean => RUNGS[rungOf(w, c) - aim] !== undefined;
export function goal(w: World, c: Club, aim: Aim = 0): World['board'] {
  const r = RUNGS[rungOf(w, c) - aim] ?? RUNGS[rungOf(w, c)]!;
  return { text: r[c.div + 1] as string, target: c.div === 1 && r[0] === 13 ? 14 : r[0], confidence: 55, warned: false };
}
const round50 = (v: number): number => Math.round(v / 50) * 50;
/** What is left over to spend on one thing, in thousands, and what a bigger or smaller promise does to the transfer money. */
export const spare = (c: Club): number => Math.max(100, round50(0.12 * Math.max(0, c.cash)));
export const moneyFor = (c: Club, aim: Aim): number => round50(Math.max(0, c.cash) * (aim === 1 ? 0.25 : aim === -1 ? -0.2 : 0));
export function shake(w: World, c: Club, d: Deal): void {
  const aim: Aim = canAim(w, c, d.aim) ? d.aim : 0, left = spare(c);
  w.board = goal(w, c, aim);
  w.board.confidence += aim * 5;
  c.cash += moneyFor(c, aim);
  if (d.pot === 'players') c.cash += left; else c[d.pot] = Math.round(Math.min(1, c[d.pot] + 0.08) * 100) / 100;
}

// ── The staff ───────────────────────────────────────────────────────────────

const ENOUGH = 5;
type Man = { p: Player; t: SeasonLine; c: Club };
const nm = (p: Player): string => `${p.first} ${p.last}`;
const matches = (n: number): string => `${n} ${n === 1 ? 'match' : 'matches'}`;
/** The year that is being played, or has just been. */
const yearOf = (w: World): number => (w.began ? w.season : w.season - 1);
const men = (w: World, cs: Club[]): Man[] => cs.flatMap((c) => squadOf(w, c).map((p) => ({ p, c, t: seasonTotal(p, yearOf(w)) }))).filter((x) => x.t.apps >= ENOUGH);
const best = (xs: Man[], k: (x: Man) => number): Man | undefined => [...xs].sort((a, b) => k(b) - k(a) || (a.p.id < b.p.id ? -1 : 1))[0];
const HELLO: Record<Staff['manner'], string> = { warm: 'Good to have you here.', blunt: 'Let me get straight to it.', dry: 'Well. Here we are.', keen: 'I can\'t wait to get going.' };

/** What he has to say for himself. It goes only by what anyone could have seen, and changes as the season does. */
export function introduces(w: World, c: Club, s: Staff): string {
  const over = !w.began, ours = men(w, [c]), i = Number(s.id.split('-').pop());
  const say = (x: string): string => `${HELLO[s.manner]} ${x}`;
  if (!ours.length) return say({ assistant: 'I\'ll tell you about the lads once I\'ve seen a few matches.', coach: 'Give me a few weeks with the young ones and I\'ll tell you who to watch.', scout: ['I\'m out at matches most nights. I\'ll have a name for you soon.', 'I like the young ones. Ask me again when they\'ve played a bit.', 'Let me see where we\'re short first, then I\'ll go looking.'][i - 2] ?? '' }[s.job]);
  if (s.job === 'assistant') {
    const m = best(ours, (x) => x.t.rating)!, t = best(ours, (x) => x.t.goals)!, at = place(w, c.id);
    const stand = over ? (w.past[w.past.length - 1]!.up.includes(c.id) ? 'We went up, so it gets harder from here.' : w.past[w.past.length - 1]!.down.includes(c.id) ? 'We went down, and it hurt.' : `We finished ${ordinal(c.history[c.history.length - 1]?.pos ?? at)}.`) : `We're ${ordinal(at)} as it stands.`;
    return say(`${stand} ${nm(m.p)} ${over ? 'was' : 'has been'} our best man, averaging ${m.t.rating.toFixed(1)} over ${matches(m.t.apps)}.${t.t.goals > 2 && t !== m ? ` ${nm(t.p)} ${over ? 'got' : 'has'} ${t.t.goals} goals.` : ''}`);
  }
  if (s.job === 'coach') {
    const kid = best(ours.filter((x) => x.p.age <= 21), (x) => x.t.mins), old = best(ours.filter((x) => x.p.age >= 31), (x) => x.t.mins);
    if (kid) return say(`Keep an eye on ${nm(kid.p)}. ${kid.p.age} years old, and he's had ${matches(kid.t.apps)}${over ? ' already' : ' this season'}.${old ? ` ${nm(old.p)} is ${old.p.age} now, so think about who comes after him.` : ''}`);
    return say(`Nobody under 22 has had much of a chance here.${old ? ` ${nm(old.p)} is ${old.p.age} and still playing every week, so there's work to do.` : ''}`);
  }
  const rest = men(w, w.clubs.filter((x) => x !== c)), same = rest.filter((x) => x.c.div === c.div);
  if (i === 2) { const m = best(same.filter((x) => x.p.contract <= 1 + (over ? 0 : 1)), (x) => x.t.rating); if (m) return say(`${nm(m.p)} at ${m.c.name} is near the end of his contract, and he's averaged ${m.t.rating.toFixed(1)}. Worth a look.`); }
  if (i === 3) { const m = best(same.filter((x) => x.p.age <= 23 && x.p.pos[0] !== 'GK'), (x) => x.t.goals + x.t.assists); if (m) return say(`The young one I like is ${nm(m.p)} at ${m.c.name}. ${m.p.age}, with ${m.t.goals} goals and ${m.t.assists} assists.`); }
  const thin = (['GK', 'CB', 'FB', 'CM', 'W', 'ST'] as const).map((g) => ({ g, m: best(ours.filter((x) => (w.numbers?.now && playedAs(w.numbers.now, x.p.id)) === g || groupOf(x.p.pos[0]!) === g), (x) => x.t.rating) })).filter((x) => x.m).sort((a, b) => a.m!.t.rating - b.m!.t.rating)[0];
  const WORD = { GK: 'in goal', CB: 'at centre back', FB: 'at full back', CM: 'in the middle', W: 'out wide', ST: 'up front' };
  return say(thin ? `If you ask me, we need help ${WORD[thin.g]}. Nobody there ${over ? 'did' : 'has done'} better than ${thin.m!.t.rating.toFixed(1)} a match.` : 'Tell me what you need and I\'ll go and find him.');
}
export const staffOf = (w: World, club: string): Staff[] => (w.staff?.[0]?.id.includes(`-${club}-`) ? w.staff : []);
