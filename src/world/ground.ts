/**
 * The training ground. Between matches every squad does real drills and plays a
 * real practice match, all of it in the match engine, and the men learn from
 * what they did there. Nothing says "passing week, so passing goes up": a man
 * gets better at what he has tried, and most at what he could only just do.
 *
 * This is the only place outside a match where a player learns anything. The
 * drills scouts and coaches use to judge people (drills.ts, coaching.ts) and the
 * matches an assistant plays in his head keep nothing.
 */
import { createMatch, step } from '../engine/match.ts';
import { toPlayer } from '../engine/manager.ts';
import { move, refreshLegs } from '../engine/move.ts';
import { strikePass, strikeShot } from '../engine/kick.ts';
import { predict } from '../engine/ball.ts';
import { makeTactic } from '../engine/roles.ts';
import { onPitch } from '../engine/pitch.ts';
import { setRestart } from '../engine/rules.ts';
import { gauss, makeRng, rand, type Rng } from '../engine/rng.ts';
import { HABITS, type MatchEvent, type MatchState, type MP, type Pos, type SkillKey, type Side, type Slot, type Squaddie } from '../engine/types.ts';
import { empty, give, plain, put } from './drills.ts';
import { clock } from './marks.ts';
import { makeReport, type Line } from './report.ts';

export const WORKS = ['duel', 'finish', 'pass', 'cross', 'race', 'game', 'range', 'small', 'setPiece', 'pen', 'run', 'gym', 'jump', 'throw'] as const;
export type Work = (typeof WORKS)[number];
/** Done one man at a time against the tape or the bar, with no ball and nothing to watch. */
export const GYM: readonly Work[] = ['gym', 'jump', 'throw'];
/** One thing going on at the training ground. The same ask always goes the same way. */
export interface Turn { club: string; work: Work; men: Squaddie[]; times: number; seed: string; /** which day of the week, from 0 */ day?: number }
/** Attempts at something, and how many came off. */
export type Reps = Partial<Record<SkillKey, [n: number, ok: number]>>;
export interface Lesson { id: string; /** his place in the drill */ at: number; reps: Reps; /** how his habits moved */ hab: number[]; bonds: Record<string, number>; /** goes he had, and how many came off */ n: number; ok: number; /** energy his legs used, as the engine counts it in a match */ spent?: number; /** what the stopwatch or the bar said: see marks.ts */ marks?: number[]; /** where he played in a practice match, and how long */ where?: { pos: Pos; mins: number }; /** and what he did in it: see PLAYED in marks.ts */ play?: number[] }
export interface Held { club: string; work: Work; day?: number; lessons: Lesson[] }
/** Called after every tick of a drill, for anyone who is watching. `said` is set at the end of a go, and `score` is then every man's goes so far and how many came off. */
export type Film = (S: MatchState, said?: string, score?: Array<[n: number, ok: number]>) => void;

export function addReps(to: Reps, more: Reps): Reps {
  for (const k in more) { const a = (to[k as SkillKey] ??= [0, 0]), b = more[k as SkillKey]!; a[0] += b[0]; a[1] += b[1]; }
  return to;
}
const one = (keys: SkillKey[], ok: boolean, n = 1): Reps => Object.fromEntries(keys.map((k) => [k, [n, ok ? n : 0]]));

/** What a man tried in a match, or a practice match, skill by skill. */
export function repsOf(l: Line): Reps {
  const s = l.st, m = l.mins / 90, r: Reps = {}, far = l.trace.shootFar, box = l.trace.shootBox, on = s.shots ? s.onTarget / s.shots : 0;
  const put = (k: SkillKey, n: number, ok: number): void => { if (n > 0) r[k] = [n, Math.min(n, ok)]; };
  put('passing', s.passes, s.passesOk);
  put('technique', s.touches, s.touches - s.lost);
  put('vision', s.through + s.switches + s.keyPasses, s.keyPasses);
  put('anticipation', s.interceptions * 2 + s.won, s.interceptions * 2);
  put('concentration', 6 * m, 3 * m);
  put('stamina', s.dist / 1000, s.dist / 2000);
  put('strength', s.aerials + s.tackles + s.fouled, s.aerialsOk + s.tacklesOk);
  put('jumping', s.aerials, s.aerialsOk); put('heading', s.aerials, s.aerialsOk);
  for (const k of ['pace', 'accel'] as const) put(k, s.sprint / 100, s.sprint / 200);
  put('agility', s.takeOns + s.tackles, s.takeOnsOk + s.tacklesOk);
  if (l.pos === 'GK') {
    const faced = s.saves + s.conceded;
    for (const k of ['reflexes', 'oneOnOne'] as const) put(k, faced, s.saves);
    put('handling', faced + s.claims, s.saves + s.claims); put('command', s.claims * 1.5, s.claims);
    put('kicking', s.passes, s.passesOk);
    put('positioning', faced, s.saves);
    return r;
  }
  put('dribbling', s.takeOns + s.carries * 0.2, s.takeOnsOk + s.carries * 0.17);
  put('crossing', s.crosses, s.crossesOk);
  put('finishing', box, box * on); put('longShots', far, far * on);
  put('tackling', s.tackles, s.tacklesOk);
  put('marking', s.tackles + s.interceptions + s.blocks + s.clearances, s.tacklesOk + s.interceptions);
  put('positioning', s.interceptions + s.blocks + s.clearances + s.tackles, s.interceptions + s.blocks + s.tacklesOk);
  return r;
}

// ── The drills ──────────────────────────────────────────────────────────────

/** Give two men a fresh pitch, themselves as they are now, and whatever they have picked up so far today. */
interface Pal { q: Squaddie; hab: number[]; bonds: Record<string, number>; reps: Reps; n: number; ok: number; spent: number; marks?: number[]; where?: { pos: Pos; mins: number }; play?: number[] }
const stand = (S: MatchState, a: Pal, i: number): MP => (S.P[i] = Object.assign(toPlayer({ ...a.q, energy: 1, morale: 0, foes: {} }, i, i < 11 ? 0 : 1, i % 11, a.q.pos[0]!), { hab: a.hab, bonds: a.bonds }));
const count = (a: Pal, ok: boolean, keys: SkillKey[], worth = 1): void => { a.n++; if (ok) a.ok++; addReps(a.reps, one(keys, ok, worth)); };
/** What a penalty teaches, next to a real chance: the same kick every time, and the ball is not moving. They are for finding out who can take one. */
const PEN = 0.05;
/** Seven a side, on a pitch and with goals to suit. */
export const SMALL = { w: 55, h: 36, goal: 5, side: 7 };
export const SMALL_SLOTS: Slot[] = [0, 2, 3, 5, 6, 8, 9].map((i) => makeTactic('4-4-2').slots[i]!);
type Go = (S: MatchState, a: Pal, b: Pal, r: Rng, film: Film, n: number) => string;

/** Drills for more than two. */
type Team = 'race' | 'run' | 'gym' | 'jump' | 'throw' | 'game' | 'small' | 'setPiece';
/** One tick. When the ball goes dead the engine puts it on its next spot at once; for anyone watching, it stays where it went. */
function stepShown(S: MatchState): void {
  const { x, y, z, vx, vy } = S.ball, live = S.phase === 'play';
  step(S);
  if (live && S.phase !== 'play') Object.assign(S.ball, { x: x + vx * 0.1, y: y + vy * 0.1, z });
}
function watchShot(S: MatchState, film: Film): { on: boolean; goal: boolean; saved: boolean } {
  const on = !!S.shotFrom?.on; let goal = false, saved = false;
  for (let j = 0; j < 40 && S.phase === 'play' && !saved; j++) { stepShown(S); film(S); for (const e of S.events) { goal ||= e.kind === 'goal'; saved ||= e.kind === 'save'; } S.events = []; }
  return { on, goal, saved };
}

const GO: Record<Exclude<Work, Team>, Go> = {
  /** Down the wing at a defender. First man attacks. */
  duel(S, a, b, r, film) {
    const w = stand(S, a, 9), d = stand(S, b, 13), k = S.P[11]!, y = 14 + 40 * rand(r);
    k.off = false; put(k, 103, 34); put(w, 66, y); put(d, 73, y + 2 * (rand(r) - 0.5));
    w.face = 0; d.face = Math.PI; give(S, w); w.think = S.tick + 1; d.think = S.tick;
    for (let j = 0; j < 90 && S.phase === 'play' && S.ball.own < 11 && w.x <= d.x + 1.5; j++) { step(S); film(S); }
    const past = S.ball.own === w.idx && w.x > d.x;
    count(a, past, ['dribbling', 'agility', 'accel']); count(b, !past, ['tackling', 'marking', 'positioning', 'agility']);
    return past ? `${a.q.name} gets past ${b.q.name}` : `${b.q.name} stops him`;
  },
  /** One on one with the keeper, second man. */
  finish(S, a, b, r, film) {
    const s = stand(S, a, 9), k = stand(S, b, 11);
    put(s, 87 + 9 * rand(r), 24 + 20 * rand(r)); give(S, s); put(k, 102, 34 + (s.y - 34) * 0.12);
    s.face = Math.atan2(34 - s.y, 105 - s.x); film(S);
    strikeShot(S, s, false, false);
    const { on, goal, saved } = watchShot(S, film);
    count(a, goal, ['finishing', 'technique']);
    if (on) count(b, !goal, ['reflexes', 'handling', 'oneOnOne', 'agility']);
    return goal ? `${a.q.name} scores` : saved ? `${b.q.name} saves` : on ? 'Kept out' : 'Off target';
  },
  /** From 18 to 30 metres. Hitting the target is the job; beating the keeper from there is a bonus. */
  range(S, a, b, r, film) {
    const s = stand(S, a, 9), k = stand(S, b, 11), d = 18 + 12 * rand(r), t = (rand(r) - 0.5) * 1.3;
    put(s, 105 - d * Math.cos(t), 34 + d * Math.sin(t)); give(S, s); put(k, 102, 34 + (s.y - 34) * 0.12);
    s.face = Math.atan2(34 - s.y, 105 - s.x); film(S);
    strikeShot(S, s, false, false);
    const hit = Math.round(3.6 * Math.hypot(S.ball.vx, S.ball.vy, S.ball.vz));
    a.marks = [Math.max(a.marks?.[0] ?? 0, hit)];
    const { on, goal, saved } = watchShot(S, film);
    count(a, on, ['longShots', 'technique']);
    if (on) count(b, !goal, ['reflexes', 'handling', 'agility']);
    return goal ? `${a.q.name} scores from distance` : saved ? `${b.q.name} saves` : on ? 'Kept out' : 'Off target';
  },
  /** From the spot. */
  pen(S, a, b, r, film) {
    const s = stand(S, a, 9), k = stand(S, b, 11);
    put(s, 93.6, 34 + 0.4 * (rand(r) - 0.5)); give(S, s); S.ball.x = 94; S.ball.y = 34; put(k, 104.7, 34); s.face = 0; film(S);
    strikeShot(S, s, false, false, 'pen');
    const { on, goal, saved } = watchShot(S, film);
    count(a, goal, ['finishing'], PEN);
    if (on) count(b, !goal, ['reflexes', 'agility'], PEN);
    return goal ? `${a.q.name} scores` : saved ? `${b.q.name} saves it` : on ? 'Kept out' : `${a.q.name} misses`;
  },
  /** To each other, 12 to 30 metres apart. */
  pass(S, a, b, r, film, n) {
    if (n % 2) [a, b] = [b, a];
    const p = stand(S, a, 6), q = stand(S, b, 7), d = 12 + 18 * rand(r), t = (rand(r) - 0.5) * 2.4;
    put(p, 45, 34); put(q, 45 + d * Math.cos(t), 34 + d * Math.sin(t)); give(S, p); p.face = 0; q.face = t + Math.PI; q.think = S.tick + 99; film(S);
    strikePass(S, p, 'short', q.x, q.y, q.idx, false, 0.85, false);
    S.ball.offs = 0; // with nobody else out there, everyone would be offside
    predict(S);
    const off = Math.abs(Math.atan2(Math.sin(Math.atan2(S.ball.vy, S.ball.vx) - t), Math.cos(Math.atan2(S.ball.vy, S.ball.vx) - t)));
    for (let j = 0; j < 45 && S.phase === 'play' && S.ball.own < 0; j++) { step(S); film(S); }
    // he may come to meet it, but he should not have to go looking for it
    const ok = S.ball.own === q.idx && d * Math.sin(Math.min(off, 1.5)) < 1.5;
    count(a, ok, ['passing', ...(a.q.pos[0] === 'GK' ? ['kicking' as const] : ['technique' as const])]); addReps(b.reps, one(['technique'], ok, 0.5));
    return ok ? `${a.q.name} finds ${b.q.name}` : `${a.q.name} makes ${b.q.name} chase it`;
  },
  /** From wide, for the second man to meet by the penalty spot. */
  cross(S, a, b, r, film) {
    const c = stand(S, a, 9), h = stand(S, b, 10), k = S.P[11]!;
    k.off = false; put(k, 104, 34); put(c, 90 + 10 * rand(r), rand(r) < 0.5 ? 6 : 62); put(h, 93, 34 + 6 * (rand(r) - 0.5)); give(S, c); c.face = Math.atan2(34 - c.y, 96 - c.x); film(S);
    strikePass(S, c, 'cross', 96, 34, h.idx, true, 0.4, false);
    S.ball.offs = 0;
    let near = 99, tried = false, goal = false, met = false;
    for (let j = 0; j < S.path.n; j++) if (S.path.z[j]! < 2.6) near = Math.min(near, Math.hypot(S.path.x[j]! - 96, S.path.y[j]! - 34));
    for (let j = 0; j < 40 && S.phase === 'play' && S.ball.own < 0; j++) { step(S); film(S); met ||= S.ball.last === h.idx; for (const e of S.events) { tried ||= e.kind === 'shot'; goal ||= e.kind === 'goal'; } S.events = []; }
    count(a, near < 2, ['crossing']);
    if (tried || met) count(b, goal || S.ball.own === h.idx, ['heading', 'jumping']);
    return goal ? `${b.q.name} scores from it` : near < 2 ? `A good ball from ${a.q.name}` : `${a.q.name} misses his man`;
  },
};

/** Shuttles, side by side: thirty metres flat out, a breather, and again. */
/** Nobody is at his best every day. What share of it he has in him this time. */
const onTheDay = (a: Pal, seed: string, swing: number): number => 1 - swing * Math.min(2.5, Math.abs(gauss(makeRng(`${seed}|${a.q.id}`))));
/** Thirty metres, in lanes, with a watch on ten and on thirty. He keeps his best of the day. */
function race(men: Pal[], times: number, seed: string, film: Film): void {
  const day = men.map((a) => onTheDay(a, seed, 0.009)), best = men.map(() => [99, 99]);
  const S = empty(), ps = men.map((a, i) => { const p = stand(S, a, i); return p; });
  S.ball.x = 45; S.ball.y = -25; // nobody needs it
  for (let n = 0; n < times; n++) {
    ps.forEach((p, i) => { put(p, 30, 14 + (40 * (i + 0.5)) / ps.length); p.tx = 85; p.urg = day[i]!; refreshLegs(p); });
    const home: number[] = [];
    for (let t = 0; t < 90 && home.length < ps.length; t++) { S.tick++; ps.forEach((p, i) => { const x = p.x; move(p, false); refreshLegs(p); [40, 60].forEach((line, k) => { if (x < line && p.x >= line) best[i]![k] = Math.min(best[i]![k]!, (t + (line - x) / (p.x - x)) / 10); }); if (p.x >= 60 && !home.includes(i)) home.push(i); }); film(S); }
    men.forEach((a, i) => count(a, home[0] === i, ['pace', 'accel', 'stamina', 'agility']));
    film(S, home.length ? `${men[home[0]!]!.q.name} is first home` : '', scores(men));
    for (let t = 0; t < 40; t++) for (const p of ps) { p.tx = p.x; p.ty = p.y; p.urg = 0; move(p, false); }
  }
  men.forEach((a, i) => { a.spent = 1 - ps[i]!.energy; if (best[i]![1]! < 99) a.marks = best[i]!.map(hundredth); });
}
const hundredth = (v: number): number => Math.round(100 * v) / 100;

/** Metres in the timed run. */
export const FAR = 5000;
/** How fast a man can go for that long, in metres a second. The engine only knows how tired a pace makes him, so this goes by his stamina: about 17 minutes for the fittest and 20 for the least fit. */
const cruise = (q: Squaddie): number => 3.75 + 1.25 * q.skills.stamina;
/** Only every so many ticks are filmed, or nobody would sit through it. */
const SKIP = 5;
/** Five kilometres against the watch, in laps of the pitch. */
function longRun(men: Pal[], times: number, seed: string, film: Film): void {
  const S = empty(), ps = men.map((a, i) => stand(S, a, i)), best = men.map(() => 9999);
  S.ball.x = 45; S.ball.y = -25;
  for (let n = 0; n < times; n++) {
    ps.forEach((p, i) => { put(p, 97 - 1.5 * (i % 2), 34 + 0.9 * (i >> 1)); p.wind = 1; refreshLegs(p); });
    const pace = men.map((a) => cruise(a.q) * onTheDay(a, `${seed}|${n}`, 0.012)), from = ps.map((p) => p.st.dist), ran = ps.map(() => 0), home = new Set<number>();
    let km = 1;
    for (let t = 1; t < 20000 && home.size < ps.length; t++) {
      S.tick++;
      let first = -1;
      ps.forEach((p, i) => {
        const a = Math.atan2((p.y - 34) / 27, (p.x - 52.5) / 44) + 0.3;
        p.tx = 52.5 + 44 * Math.cos(a); p.ty = 34 + 27 * Math.sin(a); p.urg = home.has(i) ? 0.2 : Math.min(1, pace[i]! / p.vmax); move(p, false); refreshLegs(p);
        if (home.has(i)) return;
        const was = ran[i]!; ran[i] = p.st.dist - from[i]!;
        if (ran[i]! >= 1000 * km && (first < 0 || ran[i]! > ran[first]!)) first = i;
        if (ran[i]! < FAR) return;
        home.add(i); men[i]!.spent += 1 - p.energy;
        const secs = Math.round((t - 1 + (FAR - was) / (ran[i]! - was)) / 10); best[i] = Math.min(best[i]!, secs);
        film(S, `${men[i]!.q.name} is home in ${clock(secs)}`);
      });
      if (first >= 0 && km < FAR / 1000) film(S, `${men[first]!.q.name} leads after ${km++} km`);
      if (t % SKIP === 0) film(S);
    }
    film(S); film(S);
  }
  // one run like this does as much for the lungs as a session of sprints
  men.forEach((a, i) => { a.n += times; a.ok += times; addReps(a.reps, { stamina: [10 * times, 5 * times] }); if (best[i]! < 9999) a.marks = [best[i]!]; });
}

/**
 * In the gym: up a step at a time until he cannot. The engine has no weights in it,
 * so these are the drills it does not play out. A squat goes by his strength. The
 * box he can jump onto is how far off the ground he gets to a ball in the air in a
 * match (`top` in contact.ts), and as high again as he can pull his feet up. A long throw is as far as the engine lets him throw one in
 * (`maxAir` in onball.ts). All of them vary with how he feels that day.
 */
interface Bar { skill: SkillKey; can: (q: Squaddie) => number; step: number; swing: number; costs: number }
const BARS: Record<'gym' | 'jump' | 'throw', Bar> = {
  gym: { skill: 'strength', can: (q) => 80 + 130 * q.skills.strength, step: 5, swing: 0.05, costs: 0.004 },
  jump: { skill: 'jumping', can: (q) => 65 + 50 * q.skills.jumping, step: 5, swing: 0.04, costs: 0.002 },
  throw: { skill: 'strength', can: (q) => 14 + 16 * q.skills.strength, step: 1, swing: 0.04, costs: 0.002 },
};
function onTheBar(k: 'gym' | 'jump' | 'throw', men: Pal[], sets: number, seed: string): void {
  const { skill, can, step: up, swing, costs } = BARS[k];
  for (const a of men) {
    const r = makeRng(`${seed}|${a.q.id}|${k === 'gym' ? 'bar' : k}`), most = can(a.q) * onTheDay(a, seed, swing);
    let at = up * Math.round((0.9 * most + 0.8 * up * gauss(r)) / up), top = 0;
    for (let n = 0; n < sets; n++) { const ok = rand(r) < 1 / (1 + Math.exp((at - most) / (0.4 * up))); count(a, ok, [skill]); if (ok) { top = Math.max(top, at); at += up; } else at -= up; }
    a.spent = costs * sets * (1.4 - 0.72 * a.q.skills.stamina);
    if (top) a.marks = [top];
  }
}

const REF = { name: '', strict: 0.2, cards: 0, generous: 0.5 };
/** Shirts against bibs, `n` of each. Anyone past that number is only there because the engine counts to eleven. */
function pitchUp(men: Pal[], n: number, slots: Slot[], seed: string): MatchState {
  const t = { ...makeTactic('4-4-2'), slots: Array.from({ length: 11 }, (_, i) => slots[i] ?? slots[n - 1]!) };
  const side = (s: 0 | 1) => ({ id: s ? 'bibs' : 'shirts', name: s ? 'Bibs' : 'Shirts', tactic: t, xi: t.slots.map((x, i) => (i < n ? { ...men[s * n + i]!.q, energy: 1, foes: {} } : lad(100 + s * 11 + i, x.pos))), bench: [], autoManage: false, managerBoldness: 0.5 });
  const S = createMatch({ seed, home: side(0), away: side(1), referee: REF, crowd: 0 });
  S.P.forEach((p, i) => { if (i % 11 >= n) { p.off = true; p.x = p.y = -20; } });
  return S;
}
/** A practice match, on a full pitch or a small one. */
function game(men: Pal[], n: number, slots: Slot[], minutes: number, seed: string, film: Film): Line[] {
  const S = pitchUp(men, n, slots, seed), events: MatchEvent[] = [];
  while (S.phase !== 'end' && S.tick < minutes * 600) { step(S); film(S); for (const e of S.events) { events.push(e); if (e.kind === 'goal') film(S, `${S.P.find((p) => p.id === e.id)?.name ?? 'Someone'} scores`); } S.events.length = 0; S.thoughts.length = 0; }
  return makeReport(S, events, [], null).lines;
}

/** Corners and free kicks, eleven against eleven. The two sides take turns to attack, always at the same end. */
function setPieces(men: Pal[], times: number, seed: string, film: Film): Line[] {
  const S = pitchUp(men, 11, makeTactic('4-4-2').slots, seed), r = makeRng(`${seed}s`), all: MatchEvent[] = [];
  for (let n = 0; n < times; n++) {
    const att = (n % 2) as Side, roll = rand(r), left = rand(r) < 0.5, kind = roll < 0.55 ? 'corner' : 'freeKick', direct = roll > 0.8;
    S.dir = att ? [-1, 1] : [1, -1];
    const x = kind === 'corner' ? 104.5 : direct ? 78 + 8 * rand(r) : 74 + 14 * rand(r), y = kind === 'corner' ? 0.5 : direct ? 24 + 9 * rand(r) : 5 + 9 * rand(r);
    setRestart(S, kind, att, x, left ? y : 68 - y, 1, direct);
    for (const p of S.P) { p.x = p.tx; p.y = p.ty; p.vx = p.vy = 0; p.down = 0; p.hurt = 0; }
    S.restart!.ready = S.tick + 8;
    const taker = S.P[S.restart!.taker]!; let said = '', hit = false, gone = 0;
    for (let j = 0; j < 160 && !said; j++) {
      const waiting = !!S.restart; stepShown(S); film(S);
      const ev = S.events.splice(0); S.thoughts.length = 0; all.push(...ev);
      if (waiting && !S.restart && kind === 'freeKick' && S.ball.kind === 'shot') { hit = true; const a = men[taker.idx]!; addReps(a.reps, one(['longShots', 'technique'], !!S.shotFrom?.on)); }
      if (S.restart && !waiting || ev.some((e) => e.kind === 'goal' || e.kind === 'ownGoal')) {
        const g = ev.find((e) => e.kind === 'goal'), name = g && S.P.find((p) => p.id === g.id)?.name;
        said = name ? (name === taker.name ? `${name} scores` : `${name} scores from ${taker.name}'s ball`) : ev.some((e) => e.kind === 'miss') ? (hit ? `${taker.name} misses` : 'Off target') : 'Out of play';
      } else if (ev.some((e) => e.kind === 'save' || e.kind === 'claim')) said = 'The keeper has it';
      gone = !S.restart && S.ball.own >= 0 && S.P[S.ball.own]!.side !== att ? gone + 1 : 0;
      if (!said && !S.restart && (gone > 4 || (S.ball.own < 0 && S.ball.x < 70 && S.ball.lastSide !== att))) said = 'Defended';
    }
    film(S, said || 'Played short');
  }
  return makeReport(S, all, [], null).lines;
}

const scores = (men: Pal[]): Array<[number, number]> => men.map((a) => [a.n, a.ok]);
const quiet: Film = () => undefined;
/** Hold one drill. Nothing is changed in the men handed over: what they learned comes back. */
export function hold(t: Turn, film: Film = quiet): Held {
  const men: Pal[] = t.men.map((q) => ({ q, hab: [...q.habits], bonds: { ...q.bonds }, reps: {}, n: 0, ok: 0, spent: 0 }));
  if (t.work === 'game' || t.work === 'small' || t.work === 'setPiece') {
    const got = t.work === 'game' ? game(men, 11, makeTactic('4-4-2').slots, t.times, t.seed, film) : t.work === 'setPiece' ? setPieces(men, t.times, t.seed, film) : onPitch(SMALL.w, SMALL.h, SMALL.goal, () => game(men, SMALL.side, SMALL_SLOTS, t.times, t.seed, film));
    const lines = new Map(got.map((l) => [l.id, l]));
    for (const a of men) { const l = lines.get(a.q.id)!; a.hab = l.hab; a.bonds = l.bonds; addReps(a.reps, repsOf(l)); a.n = l.st.passes; a.ok = l.st.passesOk; a.spent = 1 - l.energy; if (t.work !== 'setPiece') { a.where = { pos: l.pos, mins: l.mins }; a.play = [l.mins, l.st.goals, l.st.shots, l.st.passes, l.st.passesOk, l.st.tacklesOk, l.st.takeOnsOk].map(Math.round); } }
  } else if (t.work === 'race') race(men, t.times, t.seed, film);
  else if (t.work === 'run') longRun(men, t.times, t.seed, film);
  else if (t.work === 'gym' || t.work === 'jump' || t.work === 'throw') onTheBar(t.work, men, t.times, t.seed);
  else for (let n = 0; n < t.times; n++) {
    const S = empty();
    S.rng = makeRng(`${t.seed}k${n}`);
    film(S, GO[t.work](S, men[0]!, men[1]!, makeRng(`${t.seed}s${n}`), film, n), scores(men));
    for (const a of men) a.spent += 1 - (S.P.find((p) => p.id === a.q.id)?.energy ?? 1);
  }
  return { club: t.club, work: t.work, ...(t.day === undefined ? {} : { day: t.day }), lessons: men.map((a, at) => ({ a, at })).filter(({ a }) => !a.q.id.startsWith(STAND_IN)).map(({ a, at }) => ({
    id: a.q.id, at, ...(a.marks ? { marks: a.marks } : {}), ...(a.where ? { where: a.where } : {}), ...(a.play ? { play: a.play } : {}), reps: a.reps, n: a.n, ok: a.ok, spent: Math.round(a.spent * 1e5) / 1e5, hab: a.hab.map((h, i) => Math.round((h - a.q.habits[i]!) * 1e4) / 1e4),
    bonds: Object.fromEntries(Object.entries(a.bonds).filter(([id, b]) => !id.startsWith(STAND_IN) && b - (a.q.bonds[id] ?? 0.2) > 0.0005).map(([id, b]) => [id, Math.round(1e4 * (b - (a.q.bonds[id] ?? 0.2))) / 1e4])),
  })) };
}
/** A lad from the youth side, to make up the numbers. */
export const STAND_IN = 'lad-';
export const lad = (i: number, pos: Pos): Squaddie => ({ ...plain(`${STAND_IN}${i}`, pos), name: 'Youth player', num: 60 + i, habits: HABITS.map(() => 0) });
