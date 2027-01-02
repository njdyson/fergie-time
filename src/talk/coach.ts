/**
 * A coach, to talk to. The first one runs the training and the others help him. He knows the training: what was done, how everybody got on, and what is planned.
 *
 * What he says about a man comes from the drills and the matches, never from a rating. If nobody has looked at
 * something yet he can hold a session and report back, which is the same look that the player's page asks him for.
 */
import type { SkillKey } from '../engine/types.ts';
import { clubOf, squadOf } from '../world/brains.ts';
import { aloud, cannotLook, reportOn, standing } from '../world/coaching.ts';
import { ENOUGH, FAIR_SEASON, FAIR_WEEK, formAt, JOBS, measure, placeOf, TIMED } from '../world/marks.ts';
import { aJob, jobName } from '../world/places.ts';
import { coachSays, inWords, myWeek, recipeIn, SAID, setDay, STEER, THEMES, walk, type Day, type Load, type Steer, type Unit } from '../world/plan.ts';
import { keySkills, SKILL_NAME, type Player } from '../world/player.ts';
import { dateOf } from '../world/season.ts';
import { coachOnLad, potAt } from '../world/academy.ts';
import { ALL_POS } from '../engine/roles.ts';
import { coachOf, titleOf, youthCoachOf } from '../world/staff.ts';
import { character } from '../world/manners.ts';
import type { Drill, World } from '../world/types.ts';
import { DRILL_NAMES, ordinal } from '../world/week.ts';
import { arr, find, man, MANNERS, none, obj, pc, VOICE } from './assistant.ts';
import type { Desk } from './converse.ts';
import { lifeOf } from './view.ts';
import type { Tool } from './model.ts';

export function coachBrief(w: World, s = coachOf(w)): string {
  const c = clubOf(w, w.me), boss = coachOf(w), help = s !== boss;
  return `You are ${s.first} ${s.last}, ${titleOf(w, s).toLowerCase()} of ${c.name}, a football club. You are talking to ${w.manager}, the manager. ${s.duty === 'youth' ? `You look after the academy and the young players, and ${boss.first} ${boss.last} runs the training` : help ? `${boss.first} ${boss.last} runs the training and you help him with it` : 'You run the training'}. The manager has the last word on it.

What people say about you, which you never mention yourself: ${character(s)}
${VOICE[s.manner]}
${lifeOf(w, s)}

How you talk
- Like a real coach at the side of the training pitch: plain spoken English, two to four short sentences. Longer only if you are asked for detail.
${MANNERS}

What you know
- Everything you say about players or training must come from what you look up or what you have been told here. Look before you answer. Never make up a figure, a name or something that happened.
- A few goes in one week say little, because luck comes into it. A season of them says more. Say so when it matters.
- If you are asked how good a player is at something and the record does not show it, offer to have a proper look at him. Once the manager agrees, or if they ask you to look, call look_at_him. It takes a session, so tell them ${help ? `${boss.first} will send a report` : 'you will send a report'}, and do not guess what it will say.
- You cannot tell how good a player will become, and nobody can promise it. ${youthCoachOf(w) === s ? 'You do have a hunch about each lad in the academy. Look them up with academy, and give it as a hunch.' : `The lads in the academy are for ${youthCoachOf(w).first} ${youthCoachOf(w).last}, the youth coach.`}
- If you do not know something, say so. Tactics and who to pick against the next opponents are for the assistant. Players at other clubs are for the scouts.

Changes
- You cannot change the training yourself. When you think the manager should change it, or they ask you to, use suggest_training. It puts a button in front of them. Then say in a sentence why, and do not claim that it is done.
- Suggest one change at a time, and only when you believe in it. Hard work teaches more and costs more energy, and tired players get hurt and play worse.`;
}

const DRILLS = Object.keys(DRILL_NAMES) as Drill[], LOADS: Load[] = ['light', 'normal', 'hard'];
const PUSH: Record<Steer['push'], string> = { easy: 'keep them fresh', normal: 'normal', hard: 'work them hard' };
const drillOf = (v: unknown): Drill | undefined => DRILLS.find((k) => DRILL_NAMES[k][0] === v || k === v);
const names = DRILLS.map((k) => DRILL_NAMES[k][0]), surname = { type: 'string', description: 'His surname, or his full name.' };
export const COACH_TOOLS: Tool[] = [
  { name: 'this_week', about: 'The training for this week, planned or already done, day by day. Also what the manager has asked of you, and for every player his energy, any extra work and whether he is hurt.', takes: none },
  { name: 'how_training_went', about: 'The last week of training for the whole squad: who did best and worst in each drill, who has the best times and weights, and who learned from whom.', takes: none },
  { name: 'player', about: 'Everything on record about one of our players: his latest week in training, his season in the drills with his place in the squad, times and weights, what you have said about him, and his matches and mood.', takes: { type: 'object', properties: { name: surname }, required: ['name'] } },
  { name: 'academy', about: 'The lads of 16 to 18 in the academy whom the manager has asked to see this season, and what was made of each. Any others are shown on the Academy tab of the Team page, once the manager names a position there.', takes: none },
  { name: 'look_at_him', about: 'Put one of our players through the drills to judge him properly. You write to the manager about him afterwards. Use it when they ask for it or agree to it.', takes: { type: 'object', properties: { name: surname }, required: ['name'] } },
  {
    name: 'suggest_training', about: 'Put a change to the training in front of the manager as a button they can press. Nothing happens unless they do. Leave out whatever stays the same.',
    takes: {
      type: 'object', required: ['name'], properties: {
        name: { type: 'string', description: 'What to call it, in two to five words, such as "More finishing this week".' },
        days: { type: 'array', maxItems: 5, description: 'Days of this week that change.', items: { type: 'object', required: ['day', 'session'], properties: { day: { type: 'integer', minimum: 1, description: 'The number of the day, as in this_week.' }, session: { type: 'string', enum: names }, how_hard: { type: 'string', enum: LOADS } } } },
        every_week_work_most_on: { type: 'string', enum: THEMES.map((k) => DRILL_NAMES[k][0]), description: 'What comes first in every week from now on.' },
        every_week_how_hard: { type: 'string', enum: Object.values(PUSH) },
        extra_work: { type: 'array', maxItems: 5, description: 'Something for one player to work on by himself every week, or rest instead of training.', items: { type: 'object', required: ['player', 'on'], properties: { player: surname, on: { type: 'string', enum: [...Object.values(SKILL_NAME), 'Rest', 'Nothing extra'] } } } },
      },
    },
  },
];

const DATE = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
/** The date of a day in the week after a matchday, counted from 0. */
const dayName = (w: World, season: number, md: number, i: number): string => { const from = w.calendar[md]?.day; return from === undefined ? `Day ${i + 1}` : DATE.format(dateOf(season, from + 1 + i)); };
const session = (w: World, d: Day): string => `${w.sessions?.find((s) => s.id === d.as?.all)?.name ?? DRILL_NAMES[d.drill][0]}${d.drill === 'rest' ? '' : `, ${d.load} (${inWords(recipeIn(d), d.load)})`}${d.split ? `. Instead, ${(Object.entries(d.split) as Array<[Unit, Drill]>).map(([u, k]) => `${{ gk: 'keepers', def: 'defenders', mid: 'midfielders', att: 'attackers' }[u]}: ${DRILL_NAMES[k][0]}${k === 'rest' ? '' : ` (${inWords(recipeIn(d, u), d.load)})`}`).join('; ')}` : ''}`;
const hurt = (p: Player): string => (p.injury > 0 ? `injured for ${Math.ceil(p.injury)} more weeks` : '');
const extra = (p: Player): string => (p.focus === 'rest' ? 'told to rest, not training' : p.focus ? `extra work on ${SKILL_NAME[p.focus].toLowerCase()}` : '');

/** In front of every question, because the week moves on. */
export function coachKnows(w: World): string {
  const f = w.fixtures.find((x) => x.md === w.md && !x.score && (x.home === w.me || x.away === w.me)), opp = f && clubOf(w, f.home === w.me ? f.away : f.home), g = w.ground;
  return `${opp ? `The next match is ${f.home === w.me ? 'at home to' : 'away at'} ${opp.name}${g ? `, ${g.days} days after the last one` : ''}.` : 'We have no match on the next matchday.'} ${g ? 'Training for this week is planned and has not been held yet.' : w.session ? 'Training for this week is done.' : 'Training starts after the first match.'}`;
}

function week(w: World): string {
  const t = myWeek(w), g = w.ground, s = w.session, sq = squadOf(w, clubOf(w, w.me)), c = clubOf(w, w.me), steer = w.steer ?? STEER, own = g?.mine ?? w.standing?.[(g?.days ?? 0) - 1] ?? [];
  const legs = (p: Player): string => { const x = t && walk(p, t.week, t.sit); return x ? `energy ${pc(p.now ?? p.energy)} now, ${pc(x.end)} by the match${x.in.every((v) => !v) && !hurt(p) && t.week.some((d) => d.drill !== 'rest') ? ', too tired to train or told to rest' : ''}` : `energy ${pc(p.energy)}`; };
  return [
    t && g ? `Planned for this week:\n${t.week.map((d, i) => `Day ${i + 1}, ${dayName(w, g.season, g.md, i)}: ${session(w, d)}${own[i] ? ', chosen by the manager' : ''}`).join('\n') || 'No days to train.'}\n\nWhat you have told the manager about it: ${coachSays(w, t).join(' ')}`
      : s?.week ? `Done this week:\n${s.week.map((d, i) => `${dayName(w, s.season, s.md, i)}: ${session(w, d)}`).join('\n')}\nNothing more can be changed until after the next match.` : 'There has been no training yet. It starts after the first match.',
    `What the manager wants every week: ${steer.aim ? `most work on ${SAID[steer.aim]}` : 'whatever you think we need'}; how hard: ${PUSH[steer.push]}.`,
    `The squad:\n${sq.map((p) => `${p.last}, ${p.pos.join('/')}, ${p.age}${c.xi.includes(p.id) ? ', in the side' : ''}: ${[legs(p), hurt(p), extra(p), p.learning ? `learning to play as ${aJob(p.learning)}` : ''].filter(Boolean).join('; ')}`).join('\n')}`,
  ].join('\n\n');
}

/** The week a row of figures is from, as in Marks. */
const last = (w: World): number | null => (w.session ? w.session.season * 100 + w.session.md : null);
function squadWeek(w: World): string {
  const when = last(w), sq = squadOf(w, clubOf(w, w.me)), s = w.session;
  if (when === null || !s) return 'There has been no training yet.';
  const drills = JOBS.flatMap(([k, name]) => {
    const did = sq.flatMap((p) => { const r = p.goes?.[k]?.at(-1); return r && r[0] === when && r[1]! >= FAIR_WEEK ? [{ p, n: r[1]!, ok: r[2]! }] : []; }).sort((a, b) => b.ok / b.n - a.ok / a.n), say = (x: (typeof did)[number]): string => `${x.p.last} ${x.ok} of ${x.n}`;
    return did.length ? [`${name}. Best: ${did.slice(0, 4).map(say).join(', ')}.${did.length > 6 ? ` Poorest: ${did.slice(-3).reverse().map(say).join(', ')}.` : ''}`] : [];
  });
  const timed = TIMED.flatMap(({ name, g, show }) => { const did = sq.flatMap((p) => { const m = measure(p, g); return m && m.when === when ? [{ p, v: m.last }] : []; }).sort((a, b) => (g.up ? b.v - a.v : a.v - b.v)); return did.length ? [`${name}. Best: ${did.slice(0, 4).map((x) => `${x.p.last} ${show(x.v)}`).join(', ')}.`] : []; });
  const copied = s.copied.filter((x) => w.players[x.id] && w.players[x.from]).slice(0, 6).map((x) => `${w.players[x.id]!.last} picked something up from ${w.players[x.from]!.last}`);
  return [
    s.week ? `They did: ${s.week.map((d, i) => `${dayName(w, s.season, s.md, i)} ${session(w, d)}`).join('; ')}.` : '', drills.length ? `In the drills, counting only men with ${FAIR_WEEK} goes or more:\n${drills.join('\n')}` : 'Nobody had enough goes at any drill to compare them.',
    timed.length ? `Times and weights:\n${timed.join('\n')}` : '', copied.length ? `${copied.join('. ')}.` : '',
  ].filter(Boolean).join('\n\n');
}

const ours = (w: World, name: unknown): Player => find([squadOf(w, clubOf(w, w.me))], name);
function his(w: World, name: unknown): string {
  const p = ours(w, name), sq = squadOf(w, clubOf(w, w.me)), when = last(w), r = reportOn(w, p), no = cannotLook(w, p);
  const rated = (q: Player, k: (typeof JOBS)[number][0]): number | null => { const f = formAt(q, k); return f && f.season === w.season && f.n >= FAIR_SEASON ? f.ok / f.n : null; };
  const drills = JOBS.flatMap(([k, job]) => {
    const f = formAt(p, k);
    if (!f) return [];
    const at = placeOf(p, sq, (q) => rated(q, k)), now = f.last[0] === when, b = f.best;
    return [`${job}: ${now ? `this week ${f.last[2]} of ${f.last[1]}` : 'none this week'}; ${f.season === w.season ? 'this season' : 'last season'} ${f.ok} of ${f.n}, ${pc(f.ok / f.n)}${at ? `, ${ordinal(at.at)} of ${at.of} in the squad` : f.n < FAIR_SEASON ? ', too few to say much' : ''}${b ? `; best week ${b[2]} of ${b[1]}` : ''}`];
  });
  const timed = TIMED.flatMap(({ name: what, g, show }) => { const m = measure(p, g), at = m && placeOf(p, sq, (q) => measure(q, g)?.usual ?? null, g.up); return m ? [`${what}: ${m.when === when ? 'this week' : 'last time'} ${show(m.last)}, usually ${show(m.usual)}, best this season ${show(m.best)}${at ? `, ${ordinal(at.at)} of ${at.of} in the squad` : ''}${m.n < ENOUGH ? ', too few to say much' : ''}`] : []; });
  return [
    `In training${[hurt(p), extra(p)].filter(Boolean).map((x) => `, ${x}`).join('')}${p.learning ? `, learning to play as ${aJob(p.learning)}` : ''}:\n${[...drills, ...timed].join('\n') || 'Nothing on record yet.'}`,
    r ? `When you had a proper look at him you said: ${r.say.join(' ')}\n${r.marks.map((m) => `${aloud(m)} (${standing(m, p.pos[0] === 'GK')})`).join('\n')}` : 'You have not had a proper look at him yet.',
    no ? `You cannot look at him now: ${no}.` : 'You could have a look at him now if the manager wants.', man({ w, f: null, live: null }, `${p.first} ${p.last}`),
  ].join('\n\n');
}

function lads(w: World): string {
  const all = ALL_POS.flatMap((pos) => { const pot = potAt(w, pos); return pot && !pot.due && pot.lads.length ? [`${jobName(pos)}: ${pot.lads.map((l) => `${l.p.first} ${l.p.last}, ${l.p.age}. ${coachOnLad(w, pos, l).join(' ')}`).join(' ')}`] : []; });
  return all.join('\n') || 'The manager has not asked to see any of the lads this season. They can name a position on the Academy tab of the Team page.';
}

// ── What he suggests ────────────────────────────────────────────────────────

export interface Training { name: string; /** counted from 0 */ days: Array<{ i: number; d: Day }>; aim?: Drill; push?: Steer['push']; focus: Array<{ who: string; on: SkillKey | 'rest' | null }> }
/** Why it cannot be done, or null if it can. */
export function wontTrain(w: World, o: Training): string | null {
  if (o.days.length && !w.ground) return 'The training for this week is over.';
  if (o.days.some((x) => x.i >= w.ground!.days - 1)) return `There are only ${w.ground!.days - 1} days to train on this week.`;
  const c = clubOf(w, w.me), gone = o.focus.find((x) => !c.squad.includes(x.who));
  if (gone) return `${w.players[gone.who]?.last ?? 'He'} is not with us any more.`;
  return null;
}
export function readTraining(w: World, input: unknown): Training {
  const x = obj(input), o: Training = { name: String(x.name ?? '').replace(/\s+/g, ' ').trim().slice(0, 48) || 'A change in training', days: [], focus: [] }, t = myWeek(w), steer = w.steer ?? STEER;
  for (const v of arr(x.days)) {
    const drill = drillOf(v.session), i = Number(v.day) - 1, was = t?.week[i];
    if (!t) throw new Error('The training for this week is over, so no day can be changed. You can still change what they do every week, or extra work.');
    if (!drill) throw new Error(`There is no session called ${String(v.session).slice(0, 40)}.`);
    if (!Number.isInteger(i) || !was) throw new Error(`There are ${t.week.length} days to train on this week, from 1 to ${t.week.length}.`);
    const load = drill === 'rest' ? 'light' : LOADS.find((l) => l === v.how_hard) ?? (was.drill === 'rest' ? 'normal' : was.load);
    if (drill !== was.drill || load !== was.load || was.split) o.days = [...o.days.filter((d) => d.i !== i), { i, d: { drill, load } }];
  }
  const aim = THEMES.find((k) => DRILL_NAMES[k][0] === x.every_week_work_most_on), push = (Object.keys(PUSH) as Array<Steer['push']>).find((k) => PUSH[k] === x.every_week_how_hard);
  if (aim && aim !== steer.aim) o.aim = aim;
  if (push && push !== steer.push) o.push = push;
  for (const v of arr(x.extra_work)) {
    const p = ours(w, v.player), can = keySkills(p.pos[0]!), on = v.on === 'Rest' ? 'rest' : v.on === 'Nothing extra' ? null : can.find((k) => SKILL_NAME[k] === v.on);
    if (on === undefined) throw new Error(`${p.last} can do extra work on ${can.map((k) => SKILL_NAME[k]).join(', ')}, or Rest, or Nothing extra.`);
    if (on !== p.focus) o.focus = [...o.focus.filter((f) => f.who !== p.id), { who: p.id, on }];
  }
  const bad = wontTrain(w, o);
  if (bad) throw new Error(bad);
  if (!o.days.length && !o.aim && !o.push && !o.focus.length) throw new Error('That is how it is already, so there is nothing to change.');
  return o;
}
/** What the button will do, in words. */
export function trainingTerms(w: World, o: Training): string[] {
  return [
    ...[...o.days].sort((a, b) => a.i - b.i).map(({ i, d }) => `${w.ground ? dayName(w, w.ground.season, w.ground.md, i) : `Day ${i + 1}`}: ${DRILL_NAMES[d.drill][0]}${d.drill === 'rest' ? '' : `, ${d.load}`}`),
    ...(o.aim ? [`Every week, most work on ${SAID[o.aim]}`] : []), ...(o.push ? [`Every week, ${PUSH[o.push] === 'normal' ? 'train at a normal level' : PUSH[o.push]}`] : []),
    ...o.focus.map((f) => `${w.players[f.who]!.last}: ${f.on === 'rest' ? 'rest instead of training' : f.on ? `extra work on ${SKILL_NAME[f.on].toLowerCase()}` : 'no extra work'}`),
  ];
}
export function setTraining(w: World, o: Training): void {
  for (const x of o.days) setDay(w, x.i, { ...x.d });
  if (o.aim || o.push) w.steer = { ...(w.steer ?? STEER), ...(o.aim ? { aim: o.aim } : {}), ...(o.push ? { push: o.push } : {}) };
  for (const f of o.focus) w.players[f.who]!.focus = f.on;
}

/** `look` sends him to have a proper look at a man. */
export function coachDesk(w: World, system: string, on: { offer: (o: Training) => void; look: (id: string) => void }): Desk {
  return {
    system, tools: COACH_TOOLS,
    use(name, input) {
      switch (name) {
        case 'this_week': return week(w);
        case 'how_training_went': return squadWeek(w);
        case 'player': return his(w, obj(input).name);
        case 'academy': return lads(w);
        case 'look_at_him': {
          const p = ours(w, obj(input).name), no = cannotLook(w, p);
          if (no) throw new Error(`Not now. ${no}.`);
          on.look(p.id); return `${p.last} is down for it. You will write to the manager about him when you have seen him. You know nothing new about him yet.`;
        }
        case 'suggest_training': { const o = readTraining(w, input); on.offer(o); return `The manager can see it now, and nothing has changed until they press the button. It says:\n${trainingTerms(w, o).join('\n')}`; }
        default: throw new Error('There is nothing like that to look at.');
      }
    },
  };
}
