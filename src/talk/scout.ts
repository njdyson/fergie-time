/**
 * Telling a scout what we need. He listens, asks the record about our own men if he has to, and writes down who he
 * will look for. What he writes down stays in the background, and everything after it, the
 * watching, the drills and the judging, is done as it always was and not by him.
 */
import type { Pos } from '../engine/types.ts';
import type { Limits, Reading, Wish } from '../world/brief.ts';
import { NEEDS } from '../world/brief.ts';
import { clubOf, squadOf } from '../world/brains.ts';
import { NATIONS, nationName } from '../world/names.ts';
import { cheapFor, field, modestFor, ourMen } from '../world/scouting.ts';
import { LOOKS, TRAITS, traitsFor, type Trait } from '../world/seen.ts';
import { character, type Staff } from '../world/staff.ts';
import type { Group } from '../world/style.ts';
import { LEAGUE_NAMES, type World } from '../world/types.ts';
import { man, VOICE } from './assistant.ts';
import type { Desk } from './converse.ts';
import type { Tool } from './model.ts';

const SPOTS: Record<string, [Group, Pos[] | null]> = {
  goalkeeper: ['GK', null], 'centre back': ['CB', null], 'left back': ['FB', ['LB']], 'right back': ['FB', ['RB']], 'full back, either side': ['FB', null],
  'holding midfielder': ['DM', null], 'central midfielder': ['CM', null], 'attacking midfielder': ['AM', null], 'left winger': ['W', ['LW', 'LM']], 'right winger': ['W', ['RW', 'RM']], 'winger, either side': ['W', null], striker: ['ST', null],
};
const spotOf = (r: Wish): string | undefined => Object.keys(SPOTS).find((k) => { const [g, pos] = SPOTS[k]!; return g === r.group && (pos?.[0] ?? null) === (r.pos?.[0] ?? null); });
const LEAGUES = { ours: 'our own', top: 'the top one', lower: 'the lower one' } as const;

export function scoutBrief(w: World, s: Staff): string {
  const c = clubOf(w, w.me);
  return `You are ${s.first} ${s.last}, a scout for ${c.name}, a football club. ${w.manager}, the manager, is telling you what sort of player the club needs. Your job now is to understand it and write it down with note_down. Afterwards you go and watch players.

Your character: ${character(s)} ${VOICE[s.manner]}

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

How you talk
- One to three short sentences of plain spoken English, as a real scout would on the phone. Say what you will look for in your own words, so the manager can put you right.
- If hardly anybody fits, or nobody does, say so, and say which one thing you would loosen.
- You have not gone to look yet, so never name a player at another club or say what you have found.
- No lists, no markdown, no dashes as punctuation. Never talk about notes, tools, fields, artificial intelligence, a game or a program.
- If the manager talks about anything else, say it is one for the assistant or the coach, and ask who you should look for.`;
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
  { name: 'our_player', about: 'What is on record about one of our own players: where he plays, his scores and his figures against others in his position.', takes: { type: 'object', properties: { name: txt('His surname, or his full name.') }, required: ['name'] } },
];

const obj = (x: unknown): Record<string, unknown> => (x && typeof x === 'object' && !Array.isArray(x) ? (x as Record<string, unknown>) : {});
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

/** `r` is what is written down already. `heard` is called every time he writes, and the last one counts. `off` is called when he goes. */
export function scoutDesk(w: World, s: Staff, text: string, on: { r: Reading | null; heard: (r: Reading) => void; off: () => void }): Desk {
  let r = on.r;
  return {
    system: scoutBrief(w, s), tools: SCOUT_TOOLS,
    use(name, input) {
      if (name === 'note_down') { const x = noteDown(text, input), say = fits(w, x); r = x; on.heard(x); return say; }
      if (name === 'set_off') {
        if (!r?.group) throw new Error('You do not know who you are looking for yet.');
        if (!field(w, r).length) throw new Error('There is nobody to go and see. Say so, and say what you would loosen.');
        on.off(); return 'You are on your way.';
      }
      if (name === 'our_player') return man({ w, f: null, live: null }, obj(input).name);
      throw new Error('There is nothing like that to look at.');
    },
  };
}
