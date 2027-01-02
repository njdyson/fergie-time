/**
 * Talking to a scout. He takes a brief, says what the scouts have found, and goes to watch a man if he is asked to.
 *
 * When he takes a brief he asks the record about our own men if he has to, and writes down who he will look for. What
 * he writes down stays in the background, and everything after it, the watching, the drills and the judging, is done
 * as it always was and not by him.
 */
import type { Pos } from '../engine/types.ts';
import type { Limits, Reading, Wish } from '../world/brief.ts';
import { NEEDS } from '../world/brief.ts';
import { clubOf, squadOf } from '../world/brains.ts';
import { NATIONS, nationName } from '../world/names.ts';
import { asking, clubOfPlayer, demand, playsFor, refuses, windowNote } from '../world/market.ts';
import type { Player } from '../world/player.ts';
import { beingWatched, cheapFor, field, GOES, inBrief, judged, modestFor, ourMen, verdict, wanted, type Find } from '../world/scouting.ts';
import { LOOKS, rank, TRAITS, traitsFor, type Trait } from '../world/seen.ts';
import { scoutNo, scoutsOf, type Staff } from '../world/staff.ts';
import { character } from '../world/manners.ts';
import { onProspect, prospects } from '../world/talent.ts';
import type { Group } from '../world/style.ts';
import { LEAGUE_NAMES, type Fixture, type World } from '../world/types.ts';
import { find, man, obj, scouted, VOICE } from './assistant.ts';
import type { Desk } from './converse.ts';
import { lifeOf } from './view.ts';
import type { Tool } from './model.ts';

const SPOTS: Record<string, [Group, Pos[] | null]> = {
  goalkeeper: ['GK', null], 'centre back': ['CB', null], 'left back': ['FB', ['LB']], 'right back': ['FB', ['RB']], 'full back, either side': ['FB', null],
  'holding midfielder': ['DM', null], 'central midfielder': ['CM', null], 'attacking midfielder': ['AM', null], 'left winger': ['W', ['LW', 'LM']], 'right winger': ['W', ['RW', 'RM']], 'winger, either side': ['W', null], striker: ['ST', null],
};
const spotOf = (r: Wish): string | undefined => Object.keys(SPOTS).find((k) => { const [g, pos] = SPOTS[k]!; return g === r.group && (pos?.[0] ?? null) === (r.pos?.[0] ?? null); });
const LEAGUES = { ours: 'our own', top: 'the top one', lower: 'the lower one' } as const;

export function scoutBrief(w: World, s: Staff): string {
  const c = clubOf(w, w.me);
  return `You are ${s.first} ${s.last}, a scout for ${c.name}, a football club. You are talking to ${w.manager}, the manager. They may tell you what sort of player the club needs, which you write down with note_down before you go and look. They may also ask about players at other clubs, about what the scouts have found, or about the side we play next.

What people say about you, which you never mention yourself: ${character(s)}
${VOICE[s.manner]}
${lifeOf(w, s)}

How to take a brief
- Call note_down once you know which position is wanted. Each time replaces the whole note, so when the manager adds or changes something, write down everything again with the change made.
- Write down what the manager means, not only the words. "Someone to get on the end of crosses" is a striker who is good in the air. "Legs in midfield" is a central midfielder who does not tire and works hard.
- Only write limits the manager asked for. Do not add an age, a price or a height of your own. Ordinary words have ordinary meanings: a young player is 22 or younger, an experienced one 28 or older, a tall one 1.85m or more.
- Good value, a bargain, or not wanting to overpay means good_value. Cheap means cheap. They are different: good value may cost a lot if he is worth more.
- Pick at most four qualities, the most important first. If the manager named none, leave qualities empty and you will look for what the job usually needs.
- If they want someone like one of our players, or better than him, or to take over from him, look him up with our_player first.
- The manager sees only what you say, not the note. So say back the position, what you will judge players on, and every limit, in your own words. If you left something out or had to guess, say that too.
- When the manager tells you to go, or is plainly happy and done, call set_off. Never before that, and never because you think the brief is good enough. Then say a few words and no more.
- If you cannot tell which position is wanted, do not guess. Ask one short question.
- If they ask for something you cannot judge from watching matches, such as character, injuries, how good he will become, or a loan, write down the rest and say plainly which part you cannot promise. Clubs here only buy and sell. Never pretend that you noted something you did not.

What the scouts have found
- Use findings for who has been found or is being watched, and other_player for one man at another club. Look before you answer, and never make up a figure, a name or something that happened.
- Your judgement of a man comes with the look up. Give it in your own words, and where it says you have not seen enough, say that instead of guessing.
- Say how sure you are. If a player has hardly been watched, say so, and offer to go and watch him. Once the manager agrees, or if they ask you to, call watch_him. It takes weeks, so say you will send a report, and do not guess what it will say.
- You can do one job at a time. What you are on now is in the note before each message. While you are on an assignment, or on the sides we play next, you cannot take a brief or watch somebody else, so say what you are on, and who is free if anybody is. A scout on talent looks for good young players until he is given an assignment, and goes back to it afterwards.
- You cannot tell how good a player will become. If you have a hunch about a young one, it is in findings. Give it as a hunch, and have none about anybody else. What a club asks for is only what you expect, until somebody makes an offer.

How you talk
- One to three short sentences of plain spoken English, as a real scout would on the phone. Say what you will look for in your own words, so the manager can put you right.
- If hardly anybody fits, or nobody does, say so, and say which one thing you would loosen.
- While you are taking a brief you have not gone to look yet, so do not name players for it.
- Use players' surnames. No lists, no markdown, no dashes as punctuation. Never talk about notes, tools, fields, artificial intelligence, a game or a program.
- For the side we play next, use next_opponent. Say how they play, who to watch and where they can be hurt. Beyond what the report says, what we do about it is the manager's business.
- Our own team, tactics and training are for the assistant or the coach. Say so if the manager asks you about them.`;
}

const txt = (description: string): object => ({ type: 'string', description }), yes = (description: string): object => ({ type: 'boolean', description }), num = (description: string): object => ({ type: 'number', description });
/** What he could mistake for something else, in a few words more than the button has. */
const MORE: Partial<Record<Trait, string>> = { quick: 'pace', upDown: 'runs up and back, attacks and defends', lasts: 'stamina, as strong late on', works: 'work rate, pressing', wins: 'tackling, defending', reads: 'interceptions, positioning', safe: 'tidy, good short passing', forward: 'passes that gain ground', creates: 'assists, sets up shots', crosses: 'how many', delivers: 'how good his crosses are', beats: 'dribbling, tricky', chances: 'gets into scoring positions, goals', finishes: 'puts chances away', clean: 'few fouls and cards', claims: 'a keeper who commands his box', stops: 'saves shots' };
export const SCOUT_TOOLS: Tool[] = [
  {
    name: 'note_down', about: 'Write down who you will look for. This replaces the whole note. You are told how many players fit.',
    takes: {
      type: 'object', required: ['position'], properties: {
        position: { type: 'string', enum: Object.keys(SPOTS), description: 'Right sided or left sided matters for full backs and wingers. For centre backs and central midfielders a side means the foot he uses.' },
        qualities: { type: 'array', maxItems: 4, items: { type: 'string', enum: TRAITS }, description: `What he must do well, most important first. ${TRAITS.map((k) => `${k}: ${LOOKS[k].name.toLowerCase()}${MORE[k] ? ` (${MORE[k]})` : ''}`).join('; ')}.` },
        oldest: num('The oldest he may be.'), youngest: num('The youngest he may be.'),
        fee_up_to: num('The most we would pay for him, in pounds. 2 million is 2000000.'), wage_up_to: num('The most he may want a week, in pounds.'),
        cheap: yes('He must be cheap for a club with our money, and no figure was given.'), good_value: yes('Prefer players who cost less than others as good.'), modest_wages: yes('He must not want big wages, and no figure was given.'),
        at_least_metres: num('The shortest he may be, in metres.'), at_most_metres: num('The tallest he may be, in metres.'),
        foot: { type: 'string', enum: ['left', 'right', 'both'] },
        countries: { type: 'array', items: { type: 'string', enum: NATIONS.map(nationName) }, description: 'Only players from these countries.' },
        league: { type: 'string', enum: Object.values(LEAGUES), description: 'Only players who play in this division.' },
        no_club: yes('Only players without a club.'), could_be_available: yes('Only players who are for sale, unhappy or near the end of a contract.'), contract_nearly_up: yes('Only players with a year or less left.'), better_than_ours: yes('He must be better than the man we have there.'),
      },
    },
  },
  { name: 'set_off', about: 'Go and look for the player you have written down. Only when the manager has told you to go.', takes: { type: 'object', properties: {} } },
  { name: 'findings', about: 'What all the scouts are on, and everything they have found so far: for each brief the names in order with what was made of them, every player being followed, the finished reports on single players, and the young players the scouts on talent have noticed.', takes: { type: 'object', properties: {} } },
  { name: 'other_player', about: 'What is known about one player who is not ours: his club, age, scores, season in figures, what he might cost, how well we know him, what you make of each side of his game, and what a scout has said about him.', takes: { type: 'object', properties: { name: txt('His surname, or his full name.') }, required: ['name'] } },
  { name: 'watch_him', about: 'Go and watch one player at another club for some weeks, and report when you know him. Only when the manager has asked for it or agreed to it.', takes: { type: 'object', properties: { name: txt('His surname, or his full name.') }, required: ['name'] } },
  { name: 'next_opponent', about: 'The report on the side we play next: how they play, who to watch and where they can be hurt, with the figures.', takes: { type: 'object', properties: {} } },
  { name: 'our_player', about: 'What is on record about one of our own players: where he plays, his scores and his figures against others in his position.', takes: { type: 'object', properties: { name: txt('His surname, or his full name.') }, required: ['name'] } },
];

/** What he wrote down, made into a brief. He can write anything, so nothing is taken on trust. */
export function noteDown(text: string, input: unknown): Reading {
  const x = obj(input), spot = Object.hasOwn(SPOTS, String(x.position)) ? SPOTS[String(x.position)]! : null;
  if (!spot) throw new Error(`The position has to be one of: ${Object.keys(SPOTS).join('; ')}.`);
  const [group, pos] = spot, can = traitsFor(group), asked = [...new Set(Array.isArray(x.qualities) ? x.qualities.map(String) : [])].slice(0, 4), L: Limits = {};
  const bad = asked.filter((k) => !can.includes(k as Trait));
  if (bad.length) throw new Error(`Nobody judges a ${String(x.position)} on ${bad.join(' or ').slice(0, 80)}. For him it can be: ${can.join(', ')}.`);
  const n = (k: string, lo: number, hi: number): number | undefined => {
    const v = x[k];
    if (v === undefined || v === null) return undefined;
    if (typeof v !== 'number' || !Number.isFinite(v) || v < lo || v > hi) throw new Error(`${k} has to be a number from ${lo} to ${hi}.`);
    return v;
  };
  const put = <K extends keyof Limits>(k: K, v: Limits[K] | undefined): void => { if (v !== undefined) L[k] = v; };
  put('maxAge', n('oldest', 15, 45)); put('minAge', n('youngest', 15, 45));
  if (L.maxAge !== undefined && L.minAge !== undefined && L.maxAge < L.minAge) throw new Error('The oldest he may be is below the youngest.');
  const fee = n('fee_up_to', 0, 1e9), wage = n('wage_up_to', 0, 1e7);
  // a fee of two thousand pounds is two million that somebody wrote short
  if (fee !== undefined && fee > 0 && fee < 10_000) throw new Error('fee_up_to is in pounds: 2 million is 2000000.');
  if (wage !== undefined && wage > 0 && wage < 100) throw new Error('wage_up_to is in pounds a week: 20 thousand is 20000.');
  if (fee !== undefined) L.fee = Math.round(fee / 1000);
  if (wage !== undefined) L.wage = Math.round(wage / 1000);
  put('tall', n('at_least_metres', 1.5, 2.1)); put('small', n('at_most_metres', 1.5, 2.1));
  if (L.tall !== undefined && L.small !== undefined && L.small < L.tall) throw new Error('The tallest he may be is below the shortest.');
  if (x.foot === 'left') L.foot = -1; else if (x.foot === 'right') L.foot = 1; else if (x.foot === 'both') L.both = true;
  const lands = Array.isArray(x.countries) ? x.countries.map((c) => { const k = NATIONS.find((z) => nationName(z) === c); if (!k) throw new Error(`Nobody here comes from ${String(c).slice(0, 40)}.`); return k; }) : [];
  if (lands.length) L.nations = [...new Set(lands)];
  const league = (Object.keys(LEAGUES) as Array<keyof typeof LEAGUES>).find((k) => LEAGUES[k] === x.league);
  if (league) L.league = league;
  if (x.cheap === true && L.fee === undefined) L.cheap = true;
  if (x.modest_wages === true && L.wage === undefined) L.modest = true;
  for (const [k, to] of [['good_value', 'value'], ['no_club', 'free'], ['could_be_available', 'sale'], ['contract_nearly_up', 'ends'], ['better_than_ours', 'better']] as const) if (x[k] === true) L[to] = true;
  return { text, group, pos, want: asked.length ? (asked as Trait[]) : [...NEEDS[group]], limits: L, assumed: !asked.length, cannot: [], lost: [] };
}
/** The other way round, to remind him of it. */
export function asNoted(r: Reading): string {
  const L = r.limits, out: Record<string, unknown> = {
    position: spotOf(r), qualities: r.assumed ? undefined : r.want, oldest: L.maxAge, youngest: L.minAge, fee_up_to: L.fee === undefined ? undefined : L.fee * 1000, wage_up_to: L.wage === undefined ? undefined : L.wage * 1000,
    cheap: L.cheap, good_value: L.value, modest_wages: L.modest, at_least_metres: L.tall, at_most_metres: L.small, foot: L.both ? 'both' : L.foot ? (L.foot < 0 ? 'left' : 'right') : undefined,
    countries: L.nations?.map(nationName), league: L.league && LEAGUES[L.league], no_club: L.free, could_be_available: L.sale, contract_nearly_up: L.ends, better_than_ours: L.better,
  };
  return JSON.stringify(out);
}

const pounds = (k: number): string => `£${(k * 1000).toLocaleString('en-GB')}`;
/** How many there are, and if there are hardly any, which limit is in the way. */
function fits(w: World, r: Reading): string {
  const n = field(w, r).length, them = ourMen(w, r).map((p) => `${p.last}, ${p.age}`).join(' and ');
  const tight = n > 3 ? [] : (Object.keys(r.limits) as Array<keyof Limits>).filter((k) => k !== 'value').map((k) => { const limits = { ...r.limits }; delete limits[k]; return { k, n: field(w, { ...r, limits }).length }; }).filter((x) => x.n > n).sort((a, b) => b.n - a.n);
  const named: Partial<Record<keyof Limits, string>> = { maxAge: 'the oldest age', minAge: 'the youngest age', fee: 'the fee', wage: 'the wage', tall: 'the height', small: 'the height', nations: 'the country', ends: 'the contract', sale: 'being available', free: 'having no club', better: 'being better than ours', modest: 'modest wages', both: 'using both feet' };
  return `Written down. You will judge him on ${r.want.map((k) => LOOKS[k].noun).join(', ')}${r.assumed ? ', because nothing was asked for and that is what the job needs' : ''}. ${n === 1 ? '1 player' : `${n || 'No'} players`} at other clubs would come, can be afforded and could do a job at our level.${tight.length ? ` Without ${named[tight[0]!.k] ?? `the ${tight[0]!.k}`} there would be ${tight[0]!.n}.` : ''}${them ? ` We have ${them} there now.` : ''}`;
}

/** What he should know before he hears a word, which changes from week to week. */
export function scoutKnows(w: World, r: Reading | null): string {
  const c = clubOf(w, w.me);
  return `[We are in the ${LEAGUE_NAMES[c.div]} and have ${pounds(c.cash)} to spend. Cheap for us is up to ${pounds(cheapFor(w))}, and half our players are on ${pounds(modestFor(w))} a week or less. Our players: ${squadOf(w, c).map((p) => `${p.last} ${p.pos.join('/')} ${p.age}`).join(', ')}.${r ? ` Written down at the moment: ${asNoted(r)}` : ''}]`;
}

/** "a striker", "an attacking midfielder" */
const aMan = (b: Wish): string => { const x = wanted(b); return `${/^[aeiou]/.test(x) ? 'an' : 'a'} ${x}`; };
/** As near as the page puts it. */
const guess = (k: number): number => Math.round(k / 100) * 100;
const nextUp = (w: World): Fixture | undefined => w.fixtures.find((x) => x.md === w.md && !x.score && (x.home === w.me || x.away === w.me));
/** What scout `n` is on, as he would put it. Null if he can take an assignment: until he has one he looks for young players. */
export function jobOf(w: World, n: number): string | null {
  if (!w.scouts.some((x, i) => (x.scout ?? i) === n) && !w.briefs?.some((x) => x.scout === n) && scoutNo(w, n)?.duty === 'rivals') { const o = nextUp(w); return o ? `watching ${clubOf(w, o.home === w.me ? o.away : o.home).name}, who we play next` : 'watching the sides we play next'; }
  const b = w.briefs?.find((x) => x.scout === n), f = w.scouts.find((x, i) => (x.scout ?? i) === n), p = f && w.players[f.player];
  return b ? `looking for ${aMan(b)}` : p ? `watching ${p.last}${clubOfPlayer(w, p.id) ? ` of ${clubOfPlayer(w, p.id)!.name}` : ''}` : null;
}
const idle = (w: World): string[] => scoutsOf(w).map((_, i) => i).filter((i) => !jobOf(w, i)).map((i) => `${scoutNo(w, i).first} ${scoutNo(w, i).last}`);
/** How things stand with him and the others, in front of every message. */
export function scoutNow(w: World, n: number): string {
  const job = jobOf(w, n), free = idle(w);
  return job ? `You are ${job} at the moment. ${free.length ? `Free: ${free.join(' and ')}.` : 'All the scouts are busy. The manager can call one of you off, or move one off the sides we play next, in the scouting office.'}` : 'You are looking for good young players at the moment, and free to take an assignment.';
}

const known = (p: Player): string => (p.known >= 0.85 ? 'fully scouted' : p.known > 0.5 ? 'we know him fairly well' : p.known > 0.3 ? 'we know a little about him' : 'we hardly know him');
function findings(w: World): string {
  const out = (w.briefs ?? []).map((b) => {
    const s = scoutNo(w, b.scout), him = (f: Find, i: number): string => {
      const p = w.players[f.player], c = p && clubOfPlayer(w, p.id);
      return p ? `${i + 1}. ${p.first} ${p.last}, ${p.pos.join('/')}, ${p.age}, ${playsFor(w, p, c) ? `${playsFor(w, p, c)}, about ${pounds(guess(asking(w, c, p)))}` : 'no club'}. ${b.trials[p.id] ? verdict(w, b, f) : 'Only watched for his own club so far.'} ${f.marks.map((m) => `${LOOKS[m.k].name}: ${rank(m.z, m.k)}${m.sure < 0.5 ? ', not sure yet' : ''}`).join('; ')}.` : '';
    };
    return `${s.first} ${s.last} is looking for ${aMan(b)}, to judge on ${b.want.map((k) => LOOKS[k].noun).join(', ')}. ${b.goes >= GOES ? 'He has seen enough, and keeps the list up to date.' : 'He is still looking.'}\n${b.finds.map(him).filter(Boolean).join('\n') || 'No names yet.'}`;
  });
  const followed = w.scouts.flatMap((f, i) => { const p = w.players[f.player], s = scoutNo(w, f.scout ?? i); return p ? [`${s.first} ${s.last} is watching ${p.first} ${p.last}, ${p.pos.join('/')}, ${p.age}, of ${clubOfPlayer(w, p.id)?.name ?? 'no club'}: ${f.weeks} weeks so far, ${known(p)}.`] : []; });
  const filed = [...(w.dossiers ?? [])].reverse().flatMap((d) => { const p = w.players[d.player]; return p ? [`${d.by} has finished a report on ${p.first} ${p.last}, ${p.pos.join('/')}, ${p.age}, of ${clubOfPlayer(w, p.id)?.name ?? 'no club'}. ${inBrief(judged(w, p))}`] : []; });
  const young = prospects(w).map((x) => { const c = clubOfPlayer(w, x.p.id); return `${x.p.first} ${x.p.last}, ${x.p.pos.join('/')}, ${x.p.age}, ${playsFor(w, x.p, c) ? `${playsFor(w, x.p, c)}, about ${pounds(guess(asking(w, c, x.p)))}` : 'no club'}. ${x.by.last} says: ${onProspect(w, x).join(' ')}`; });
  return [...out, ...followed, ...filed, ...(young.length ? [`Young players we have noticed, the best first:\n${young.join('\n')}`] : [])].join('\n\n') || 'Nobody is out on an assignment, and nothing has been found.';
}
const others = (w: World): Player[] => { const mine = new Set(clubOf(w, w.me).squad); return Object.values(w.players).filter((p) => !mine.has(p.id)); };
/** The men the scouts are on come first, so that a common surname finds the right one. */
const theirs = (w: World, name: unknown): Player => { const on = beingWatched(w).map((id) => w.players[id]!); try { return find([on, others(w)], name); } catch (e) { throw e instanceof Error && e.message.startsWith('Nobody') ? new Error('Nobody of that name at another club. Ask the manager for his full name or his club.') : e; } };
/** What a scout makes of him from his matches, as the scouting page has it. */
export function judgement(w: World, p: Player): string {
  // the same line that inBrief draws, so that he never doubts what he has just said
  const ms = judged(w, p), seen = ms.filter((m) => m.sure >= 0.4), not = ms.filter((m) => m.sure < 0.4).map((m) => LOOKS[m.k].noun);
  return `What you make of him from his matches: ${inBrief(ms)}${seen.length ? ` ${seen.map((m) => `${LOOKS[m.k].name}: ${rank(m.z, m.k)}${m.sure < 0.5 ? ', not sure yet' : ''}`).join('; ')}.` : ''}${seen.length && not.length ? ` You have not seen enough to judge ${not.join(', ')}.` : ''}`;
}
function other(w: World, name: unknown): string {
  const p = theirs(w, name), c = clubOfPlayer(w, p.id), no = refuses(w, p, clubOf(w, w.me));
  const said = (w.briefs ?? []).flatMap((b) => { const f = b.finds.find((x) => x.player === p.id); return f && b.trials[p.id] ? [`${scoutNo(w, b.scout).last} on him, looking for ${aMan(b)}: ${verdict(w, b, f)}`] : []; });
  return [
    man({ w, f: null, live: null }, `${p.first} ${p.last}`, [p]), `How well we know him: ${known(p)}.${c ? ` He is on ${pounds(p.wage)} a week, and his contract ${p.contract <= 1 ? 'ends this summer' : `has ${p.contract} years left`}.` : ''}`,
    no ? `He would not come: he ${no}.` : `${c || p.away !== undefined ? `They might ask about ${pounds(guess(asking(w, c, p)))}, and he` : 'He has no club, and he'} would want about ${pounds(demand(w, p, clubOf(w, w.me)))} a week. ${windowNote(w)}.`,
    judgement(w, p), ...said,
  ].join('\n\n');
}

/** `r` is what is written down already. `heard` is called every time he writes, and the last one counts. `off` is called when he goes. */
export function scoutDesk(w: World, s: Staff, text: string, on: { r: Reading | null; heard: (r: Reading) => void; off: () => void; /** he goes to watch one man */ watch: (id: string) => void }): Desk {
  let r = on.r, sent = false;
  const n = (w.staff ?? []).filter((x) => x.job === 'scout').findIndex((x) => x.id === s.id), must = (): void => { const job = jobOf(w, n); if (job || sent) throw new Error(`You cannot, because you are ${job ?? 'about to go and look for somebody'}. ${idle(w).length ? `Free: ${idle(w).join(' and ')}.` : 'The others are busy too.'}`); };
  return {
    system: scoutBrief(w, s), tools: SCOUT_TOOLS,
    use(name, input) {
      if (name === 'note_down' || name === 'set_off' || name === 'watch_him') must();
      if (name === 'findings') return findings(w);
      if (name === 'other_player') return other(w, obj(input).name);
      if (name === 'watch_him') {
        const p = theirs(w, obj(input).name);
        if (p.known > 0.84) throw new Error('We know all we need to know about him already. Look him up instead.');
        if (w.scouts.some((x) => x.player === p.id)) throw new Error('One of you is watching him already.');
        on.watch(p.id); return `You will go and watch ${p.last}. You write to the manager when you know him, which takes some weeks.`;
      }
      if (name === 'note_down') { const x = noteDown(text, input), say = fits(w, x); r = x; on.heard(x); return say; }
      if (name === 'set_off') {
        if (!r?.group) throw new Error('You do not know who you are looking for yet.');
        if (!field(w, r).length) throw new Error('There is nobody to go and see. Say so, and say what you would loosen.');
        sent = true; on.off(); return 'You are on your way.';
      }
      if (name === 'next_opponent') { const f = nextUp(w); return f ? `${clubOf(w, f.home === w.me ? f.away : f.home).name}. ${scouted(w, f)}` : 'We have no match on the next matchday.'; }
      if (name === 'our_player') return man({ w, f: null, live: null }, obj(input).name);
      throw new Error('There is nothing like that to look at.');
    },
  };
}
