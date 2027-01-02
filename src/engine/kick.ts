/** Striking the ball. Intention goes in, reality comes out. */
import { BODY } from './body.ts';
import { chance, gauss, rand } from './rng.ts';
import { Act, type Habit, type KickKind, type MatchState, type MP, type Side } from './types.ts';
import {
  CY, DT, GOAL_HALF, W, c01, clamp, from, fx, fy, hyp, offsideLine, pressureOn, reachTime, rollLaunch, sig, threat, xgFrom, hang, clearing,
} from './pitch.ts';
import { ef, steadiness, behindHim, unset } from './mind.ts';
import { loft, predict } from './ball.ts';
import { keeperOf, keeperOut, onTo, shotBlockers } from './onball.ts';
import { emit } from './log.ts';

export const HABIT_OF: Partial<Record<KickKind, Habit>> = {
  short: 'short', throw: 'short', long: 'long', through: 'through', switch: 'switch', cross: 'cross',
};
export const isPass = (k: KickKind | ''): boolean => k === 'short' || k === 'long' || k === 'through' || k === 'switch' || k === 'cross' || k === 'throw' || k === 'headerPass';

function release(S: MatchState, p: MP, kind: KickKind, target: number, believed: number): void {
  const b = S.ball;
  b.own = -1; b.hands = 0; b.last = p.idx; b.lastSide = p.side; b.kicker = p.idx; b.kickedAt = S.tick;
  b.kind = kind; b.target = target; b.fromX = b.x; b.fromY = b.y; b.p = believed; b.xg = 0; b.sp = -1;
  p.busy = Math.max(p.busy, S.tick + 2);
  p.kick = null;
}

function flagOffside(S: MatchState, p: MP): void {
  const b = S.ball;
  b.offs = 0;
  const line = offsideLine(S, p.side);
  const s = from(p.side);
  for (let i = s; i < s + 11; i++) {
    const q = S.P[i]!;
    if (q === p || q.off) continue;
    if (fx(S, p.side, q.x) > line + 0.25) b.offs |= 1 << (i - s);
  }
}

/** Which foot, and is it the good one. */
export function footCost(p: MP, ang: number): number {
  const rel = Math.sin(ang - p.face);
  // rel > 0 means the ball is going to his right in screen terms.
  const wrong = rel * p.foot < -0.25;
  return wrong ? 1 + (1 - p.weak) * 0.55 : 1;
}

export function strikePass(S: MatchState, p: MP, kind: KickKind, tx: number, ty: number, who: number, air: boolean, believed: number, first: boolean, deadBall = false): void {
  const b = S.ball, R = S.rng;
  const press = deadBall ? 0 : Math.min(1.4, pressureOn(S, p));
  const dx = tx - b.x, dy = ty - b.y;
  const d = Math.max(1, hyp(dx, dy));
  let ang = Math.atan2(dy, dx);
  const skill = kind === 'cross' ? ef(p, 'crossing')
    : p.pos === 'GK' && d > 25 ? ef(p, 'kicking')
      : kind === 'throw' ? 0.75
        : air ? 0.55 * ef(p, 'passing') + 0.45 * ef(p, 'technique') : ef(p, 'passing');
  let s = (air ? 0.017 + 0.1 * Math.pow(1 - skill, 1.4) : 0.02 + 0.098 * Math.pow(1 - skill, 1.4)) * steadiness(S, p, press * BODY.pressPass);
  if (kind === 'cross') s *= BODY.cross;
  // played in front of a running man it has to be weighted as well as aimed
  else if (kind === 'through') s *= BODY.thread;
  // the further it has to go, the more of himself he has to put into it
  if (kind !== 'cross' && !deadBall) s *= 1 + BODY.farPass * Math.max(0, d - 18);
  if (first) s *= 1.45 - 0.35 * ef(p, 'technique'); else if (!deadBall && !S.ball.hands) s *= unset(S, p);
  if (!deadBall) s *= footCost(p, ang) * behindHim(p, ang);
  if (deadBall) s *= 0.8;
  const mate = who >= 0 ? S.P[who]! : null;
  if (mate) s *= 1.06 - 0.16 * (p.bonds[mate.id] ?? 0.2);
  ang += gauss(R) * s;
  const pace = 1 + gauss(R) * s * 1.7;

  flagOffside(S, p);
  if (kind === 'throw' || (deadBall && S.restart && (S.restart.kind === 'corner' || S.restart.kind === 'goalKick'))) b.offs = 0;
  const fromThreat = threat(S, p.side, b.x, b.y);
  if (air) {
    const cross = kind === 'cross';
    const T = kind === 'throw' ? 0.35 + 0.045 * d : cross ? hang(d) : kind === 'through' ? Math.max(0.85 + 0.034 * d, mate ? Math.min(2.8, reachTime(mate, tx, ty) - 0.3) : 0) : 0.8 + 0.035 * d;
    const z1 = cross ? 1.75 : kind === 'throw' ? 0.6 : 0.25;
    const z0 = kind === 'throw' ? 1.9 : b.z;
    // over the top it has to come down short of him and run on
    const short = kind === 'through' ? BODY.dropShort / Math.max(d, 12) : 0;
    const l = loft(dx * (1 - short), dy * (1 - short), kind === 'through' ? Math.max(0.9, T - 0.06 * BODY.dropShort) : T, z0, z1);
    b.z = Math.max(b.z, z0 * 0.99);
    b.vx = Math.cos(ang) * l.vh * pace; b.vy = Math.sin(ang) * l.vh * pace;
    b.vz = l.vz * (1 + gauss(R) * s * 1.2);
    b.curl = cross ? (rand(R) - 0.5) * 0.06 : 0;
  } else {
    const va = kind === 'through' ? (mate ? onTo(mate) : 3.6) : 8 + 0.11 * d + 2.6 * (S.teams[p.side].tactic.tempo - 0.5);
    const v = Math.min(29, rollLaunch(d, va)) * pace;
    b.vx = Math.cos(ang) * v; b.vy = Math.sin(ang) * v; b.vz = 0; b.z = 0; b.curl = 0;
  }
  release(S, p, kind, who, believed);
  p.act = Act.KICK;
  p.st.passes++;
  if (first) p.st.firstTime++;
  if (kind === 'cross') p.st.crosses++;
  else if (kind === 'through') p.st.through++;
  else if (kind === 'long') p.st.longBalls++;
  else if (kind === 'switch') p.st.switches++;
  b.touched = fromThreat;
  predict(S);
  emit(S, kind === 'clear' ? 'clear' : 'pass', p, mate, believed, kind, tx, ty);
}

export function strikeClear(S: MatchState, p: MP, tx: number, ty: number, header: boolean): void {
  const b = S.ball, R = S.rng;
  const d = hyp(tx - b.x, ty - b.y);
  const reach = header ? 13 + 13 * ef(p, 'heading') : Math.min(d, 34 + 24 * ef(p, p.pos === 'GK' ? 'kicking' : 'strength'));
  const ang = clearing(S, p, Math.atan2(ty - b.y, tx - b.x)) + gauss(R) * (header ? 0.42 : 0.2);
  const T = header ? 0.9 + rand(R) * 0.4 : 1.1 + 0.03 * reach;
  const l = loft(reach, 0, T, b.z, 0);
  flagOffside(S, p);
  b.vx = Math.cos(ang) * l.vh; b.vy = Math.sin(ang) * l.vh; b.vz = l.vz; b.curl = 0;
  release(S, p, 'clear', -1, 0.3);
  p.act = Act.KICK;
  p.st.clearances++;
  predict(S);
  emit(S, 'clear', p, null, 0, header ? 'header' : '', tx, ty);
}

/** How much wilder a shot is from a man facing the other way. */
const TURNED = 1.5;
export function strikeShot(S: MatchState, p: MP, header: boolean, first: boolean, mode: '' | 'free' | 'pen' = ''): void {
  const b = S.ball, R = S.rng, side = p.side;
  const gx = S.dir[side] > 0 ? W : 0;
  const ax = fx(S, side, b.x), ay = fy(S, side, b.y);
  const press = mode ? 0 : Math.min(1.2, pressureOn(S, p));
  const d = hyp(gx - b.x, CY - b.y);
  const blk = mode === 'pen' ? 0 : mode === 'free' ? 1.1 : shotBlockers(S, side, b.x, b.y);
  const out = keeperOut(S, side, b.x, b.y);
  const xg = mode === 'pen' ? 0.77 : xgFrom(ax, ay, blk, press, header, out);
  const boxy = ax > W - 17;
  const skill = header ? 0.65 * ef(p, 'heading') + 0.35 * ef(p, 'finishing')
    : mode === 'free' ? 0.5 * ef(p, 'longShots') + 0.5 * ef(p, 'technique')
      : boxy ? ef(p, 'finishing') : 0.75 * ef(p, 'longShots') + 0.25 * ef(p, 'technique');
  const st = steadiness(S, p, press * BODY.pressShot, Math.min(0.9, 1.3 * xg));
  let s = (0.02 + 0.132 * Math.pow(1 - skill, 1.35)) * st;
  if (header) s *= 2.6;
  else if (first && b.z > 0.35) s *= 1.45 - 0.3 * ef(p, 'technique');
  else if (first) s *= 1.2 - 0.15 * ef(p, 'technique');
  if (mode === 'pen') s *= 0.62;
  if (mode === 'free') s *= 1.1;

  // Where he aims: away from the keeper if he has the head for it.
  const k = keeperOf(S, (1 - side) as Side);
  let sideY = rand(R) < 0.5 ? -1 : 1;
  if (k && mode !== 'pen') {
    const gap = k.y - (CY + (b.y - CY) * 0.12);
    if (Math.abs(gap) > 0.25 && chance(R, 0.3 + 0.25 * p.md.composure + 0.5 * skill)) sideY = gap > 0 ? -1 : 1;
  }
  const brave = 0.45 + 0.4 * skill;
  const ty = CY + sideY * (GOAL_HALF - 0.45) * (brave + (1 - brave) * rand(R));
  const tz = rand(R) < 0.62 ? 0.15 + rand(R) * 0.5 : 0.7 + rand(R) * 1.3;
  let ang = Math.atan2(ty - b.y, gx - b.x);
  if (!mode && !header) s *= 0.5 + 0.5 * footCost(p, ang);
  // and so does a man with his back to it: he has to hook it round
  const away = mode || header ? 0 : 0.5 - 0.5 * Math.cos(ang - p.face);
  s *= 1 + TURNED * away;
  // from a long way out he has to go through it with everything
  if (!mode) s *= 1 + BODY.farShot * Math.max(0, d - 20);
  ang += gauss(R) * s;
  // a man who does not catch it clean loses pace as well as direction
  const clean = 1 - Math.min(0.5, Math.abs(gauss(R)) * s * (header ? 0.4 : 1.6));
  const v = clean * (1 - 0.3 * away) * (header ? 10.5 + 6 * ef(p, 'heading') : (mode === 'free' ? 23 : 21) + 9 * (0.5 * ef(p, 'strength') + 0.5 * ef(p, 'longShots')) - (boxy && !mode ? 3 * p.md.composure : 0) + gauss(R) * 1.2);
  let T = Math.max(0.12, d / (v * 0.93));
  // over the wall and down again: as hard as he can and still clear their heads
  if (mode === 'free' && d > 15 && d < 31 && chance(R, 0.9)) { const f = 9.15 / d; T = Math.max(T, Math.sqrt(Math.max(0, 2.3 - tz * f) / (4.9 * f * (1 - f)))); }
  const l = loft(d, 0, T, Math.max(b.z, 0.05), tz);
  flagOffside(S, p);
  if (mode) b.offs = 0;
  b.z = Math.max(b.z, 0.05);
  b.vx = Math.cos(ang) * l.vh; b.vy = Math.sin(ang) * l.vh;
  b.vz = l.vz + gauss(R) * s * v * 0.62 + (header ? 0 : 0.35 * s * v);
  b.curl = header || mode === 'pen' ? 0 : gauss(R) * 0.035;
  const passer = b.kicker >= 0 && S.P[b.kicker]!.side === side && b.kicker !== p.idx ? b.kicker : p.ax >= 0 && S.tick < p.ay ? p.ax : -1;
  release(S, p, header ? 'header' : 'shot', -1, xg);
  b.xg = xg;
  p.act = Act.KICK;
  p.st.shots++; p.st.xg += xg; const how = header ? 'head' : boxy && mode !== 'free' ? 'close' : 'range';
  if (how === 'head') p.st.headed++; else if (how === 'range') p.st.ranged++;
  S.shotFrom = { shooter: p.idx, id: p.id, passer, xg, header, on: false, hot: 0 };
  if (passer >= 0) {
    const q = S.P[passer]!;
    q.st.keyPasses++; q.st.xa += xg;
    emit(S, 'keyPass', q, p, xg);
  }
  predict(S);
  armKeeper(S, mode);
  p.st[how] += S.shotFrom.hot - par(how, mode, xg);
  emit(S, 'shot', p, passer >= 0 ? S.P[passer]! : null, xg, `${header ? 'header' : mode || (boxy ? 'box' : 'far')}`, gx, ty);
}

/** The keeper reads the flight and we work out whether a hand can get there. */
/** What most men make of a chance like this, if nobody gets in the way: fitted to 12,000 shots by league sides. */
function par(how: 'head' | 'close' | 'range', mode: '' | 'free' | 'pen', xg: number): number {
  if (mode) return mode === 'pen' ? 0.82 : 0.11;
  const l = Math.log(xg / (1 - xg));
  return sig(how === 'head' ? 0.425 + 1.173 * l : how === 'close' ? 0.17 + 1.044 * l : 1.69 + 1.478 * l);
}

export function armKeeper(S: MatchState, mode: '' | 'free' | 'pen' = ''): void {
  const pen = mode === 'pen';
  const b = S.ball, P = S.path;
  const def = (1 - b.lastSide) as Side;
  const k = keeperOf(S, def);
  b.sp = -1;
  if (!k) return;
  const gx = S.dir[b.lastSide] > 0 ? W : 0;
  // where it would cross the line
  let cy = NaN, cz = 0;
  for (let i = 1; i < P.n; i++) {
    if ((P.x[i]! - gx) * (P.x[i - 1]! - gx) <= 0) {
      const f = Math.abs(P.x[i - 1]! - gx) / Math.max(1e-6, Math.abs(P.x[i]! - P.x[i - 1]!));
      cy = P.y[i - 1]! + (P.y[i]! - P.y[i - 1]!) * f;
      cz = P.z[i - 1]! + (P.z[i]! - P.z[i - 1]!) * f;
      break;
    }
  }
  if (Number.isNaN(cy)) return;
  k.act = Act.DIVE;
  const onFrame = Math.abs(cy - CY) < GOAL_HALF + 0.35 && cz < 2.75;
  // nearest approach to the keeper
  let bd = 1e9, bt = 0, bz = 0, bxx = k.x, byy = k.y;
  for (let i = 0; i < P.n - 1; i++) {
    const x0 = P.x[i]!, y0 = P.y[i]!, ddx = P.x[i + 1]! - x0, ddy = P.y[i + 1]! - y0;
    const l2 = ddx * ddx + ddy * ddy || 1e-6;
    const f = clamp(((k.x - x0) * ddx + (k.y - y0) * ddy) / l2, 0, 1);
    const xx = x0 + ddx * f, yy = y0 + ddy * f;
    if ((xx - gx) * (x0 - gx) < 0) break;
    const dd = hyp(xx - k.x, yy - k.y);
    if (dd < bd) { bd = dd; bt = (i + f) * DT; bz = P.z[i]! + (P.z[i + 1]! - P.z[i]!) * f; bxx = xx; byy = yy; }
  }
  k.tx = bxx; k.ty = byy; k.urg = 1; k.think = S.tick + 12;
  if (!onFrame) return;
  if (S.shotFrom) S.shotFrom.on = Math.abs(cy - CY) < GOAL_HALF && cz < 2.44;
  const speed = hyp(b.vx, b.vy), high = Math.max(0, bz - 1.75) * 0.55, close = bt * speed < 11 && !pen, seen = c01(bt * speed / 20);
  const stops = (g: Hands, guess: number): number => {
    // he sees a free kick late, round the edge of his own wall
    const avail = Math.max(0, bt - (mode === 'free' ? 0.4 : 0) - (0.32 - 0.13 * g.reflexes + 0.05 * (1 - seen) * (1 - g.reads)));
    let reach = 1.61 - 0.6 * c01(1 - bt / 0.35) + 0.18 * (g.height - 1.8) * 5 + avail * (3.4 + 1.3 * g.agility + 1.1 * g.reflexes);
    // a dive goes only so far, but with time to spare he moves his feet first
    reach = Math.min(reach, 2.62 + 0.8 * g.jumping + Math.max(0, avail - 0.5) * 2.5 * (0.5 + g.agility));
    reach += 0.85 * (0.5 * g.reflexes + 0.3 * g.agility + 0.2 * g.anticipation - 0.87) - (pen ? 0.12 : 0);
    const need = (bd + high) * (close ? 1.12 - 0.34 * g.oneOnOne : 1) + guess;
    // getting there is not holding it, but the longer he has watched it the surer his hands
    const spill = 1 - (0.9 + 0.1 * g.handling) * (1 - 0.1 * g.frus) * clamp(1.12 - speed * 0.0055, 0.85, 1);
    return sig((reach - need) / 0.24) * (1 - spill * Math.exp(-0.8 * Math.max(0, avail - 0.5)));
  };
  const him: Hands = { reflexes: ef(k, 'reflexes'), agility: ef(k, 'agility'), jumping: ef(k, 'jumping'), anticipation: ef(k, 'anticipation'), reads: k.sk.anticipation, oneOnOne: ef(k, 'oneOnOne'), handling: ef(k, 'handling'), height: k.height, frus: k.frus };
  b.sp = stops(him, pen ? (rand(S.rng) < 0.52 ? WRONG : RIGHT) : 0);
  // the same shot at an ordinary keeper stood where he is: what it was worth, whoever is in goal
  if (S.shotFrom?.on) S.shotFrom.hot = 1 - (pen ? 0.52 * stops(ORDINARY, WRONG) + 0.48 * stops(ORDINARY, RIGHT) : stops(ORDINARY, 0));
}
interface Hands { reflexes: number; agility: number; jumping: number; anticipation: number; reads: number; oneOnOne: number; handling: number; height: number; frus: number }
/** The man every shot is measured against. */
const ORDINARY: Hands = { reflexes: 0.65, agility: 0.6, jumping: 0.6, anticipation: 0.62, reads: 0.62, oneOnOne: 0.63, handling: 0.63, height: 1.9, frus: 0 };
/** Metres further to go for a penalty when he has gone the wrong way, and the right one. */
const WRONG = 2.2, RIGHT = -0.15;

