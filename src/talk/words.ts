/**
 * What the staff write, in their own words: reports, comments and messages.
 *
 * The game settles what there is to say, here as everywhere. The built-in lines are both the facts for the model and
 * what is shown to anybody without a key, or when nobody answers. So a model never decides what is true of a player. It
 * only says it better, and differently from last time.
 */
import type { Report } from '../world/report.ts';
import { aloud, matchFigures, standing, type CoachReport } from '../world/coaching.ts';
import { clubOf } from '../world/brains.ts';
import type { oldScores } from '../world/opponents.ts';
import { onPens, spotKicks } from '../world/pens.ts';
import { coachSays, SAID, type Thinking } from '../world/plan.ts';
import type { Player } from '../world/player.ts';
import { onHisMind, traitsOf } from '../world/character.ts';
import { moodOf } from '../world/mood.ts';
import { fact, outlook } from '../world/voice.ts';
import { inBrief, judged, verdict, wanted, type Brief, type Find } from '../world/scouting.ts';
import { LOOKS, rank } from '../world/seen.ts';
import { character, type Staff } from '../world/staff.ts';
import type { Msg, World } from '../world/types.ts';
import type { Remark } from '../match/review.ts';
import type { Side } from '../engine/types.ts';
import { VOICE } from './assistant.ts';
import { Trouble, type Model, type Turn } from './model.ts';
import { judgement } from './scout.ts';

export interface Piece {
  /** what sort of thing it is, so that he does not repeat himself from one to the next */
  kind: string;
  /** what he is writing, and how long it should be */
  task: string;
  /** the built-in lines, which hold everything that has to be said */
  plain: string[];
  /** what those lines rest on */
  more?: string[];
  /** names that have to be in it */
  must?: string[];
}

// ── What there is to write ──────────────────────────────────────────────────

const about = (p: Player): string => `${p.first} ${p.last}, ${p.pos.join('/')}, ${p.age}`;
/** The coach on one of ours, after a proper look at him. */
export const onPlayer = (w: World, p: Player, r: CoachReport): Piece => ({
  kind: 'player', task: `Your view of our player ${about(p)}, after putting him through the drills. Two to four short sentences.`, plain: r.say,
  more: [...r.marks.map((m) => `${aloud(m)} (${standing(m, p.pos[0] === 'GK')})`), ...matchFigures(w, p).filter((m) => m.usual && !m.early).map((m) => `In matches, ${m.label.toLowerCase()}: ${m.him}, and the usual man in his position ${m.usual}`)],
});
/** The assistant on the match just played. `name` turns a player's id into his name. */
export function onMatch(r: Report, side: Side, said: Remark[][], opponent: string, name: (id: string) => string): Piece {
  const a = r.score[side], b = r.score[1 - side]!, how = r.pens ? `drew ${a}-${b} with ${opponent} and ${r.pens[side] > r.pens[1 - side]! ? 'won' : 'lost'} on penalties` : a > b ? `beat ${opponent} ${a}-${b}` : a < b ? `lost to ${opponent} ${b}-${a}` : `drew ${a}-${b} with ${opponent}`;
  const named = (t: string): string => t.replace(/\{([^}]+)\}/g, (_, id: string) => name(id));
  // he knows who plays for whom, and the lines do not always say
  const ids = [...new Set(said.flat().flatMap((x) => [...x.text.matchAll(/\{([^}]+)\}/g)].map((m) => m[1]!)))], of = (s: number): string => ids.filter((id) => r.lines.find((l) => l.id === id)?.side === s).map(name).join(', ');
  const sides = [[of(side), 'Ours'], [of(1 - side), 'Theirs']].flatMap(([who, what]) => (who ? [`${what}: ${who}`] : []));
  return {
    kind: 'match', task: `Your comments on the match. We ${how}. Two or three short paragraphs: how it went, then who stood out, then what to think about next, if there is anything.`,
    plain: said.map((p) => p.map((x) => named(x.text)).join(' ')), more: [...sides, ...said.flat().map((x) => `${named(x.about)}: ${named(x.figure)}`)],
  };
}
/** The coach on the week ahead. */
export const onWeek = (w: World, t: Thinking, opponent: string | null): Piece => ({
  kind: 'week', task: `What you think about this week's training${opponent ? `, with ${opponent} next` : ''}. Two or three short sentences.`, plain: coachSays(w, t),
  more: [`The week you have planned: ${t.week.map((d) => SAID[d.drill]).join(', then ') || 'no days to train'}`],
});
/** The coach on who takes the penalties. */
export const onSpotKicks = (w: World): Piece => ({
  kind: 'pens', task: 'Who you would have taking our penalties. One to three short sentences.', plain: onPens(w),
  more: spotKicks(w).filter((r) => r.n > 0).slice(0, 5).map((r) => `${r.p.last} has scored ${r.ok} of ${r.n} in training`),
});
/** A scout on a man he has followed. */
export const onFollowed = (w: World, p: Player, done: boolean): Piece => ({
  kind: 'followed', task: `${done ? 'Your report' : 'What you can say so far'} on ${about(p)}, a player at another club that you ${done ? 'have been watching' : 'are still watching'}. Two to four short sentences.`, plain: [inBrief(judged(w, p))], more: [judgement(w, p)],
});
/** A scout on a man he found for a brief. */
export const onFind = (w: World, b: Brief, f: Find): Piece => ({
  kind: 'find', task: `What you think of ${about(w.players[f.player]!)}, a player at another club that you found when the manager asked for ${/^[aeiou]/.test(wanted(b)) ? 'an' : 'a'} ${wanted(b)}. Two to four short sentences.`, plain: [verdict(w, b, f)],
  more: f.marks.map((m) => `${LOOKS[m.k].name}: ${rank(m.z, m.k)}${m.sure < 0.5 ? ', but not seen enough to be sure' : ''}`),
});
/** The assistant on players who have met before. */
export const onOldScores = (rows: ReturnType<typeof oldScores>): Piece => ({
  kind: 'scores', task: `A word before the match about ${rows.length > 1 ? 'players' : 'a player'} of ours who met one of theirs last time. One short sentence for each of ours.`, must: rows.flatMap((r) => [r.p.last, r.q.last]),
  plain: rows.map((r) => (r.v > 0 ? `Our ${r.p.last} had a hard time against their ${r.q.last} last time. Keep an eye on that one.` : `Our ${r.p.last} had the better of their ${r.q.last} last time. I would let him have another go.`)),
});
/** A message one of them sent. Everybody he named has to be in it still. */
export function onMessage(w: World, m: Msg): Piece {
  const has = (p: Player): boolean => new RegExp(`(^|[^\\p{L}])${p.last.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}])`, 'u').test(m.body), near = [m.player, ...(w.me ? clubOf(w, w.me).squad : [])].map((id) => (id ? w.players[id] : undefined)).filter((p): p is Player => !!p);
  return { kind: 'message', task: `A short message to the manager. Its heading is "${m.title}", which they have read, so do not repeat it. Say everything in the facts, and if they say where to find something, say that too. One to four short sentences.`, plain: [m.body], must: [...new Set(near.filter(has).map((p) => p.last))] };
}

/** One of mine, on how things are going for him. */
export const onLife = (w: World, p: Player): Piece => {
  const top = onHisMind(p, w).slice(0, 4);
  return {
    kind: 'life', task: 'How things are going for you at the club, as you would say it to somebody you trust. One to three short sentences.', plain: outlook(p, w),
    more: [`Your mood: ${moodOf(w, p).head.replace(/^He is/, 'you are').replace(/^He has/, 'you have').replace(/^He wants/, 'you want').replace(/^He would/, 'you would')}`, ...top.map((m) => `${fact(m)}: ${m.v <= -0.45 ? 'this hurt you badly' : m.v <= -0.15 ? 'this bothered you' : m.v < 0.15 ? 'you have let it go' : m.v < 0.45 ? 'this pleased you' : 'this meant a great deal to you'}`)],
  };
};

// ── Putting it in his words ─────────────────────────────────────────────────

const JOB: Record<Staff['job'], string> = { assistant: 'assistant manager', coach: 'coach', scout: 'scout' };
export const whoWrites = (w: World, s: Staff): string => `You are ${s.first} ${s.last}, ${JOB[s.job]} at ${clubOf(w, w.me).name}, a football club. You are writing to ${w.manager}, the manager.

Your character: ${character(s)} ${VOICE[s.manner]}

You are given what you know, and you put it in your own words.
- Say only what the facts say. Never add a reason, an event, a name or an opinion of a player that is not in them. If they say you are not sure, or have not seen enough, you are not sure.
- Keep the strength of it. Good is not brilliant, and a doubt is not a disaster.
- No figures at all, in digits or as a count. The manager has the figures beside your words. Say what they mean.
- Plain spoken English, as a real football man would put it to somebody he works with. Write as yourself and let your character show, but lightly. Say "I", and "we" for the club.
- Start with what matters most, not with a greeting and not with a saying. No sign-off.
- Do not copy the sentences you are given, and do not open or phrase things the way you did before.
- Use players' surnames. No lists, no headings, no markdown, no dashes as punctuation. Never talk about facts you were given, artificial intelligence, a game, a program or simulations.`;

/** A player speaking for himself. His traits shape how he talks, and he never names them: hearing him is one way to find them out. */
export const whoSpeaks = (w: World, p: Player): string => `You are ${p.first} ${p.last}, ${p.age}, a footballer at ${clubOf(w, w.me).name}. You are talking about how things are going for you. The manager is ${w.manager}.

Your character, which shows in how you talk: ${traitsOf(p).map((x) => x.word).join(', ')}. Never describe yourself with these words.

You are given what has happened and how you took it, and you put it in your own words.
- Say only what the facts say. Never add an event, a reason, a name or a promise that is not in them.
- Keep the strength of it. If it bothered you, do not rage. If it hurt you badly, do not shrug.
- No figures at all, in digits or as a count.
- Plain spoken English, the way a footballer talks when no cameras are on. Say "I". Call the manager "the manager" or "the gaffer", never "he" or "she".
- Do not copy the sentences you are given. No greeting, no lists, no headings, no markdown, no quotation marks, no dashes as punctuation. Never talk about facts you were given, artificial intelligence, a game, a program or simulations.`;

export function askFor(x: Piece, before: string[]): string {
  return [
    `Write this: ${x.task}`, `What has to come across:\n${x.plain.join('\n')}`, x.more?.length ? `What it rests on. Use it to judge how strongly to put things, and bring in anything in it that stands out:\n${x.more.join('\n')}` : '',
    before.length ? `What you wrote the last few times, about other things. Sound like the same man, but use different openings and phrases:\n${before.map((b) => `"${b}"`).join('\n')}` : '', 'Reply with your words and nothing else.',
  ].filter(Boolean).join('\n\n');
}

/** What he wrote, a paragraph at a time, or why it cannot be used. */
export function tidy(text: string, x: Piece): string[] | string {
  const ps = text.replace(/[*_#`]+/g, '').replace(/\s*—\s*|\s+–\s+/g, ', ').split(/\n+/).map((p) => p.trim().replace(/^["“](.*)["”]$/, '$1').trim()).filter(Boolean), all = ps.join(' ');
  if (!all) return 'You wrote nothing.';
  if (/\d/.test(all)) return 'There is a figure in it. Say it again without any figures.';
  if (all.length > 1100) return 'That is too long. Say it again in half the words.';
  const lost = (x.must ?? []).filter((n) => !all.includes(n));
  return lost.length ? `You left out ${lost.join(' and ')}. Say it again with everybody in it.` : ps;
}
/** One piece in his words. He gets a second go if the first will not do, and after that the built-in lines are better. */
export async function write(m: Model, system: string, x: Piece, before: string[], signal?: AbortSignal): Promise<string[]> {
  const turns: Turn[] = [{ who: 'me', text: askFor(x, before) }];
  for (let k = 0; k < 2; k++) {
    const a = await m.ask({ system, tools: [], turns, signal });
    if (a.end !== 'done') throw new Trouble('other', `ended with ${a.end}`);
    const got = tidy(a.text, x);
    if (typeof got !== 'string') return got;
    turns.push({ who: 'him', text: a.text || 'Nothing.', calls: [], kept: a.text ? a.kept : undefined }, { who: 'me', text: got });
  }
  throw new Trouble('other', 'would not do');
}
