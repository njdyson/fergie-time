/**
 * Drills: one man, one job, over and over, on an otherwise empty pitch, struck and
 * moved and saved by the real engine. Shared by anyone who needs to judge or
 * coach a man, so nothing here knows about scouts, coaches or the save.
 *
 * Everybody given the same `seed` faces the same attempts, which is what makes
 * two men comparable after a hundred goes instead of a thousand. The man starts
 * each attempt fresh and with a level head, and nothing he picks up is kept.
 *
 * To add a drill, give it a name in `DRILLS`.
 */
import { newBall } from '../engine/ball.ts';
import { strikePass, strikeShot } from '../engine/kick.ts';
import { toPlayer } from '../engine/manager.ts';
import { createMatch, step } from '../engine/match.ts';
import { move, refreshLegs } from '../engine/move.ts';
import { makeTactic } from '../engine/roles.ts';
import { makeRng, rand, type Rng } from '../engine/rng.ts';
import { HABITS, type MatchState, type Mind, type MP, type Pos, type Skills, type Squaddie } from '../engine/types.ts';
import { MIND_KEYS, SKILL_KEYS } from './player.ts';

export type DrillKind = 'shoot' | 'save' | 'cross' | 'pass' | 'beat' | 'tackle' | 'sprint' | 'repeat';
export interface DrillAsk {
  kind: DrillKind; man: Squaddie; times: number;
  /** skip this many attempts first, to carry on from an earlier go */
  from?: number;
  /** who he is up against, where the drill has someone; an ordinary player if left out */
  foe?: Squaddie;
  /** a different set of attempts. Leave it out and everyone faces the usual set. */
  seed?: string;
  /**
   * In `beat` and `tackle` men choose for themselves, and a bold winger who runs
   * at everyone comes out behind a careful one who is worse at it. So both are
   * given ordinary minds and no habits, to show ability alone. Set this to let
   * them play as themselves.
   */
  asThemselves?: boolean;
}
export interface Try {
  /** did it come off? Null when there was nothing to judge, such as a shot that missed the goal in a keeper's drill. */
  ok: boolean | null;
  /** how well it was done, 0 to 1, whatever luck made of it. What it measures is beside each drill. */
  quality: number;
}
interface Drill {
  /** where he stands in the two teams, and who else is on the pitch */
  at: number; foeAt?: number; foePos?: Pos;
  go: (S: MatchState, man: MP, foe: MP | undefined, r: Rng) => Try;
}

export const plain = (id: string, pos: Pos): Squaddie => ({
  id, name: id, num: 1, pos: [pos], skills: Object.fromEntries(SKILL_KEYS.map((k) => [k, 0.6])) as unknown as Skills, mind: Object.fromEntries(MIND_KEYS.map((k) => [k, 0.5])) as unknown as Mind,
  habits: HABITS.map(() => 0), foot: 1, weakFoot: 0.5, height: pos === 'GK' ? 1.9 : 1.82, energy: 1, morale: 0, bonds: {},
});
let ground: MatchState | null = null;
/** Two ordinary teams, all of them told to wait at the side. */
export function empty(): MatchState {
  if (!ground) {
    const t = makeTactic('4-4-2'), side = (id: string) => ({ id, name: id, tactic: t, xi: t.slots.map((s, i) => plain(`${id}${i}`, s.pos)), bench: [], autoManage: false, managerBoldness: 0.5 });
    ground = createMatch({ seed: 'drill', home: side('a'), away: side('b'), referee: { name: '', strict: 0.5, cards: 0.5, generous: 0.5 }, crowd: 0 });
  }
  const S = structuredClone(ground);
  S.dir = [1, -1]; S.phase = 'play'; S.restart = null; S.poss = 0; S.tick = 100; S.clock = 60; S.events = []; S.ball = newBall();
  for (const p of S.P) p.off = true;
  return S;
}
export const put = (p: MP, x: number, y: number): void => { p.x = p.tx = x; p.y = p.ty = y; p.vx = p.vy = 0; };
/** He has it at his feet, and has had for a couple of seconds: a ball struck the moment it arrives goes anywhere. */
export const give = (S: MatchState, p: MP): void => { const b = S.ball; b.own = b.last = p.idx; b.lastSide = p.side; b.x = p.x; b.y = p.y; p.gotAt = S.tick - 20; };
const clamp1 = (x: number): number => Math.max(0, Math.min(1, x));

/** One on one with a keeper, 7 to 17 metres out. */
function shot(S: MatchState, s: MP, k: MP, r: Rng, saver: boolean): Try {
  put(s, 88 + 10 * rand(r), 24 + 20 * rand(r)); give(S, s);
  // three metres out, about where a keeper waits
  put(k, 102, 34 + (s.y - 34) * 0.12);
  s.face = Math.atan2(34 - s.y, 105 - s.x);
  strikeShot(S, s, false, false);
  const on = !!S.shotFrom?.on && S.ball.sp >= 0, sp = S.ball.sp;
  for (let j = 0; j < 40 && S.phase === 'play'; j++) {
    step(S);
    for (const e of S.events) {
      if (e.kind === 'goal') return saver ? { ok: false, quality: on ? sp : 0 } : { ok: true, quality: on ? 1 - sp : 1 };
      if (e.kind === 'save') return saver ? { ok: true, quality: sp } : { ok: false, quality: on ? 1 - sp : 0 };
    }
    S.events = [];
  }
  return { ok: saver ? null : false, quality: 0 };
}
/**
 * A winger runs at a full back, 73 metres up the pitch. Is he still on the ball
 * and clear of him fourteen metres further on, inside nine seconds? Only getting
 * alongside is too easy: nearly everybody does it, so it tells men apart badly.
 */
function duel(S: MatchState, w: MP, d: MP): boolean {
  w.face = 0; d.face = Math.PI; give(S, w); w.think = S.tick + 1; d.think = S.tick;
  const away = (): boolean => w.x > d.x + 1.5 && w.x >= 87;
  for (let j = 0; j < 90 && S.phase === 'play' && S.ball.own < 11 && !away(); j++) step(S);
  return S.ball.own === w.idx && w.x > d.x && w.x >= 87;
}
const line = (w: MP, d: MP, r: Rng): void => { const y = 14 + 40 * rand(r); put(w, 66, y); put(d, 73, y + 2 * (rand(r) - 0.5)); };

export const DRILLS: Record<Exclude<DrillKind, 'sprint' | 'repeat'>, Drill> = {
  /** quality: the chance a shot struck like that beats this keeper. The foe is the keeper. */
  shoot: { at: 9, foeAt: 11, foePos: 'GK', go: (S, man, foe, r) => shot(S, man, foe!, r, false) },
  /** quality: the chance he keeps that shot out. The foe is the striker. */
  save: { at: 11, foeAt: 9, foePos: 'ST', go: (S, man, foe, r) => shot(S, foe!, man, r, true) },
  /** From wide, to the far side of the penalty spot. Quality: 1 on the spot, 0 ten metres away. */
  cross: { at: 9, go: (S, man, _, r) => {
    const x = 96, y = 34;
    put(man, 90 + 10 * rand(r), rand(r) < 0.5 ? 6 : 62); give(S, man); man.face = Math.atan2(y - man.y, x - man.x);
    strikePass(S, man, 'cross', x, y, -1, true, 0.5, false);
    let near = 99;
    for (let j = 0; j < S.path.n; j++) if (S.path.z[j]! < 2.6) near = Math.min(near, Math.hypot(S.path.x[j]! - x, S.path.y[j]! - y));
    return { ok: near < 2, quality: clamp1(1 - near / 10) };
  } },
  /** Along the ground, 12 to 30 metres, any direction he is half facing. Came off if within 1.5 metres of line; quality: 1 dead straight, 0 at 20 degrees off. */
  pass: { at: 6, go: (S, man, _, r) => {
    const d = 12 + 18 * rand(r), a = (rand(r) - 0.5) * 2.4;
    put(man, 45, 34); give(S, man); man.face = 0;
    strikePass(S, man, 'short', 45 + d * Math.cos(a), 34 + d * Math.sin(a), -1, false, 0.5, false);
    const off = Math.abs(Math.atan2(Math.sin(Math.atan2(S.ball.vy, S.ball.vx) - a), Math.cos(Math.atan2(S.ball.vy, S.ball.vx) - a)));
    return { ok: d * Math.sin(Math.min(off, 1.5)) < 1.5, quality: clamp1(1 - off / 0.35) };
  } },
  /** Past a defender with the ball. The foe is the defender. Quality is only whether it came off. */
  beat: { at: 9, foeAt: 13, foePos: 'CB', go: (S, man, foe, r) => { line(man, foe!, r); const v = duel(S, man, foe!); return { ok: v, quality: v ? 1 : 0 }; } },
  /** Stopping a dribbler. The foe is the dribbler. Quality is only whether it came off. */
  tackle: { at: 13, foeAt: 9, foePos: 'LW', go: (S, man, foe, r) => { line(foe!, man, r); const v = !duel(S, foe!, man); return { ok: v, quality: v ? 1 : 0 }; } },
};

/** Thirty metres flat out, a rest, and again. `sprint` gives him fifteen seconds to recover, `repeat` only four, which shows who tires. Quality: his average speed, as a share of ten metres a second. These follow on from each other, so a tiring man fades. */
function sprints(man: Squaddie, times: number, from: number, rest: number): Try[] {
  const m = toPlayer({ ...man, energy: 1, morale: 0 }, 0, 0, 0, man.pos[0]!), out: Try[] = [];
  for (let k = 0; k < from + times; k++) {
    put(m, 5, 34); m.tx = 60; m.urg = 1; refreshLegs(m);
    let t = 0;
    while (m.x < 35 && t < 200) { move(m, false); refreshLegs(m); t++; }
    out.push({ ok: null, quality: clamp1(30 / (t / 10 - (m.x - 35) / Math.max(1, m.vx)) / 10) });
    for (let q = 0; q < rest; q++) { m.tx = m.x; m.ty = m.y; m.urg = 0; move(m, false); }
  }
  return out.slice(from);
}

/** Run a drill. The same ask always gives the same answer. */
export function runDrill({ kind, man, times, from = 0, foe, seed = '', asThemselves = false }: DrillAsk): Try[] {
  if (kind === 'sprint' || kind === 'repeat') return sprints(man, times, from, kind === 'sprint' ? 150 : 40);
  const D = DRILLS[kind], out: Try[] = [], fight = kind === 'beat' || kind === 'tackle', level = fight && !asThemselves ? { mind: plain('', 'CM').mind, habits: HABITS.map(() => 0) } : {};
  const stand = (S: MatchState, q: Squaddie, i: number): MP => { const p = toPlayer({ ...q, ...level, energy: 1, morale: 0, bonds: {}, foes: {} }, i, i < 11 ? 0 : 1, i % 11, q.pos[0]!); return (S.P[i] = p); };
  for (let n = from; n < from + times; n++) {
    const S = empty();
    S.rng = makeRng(`strike${seed}${n}`);
    const m = stand(S, man, D.at), f = D.foeAt === undefined ? undefined : stand(S, foe ?? plain('foe', D.foePos!), D.foeAt);
    // someone has to be in goal for the engine to know where it is
    if (fight) { const k = S.P[11]!; k.off = false; put(k, 103, 34); }
    out.push(D.go(S, m, f, makeRng(`spot${seed}${n}`)));
  }
  return out;
}
const round = (x: number): number => Math.round(x * 1000) / 1000;
/** The share that came off, of those there was something to judge. */
export const cameOff = (t: Try[]): number => { const j = t.filter((x) => x.ok !== null); return j.length ? round(j.filter((x) => x.ok).length / j.length) : 0; };
/** The average quality, of the same ones; of all of them in a drill nobody can fail. It settles sooner than what came off, because the luck of each attempt is left out. */
export const howWell = (t: Try[]): number => { const j = t.some((x) => x.ok !== null) ? t.filter((x) => x.ok !== null) : t; return j.length ? round(j.reduce((s, x) => s + x.quality, 0) / j.length) : 0; };
