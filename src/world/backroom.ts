/**
 * The staff market: coaches, scouts and assistants who would listen to an offer,
 * hiring them, and letting your own go.
 *
 * Some are out of work and cost only their wages. The rest are at other clubs,
 * who want paying. Nobody sees how good any of them is. There is his record to
 * read (records.ts), and his price, which goes by less than the record holds.
 *
 * None of this touches the career's own dice.
 */
import { chance, gauss, makeRng, pick, rand, type Rng } from '../engine/rng.ts';
import { clamp } from '../engine/pitch.ts';
import { staffFace } from './faces.ts';
import { setApart } from './manners.ts';
import { money } from './market.ts';
import { fullName, makeName, settleName } from './names.ts';
import { aSeason, giveRecord, payFor, thoughtOf } from './records.ts';
import { addYouthCoach, ageOf, coachesOf, coachOf, inOrder, LIMIT, MANNERS, scoutsOf, watcher, type Duty, type Job, type Staff } from './staff.ts';
import { onJob } from './scouting.ts';
import { feelsOn, marks, settled, walksOut } from './aides.ts';
import { news } from './news.ts';
import type { Club, World } from './types.ts';

/** How many of each there are to choose from. */
const AROUND: Record<Job, number> = { assistant: 7, coach: 14, scout: 14 };
const JOBS: Job[] = ['assistant', 'coach', 'scout'];
/** Matchdays until you know what somebody is really like. */
const SETTLING = 4;
/** Weeks of pay to let a man go, and to take one from another club. */
const PAYOFF = 12, PRISE = 40;
/** Nobody works past this. */
const RETIRES = 70;
const r2 = (v: number): number => Math.round(v * 100) / 100;
const club = (w: World, id: string | null | undefined): Club | undefined => w.clubs.find((c) => c.id === id);
const mine = (w: World): Club => club(w, w.me)!;
const dice = (w: World, what: string): Rng => makeRng(`${w.seed}-${what}-${w.season}-${w.md}-${w.me}`);

// ── Who is about ────────────────────────────────────────────────────────────

/** A club for him about as big as he is well thought of, with room for him. Never ours. */
function findClub(w: World, r: Rng, job: Job, size: number): Club | null {
  const open = w.clubs.filter((c) => c.id !== w.me && (w.hands ?? []).filter((s) => s.club === c.id && s.job === job).length < LIMIT[job]);
  return open.map((c) => ({ c, v: Math.abs(c.rep - size) + 0.3 * rand(r) })).sort((a, b) => a.v - b.v)[0]?.c ?? null;
}
function newFace(w: World, r: Rng, job: Job, i: number): void {
  const hands = (w.hands ??= []), all = [...hands, ...(w.staff ?? [])];
  const at = chance(r, 0.62) ? findClub(w, r, job, rand(r)) : null, rep = at?.rep ?? clamp(0.3 + 0.2 * gauss(r), 0.02, 0.8);
  const n = { ...makeName(r, 2), name: '' }, look = Math.floor(rand(r) * 1e9);
  settleName(r, n, new Set([...Object.values(w.players).map(fullName), ...w.clubs.map((c) => c.boss.name), ...w.refs.map((x) => x.name), ...all.map(fullName)]), new Set(all.map((s) => s.last)));
  const s: Staff = { id: `h${w.season}-${w.md}-${job}-${i}`, job, ...n, ...staffFace(w, { ...n, look }), since: w.season, look, manner: pick(r, MANNERS), bold: r2(clamp(0.5 + gauss(r) * 0.24, 0.05, 0.95)), eye: r2(clamp(0.24 + 0.5 * rep + gauss(r) * 0.18, 0.08, 0.97)), club: at?.id ?? null };
  giveRecord(w, s, rep, w.season, at?.id ?? null);
  hands.push(s);
}
function topUp(w: World, r: Rng): void { for (const job of JOBS) for (let i = 0; (w.hands ?? []).filter((s) => s.job === job).length < AROUND[job]; i++) newFace(w, r, job, i); }
/** Everybody has terms, and there is somebody to hire. Safe to call at any time, on any save. */
export function openBackroom(w: World): void {
  const c = club(w, w.me);
  if (!c || !w.staff) return;
  setRoles(w, c);
  for (const s of w.staff) if (s.wage === undefined) giveRecord(w, s, c.rep, s.since, c.id);
  w.staff.forEach((s, i, all) => setApart(s, all.slice(0, i)));
  if (!w.hands) { w.hands = []; topUp(w, dice(w, 'hands')); }
}

/** A coach is one voice among several at his club, so it gets a little better or worse when he comes or goes. */
const VOICE = 0.15;
function comes(c: Club, s: Staff): void { s.club = c.id; if (s.job === 'coach') c.coaching = r2(clamp(c.coaching + VOICE * (s.eye - c.coaching), 0.1, 1)); }
function goes(w: World, s: Staff): void { const c = club(w, s.club); if (c && s.job === 'coach') c.coaching = r2(clamp(c.coaching - VOICE * (s.eye - c.coaching), 0.1, 1)); s.club = null; }

/** A matchday goes by: some find a club, some lose theirs, and new names turn up. */
export function backroomWeek(w: World): void {
  if (!club(w, w.me) || !w.hands) return;
  const r = dice(w, 'backroom');
  for (const s of w.staff ?? []) if (s.fresh) { s.fresh--; if (!s.fresh) delete s.fresh; }
  const any = (at: boolean): Staff | undefined => { const xs = w.hands!.filter((s) => !!s.club === at); return xs.length ? pick(r, xs) : undefined; };
  if (chance(r, 0.3)) { const s = any(false), to = s && findClub(w, r, s.job, s.fame ?? 0.3); if (s && to) comes(to, s); }
  if (chance(r, 0.2)) { const s = any(true); if (s) { s.sackedBy = s.club!; goes(w, s); } }
  if (chance(r, 0.15)) { const s = any(chance(r, 0.5)); if (s) { w.hands = w.hands.filter((x) => x !== s); topUp(w, r); } }
}
/** The summer: last season goes on everybody's record, opinions change, and some faces with them. Called once the new season has begun. */
export function backroomSummer(w: World): void {
  if (!club(w, w.me) || !w.hands) return;
  const r = dice(w, 'summer');
  for (const s of walksOut(w)) { const alone = s.job !== 'scout' && onBooks(w, s.job).length === 1; departs(w, s, { leftBy: w.me }); news(w, 'coach', `${s.first} ${s.last} has resigned`, `He told you he had had enough, and nothing changed.${alone ? ' Somebody from the youth side is helping out until you find a new man.' : ''} You can look for one on the Market page, under Staff.`, { desk: 'left' }); }
  for (const s of w.hands) {
    const c = club(w, s.club);
    if (c) s.record = [...(s.record ?? []), aSeason(r, s, w.season - 1, c.id)];
    s.fame = thoughtOf(r, s, c?.rep ?? Math.max(0, (s.fame ?? 0.3) - 0.1)); s.wage = payFor(s.job, s.fame);
  }
  w.hands = w.hands.filter((s) => ageOf(w, s) < RETIRES && !chance(r, 0.22));
  for (const job of JOBS) { const over = w.hands.filter((s) => s.job === job).length - AROUND[job]; for (let i = 0; i < over; i++) { const x = w.hands.findIndex((s) => s.job === job); w.hands.splice(x, 1); } }
  topUp(w, r);
}

// ── Hiring ──────────────────────────────────────────────────────────────────

/** What he would want from us, thousands a week. A man with a job has to be tempted. */
export const wants = (s: Staff): number => (s.club ? Math.max((s.wage ?? 1) + 1, Math.round((s.wage ?? 1) * 1.15)) : s.wage ?? 1);
/** What his club want for him. */
export const priceOf = (s: Staff): number => (s.club ? Math.round(((s.wage ?? 1) * PRISE) / 10) * 10 : 0);
/** What it costs to let one of ours go. */
export const payOff = (s: Staff): number => (s.standIn ? 0 : (s.wage ?? 1) * PAYOFF);
/** Those who count: nobody minds a man helping out. */
export const onBooks = (w: World, job: Job): Staff[] => (w.staff ?? []).filter((s) => s.job === job && !s.standIn);
/** Why he would not come whatever we paid, or null. */
export function declines(w: World, s: Staff): string | null {
  const me = mine(w), from = club(w, s.club);
  if (s.sackedBy === w.me) return 'has not forgotten that you let him go';
  if (s.leftBy === w.me) return 'left you because he had had enough';
  // somebody who liked working for you comes for less
  if (feelsOn(s, w).boss > 0.35) return null;
  if (from && from.rep - me.rep > 0.25) return 'does not want to drop down to your level';
  if ((s.fame ?? 0) - me.rep > 0.35) return 'is waiting for a bigger club than yours';
  return null;
}
const NUM = ['None', 'One', 'Two', 'Three', 'Four'];
/** Why he cannot be hired today, or null. `out` is somebody who makes way for him. */
export function cannotHire(w: World, s: Staff, out?: Staff): string | null {
  const no = declines(w, s), all = onBooks(w, s.job).length, have = all - (out ? 1 : 0), cost = priceOf(s) + (out ? payOff(out) : 0), me = mine(w);
  if (no) return `${s.last} ${no}.`;
  if (have >= LIMIT[s.job] && all > LIMIT[s.job]) return `${NUM[LIMIT[s.job]]} is the most you can have now, and you have ${NUM[all]!.toLowerCase()}. Let some go first.`;
  if (have >= LIMIT[s.job]) return LIMIT[s.job] === 1 ? 'You have an assistant already. Let him go first.' : `You have ${NUM[have]!.toLowerCase()} ${s.job === 'coach' ? 'coaches' : 'scouts'} already. Let one go first.`;
  if (cost > 0 && cost > me.cash) return `It would cost ${money(cost)} and you have ${money(Math.max(0, me.cash))}.`;
  return null;
}
/** Take him on. If there is no room, `outId` is the one he replaces. */
export function hire(w: World, id: string, outId?: string): { ok: boolean; say: string } {
  const s = w.hands?.find((x) => x.id === id);
  if (!s) return { ok: false, say: 'He has gone somewhere else.' };
  const no = cannotHire(w, s, w.staff?.find((x) => x.id === outId && x.job === s.job)), me = mine(w);
  if (no) return { ok: false, say: no };
  const instead = w.staff?.find((x) => x.id === outId)?.duty;
  if (outId) letGo(w, outId);
  const fee = priceOf(s), wage = wants(s);
  me.cash -= fee; me.books.other -= fee;
  goes(w, s);
  w.hands = w.hands!.filter((x) => x !== s);
  delete s.club; delete s.sackedBy; delete s.leftBy;
  const room = w.staff!.filter((x) => x.job === s.job);
  for (const x of room) marks(w, x, 'joined', { x: s.last });
  Object.assign(s, { wage, fresh: SETTLING });
  const duty = instead ?? wanting(w.staff!.filter((x) => !x.standIn), s);
  if (duty) s.duty = duty;
  // whoever was helping out makes way, unless this one has come for the academy
  const rest = w.staff!.filter((x) => !(x.standIn && x.job === s.job && duty !== 'youth'));
  setApart(s, rest);
  w.staff = inOrder([...rest, s]);
  return { ok: true, say: `${fullName(s)} joins your staff.` };
}

// ── Letting go ──────────────────────────────────────────────────────────────

/** Somebody from the youth side who looks after the job for now. */
function standIn(w: World, job: Job): Staff {
  const r = makeRng(`${w.seed}-standin-${w.ids++}`), n = { ...makeName(r, 2), name: '' }, look = Math.floor(rand(r) * 1e9), all = [...(w.hands ?? []), ...(w.staff ?? [])];
  settleName(r, n, new Set([...Object.values(w.players).map(fullName), ...all.map(fullName)]), new Set(all.map((s) => s.last)));
  const s: Staff = { id: `t${w.ids}-${w.me}`, job, ...n, ...staffFace(w, { ...n, look }), since: w.season, look, manner: pick(r, MANNERS), bold: 0.5, eye: r2(0.15 + 0.1 * rand(r)), ...(job === 'coach' ? { field: pick(r, ['defence', 'attack', 'fitness'] as const), duty: 'first' as const } : {}), record: [], fame: 0.1, wage: 0, standIn: true };
  setApart(s, w.staff ?? []);
  return s;
}
/** What he is in the middle of, if anything, which somebody else has to take over or nobody does. */
export const midJob = (w: World, s: Staff): boolean => { const n = scoutsOf(w).indexOf(s); return n >= 0 && onJob(w, n); };
/** A scout gives up his assignments: one who is free takes them over, and the rest keep theirs. */
function handOver(w: World, n: number, leaves: boolean): void {
  w.scouts.forEach((j, i) => { j.scout ??= i; });
  const free = scoutsOf(w).findIndex((s, i) => i !== n && s.duty !== 'rivals' && !onJob(w, i)), up = (x: number): number => (leaves && x > n ? x - 1 : x);
  // if he leaves, whoever came after him moves up one
  const to = (x: number): number => (x === n ? (free < 0 ? -1 : up(free)) : up(x));
  w.scouts = w.scouts.map((j) => ({ ...j, scout: to(j.scout!) })).filter((j) => j.scout >= 0);
  if (w.briefs) { for (const b of w.briefs) b.scout = to(b.scout); w.briefs = w.briefs.filter((b) => b.scout >= 0); }
}
export function letGo(w: World, id: string): { ok: boolean; say: string } {
  const s = w.staff?.find((x) => x.id === id), me = mine(w);
  if (!s || s.standIn) return { ok: false, say: 'He has gone already.' };
  const pay = payOff(s);
  me.cash -= pay; me.books.other -= pay;
  departs(w, s, { sackedBy: w.me });
  return { ok: true, say: `${fullName(s)} leaves. It cost ${money(pay)}.` };
}
/** He clears his desk, and somebody picks up his work. */
function departs(w: World, s: Staff, how: Pick<Staff, 'sackedBy' | 'leftBy'>): void {
  const led = s.job === 'coach' && coachOf(w) === s;
  settled(w, s);
  if (s.job === 'scout') handOver(w, scoutsOf(w).indexOf(s), true);
  w.staff = w.staff!.filter((x) => x !== s);
  // there is always somebody beside you and somebody to take training
  if (s.job === 'assistant' || (s.job === 'coach' && !w.staff.some((x) => x.job === 'coach' && x.duty !== 'youth'))) w.staff = inOrder([...w.staff, standIn(w, s.job)]);
  // the next in line saw everything he did
  else if (led && w.training?.by === s.id) w.training.by = coachOf(w).id;
  for (const x of w.staff) marks(w, x, 'gone', { x: s.last });
  delete s.fresh; delete s.duty; delete s.heart;
  (w.hands ??= []).push({ ...s, club: null, ...how });
}

// ── Who does what ───────────────────────────────────────────────────────────

/** The job nobody here is doing, for a new man. With both coaching jobs open it goes by what he knows. */
function wanting(rest: Staff[], s: Staff): Duty | undefined {
  const open = (d: Duty): boolean => !rest.some((x) => x.duty === d);
  if (s.job === 'coach') return open('youth') && (!open('first') || s.field === 'youth') ? 'youth' : 'first';
  return s.job === 'scout' ? (open('rivals') && !open('talent') ? 'rivals' : 'talent') : undefined;
}
/** Put another coach in charge of training. They all keep what they have seen. If he was the youth coach, the two of them swap. */
export function putInCharge(w: World, id: string): void {
  const s = w.staff?.find((x) => x.id === id && x.job === 'coach'), was = coachOf(w);
  if (!s || s === was) return;
  if (w.training?.by === was.id) w.training.by = s.id;
  marks(w, s, 'charge'); marks(w, was, 'passed', { x: s.last });
  if (s.duty === 'youth') was.duty = 'youth';
  s.duty = 'first';
  // somebody helping out has done his bit
  w.staff = inOrder([s, ...w.staff!.filter((x) => x !== s && !(x === was && x.standIn))]);
}
/** Give a coach the academy. Whoever had it joins the first team. Not the one in charge: put somebody else in charge first. */
export function giveAcademy(w: World, id: string): void {
  const s = coachesOf(w).find((x) => x.id === id);
  if (!s || s === coachOf(w) || s.standIn) return;
  for (const x of w.staff!) if (x.duty === 'youth') x.duty = 'first';
  s.duty = 'youth';
  w.staff = inOrder(w.staff!);
}
/** Move a scout on to the sides we play next, or off them. He cannot do that and an assignment, so that goes to one who is free, or ends. */
export function putOn(w: World, id: string, duty: 'rivals' | 'talent'): void {
  const ss = scoutsOf(w), n = ss.findIndex((x) => x.id === id);
  if (n < 0 || ss[n]!.duty === duty) return;
  ss[n]!.duty = duty;
  if (duty === 'rivals') handOver(w, n, false);
}
/** For a career from before the jobs were shared out. Nobody has to leave, and whoever is busy carries on with it. */
function setRoles(w: World, c: Club): void {
  if (w.staff!.some((s) => s.duty)) return;
  const cs = w.staff!.filter((s) => s.job === 'coach'), ss = scoutsOf(w), idle = ss.filter((_, n) => !onJob(w, n)), many = cs.length > LIMIT.coach || ss.length > LIMIT.scout;
  for (const s of cs) s.duty = 'first';
  const youth = cs[1] ? (cs.slice(1).find((s) => s.field !== 'defence' && s.field !== 'attack') ?? cs[cs.length - 1]!) : addYouthCoach(w, c);
  youth.duty = 'youth'; w.staff = inOrder(w.staff!);
  for (const s of ss) s.duty = 'talent';
  const on = idle[idle.length - 1] ?? ss[ss.length - 1];
  if (on && ss.length > 1) on.duty = 'rivals';
  const seen = watcher(w), rest = ss.filter((s) => s !== on).map((s) => s.last);
  news(w, 'board', 'Who does what on your staff', [`${youth.first} ${youth.last} ${cs[1] ? 'takes over' : 'joins as youth coach, and looks after'} the academy and the young players.`, seen ? `${seen.first} ${seen.last} watches the sides you play next${rest.length ? `, and ${rest.join(' and ')} ${rest.length > 1 ? 'look' : 'looks'} for good young players until you give ${rest.length > 1 ? 'them' : 'him'} somebody else to find` : ''}.` : '', many ? 'A club can only have two coaches and two scouts from now on. Everybody you have may stay, but the extra ones cannot be replaced.' : ''].filter(Boolean).join(' '), { club: c.id });
}
/** You take another job. Your people stay where they are, and might be talked into following you. */
export function leaveBehind(w: World): void {
  const c = club(w, w.me), cs = c && w.staff?.length ? coachesOf(w) : [];
  if (!c || !w.hands) return;
  if (cs.length) c.coaching = r2(clamp(cs.reduce((a, s) => a + s.eye, 0) / cs.length, 0.1, 1));
  for (const s of w.staff ?? []) if (!s.standIn) { delete s.fresh; delete s.duty; delete s.heart; w.hands.push({ ...s, club: c.id }); }
}
