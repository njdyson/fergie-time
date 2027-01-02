/**
 * What a member of staff builds his words round.
 *
 * Handed everything at once, a model goes through the lot in the same order and everybody sounds alike. So the game also
 * settles which one thing matters most about this man today, going by who he is, where he stands in the side and what
 * this member of staff cares about. Each of these is a fact the manager could look up. None of it is a true rating.
 */
import { clubOf, squadOf } from '../world/brains.ts';
import { compared, standing, TEST, type CoachMark, type CoachReport, type TestKey } from '../world/coaching.ts';
import { factOf, natureOf, onMind, showsIt } from '../world/aides.ts';
import { learned, onHisMind } from '../world/character.ts';
import { SKILL_NAME, type Player } from '../world/player.ts';
import { jobName } from '../world/places.ts';
import type { Staff } from '../world/staff.ts';
import type { World } from '../world/types.ts';
import { fact } from '../world/voice.ts';
import { seasonTotal } from '../world/week.ts';

/** What he is like underneath and how things are for him. It colours what he says, and it is never a reason to shade the truth. */
export function lifeOf(w: World, s: Staff): string {
  const on = onMind(s, w).slice(0, 4).map((m) => `${factOf(m)}, which ${m.v <= -0.4 ? 'hurt' : m.v < 0 ? 'bothered you' : m.v < 0.4 ? 'pleased you' : 'meant a great deal to you'}`), now = showsIt(s, w).map((x) => x.text);
  return `Your nature, which shows in how you talk. Never describe yourself with these words: ${natureOf(s).map((x) => x.word).join(', ')}.
How things are for you here: ${now.length ? `${now.join('. ')}.` : 'no complaints.'}${on.length ? ` On your mind: ${on.join('; ')}.` : ''}${s.inner?.warned ? ' You have told the manager that you may leave in the summer.' : ''} In those notes "he" is you and "you" is the manager. Let it colour your tone a little. Bring it up only if the manager asks how you are, or it bears on what you are talking about. It never changes what is true: you do not hold anything back, or make anything sound better or worse, because of how you feel.`;
}

/** The same for the same words, and spread evenly. */
export function sum(t: string): number { let h = 2166136261; for (let i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 16777619); h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); return (h ^ (h >>> 13)) >>> 0; }

/** What he thinks football comes down to. His for as long as he works, and what he sees first in anybody. */
interface Creed { says: string; sees: TestKey[] }
const CREEDS: Creed[] = [
  { says: 'You believe football is won by running. You forgive a bad touch sooner than a man who jogs back.', sees: ['lasts', 'quick'] },
  { says: 'You believe the ball does the work. A man who looks after it can always play for you.', sees: ['pass', 'cross'] },
  { says: 'You believe in defending first. You judge everybody, strikers too, by what happens when we lose the ball.', sees: ['tackle', 'save'] },
  { says: 'You believe in end product. Nice football that leads to nothing annoys you.', sees: ['shoot', 'cross'] },
  { says: 'You love a player who takes his man on, and you would rather he tried and lost it than played safe.', sees: ['beat', 'quick'] },
  { says: 'You care about the fit of a side more than about one man. You always think about who he plays with and who he keeps out.', sees: [] },
];
const FIELD: Record<NonNullable<Staff['field']>, number[]> = { defence: [2, 5], attack: [3, 4, 1], fitness: [0], keepers: [2, 1], youth: [4, 1] };
const creed = (s: Staff): Creed => { const of = s.field ? FIELD[s.field] : CREEDS.map((_, i) => i); return CREEDS[of[sum(`${s.id}creed`) % of.length]!]!; };
export const believes = (s: Staff): string => creed(s).says;

/** How each of them talks when he has time to choose his words. */
export const TONGUE: Record<Staff['manner'], string> = {
  warm: 'You talk about the person before the player. You are on his side even when the news is bad, and you look for what would help him.',
  blunt: 'Short, flat sentences. You give the verdict first and do not soften it. You never say perhaps.',
  dry: 'You understate everything. Praise from you sounds like an admission, and criticism like a passing remark. A dry aside now and then, never a joke for its own sake.',
  keen: 'You talk fast and get carried away by a player you like. You cannot hide it when you are disappointed either.',
};

/** Each of them on other days, about nobody in particular. A model catches a voice from lines like these far better than from being told about it. */
export const HEARD: Record<Staff['manner'], string[]> = {
  warm: ['He is a good lad and he knows he got that one wrong. Give him a week and he will put it right.', 'Have a quiet word with him, would you? Coming from you it would mean a lot.'],
  blunt: ['No. Not ready. Saying it nicely will not change that.', 'Play him. We have talked about it long enough.'],
  dry: ['He was very good. I shall deny saying so.', 'I have seen worse ideas. I have had some of them.'],
  keen: ['Oh, I love him! Get him out there and get out of his way!', 'Ah, that one hurt. He is so much better than that and he knows it!'],
};

/** How a piece is built. None of them asks for anything that is not in the facts. */
const SHAPES = [
  'Open with what you would do with him, then why.', 'One sentence, and make it count.', 'Open with the doubt, then your verdict.', 'Two short sentences that pull against each other.',
  'Say it, then what it means for how we play.', 'Say what you would tell him to his face.', 'Put a question to the manager, and say which way you lean.',
];
export const shape = (key: string, from = SHAPES): string => from[sum(key) % from.length]!;

/** His part in the side this season, in words. */
function part(w: World, p: Player): string {
  const ours = w.fixtures.filter((f) => f.score && (f.home === w.me || f.away === w.me)).length, t = seasonTotal(p, w.season), share = ours ? t.mins / (90 * ours) : 0;
  return ours < 3 ? 'The season has hardly started.' : !t.apps ? 'He has not played this season.' : share > 0.75 ? 'He plays nearly every match.' : share > 0.45 ? 'He is in and out of the side.' : 'He has hardly played this season.';
}
const avg = (xs: number[]): number => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);
const form = (p: Player): 'good' | 'bad' | '' => (p.form.length < 3 ? '' : avg(p.form.slice(-4)) >= 7 ? 'good' : avg(p.form.slice(-4)) < 6.2 ? 'bad' : '');

export interface View { facts: string[]; lead: string; shape: string }
/** The coach on one of ours. */
export function viewOf(w: World, s: Staff, p: Player, r: CoachReport): View {
  const gk = p.pos[0] === 'GK', sees = creed(s).sees, sure = r.marks.filter((m) => m.of > 1 && m.sure >= 0.6), dark = r.marks.filter((m) => m.sure < 0.6), noun = (m: CoachMark): string => TEST[m.k].noun;
  const facts = sure.map((m) => `In training, ${noun(m)}: ${standing(m, gk)}${r.job.includes(m.k) ? '' : ' (not a big part of his job)'}`);
  if (r.shows) facts.push(r.shows);
  // said about everybody it says nothing, so only where it leaves a hole in the middle of his job
  const hole = dark.filter((m) => m.k === r.job[0] || !sure.length);
  if (hole.length && (!sure.length || sum(`${p.id}hole${r.md}`) % 5 === 0)) facts.push(`You have not seen enough to judge his ${hole.map(noun).join(', ')}`);
  facts.push(part(w, p));
  const f = form(p), age = p.age <= 21 ? 'He is young and still learning' : p.age >= 31 ? 'He is near the end of his career' : '';
  if (f) facts.push(f === 'good' ? 'He has been playing well lately' : 'He has not been playing well lately');
  if (age) facts.push(age);
  if (p.contract <= 1) facts.push('His contract ends this summer');
  if (p.learning) facts.push(`He is training to play as: ${jobName(p.learning)}`);
  if (p.focus && p.focus !== 'rest') facts.push(`You are working with him on: ${SKILL_NAME[p.focus].toLowerCase()}`);
  // the man he is up against, and where the two of them differ most
  const mins = (q: Player): number => seasonTotal(q, w.season).mins, rival = squadOf(w, clubOf(w, w.me)).filter((q) => q !== p && q.pos[0] === p.pos[0]).sort((a, b) => mins(b) - mins(a))[0], gap = rival ? compared(w, p, rival).filter((g) => r.job.includes(g.k)) : [];
  const better = gap.filter((g) => g.by > 0.5)[0], worse = gap.filter((g) => g.by < -0.5).pop();
  const against = rival && (better || worse) ? `${[better ? `better than ${rival.last} at ${TEST[better.k].noun}` : '', worse ? `not as good as ${rival.last} at ${TEST[worse.k].noun}` : ''].filter(Boolean).join(', but ')}` : '';
  if (against) facts.push(`${rival!.last} plays in the same position. In training he is ${against}`);
  const likes = learned(p).map((x) => x.word), mind = onHisMind(p, w).find((m) => Math.abs(m.v) >= 0.3);
  if (likes.length) facts.push(`What you have learnt about his character: ${likes.join(', ')}`);
  if (mind) facts.push(`On his mind: ${fact(mind)}. He ${mind.v < 0 ? 'took it badly' : 'was delighted'}`);

  // what could be the heart of it, and how much it deserves to be
  const leads: Array<[number, string]> = [], job = sure.filter((m) => r.job.includes(m.k)), weigh = (m: CoachMark): number => Math.abs(m.z) + (sees.includes(m.k) ? 0.7 : 0);
  for (const m of job) if (Math.abs(m.z) > 0.45) leads.push([weigh(m), m.z > 0 ? `${noun(m)}, a strength` : `${noun(m)}, a weakness`]);
  for (const m of sure) if (!r.job.includes(m.k) && m.z > 0.9) leads.push([weigh(m) - 0.2, `${noun(m)}, which you would not look for in his position. Is there a use for it?`]);
  if (against) leads.push([0.9 + (sees.length ? 0 : 1), `him or ${rival!.last}. Come down on one side if the facts let you`]);
  if (f && avg(job.map((m) => m.z)) * (f === 'good' ? 1 : -1) < -0.1) leads.push([1.5, f === 'good' ? 'he plays better than he trains' : 'he trains better than he has been playing']);
  if (mind && mind.v < 0) leads.push([1.1, 'his head, which is not right, more than what he can do']);
  if (age && sure.length) leads.push([0.8, p.age <= 21 ? 'his age, and the thing he most has to put right while he is young' : 'his age, and whether what he has left is enough for his position']);
  // not always the heaviest, so that two men who are alike do not get the same report
  const top = leads.sort((a, b) => b[0] - a[0]).slice(0, 3), i = top.length ? [0, 0, 0, 1, 1, 2][sum(`${s.id}${p.id}${r.md}`) % 6]! % top.length : 0;
  return { facts, lead: top[i]?.[1] ?? (sure.length ? 'he does nothing badly and nothing well, and whether we can do better' : 'you have not seen enough of him to say'), shape: shape(`${p.id}${r.season}.${r.md}`) };
}
