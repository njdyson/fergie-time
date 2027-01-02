/**
 * What the staff write, in their own words: reports, comments and messages.
 *
 * The game settles what there is to say, here as everywhere. The built-in lines are both the facts for the model and
 * what is shown to anybody without a key, or when nobody answers. So a model never decides what is true of a player. It
 * only says it better, and differently from last time.
 */
import type { Report } from '../world/report.ts';
import type { CoachReport } from '../world/coaching.ts';
import { clubOf } from '../world/brains.ts';
import type { oldScores } from '../world/opponents.ts';
import { aJob } from '../world/places.ts';
import { onPens, spotKicks } from '../world/pens.ts';
import { coachSays, SAID, type Thinking } from '../world/plan.ts';
import type { Player } from '../world/player.ts';
import { factOf, onMind, saysOf } from '../world/aides.ts';
import { onHisMind, traitsOf } from '../world/character.ts';
import { moodOf } from '../world/mood.ts';
import { fact, outlook } from '../world/voice.ts';
import { inBrief, judged, verdict, wanted, type Brief, type Find } from '../world/scouting.ts';
import { inWords, PARTS, type RivalReport } from '../world/rivals.ts';
import { LOOKS, rank } from '../world/seen.ts';
import { coachOf, type Staff } from '../world/staff.ts';
import { character } from '../world/manners.ts';
import type { Msg, World } from '../world/types.ts';
import type { Remark } from '../match/review.ts';
import type { Side } from '../engine/types.ts';
import { VOICE } from './assistant.ts';
import { Trouble, type Model, type Turn } from './model.ts';
import { judgement } from './scout.ts';
import { onProspect, type Prospect } from '../world/talent.ts';
import { believes, HEARD, lifeOf, shape, TONGUE, viewOf } from './view.ts';

export interface Piece {
  /** what sort of thing it is, so that he does not repeat himself from one to the next */
  kind: string;
  /** what he is writing, and how long it should be */
  task: string;
  /** who it is about, so that he can pick up where he left off */
  of?: string;
  /** what makes it the same piece again, when the facts round it move on. He said it on the day, and it stays as he said it */
  once?: string;
  /** what he knows, as facts for him to choose from. With these he is never shown the built-in lines */
  facts?: string[];
  /** the one thing to build it round, and how */
  lead?: string; shape?: string;
  /** the built-in lines. Without `facts` they are everything that has to be said */
  plain: string[];
  /** what those lines rest on */
  more?: string[];
  /** names that have to be in it */
  must?: string[];
}

// ── What there is to write ──────────────────────────────────────────────────

const about = (p: Player): string => `${p.first} ${p.last}, ${p.age}, ${aJob(p.pos[0]!)}`;
/** The coach on one of ours, after a proper look at him. */
export const onPlayer = (w: World, p: Player, r: CoachReport): Piece => ({ kind: 'player', of: p.id, once: `${p.id}${p.last}${r.season}.${r.md}`, task: `What you would say to the manager about our player ${about(p)}, after training. One to three short sentences.`, plain: r.say, ...viewOf(w, coachOf(w), p, r) });
const MATCH = [
  'Open with the man who decided it, one way or the other, then what it says about the side.', 'Open with the thing you would change before the next match, then what made you think so.', 'Say how it felt to sit through, in a sentence, then the one thing that explains the result.',
  'Argue one point about the match and stop. Name at most two players.', 'Open with what went right, however small, then what did not.',
];
/** The assistant on the match just played. `name` turns a player's id into his name. */
export function onMatch(r: Report, side: Side, said: Remark[][], opponent: string, name: (id: string) => string): Piece {
  const a = r.score[side], b = r.score[1 - side]!, how = r.pens ? `drew ${a}-${b} with ${opponent} and ${r.pens[side] > r.pens[1 - side]! ? 'won' : 'lost'} on penalties` : a > b ? `beat ${opponent} ${a}-${b}` : a < b ? `lost to ${opponent} ${b}-${a}` : `drew ${a}-${b} with ${opponent}`;
  const named = (t: string): string => t.replace(/\{([^}]+)\}/g, (_, id: string) => name(id));
  // he knows who plays for whom, and the lines do not always say
  const ids = [...new Set(said.flat().flatMap((x) => [...x.text.matchAll(/\{([^}]+)\}/g)].map((m) => m[1]!)))], of = (s: number): string => ids.filter((id) => r.lines.find((l) => l.id === id)?.side === s).map(name).join(', ');
  const sides = [[of(side), 'Ours'], [of(1 - side), 'Theirs']].flatMap(([who, what]) => (who ? [`${what}: ${who}`] : []));
  const heard = said.flat().map((x) => `${named(x.text)} (${named(x.about)}: ${named(x.figure)})`), key = `${r.score.join()}${r.motm}${r.ticks}`;
  return {
    kind: 'match', task: `What you say to the manager after the match. We ${how}. One or two short paragraphs.`, plain: said.map((p) => p.map((x) => named(x.text)).join(' ')),
    shape: shape(key, MATCH), facts: [...sides, ...heard],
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
const SCOUT = ['Open with whether you would sign him, then the reason.', 'Describe the kind of player he is, as if to somebody who has never seen him, then your doubt.', 'Open with your doubt, then whether it would stop you.', 'Say it in one or two sentences and stop.'];
/** A scout on a man he has followed. */
export const onFollowed = (w: World, p: Player, done: boolean): Piece => ({
  kind: 'followed', of: p.id, shape: shape(`${p.id}${done}`, SCOUT), facts: judgement(w, p).split(/(?<=[.;]) /), task: `${done ? 'Your report' : 'What you can say so far'} on ${about(p)}, a player at another club that you ${done ? 'have been watching' : 'are still watching'}. One to three short sentences.`, plain: [inBrief(judged(w, p))],
});
/** A scout on a young player he has noticed. The hunch has to survive in his own words. */
export const onYoung = (w: World, x: Prospect): Piece => ({
  kind: 'young', of: x.p.id, shape: shape(`${x.p.id}young`, SCOUT), facts: [...onProspect(w, x), ...judgement(w, x.p).split(/(?<=[.;]) /)], task: `What you think of ${about(x.p)}, a young player at another club whom you noticed while looking for talent. One to three short sentences. Say how far you think he could go, and that it is only a hunch.`, plain: [onProspect(w, x).join(' ')],
});
/** A scout on a man he found for a brief. */
export const onFind = (w: World, b: Brief, f: Find): Piece => ({
  kind: 'find', task: `What you think of ${about(w.players[f.player]!)}, a player at another club that you found when the manager asked for ${/^[aeiou]/.test(wanted(b)) ? 'an' : 'a'} ${wanted(b)}. One to three short sentences. Say whether you would go for him.`, plain: [verdict(w, b, f)], of: f.player, shape: shape(`${f.player}${b.id}`, SCOUT),
  facts: [verdict(w, b, f), ...f.marks.map((m) => `${LOOKS[m.k].name}: ${rank(m.z, m.k)}${m.sure < 0.5 ? ', but not seen enough to be sure' : ''}`)],
});
/** A scout on the side we play next. */
export function onRival(w: World, r: RivalReport): Piece {
  const o = clubOf(w, r.club), says = PARTS.flatMap(([k]) => { const xs = r.found.filter((x) => x.part === k); return xs.length ? [xs.map((x) => inWords(w, x)).join(' ')] : []; });
  return {
    kind: 'rival', task: `Your report on ${o.name}, who we play next and whom you have been watching. Two short paragraphs: how they play and who to watch, then where we can hurt them. Apart from what is said here, do not tell the manager what team or tactics to pick.`,
    plain: says.length ? says : [r.seen ? 'Nothing about them stands out, good or bad.' : 'I have not seen them play yet.'],
    more: [...r.found.flatMap((x) => (x.meets ? [`Their ${w.players[x.who!]!.last} is likely to come up against our ${w.players[x.meets]!.last}`] : [])), `Usual shape: ${o.tactic.name}`], must: [...new Set(r.found.flatMap((x) => (x.who ? [w.players[x.who]!.last] : [])))],
  };
}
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

/** One of the staff, on how things are going for him. */
export const onWork = (w: World, s: Staff): Piece => ({
  kind: 'work', task: 'How things are going for you in your job here, said to the manager, who has just asked. One to three short sentences.', plain: saysOf(s, w),
  more: onMind(s, w).slice(0, 4).map((m) => `${factOf(m)}: ${m.v <= -0.4 ? 'this hurt' : m.v < 0 ? 'this bothered you' : m.v < 0.4 ? 'this pleased you' : 'this meant a great deal to you'}`),
});

// ── Putting it in his words ─────────────────────────────────────────────────

const JOB: Record<Staff['job'], string> = { assistant: 'assistant manager', coach: 'coach', scout: 'scout' };
export const whoWrites = (w: World, s: Staff): string => `You are ${s.first} ${s.last}, ${JOB[s.job]} at ${clubOf(w, w.me).name}, a football club. You are writing to ${w.manager}, the manager.

What people say about you, which you never mention yourself: ${character(s)}
${VOICE[s.manner]}
${lifeOf(w, s)}
How you talk: ${TONGUE[s.manner]} Somebody who knows you would recognise it from one line.
You on other days, to show how you sound. Never use these lines or their wording:
${HEARD[s.manner].map((x) => `"${x}"`).join('\n')}
What you believe: ${believes(s)} It colours what you notice and what you make of it. Never state it as a rule.

You are given what you know, and you say what you make of it.
- You have an opinion, and you commit to it. Pick what matters and leave the rest out. Never go through a player quality by quality.
- Say only what the facts say. Never add a reason, an event, a name or a quality of a player that is not in them. What it means for the side, and what you would do about it, is yours to say. If they say you are not sure, or have not seen enough, you are not sure.
- Keep the strength of it. Good is not brilliant, and a doubt is not a disaster.
- No figures at all, in digits or as a count. The manager has the figures beside your words. Say what they mean.
- Plain spoken English, as a real football man would put it to somebody he works with. Say "I", and "we" for the club.
- Start with what matters most, not with a greeting and not with a saying. No sign-off.
- Do not copy the sentences you are given, and do not open or phrase things the way you did before. Keep clear of stock lines such as in the picture, useful to us, stands out, holding him back, a work in progress or something to build on.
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

export function askFor(x: Piece, before: string[], last?: string): string {
  const again = last ? `What you said about him last time. Do not say it again: say what you make of him now, from another side:\n"${last}"` : '', used = before.length ? `What you wrote the last few times, about other things. Use none of these openings, phrases or ways of building it:\n${before.map((b) => `"${b}"`).join('\n')}` : '';
  if (x.facts) return [`Write this: ${x.task}`, x.lead ? `Your point: ${x.lead}${/[.?]$/.test(x.lead) ? '' : '.'} That is a note to yourself, so do not use its words.` : '', x.shape ? `How: ${x.shape}` : '', `What you know. Most of it should stay unsaid. Use only what bears on your point:\n${x.facts.map((f) => `- ${f}`).join('\n')}`, again, used, 'Reply with your words and nothing else.'].filter(Boolean).join('\n\n');
  return [
    `Write this: ${x.task}`, x.shape ? `How: ${x.shape}` : '', `What has to come across:\n${x.plain.join('\n')}`, x.more?.length ? `What it rests on. Use it to judge how strongly to put things, and bring in anything in it that stands out:\n${x.more.join('\n')}` : '',
    used, 'Reply with your words and nothing else.',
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
const opens = (t: string): string => t.toLowerCase().replace(/[^\p{L}' ]/gu, '').split(/\s+/).slice(0, 3).join(' ');
/** One piece in his words. He gets a second go if the first will not do, and after that the built-in lines are better. */
export async function write(m: Model, system: string, x: Piece, before: string[], signal?: AbortSignal, last?: string): Promise<string[]> {
  const turns: Turn[] = [{ who: 'me', text: askFor(x, before, last) }];
  for (let k = 0; k < 2; k++) {
    const a = await m.ask({ system, tools: [], turns, signal });
    if (a.end !== 'done') throw new Trouble('other', `ended with ${a.end}`);
    let got = tidy(a.text, x);
    // the same way in as last time is the first thing anybody notices
    if (typeof got !== 'string' && k === 0 && [...before, last ?? ''].some((b) => b && opens(b) === opens((got as string[])[0]!))) got = 'You opened that way before. Say it again with a different opening.';
    if (typeof got !== 'string') return got;
    turns.push({ who: 'him', text: a.text || 'Nothing.', calls: [], kept: a.text ? a.kept : undefined }, { who: 'me', text: got });
  }
  throw new Trouble('other', 'would not do');
}
