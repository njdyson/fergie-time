/** Before the first day: what the board and the staff say to a new manager while the old season plays itself out. */
import { makeRng } from '../engine/rng.ts';
import { makeName } from './names.ts';
import type { Duty, Staff } from './staff.ts';
import type { Club, World } from './types.ts';

/** Who you talk to upstairs. Always the same man at the same club. */
export function chairman(w: World, c: Club): string { const n = makeName(makeRng(`${w.seed}|chair|${c.id}`), 2); return `${n.first} ${n.last}`; }

// ── The board ───────────────────────────────────────────────────────────────

/** What a board can ask for, hardest first. */
const RUNGS: Array<[place: number, first: string, second: string]> = [[1, 'Win the league', 'Win the league'], [3, 'Challenge for the title', 'Win promotion'], [7, 'Finish in the top half', 'Finish in the top half'], [11, 'Finish in mid-table', 'Finish in mid-table'], [13, 'Avoid relegation', 'Keep off the bottom']];
export type Aim = -1 | 0 | 1;
/** What you and the board agreed. */
export interface Deal { aim: Aim }
export const USUAL_DEAL: Deal = { aim: 0 };
/** The places above are out of sixteen. Winning and going up mean the same however many there are, and so does staying out of the last three. */
const placeIn = (rung: number, clubs: number): number => { const at = RUNGS[rung]![0]; return at <= 3 ? at : at === 13 ? clubs - 3 : Math.round((at * clubs) / 16); };
const inDiv = (w: World, c: Club): Club[] => w.clubs.filter((x) => x.div === c.div);
const rungOf = (w: World, c: Club): number => { const all = inDiv(w, c).sort((a, b) => b.rep - a.rep), rank = all.indexOf(c) + 1, i = RUNGS.findIndex((_, k) => rank <= placeIn(k, all.length)); return i < 0 ? RUNGS.length - 1 : i; };
/** Whether there is anything further to ask for, or less to promise. */
export const canAim = (w: World, c: Club, aim: Aim): boolean => RUNGS[rungOf(w, c) - aim] !== undefined;
export function goal(w: World, c: Club, aim: Aim = 0): World['board'] {
  const n = inDiv(w, c).length, at = rungOf(w, c), k = RUNGS[at - aim] ? at - aim : at, r = RUNGS[k]!;
  return { text: r[c.div + 1] as string, target: placeIn(k, n) + (c.div === 1 && r[0] === 13 ? 1 : 0), confidence: 55, warned: false };
}
const round50 = (v: number): number => Math.round(v / 50) * 50;
/** In thousands, what a bigger or smaller promise does to the transfer money. */
export const moneyFor = (c: Club, aim: Aim): number => round50(Math.max(0, c.cash) * (aim === 1 ? 0.25 : aim === -1 ? -0.2 : 0));
export function shake(w: World, c: Club, d: Deal): void {
  const aim: Aim = canAim(w, c, d.aim) ? d.aim : 0;
  w.board = goal(w, c, aim);
  w.board.confidence += aim * 5;
  c.cash += moneyFor(c, aim);
}

// ── The staff ───────────────────────────────────────────────────────────────

/** Two each, because one of the five shares his manner with another. */
const HELLO: Record<Staff['manner'], [string, string]> = { warm: ['Good to have you here.', 'Welcome. My door\'s always open.'], blunt: ['I\'ll keep this short.', 'I say what I think, so you know.'], dry: ['Well. Here we are.', 'I\'m not one for speeches.'], keen: ['I can\'t wait to get going.', 'I love this job.'] };
/** What he believes in, from cautious to bold. Each is something he really does: see `bold` in talk/assistant.ts, plan.ts and scouting.ts. */
const BELIEF: Record<Staff['job'], [string[], string[], string[]]> = {
  assistant: [['I like a side that\'s hard to beat, and I\'d sooner keep it tight than chase a game.'], ['I don\'t have one way of playing. I\'ll back whatever suits the day.'], ['I like attacking football. If it\'s close, I\'ll always tell you to go for it.']],
  coach: [['I don\'t believe in running players into the ground. I like them fresh.'], ['I like a balanced week, with hard work and proper rest.'], ['I work them hard. You get better by doing more.']],
  scout: [
    ['I only put a name forward when I\'m sure of him.', 'I like players who have already proved it.', 'I\'d rather miss a good player than sell you a bad one.'],
    ['I like a young player, but I want to see some proof too.', 'I weigh up what he is now against what he could be.', 'I\'ll take a chance on someone, if it\'s a sensible one.'],
    ['I like to find them young, before everyone else does.', 'Give me a young player with something about him over a safe pair of hands.', 'I\'ll take a gamble on talent, and I love a young player.'],
  ],
};
/** Two of them have a job that says more about them than what they believe in. */
const JOB: Partial<Record<Duty, string>> = { youth: 'I look after the academy and the young players, so tell me where you\'re short and I\'ll show you who we have.', rivals: 'I watch the sides we play next, so you\'ll know what\'s coming.' };
/** How long he has been at it and how good he is, which are not the same thing. */
const YEARS: Record<'old' | 'young', [string[], string[], string[]]> = {
  old: [['I\'ve been in the game a long time, though I still get some wrong.', 'I came to this late, so I\'m still learning.', 'Plenty of years behind me, and I\'ve made my share of mistakes.', 'I\'ve been around a while, but I\'m not always right.', 'I\'m no expert, even at my age, but I work at it.'], ['I\'ve been in the game a long time, and I know this league well.', 'I\'ve been doing this for years, and I know my way around.', 'I\'ve worked up and down this league for most of my life.', 'I\'ve been around long enough to know the game.', 'You\'ll find most people in this league know me.'], ['I\'ve been in the game a long time, and not much gets past me.', 'I\'ve seen most things by now, and I trust my eye.', 'After all these years I don\'t miss a lot.', 'I\'ve got a lot of years behind me, and I\'ve used them well.', 'I\'ve been around long enough to spot things early.']],
  young: [['I\'m still learning the job, so bear with me.', 'I\'m fairly new to this, and I won\'t always be right.', 'I haven\'t been at it long, but I\'ll put the hours in.', 'I\'ve got plenty to learn, and I know it.', 'These are early days for me, so check my work.'], ['I haven\'t been at it as long as some, but I know the game.', 'I\'ve done a few years of this now, and I know what I\'m about.', 'I know this league, and I do my homework.', 'I know the game well enough to be useful.', 'I\'ve learned a lot in a short time.'], ['I haven\'t been doing this for ever, but I don\'t miss much.', 'I got here early because I\'m good at it.', 'I notice things other people don\'t.', 'I\'ve got a good eye, and I trust it.', 'I\'m thorough, and I\'m usually right.']],
};
/** What he says about himself when you meet. Nothing in it is about the team, so it stays the same while the season goes on behind. */
export function introduces(s: Staff): string {
  const i = Number(s.id.split('-').pop()), nerve = s.bold < 0.38 ? 0 : s.bold > 0.62 ? 2 : 1, good = s.eye <= 0.32 ? 0 : s.eye > 0.72 ? 2 : 1, said = BELIEF[s.job][nerve];
  return `${HELLO[s.manner][i < 4 ? 0 : 1]} ${JOB[s.duty!] ?? said[Math.max(0, i - 2) % said.length]} ${YEARS[s.age >= 50 ? 'old' : 'young'][good][i]}`;
}
export const staffOf = (w: World, club: string): Staff[] => (w.staff?.[0]?.id.includes(`-${club}-`) ? w.staff : []);
