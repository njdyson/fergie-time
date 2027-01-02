/**
 * The assistant manager, to talk to. This is what he is told about himself, and what he can look up.
 *
 * He sees what the manager can see and nothing else: figures from matches that have been played, what shows from the
 * touchline, and how the staff judge people. He never plays a match forward, and no true rating ever goes into what
 * he reads. If something new goes in here, that is the test: is it on a screen already?
 */
import type { Pos, RoleId } from '../engine/types.ts';
import { atHome, ROLES, ROLES_FOR } from '../engine/roles.ts';
import { heart } from '../match/heart.ts';
import type { Man } from '../match/live.ts';
import { available, clubOf, schoolOf, squadOf } from '../world/brains.ts';
import { CORNERS, FOCUS, LEVERS } from '../world/levers.ts';
import { clubOfPlayer } from '../world/market.ts';
import { learned, onHisMind } from '../world/character.ts';
import { moodOf } from '../world/mood.ts';
import { fact } from '../world/voice.ts';
import { BROAD, cell, DIALS, FAMILY, FIGS, placeOf, playedAs, scoresOf, tallyOf, TEAM, teamValue, valueOf, views, type Broad, type Dial, type Season } from '../world/numbers.ts';
import { dangerMan, oldScores, wordOnThem } from '../world/opponents.ts';
import type { Player } from '../world/player.ts';
import { asJudged } from '../world/repute.ts';
import { beside, inWords, PARTS, rivalReport } from '../world/rivals.ts';
import { compName, place } from '../world/season.ts';
import { assistantOf, type Manner } from '../world/staff.ts';
import { character } from '../world/manners.ts';
import { roleFit } from '../world/style.ts';
import { LEAGUE_NAMES, type Club, type Fixture, type World } from '../world/types.ts';
import { ordinal } from '../world/week.ts';
import type { Desk } from './converse.ts';
import { lifeOf } from './view.ts';
import type { Tool } from './model.ts';
import { benchNow, type Now } from './now.ts';
import { sideNow, terms, wrong, type Offer } from './offer.ts';

// ── Who he is ───────────────────────────────────────────────────────────────

/** How each kind of person talks, whatever his job. */
export const VOICE: Record<Manner, string> = {
  warm: 'You are kind and encouraging. You think of the players as people first.',
  blunt: 'You are blunt. Short sentences, no padding, and you say so when you think the manager is wrong.',
  dry: 'You are calm and dry, with an understated sense of humour.',
  keen: 'You are full of energy and love match day, but you still think before you speak.',
};

/** How all of them talk, whatever the job. */
export const MANNERS = `- No lists, no headings, no markdown, no dashes as punctuation. Do not say that you are going to look something up. Just answer.
- Give your opinion first, then the one or two figures that made up your mind. Do not recite everything you found.
- Use players' surnames.
- This is your world. Never talk about artificial intelligence, a game, a program, tools, instructions or simulations.`;

/** The same for the whole of a talk, so what changes from minute to minute is not in here. */
export function briefFor(w: World): string {
  const s = assistantOf(w), c = clubOf(w, w.me);
  return `You are ${s.first} ${s.last}, assistant manager of ${c.name}, a football club. You are talking to ${w.manager}, the manager. It is their team and their decision. You advise.

What people say about you, which you never mention yourself: ${character(s)}
${VOICE[s.manner]}
${lifeOf(w, s)}

How you talk
- Like a real assistant manager on the bench or in the office: plain spoken English, two to four short sentences. Longer only if you are asked for detail. In a match, keep it very short, because the match goes on while you talk.
${MANNERS}

What you know
- Everything you say about players, teams or the match must come from what you look up or what you have been told here. Look before you answer. Never make up a figure, a name or something that happened.
- In a match, look at it again for every new question. It has moved on.
- Overall scores are out of 100, and 50 is ordinary for the position. They are worked out from how a player has played, so after few minutes they mean little. Say so when it matters.
- You cannot see the future, and you do not give odds or percentages for what will happen. If you are asked for them, say nobody can know that, and say what you would do.
- If you do not know something, say so. How training has gone is a question for the coach, and players at other clubs who are not our opponents are for the scouts.

Changes
- You cannot change anything yourself. When you think the manager should make a change, or they ask you to set one up, use suggest_change. It puts a button in front of them. Then say in a sentence why, and do not claim that it is done.
- Suggest one change at a time, and only when you believe in it. If things are best left alone, say that.
- The sliders for how we play run from 0 to 100, and 50 is the middle. Moving one by 10 is small and by 30 is big.`;
}

// ── What he can look up ─────────────────────────────────────────────────────

export const none = { type: 'object' as const, properties: {} };
const dialsTake = Object.fromEntries(LEVERS.map((l) => [l.k, { type: 'integer', minimum: 5, maximum: 95, description: `${l.name}. 0 is "${l.lo}", 100 is "${l.hi}".` }]));
/** Never changes during a talk, whether there is a match on or not. */
export const TOOLS: Tool[] = [
  { name: 'look_at_match', about: 'The match being played right now: score, minute, figures for both sides, how each of our players is doing (energy left, rating, how he looks), who is on the bench, changes left, and the latest commentary. Use it for every question during a match.', takes: none },
  { name: 'our_side', about: 'Our team for the match: who is picked and where, what each is asked to do, how we play, the bench and who is missing. With overall scores, recent ratings and fitness.', takes: none },
  { name: 'opponents', about: 'The side we are playing, or play next: how they usually play, their likely team, who is missing, recent results, and their season in figures next to ours.', takes: none },
  { name: 'player', about: 'Everything on record about one player, ours or theirs: where he can play, which jobs suit him, his overall scores and his season in figures. For our own players, also how he feels about things.', takes: { type: 'object', properties: { name: { type: 'string', description: 'His surname, or his full name.' } }, required: ['name'] } },
  {
    name: 'suggest_change', about: 'Put a change in front of the manager as a button they can press. Nothing happens unless they do. Leave out whatever stays the same. In a match, players coming off cannot come back on.',
    takes: {
      type: 'object', required: ['name'], properties: {
        name: { type: 'string', description: 'What to call it, in two to five words, such as "Fresh legs on the right".' },
        players: { type: 'array', maxItems: 5, description: 'Who makes way for whom.', items: { type: 'object', required: ['off', 'on'], properties: { off: { type: 'string', description: 'Surname of the man who makes way.' }, on: { type: 'string', description: 'Surname of the man who takes his place.' } } } },
        how_we_play: { type: 'object', description: 'Where each slider should end up. Only those that change.', properties: dialsTake },
        attack_down: { type: 'string', enum: FOCUS.map((x) => x[0]) }, corners: { type: 'string', enum: CORNERS.map((x) => x[0]) },
        offside_trap: { type: 'boolean' }, waste_time: { type: 'boolean' },
        jobs: { type: 'array', maxItems: 5, description: 'A different job for somebody, in the position he plays.', items: { type: 'object', required: ['player', 'job'], properties: { player: { type: 'string', description: 'Surname.' }, job: { type: 'string', enum: [...new Set(Object.values(ROLES_FOR).flat())].map((r) => ROLES[r].name) } } } },
      },
    },
  },
];

export const plain = (s: string): string => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim();
/** Who he means. Players who matter to the match come first, so that a common surname finds the right man. */
export function find(pools: Player[][], name: unknown): Player {
  const q = plain(String(name ?? ''));
  if (!q) throw new Error('Whose name?');
  for (const ps of pools) {
    const got = [(p: Player) => plain(`${p.first} ${p.last}`) === q, (p: Player) => plain(p.last) === q || plain(p.name) === q].map((f) => ps.filter(f)).find((x) => x.length);
    if (got?.length === 1) return got[0]!;
    if (got) throw new Error(`There is more than one: ${got.map((p) => `${p.first} ${p.last}`).join(', ')}. Use the full name.`);
  }
  throw new Error(`Nobody called ${String(name).slice(0, 60)} here. We have ${pools[0]!.map((p) => p.last).join(', ')}.`);
}

export const pc = (v: number): string => `${Math.round(v * 100)}%`;
const scores = (w: World, id: string): string => { const s = scoresOf(w, id); return s ? `${(Object.entries(s.at) as Array<[Broad, number]>).map(([k, v]) => `${BROAD[k].name.toLowerCase()} ${v}`).join(', ')} (from ${s.mins} minutes${s.season.season !== w.season ? ' last season' : s.pre ? ' of friendlies' : ''})` : 'not seen enough for scores'; };
const ratings = (p: Player): string => (p.form.length ? `last ratings ${p.form.map((x) => x.toFixed(1)).join(', ')}` : 'no recent ratings');
const missing = (p: Player): string => (p.injury > 0 ? `injured for ${Math.ceil(p.injury)} more weeks` : p.ban > 0 ? `banned for ${p.ban}` : '');
const homely = (p: Player, pos: Pos): string => { const v = atHome(p, pos); return v < 0.5 ? ', lost in this position' : v < 0.8 ? ', can do a job here but it is not his position' : ''; };
/** As the instructions page puts it. */
function suits(w: World, p: Player, pos: Pos): string {
  const seen = asJudged(w, p), fits = ROLES_FOR[pos].map((r) => ({ r, v: roleFit(seen, r) })), best = Math.max(...fits.map((f) => f.v));
  return fits.flatMap(({ r, v }) => (v > best - 0.015 ? [`${ROLES[r].name} suits him best`] : v > best - 0.06 ? [`${ROLES[r].name} suits him`] : [])).join(', ');
}
function plan(n: Now): string {
  const { t } = sideNow(n);
  return [`Shape ${t.name}.`, ...LEVERS.map((l) => `${l.name} ${Math.round(t[l.k] * 100)}: ${l.say(t[l.k])}`), `Attack down: ${FOCUS.find((x) => x[0] === t.focus)![1]}. Corners: ${CORNERS.find((x) => x[0] === t.corners)![1]}. Offside trap ${t.offsideTrap ? 'on' : 'off'}. ${t.wasteTime ? 'Wasting time.' : 'Not wasting time.'}`].join('\n');
}

const them = (n: Now): Club | null => (n.f ? clubOf(n.w, n.f.home === n.w.me ? n.f.away : n.f.home) : null);

/** One line on where things stand, put in front of every question so that he always knows the time. */
export function whereWeAre(n: Now): string {
  const { f, live: l } = n, o = them(n);
  if (!f || !o) return 'In the office. No match of ours on the next matchday.';
  const what = `${compName(f)}, ${f.home === n.w.me ? 'at home to' : 'away at'} ${o.name}`;
  if (!l) return `Before the match. ${what}.`;
  const us = l.score[l.side], it = l.score[1 - l.side]!;
  return `At the match. ${what}. ${l.label[0]!.toUpperCase()}${l.label.slice(1)}, ${us === it ? `level at ${us}-${it}` : us > it ? `we lead ${us}-${it}` : `we are behind ${us}-${it}`}.`;
}

function match(n: Now): string {
  const { w, live: l } = n;
  if (!l) return 'There is no match on at the moment.';
  if (!l.sample) return `${whereWeAre(n)} It has only just started, so there is nothing to go on yet.`;
  const s = l.sample, k = l.side, [a, b] = [s.teams[k], s.teams[1 - k]!], t = l.plan, man = (m: Man): string => {
    const look = heart(m), i = m.slot;
    return m.off ? `${m.name}: sent off` : `${m.name}: ${t.slots[i]!.pos}, ${ROLES[t.slots[i]!.role].name}${w.players[m.id] ? homely(w.players[m.id]!, t.slots[i]!.pos) : ''}, energy left ${pc(m.energy)}, rating ${m.rating.toFixed(1)}${m.goals ? `, goals ${m.goals}` : ''}${m.assists ? `, assists ${m.assists}` : ''}${m.yellow ? ', booked' : ''}${look ? `, ${look.t.toLowerCase()}` : ''}${l.asked.some((x) => x.out === m.id) ? ', already coming off' : ''}`;
  };
  const row = (name: string, x: number | string, y: number | string): string => `${name}: us ${x}, them ${y}`, found = (x: typeof a): string => pc(x.ok / Math.max(1, x.passes));
  // the last of the bars under the pitch, which are home minus away
  const top = s.flow * (k ? -1 : 1);
  return [
    whereWeAre(n),
    [row('Possession', `${a.poss}%`, `${b.poss}%`), row('Shots', a.shots, b.shots), row('On target', a.on, b.on), row('Expected goals', a.xg.toFixed(2), b.xg.toFixed(2)), row('Passes found', found(a), found(b)), row('Tackles won', a.tackles, b.tackles), row('Corners', a.corners, b.corners), row('Fouls', a.fouls, b.fouls)].join('\n'),
    Math.abs(top) > 0.12 ? `In the last minute or so ${top > 0 ? 'we' : 'they'} have been on top.` : 'Nobody is on top at the moment.',
    `Our players:\n${s.men.slice(k * 11, k * 11 + 11).map(man).join('\n')}`,
    `Theirs on the pitch: ${s.men.slice((1 - k) * 11, (1 - k) * 11 + 11).map((m) => (m.off ? `${m.name} (sent off)` : `${m.name} ${m.pos}, energy ${pc(m.energy)}${m.yellow ? ', booked' : ''}${m.goals ? `, goals ${m.goals}` : ''}`)).join('; ')}`,
    l.left ? `Changes left: ${l.left}. Bench: ${benchNow(l).map((id) => w.players[id]).filter((p) => !!p).map((p) => `${p.last} ${p.pos.join('/')}, energy ${pc(p.energy)}, ${scores(w, p.id)}`).join('; ') || 'nobody'}` : 'No changes left.',
    `Latest, newest last:\n${l.words.slice(-8).map((x) => `${x.label}' ${x.text}`).join('\n') || 'Nothing yet.'}`,
  ].join('\n\n');
}

function ours(n: Now): string {
  const { w, live: l } = n, c = clubOf(w, w.me), { ids, t } = sideNow(n), bench = l ? benchNow(l) : c.bench;
  const who = (id: string, i: number): string => { const p = w.players[id]!; return `${t.slots[i]!.pos} ${p.last}, ${ROLES[t.slots[i]!.role].name}${homely(p, t.slots[i]!.pos)}: ${[l ? '' : `energy ${pc(p.energy)}`, scores(w, id), ratings(p), missing(p)].filter(Boolean).join('; ')}`; };
  const out = squadOf(w, c).filter((p) => !available(p));
  return [
    plan(n), `Picked:\n${ids.map((id, i) => (id && w.players[id] ? who(id, i) : `${t.slots[i]!.pos} nobody, we are a man down`)).join('\n')}`,
    `Bench:\n${bench.map((id) => w.players[id]).filter((p) => !!p).map((p) => `${p.last}, ${p.pos.join('/')}: energy ${pc(p.energy)}; ${scores(w, p.id)}; ${ratings(p)}`).join('\n') || 'nobody'}`,
    l ? '' : `Left out: ${squadOf(w, c).filter((p) => available(p) && !c.xi.includes(p.id) && !c.bench.includes(p.id)).map((p) => `${p.last} ${p.pos.join('/')}`).join(', ') || 'nobody'}`,
    `Missing: ${out.map((p) => `${p.last}, ${missing(p)}`).join('; ') || 'nobody'}`,
  ].filter(Boolean).join('\n\n');
}

/** This season once there is some of it, and until then whatever there was before. */
const pages = (w: World): Array<{ s: Season; when: string }> => { const x = w.numbers; return !x ? [] : [{ s: x.now, when: 'this season' }, ...(x.last ? [{ s: x.last, when: 'last season' }] : []), ...(x.pre ? [{ s: x.pre, when: 'in the friendlies' }] : [])]; };

/** The scout's report, with the figures it rests on. */
export function scouted(w: World, f: Fixture): string {
  const r = rivalReport(w, f);
  if (!r?.seen) return r ? 'Our scout has not seen them play yet.' : 'We have no scout watching them.';
  const part = PARTS.flatMap(([k, name]) => { const xs = r.found.filter((x) => x.part === k); return xs.length ? [`${name}: ${xs.map((x) => `${inWords(w, x)} (${x.figs.map((g) => `${g.name.toLowerCase()} ${g.them}, ${beside(g)}`).join('; ')})${x.meets ? ` Likely to meet our ${w.players[x.meets]!.last}.` : ''}`).join(' ')}`] : []; });
  return `Report by our scout ${r.scout.first} ${r.scout.last}, from ${r.seen} matches of theirs:\n${part.join('\n') || 'Nothing about them stands out.'}`;
}

function rivals(n: Now): string {
  const { w, f, live: l } = n, o = them(n), c = clubOf(w, w.me);
  if (!f || !o) return 'We have no match on the next matchday.';
  const word = wordOnThem(w, f), sheet = l ? (l.side === 0 ? l.setup.away : l.setup.home) : null, xi = sheet ? sheet.xi.map((q) => q.id) : o.xi, slots = (sheet?.tactic ?? o.tactic).slots;
  const games = w.fixtures.filter((x) => x.score && (x.home === o.id || x.away === o.id)).sort((x, y) => x.md - y.md).slice(-5).map((x) => { const k = x.home === o.id ? 0 : 1; return `${x.score![k]}-${x.score![1 - k]} ${k ? 'away at' : 'at home to'} ${clubOf(w, k ? x.home : x.away).name}`; });
  const page = pages(w).find(({ s }) => views(s, o.id).length && views(s, c.id).length), d = dangerMan(w, o);
  const figs = page ? TEAM.flatMap((t) => { const a = teamValue(t, views(page.s, c.id)), b = teamValue(t, views(page.s, o.id)); return a === null || b === null ? [] : [`${t.name}: us ${t.show(a)}, them ${t.show(b)}`]; }) : [];
  return [
    `${o.name}, ${ordinal(place(w, o.id))} in the ${LEAGUE_NAMES[o.div]}. We are ${ordinal(place(w, c.id))} in the ${LEAGUE_NAMES[c.div]}. Their manager is ${o.boss.name}, whose side ${schoolOf(o).say}. Usual shape ${o.tactic.name}.`,
    word.notes.length ? `What we have heard: ${o.boss.name} ${word.notes.join('; ')}.` : 'We have heard nothing about a special plan for us.',
    `${l ? 'They started with' : 'Their likely team'}:\n${xi.map((id, i) => ({ p: w.players[id], pos: slots[i]!.pos })).filter((x) => x.p).map(({ p, pos }) => `${pos} ${p!.last}, ${p!.age}: ${scores(w, p!.id)}; ${ratings(p!)}`).join('\n')}`,
    scouted(w, f),
    `The one to watch is ${d.last}. Missing: ${squadOf(w, o).filter((p) => !available(p)).map((p) => p.last).join(', ') || 'nobody'}.`,
    ...oldScores(w, c, o).slice(0, 2).map((r) => (r.v > 0 ? `${r.p.last} had a hard time against ${r.q.last} last time.` : `${r.p.last} had the better of ${r.q.last} last time.`)),
    games.length ? `Their last results, newest last: ${games.join('; ')}.` : 'They have not played yet this season.',
    figs.length ? `Figures a match, ${page!.when}:\n${figs.join('\n')}` : 'No figures for both sides yet.',
  ].join('\n\n');
}

/** Everything on show about one of our men, or of the side we play next. */
/** `more` is who else he might be asked about, once our own men and the opponents have been looked through. */
export function man(n: Now, name: unknown, more: Player[] = []): string {
  const { w } = n, c = clubOf(w, w.me), o = them(n), p = find([squadOf(w, c), ...(o ? [squadOf(w, o)] : []), ...(more.length ? [more] : [])], name), mine = c.squad.includes(p.id);
  const page = pages(w).find(({ s }) => s.men[p.id]), g = page && playedAs(page.s, p.id), t = page && g ? tallyOf(page.s, p.id, g) : null, out: string[] = [];
  out.push(`${p.first} ${p.last}, ${p.age}, ${mine ? 'ours' : clubOfPlayer(w, p.id)?.name ?? 'without a club'}. Plays ${p.pos.join(', ')}. ${p.foot < 0 ? 'Left' : 'Right'} footed, ${Math.round(p.height * 100)}cm.${missing(p) ? ` He is ${missing(p)}.` : ''}`);
  const now = n.live?.sample?.men.find((m) => m.id === p.id);
  if (now) out.push(`In this match: rating ${now.rating.toFixed(1)}, energy left ${pc(now.energy)}.`); else if (mine) out.push(`Energy ${pc(p.energy)}.`);
  out.push(`Overall: ${scores(w, p.id)}. ${ratings(p)}.`);
  if (mine) {
    const m = moodOf(w, p), { ids, t: tac } = sideNow(n), i = ids.indexOf(p.id);
    out.push(`How he feels: ${m.head}. ${m.say.join(' ')}`);
    const mind = onHisMind(p, w).slice(0, 4).map(fact), like = learned(p).map((x) => x.word);
    if (mind.length) out.push(`On his mind: ${mind.join('; ')}.`);
    out.push(like.length ? `What we have learnt of his character: ${like.join(', ')}.` : 'We do not know his character yet.');
    for (const pos of [...new Set([...(i >= 0 ? [tac.slots[i]!.pos] : []), ...p.pos])].slice(0, 3)) out.push(`At ${pos}${homely(p, pos)}: ${suits(w, p, pos)}.`);
  }
  if (t && page && g) {
    const floor = page.when === 'in the friendlies' ? 150 : Math.min(450, 30 * Math.max(1, views(page.s, c.id).length)), all = Object.keys(page.s.men).flatMap((id) => { const x = tallyOf(page.s, id, g); return x && cell(x.n, 'mins') >= floor ? [x] : []; });
    const lines = FIGS.filter((f) => (f.fam === 'keep') === (g === 'GK') || ['all', 'pass'].includes(f.fam)).flatMap((f) => { const v = valueOf(f, t.n); if (v === null) return []; const vs = all.map((x) => valueOf(f, x.n)).filter((x) => x !== null); return [`${FAMILY[f.fam]}, ${f.name.toLowerCase()}: ${f.show(v)}${vs.length >= 8 ? `, better than ${Math.round(100 * placeOf(vs, v, f.less))}%` : ''}`]; });
    out.push(`His figures ${page.when}, in ${cell(t.n, 'mins')} minutes and ${cell(t.n, 'apps')} matches. Counts are for every 90 minutes, and the percentages compare him with others in his position:\n${lines.join('\n')}`);
  } else out.push('No figures for him yet.');
  return out.join('\n\n');
}

// ── What he suggests ────────────────────────────────────────────────────────

export const obj = (x: unknown): Record<string, unknown> => (x && typeof x === 'object' && !Array.isArray(x) ? (x as Record<string, unknown>) : {});
export const arr = (x: unknown): Array<Record<string, unknown>> => (Array.isArray(x) ? x.slice(0, 5).map(obj) : []);
/** What he asked for, made into something that can be done. He can write anything, so nothing is taken on trust. */
export function readOffer(n: Now, input: unknown): Offer {
  const x = obj(input), sq = [squadOf(n.w, clubOf(n.w, n.w.me))], id = (v: unknown): string => find(sq, v).id, dials: Offer['dials'] = {};
  const o: Offer = { name: String(x.name ?? '').replace(/\s+/g, ' ').trim().slice(0, 48) || 'A change', players: arr(x.players).map((p) => ({ off: id(p.off), on: id(p.on) })), dials, roles: [] };
  for (const [k, v] of Object.entries(obj(x.how_we_play))) {
    if (!(DIALS as readonly string[]).includes(k)) throw new Error(`There is no slider called ${k.slice(0, 40)}.`);
    if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error(`${k} needs a number from 5 to 95.`);
    // the same steps as the slider itself
    const to = Math.min(95, Math.max(5, Math.round(v / 5) * 5)) / 100;
    // one that would end up where it is already is no change
    if (Math.abs(to - sideNow(n).t[k as Dial]) > 0.001) dials[k as Dial] = to;
  }
  const one = <T extends string>(v: unknown, of: Array<[T, string]>): T | undefined => of.find(([k]) => k === v)?.[0], f = one(x.attack_down, FOCUS), co = one(x.corners, CORNERS);
  if (f) o.focus = f;
  if (co) o.corners = co;
  if (typeof x.offside_trap === 'boolean') o.offsideTrap = x.offside_trap;
  if (typeof x.waste_time === 'boolean') o.wasteTime = x.waste_time;
  for (const j of arr(x.jobs)) {
    const role = (Object.keys(ROLES) as RoleId[]).find((r) => plain(ROLES[r].name) === plain(String(j.job)) || r === j.job);
    if (!role) throw new Error(`There is no job called ${String(j.job).slice(0, 40)}.`);
    o.roles.push({ who: id(j.player), role });
  }
  const bad = wrong(n, o);
  if (bad) throw new Error(bad);
  return o;
}

/** `now` is asked every time, because the match goes on while he thinks. */
export function deskOf(system: string, now: () => Now, offer: (o: Offer) => void): Desk {
  return {
    system, tools: TOOLS,
    use(name, input) {
      const n = now();
      switch (name) {
        case 'look_at_match': return match(n);
        case 'our_side': return ours(n);
        case 'opponents': return rivals(n);
        case 'player': return man(n, obj(input).name);
        case 'suggest_change': { const o = readOffer(n, input); offer(o); return `The manager can see it now, and nothing has changed until they press the button. It says:\n${terms(n, o).join('\n')}`; }
        default: throw new Error('There is nothing like that to look at.');
      }
    },
  };
}
