/** One world, one revision counter, and everything the screens are allowed to do to it. */
import { effect, signal } from '@preact/signals';
import type { World } from '../world/types.ts';
import { nextSeason, offersForMe, summarise, takeCharge } from '../world/world.ts';
import { endYear, forgetStaff, meetStaff, playDay, yearBefore, yearOver } from '../world/prologue.ts';
import { USUAL_DEAL, type Deal } from '../world/welcome.ts';
import { closeMatchday, openMatchday, type Today } from '../world/week.ts';
import { clubOf } from '../world/brains.ts';
import { normsOf, type Norms } from '../world/style.ts';
import type { Report } from '../world/report.ts';
import { beingWatched, landTests, landTrials, testsFor, trialsFor } from '../world/scouting.ts';
import { cameOff } from '../world/drills.ts';
import { allTurns, landGround, type Who } from '../world/growing.ts';
import { refit } from '../world/plan.ts';
import type { Turn } from '../world/ground.ts';
import { askCoach, landSession, sessionFor, training } from '../world/coaching.ts';
import { askAcademy, landTrial, trialFor } from '../world/academy.ts';
import { pool } from '../match/pool.ts';
import { openReal } from '../world/real.ts';
import { fetchReal } from './realfile.tsx';
import { account, cloudSlots, exportFile, fetchCloud, isKept, loadSlot, overrule, save, saveState, settle, settled, standing, takeCloud, unpackFile } from './saves.ts';
import { cards, discard, dropFilm, keep, openCupboard, putAll, syncFilm, takeAll } from './cupboard.ts';
import { listed, openReel, type Card, type Reel } from '../match/film.ts';
import { kitsFor } from '../match/pitchview.ts';
import { compName, type Size } from '../world/season.ts';
import type { Club, Fixture } from '../world/types.ts';
import type { Pos } from '../engine/types.ts';

export type Page = 'home' | 'team' | 'training' | 'league' | 'room' | 'market' | 'club' | 'settings';
export type Mode = 'title' | 'start' | 'lobby' | 'game' | 'match' | 'summer' | 'sacked';
export const mode = signal<Mode>('title');
export const page = signal<Page>('home');
export const tab = signal<Record<string, string>>({});
export const rev = signal(0);
export const sheets = signal<Array<{ kind: 'player' | 'club'; id: string }>>([]);
export const toast = signal<{ text: string; bad?: boolean; n: number } | null>(null);
/** a long job, with how far along it is */
export const working = signal<{ text: string; done: number; of: number; what?: string } | null>(null);

let world: World | null = null;
let slot = '';
export const W = (): World => { void rev.value; return world!; };
export const hasWorld = (): boolean => world !== null;
export const me = (): Club => clubOf(W(), W().me);

/** Goes up when messages have been seen. */
export const looked = signal(0);
/** Write down that something was seen. Only looking is not a change to the career, so it goes in with the next save. `f` says whether anything was new. */
export function noteSeen(f: (w: World) => boolean): void { if (world && f(world)) looked.value++; }

let normsAt = '', norms: Norms | null = null;
export function theNorms(): Norms {
  const w = W(), k = `${w.seed}${w.season}.${w.md}`;
  if (!norms || k !== normsAt) { norms = normsOf(Object.values(w.players)); normsAt = k; }
  return norms;
}

let timer = 0, clean = -1;
/** Whether anything has changed since the career was opened or last saved. */
const changed = (): boolean => timer !== 0 || rev.value !== clean || !isKept();
/** Change something, redraw, and save soon after. */
export function act<T>(f: (w: World) => T): T {
  const r = f(world!);
  // whatever changed may change what training takes out of them
  refit(world!);
  rev.value++;
  clearTimeout(timer);
  timer = window.setTimeout(saveNow, 1200);
  return r;
}
/** A career left behind at the title screen was saved on the way out. It may since have been deleted, so it is not written again. */
export function saveNow(): void { clearTimeout(timer); timer = 0; if (world && slot && mode.value !== 'start' && mode.value !== 'lobby' && mode.value !== 'title') { clean = rev.value; void save(slot, world); } }
// a career that was only looked at is not saved again: that would pass it off as newer than what another device has done since
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') { if ((changed() || saveState.value.kind === 'failed') && saveState.value.kind !== 'saving') saveNow(); } else void catchUp(); });
window.addEventListener('focus', () => void catchUp());
window.setInterval(() => void catchUp(), 60_000);

let catching = false, caught = 0;
/** If this career has been carried on from another device while it sat open here, move up to there. */
async function catchUp(): Promise<void> {
  const w = world, id = slot, still = (): boolean => world === w && slot === id && !changed() && !working.value && ['game', 'summer', 'sacked'].includes(mode.value);
  if (catching || !w || !account.value || document.visibilityState !== 'visible' || Date.now() - caught < 5000 || !still()) return;
  catching = true; caught = Date.now();
  try {
    if (!await settled()) return;
    const cloud = await cloudSlots();
    if (!cloud || !still()) return;
    const s = standing(id, cloud);
    // the last save never reached the server
    if (s.at === 'here' && s.server !== undefined) { if (s.behind) saveNow(); else await settle(id, s.server); }
    if (s.at !== 'there') return;
    const got = await fetchCloud(id);
    if (!still()) return;
    takeCloud(got); adopt(got.world, id); say('Moved on to where you left off on your other device.');
  } catch { /* no connection: asked again in a minute */ } finally { catching = false; }
}
// closing the page does not wait for a save, so while one is still to be made the browser asks first
window.addEventListener('beforeunload', (e) => { if (timer || !isKept()) { saveNow(); e.preventDefault(); } });
let filming: Promise<unknown> = Promise.resolve();
/** Get the career and its film onto this device before the page goes. Says what went wrong, if anything did. */
export async function wrapUp(): Promise<string | null> {
  if (timer || !isKept()) saveNow();
  const ok = await settled();
  await filming;
  return ok ? null : saveState.value.kind === 'failed' ? saveState.value.why : 'Try again in a moment.';
}

// film goes to the server once the career it belongs to is there
const sendFilm = (): void => { const s = saveState.value; if (s.kind === 'saved' && s.cloud && world && slot) void syncFilm(slot, world.season); };
effect(sendFilm);
/** Keep the goals and the best chances of a match I was at. */
export function keepFilm(reels: Array<{ card: Card; reel: Reel }>): void {
  if (reels.length) filming = keep(slot, world!.season, reels).then(sendFilm).catch((e: unknown) => say(`The match is safe, but the film of its goals could not be kept: ${e instanceof Error ? e.message : String(e)}`, true));
}
export const discardFilm = (xs: Card[]): Promise<void> => discard(slot, xs).then(sendFilm);
export async function exportCareer(): Promise<void> { await exportFile(world!, await takeAll(slot).catch(() => [])); }
export async function importCareer(data: Uint8Array): Promise<void> {
  const { world: w, film } = await unpackFile(data), id = `c${Date.now().toString(36)}`;
  await putAll(id, film).catch(() => say('The career opened, but the film that came with it could not be kept.', true));
  adopt(w, id);
  saveNow();
}

export function say(text: string, bad = false): void {
  const n = Date.now(); toast.value = { text, bad, n };
  window.setTimeout(() => { if (toast.value?.n === n) toast.value = null; }, bad ? 7000 : 3800);
}
export const go = (p: Page, t?: string): void => { page.value = p; if (t) tab.value = { ...tab.value, [p]: t }; sheets.value = []; window.scrollTo(0, 0); };
export const openPlayer = (id: string): void => { sheets.value = [...sheets.value, { kind: 'player', id }]; };
export const openClub = (id: string): void => { sheets.value = [...sheets.value, { kind: 'club', id }]; };
export const closeSheet = (): void => { sheets.value = sheets.value.slice(0, -1); };

// ── Beginning ───────────────────────────────────────────────────────────────

/** The season before the career, as it is being played: matchdays done, and about how many seconds are left. `wrong` if it stopped. */
export interface Year { done: number; of: number; left: number | null; over: boolean; wrong?: string }
export const year = signal<Year | null>(null);
/** The job you have said yes to. You start it when the year is over. */
export const taking = signal<{ club: string; deal: Deal; /** what the club was called before you */ was: Rename } | null>(null);

/** Build the world a year early and play that year in the background, while you choose a club and meet its people. */
export function begin(seed: string, manager: string, size: Size): void { enter(yearBefore(seed, manager, size)); void playYear(); }
/** The same with the real clubs and players, whose last season is already known. */
export async function beginReal(seed: string, manager: string): Promise<void> {
  const was = world, w = openReal((await unpackFile(await fetchReal())).world, seed, manager);
  // another career was opened while it was coming
  if (world !== was || mode.value !== 'start') return;
  enter(w);
  year.value = { done: 1, of: 1, left: 0, over: true };
}
function enter(w: World): void {
  world = w; norms = null; scoutsAt.value = {}; coachAt.value = null; groundAt.value = null; training_ = null; trialsAt.value = {};
  slot = `c${Date.now().toString(36)}`; working.value = null; taking.value = null;
  rev.value++;
}
/** Also picks up again from the last matchday finished, if it was cut short. */
export async function playYear(): Promise<void> {
  const w = world!, still = (): boolean => world === w && mode.value !== 'title', of = w.calendar.length, from = w.md, t0 = performance.now();
  const tell = (x: Partial<Year> = {}): void => { year.value = { done: w.md, of, left: w.md - from > 1 ? ((performance.now() - t0) / 1000 / (w.md - from)) * (of - w.md) : null, over: false, ...x }; };
  tell();
  const awake = await keepAwake();
  try {
    while (!yearOver(w)) { if (!(await playDay(w, (ms) => Promise.all(ms.map((m) => pool().run(m))), still))) return; tell(); rev.value++; }
    // let the last results show before the summer's work, which takes a moment
    await new Promise((ok) => setTimeout(ok, 30));
    if (!still()) return;
    endYear(w); norms = null;
    tell({ over: true, done: of, left: 0 }); rev.value++;
  } catch (e) { if (still()) tell({ wrong: e instanceof Error ? e.message : 'The match engine stopped.' }); } finally { awake(); }
}
/** A phone that goes to sleep stops playing. */
async function keepAwake(): Promise<() => void> {
  let lock: WakeLockSentinel | null = null, on = true;
  const ask = async (): Promise<void> => { if (on && document.visibilityState === 'visible') lock = await navigator.wakeLock?.request('screen').catch(() => null) ?? null; };
  const again = (): void => { void ask(); };
  document.addEventListener('visibilitychange', again);
  await ask();
  return () => { on = false; document.removeEventListener('visibilitychange', again); void lock?.release().catch(() => undefined); };
}
export interface Rename { name: string; short: string; colours: [string, string] }
/** Say yes to a club. Its people come to meet you while the old season finishes. */
export function accept(club: string, rename?: Rename): void {
  const w = world!, c = clubOf(w, club);
  const was: Rename = { name: c.name, short: c.short, colours: c.colours };
  if (rename) Object.assign(c, rename);
  forgetStaff(w); meetStaff(w, club);
  taking.value = { club, deal: { ...USUAL_DEAL }, was };
  mode.value = 'lobby'; rev.value++; window.scrollTo(0, 0);
}
/** Think again, and leave the club as you found it. */
export function decline(): void { const t = taking.value; if (t) Object.assign(clubOf(world!, t.club), t.was); taking.value = null; mode.value = 'start'; rev.value++; }
export const agreeTo = (d: Partial<Deal>): void => { const t = taking.value; if (t) taking.value = { ...t, deal: { ...t.deal, ...d } }; };
/** The first day. */
export function startWork(): void { const t = taking.value; if (!t || !year.value?.over) return; year.value = null; taking.value = null; takeJob(t.club, t.deal); }
export function takeJob(club: string, deal?: Deal): void {
  act((w) => takeCharge(w, club, undefined, deal));
  norms = null;
  void openCupboard(slot);
  mode.value = W().state === 'seasonEnd' ? 'summer' : 'game'; go('home');
  saveNow();
}
/** Carry on with a career from wherever it has got to. If it went on in two places, `pick` says which to keep. */
export async function resume(id: string, pick?: 'here' | 'there'): Promise<void> {
  // straight back in: let the save made on the way out land first, and if it never did, what is here is newer
  const ok = await settled(), w = !ok && world && id === slot ? world : await loadSlot(id);
  const cloud = await cloudSlots(), s = standing(id, cloud ?? []);
  if (s.at === 'both' && !pick) throw new Error('This career has been carried on in two places. Choose which one to keep.');
  if (s.at === 'there' || (s.at === 'both' && pick === 'there')) {
    const got = await fetchCloud(id);
    if (s.at === 'both') await dropFilm(id).catch(() => undefined);
    takeCloud(got); adopt(got.world, id);
    return;
  }
  if (s.at === 'both') overrule(id, s.server!);
  adopt(w, id);
  if (cloud && s.behind) saveNow(); else if (s.server !== undefined) await settle(id, s.server);
}
/** Open a career that is only on the server. */
export async function bring(id: string): Promise<void> { const got = await fetchCloud(id); takeCloud(got); adopt(got.world, id); }
export function adopt(w: World, id: string): void {
  world = w; slot = id; norms = null; rev.value++; clean = rev.value; scoutsAt.value = {}; coachAt.value = null; groundAt.value = null; training_ = null; trialsAt.value = {};
  mode.value = w.state === 'sacked' ? 'sacked' : w.state === 'seasonEnd' ? 'summer' : 'game';
  go('home');
  saveState.value = { kind: 'idle' };
  void openCupboard(id).then(() => syncFilm(id, w.season));
  void workGround(); workScouts(); workCoach(); workAcademy();
}
export function quit(): void { if (changed() || saveState.value.kind === 'failed') saveNow(); mode.value = 'title'; sheets.value = []; }

// ── Matchdays ───────────────────────────────────────────────────────────────

export const nextFixture = (w: World): Fixture | null => w.fixtures.find((f) => f.md === w.md && !f.score && (f.home === w.me || f.away === w.me)) ?? null;
/** What Continue will do. */
export function nextUp(w: World): { label: string; match: boolean } {
  if (nextFixture(w)) return { label: 'Go to the match', match: true };
  return { label: w.calendar[w.md]?.kind === 'cup' ? 'Let the cup round play' : 'Continue', match: false };
}

/** Film a scout took of one man. */
export interface Scouted { who: string; reel: Reel }
export interface Played { id: number; report: Report; film?: Scouted[] }
/** Play every fixture today except, if asked, my own. Where a scout is watching somebody, he brings back film. */
export function playOthers(day: Today, skip: number | null, each?: (id: number, r: Report) => void): Promise<Played[]> {
  const w = world!, men = beingWatched(w);
  return Promise.all(day.setups.filter((s) => s.id !== skip).map(async (s): Promise<Played> => {
    const f = day.fixtures.find((x) => x.id === s.id)!, there = men.filter((id) => [s.setup.home, s.setup.away].some((t) => [...t.xi, ...t.bench].some((q) => q.id === id)));
    if (!there.length) { const report = await pool().run(s.setup); each?.(s.id, report); return { id: s.id, report }; }
    const { report, footage } = await pool().film(s.setup, there, kitsFor(clubOf(w, f.home).colours, clubOf(w, f.away).colours), f.id * 31 + 7);
    each?.(s.id, report);
    return { id: s.id, report, film: footage.map((x) => ({ who: x.who, reel: openReel(x.data) })) };
  }));
}
/** How many matches of one man are kept. */
const MATCHES = 3;
/** Put away what the scouts filmed today, and throw out what is no longer wanted. */
async function keepScouted(w: World, season: number, md: number, day: Today, results: Played[]): Promise<void> {
  const club = (id: string): Card['home'] => { const c = clubOf(w, id); return { id, name: c.name, short: c.short, colours: c.colours }; };
  const reels = results.flatMap(({ id, report, film }) => { const f = day.fixtures.find((x) => x.id === id)!; return (film ?? []).map(({ who, reel }) => ({ reel, card: { match: `${season}-${id}`, part: 'scouted' as const, who, season, md, comp: compName(world!, f), home: club(f.home), away: club(f.away), side: null, score: report.score, pens: report.pens, scenes: listed(reel.passages) } })); });
  const home = slot;
  if (reels.length) await keep(home, season, reels);
  if (world !== w) return;
  const wanted = new Set([...beingWatched(w), ...w.shortlist]), seen = new Map<string, number>();
  const old = cards.value.filter((c) => c.part === 'scouted').sort((a, b) => b.season - a.season || b.md - a.md).filter((c) => { const n = (seen.get(c.who!) ?? 0) + 1; seen.set(c.who!, n); return n > MATCHES || (c.season < season && !wanted.has(c.who!)); });
  if (old.length) await discard(home, old);
}

let last: { mine: number | null; games: number[]; md: number } | null = null;
export const lastDay = (): typeof last => last;
export function land(day: Today, results: Played[]): void {
  const w = world!, { season, md } = w;
  last = { mine: day.mine?.id ?? null, games: day.fixtures.map((f) => f.id), md: w.md };
  closeMatchday(w, results);
  const mineToo = filming;
  filming = keepScouted(w, season, md, day, results).catch((e: unknown) => say(`The results are safe, but the scouts' film could not be kept: ${e instanceof Error ? e.message : String(e)}`, true)).then(() => mineToo);
  rev.value++;
  saveNow();
}

// ── The training ground ─────────────────────────────────────────────────────

/** how many squads have trained, while they are at it */
export const groundAt = signal<{ done: number; of: number } | null>(null);
let training_: Promise<void> | null = null;
/** The other clubs train in the background once the matches are over. What is still to do is in the save. */
export function workGround(): Promise<void> {
  const g = world?.ground;
  if (!g || g.others) return Promise.resolve();
  if (training_ && groundAt.value) return training_;
  return (training_ = hold('them'));
}
/** Send them out, and take in what they learned. */
async function hold(who: Who): Promise<void> {
  const w = world!, g = w.ground, turns = allTurns(w, who), here = (): boolean => world === w && w.ground === g, lots = new Map<string, Turn[]>();
  // a squad at a time, or a day at a time when it is only mine
  for (const t of turns) { const k = who === 'us' ? String(t.day) : t.club; lots.set(k, [...(lots.get(k) ?? []), t]); }
  let done = 0;
  groundAt.value = { done, of: lots.size };
  try {
    const all = await Promise.all([...lots.values()].map(async (ts) => { const h = await pool().train(ts); if (here()) groundAt.value = { done: ++done, of: lots.size }; return h; }));
    if (here()) { const sorted = [...lots.values()].flat(); act((x) => landGround(x, all.flat(), sorted, who)); }
  } catch (e) {
    if (here()) { act((x) => landGround(x, [], [], who)); say(e instanceof Error ? `Training was cut short: ${e.message}` : 'Training was cut short.', true); }
  } finally { if (world === w) groundAt.value = null; }
}
let us: Promise<void> | null = null;
/** Hold my own training as well. Time cannot move on until everyone is back in. */
export async function trained(): Promise<void> {
  if (us) return us;
  if (!world?.ground) return undefined;
  const w = world, show = (what: string): (() => void) => groundAt.subscribe((v) => { if (v) working.value = { text: 'Training', ...v, what }; });
  return (us = (async () => {
    let stop = show('squads');
    try { await workGround(); stop(); stop = show('days'); if (world === w && w.ground) await hold('us'); } finally { stop(); working.value = null; us = null; }
  })());
}

export function afterDay(): void {
  const w = world!;
  mode.value = w.state === 'sacked' ? 'sacked' : w.state === 'seasonEnd' ? 'summer' : 'game';
  go('home');
  // there is no week to plan once the season is over
  void workGround().then(() => (world === w && w.state !== 'playing' && w.ground?.others ? hold('us') : undefined)); workScouts(); workCoach();
}

/** A matchday I have no part in. */
export async function sitOut(): Promise<void> {
  const w = world!, day = openMatchday(w);
  working.value = { text: `${w.calendar[w.md]!.label}`, done: 0, of: day.setups.length };
  try {
    const res = await playOthers(day, null, () => { working.value = { ...working.value!, done: working.value!.done + 1 }; });
    land(day, res);
  } finally { working.value = null; }
  afterDay();
}

export const seasonSummary = () => summarise(W());
export const jobOffers = (): string[] => offersForMe(W());
export function newSeason(jobAt?: string): void {
  act((w) => { nextSeason(w); if (jobAt) takeCharge(w, jobAt); });
  norms = null; mode.value = 'game'; go('home'); saveNow();
}

// ── Scouts at work ──────────────────────────────────────────────────────────

/** how far along each brief is, by brief id */
export const scoutsAt = signal<Record<number, { done: number; of: number; drill: boolean }>>({});
/**
 * Let the scouts picture their men in our side, behind whatever else is going on.
 * What is still to do is kept in the save, so closing the game loses nothing.
 */
export function workScouts(): void {
  const w = world;
  if (!w || !w.me || mode.value === 'start' || mode.value === 'lobby' || mode.value === 'title') return;
  for (const b of w.briefs ?? []) if (b.due && !scoutsAt.value[b.id]) void work(w, b.id);
}
async function work(w: World, id: number): Promise<void> {
  const brief = () => (world === w ? w.briefs?.find((b) => b.id === id) : undefined);
  const at = (now: { done: number; of: number; drill: boolean } | null): void => { if (world !== w) return; const { [id]: _, ...rest } = scoutsAt.value; scoutsAt.value = now ? { ...rest, [id]: now } : rest; };
  /** do them all, keeping count */
  const all = <T, R>(xs: T[], drill: boolean, f: (x: T) => Promise<R>): Promise<R[]> => { let done = 0; at({ done, of: xs.length, drill }); return Promise.all(xs.map(async (x) => { const r = await f(x); at({ done: ++done, of: xs.length, drill }); return r; })); };
  try {
    const tests = testsFor(w, brief()!);
    if (tests.length) { const res = await all(tests, true, async (t) => ({ k: t.k, id: t.id, v: cameOff(await pool().drill(t)) })); if (!brief()) return; act((x) => landTests(x, id, res)); }
    const b = brief()!, games = b.finds.length ? trialsFor(w, b) : [];
    if (!games.length) { act(() => { b.due = false; }); return; }
    const res = await all(games, false, async (g) => ({ men: g.men, report: await pool().background(g.setup) }));
    if (brief()) act((x) => landTrials(x, id, res));
  } catch (e) {
    const b = brief();
    if (b) { act(() => { b.due = false; }); say(e instanceof Error ? `The scout could not finish: ${e.message}` : 'The scout could not finish.', true); }
  } finally { at(null); }
}

// ── The coach at work ───────────────────────────────────────────────────────

/** how far through his session he is */
export const coachAt = signal<{ done: number; of: number } | null>(null);
export function lookAt(id: string): void { if (act((w) => askCoach(w, id))) workCoach(); }
/** Play the coach's session in the background. Who is waiting is kept in the save, so closing the game loses nothing. */
export function workCoach(): void {
  const w = world;
  if (!w || !w.me || coachAt.value || !training(w)?.due.length) return;
  const xs = sessionFor(w), t = w.training;
  let done = 0;
  coachAt.value = { done, of: xs.length };
  const here = (): boolean => world === w && w.training === t;
  void Promise.all(xs.map(async (x) => { const tries = await pool().drill(x.ask); if (here()) coachAt.value = { done: ++done, of: xs.length }; return { ...x, tries }; }))
    .then((res) => { if (here()) act((x) => landSession(x, res)); })
    .catch((e: unknown) => { if (here()) { act(() => { t!.due = []; }); say(e instanceof Error ? `The coach could not finish: ${e.message}` : 'The coach could not finish.', true); } })
    // someone else may have been asked about while he was busy
    .finally(() => { if (world === w) { coachAt.value = null; if (here()) workCoach(); } });
}

// ── Trials at the academy ───────────────────────────────────────────────────

/** positions whose lads are being put through their paces now, and how far along they are */
export const trialsAt = signal<Partial<Record<Pos, { done: number; of: number }>>>({});
export function askFor(pos: Pos): void { if (act((w) => askAcademy(w, pos))) workAcademy(); }
/** Hold every trial still to come. What is due is kept in the save, like the coach's session. */
export function workAcademy(): void {
  const w = world, a = w?.academy;
  if (!w || !a || a.club !== w.me) return;
  for (const pos of Object.keys(a.pots) as Pos[]) {
    const pot = a.pots[pos]!, xs = trialFor(w, pos), here = (): boolean => world === w && w.academy?.pots[pos] === pot;
    if (!xs.length || trialsAt.value[pos]) continue;
    let done = 0;
    const tell = (): void => { trialsAt.value = { ...trialsAt.value, [pos]: { done, of: xs.length } }; };
    tell();
    void Promise.all(xs.map(async (x) => { const tries = await pool().drill(x.ask); done++; if (here()) tell(); return { ...x, tries }; }))
      .then((res) => { if (here()) act((y) => landTrial(y, pos, res)); })
      .catch((e: unknown) => { if (here()) { act(() => { pot.due = false; }); say(e instanceof Error ? `The trial was cut short: ${e.message}` : 'The trial was cut short.', true); } })
      .finally(() => { if (world === w) { const { [pos]: _, ...rest } = trialsAt.value; trialsAt.value = rest; } });
  }
}
