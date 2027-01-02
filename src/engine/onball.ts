/**
 * What the man on the ball sees, fancies and tries.
 *
 * Every option is priced in one currency: how much it changes the chance of a
 * goal, given how likely he thinks it is to come off. Skill decides what he
 * notices and how well he strikes it. Character bends what he fancies.
 */
import { BODY } from './body.ts';
import { type Ways, ways } from './ways.ts';
import { chance, gauss, rand } from './rng.ts';
import {
  Act, type Focus, HABIT_INDEX, type Habit, type KickKind, type MatchState, type MP, type Side, type Thought,
} from './types.ts';
import {
  CY, H, LX, TPS, W, c01, clamp, from, fx, fy, hyp, lossAt, nearestOpp, offsideLine, pressureOn, reachTime,
  rollLaunch, rollSpeedAt, sig, worthOf, xgFrom, hang,
} from './pitch.ts';
import { COST, ODDS, TRUST, type Sort } from './worth.data.ts';
import { ef, occasion, steadiness, wrongWay, behindHim, unset } from './mind.ts';
import { ROLES, flankOf } from './roles.ts';
import { footCost } from './kick.ts';
import { roomAt, withBall } from './move.ts';

export interface Option {
  kind: KickKind | 'carry' | 'takeOn' | 'hold';
  who: number;
  x: number; y: number;
  air: boolean;
  /** believed chance of success */
  p: number;
  u: number;
  /** what was weighed, before taste and experience came into it: which sort of idea, how likely it looked, what it stood to gain and to lose */
  sort: Sort; look: number; gain: number; risk: number;
}

const pool: Option[] = [];
let n = 0;
export const comesOff = (sort: Sort, p: number): number => { const [a, b] = ODDS[sort], q = clamp(p, 0.01, 0.99); return sig(a + b * Math.log(q / (1 - q))); };
/** And what such a promise has usually been worth. */
export const brings = (sort: Sort, promise: number): number => Math.min(0.9, Math.exp(TRUST[sort][0] + TRUST[sort][1] * Math.log(Math.max(1e-5, promise)) + TRUST[sort][2] * stand + lean[`like_${sort}`] - (sort === 'carry' || sort === 'hold' ? lean.release * (close - 0.8) + lean.linger * Math.max(0, held - 2.5) * (0.35 + close) : 0) + lean.bold * (Math.log(Math.max(1e-5, promise)) + 4.5) + lean.settle * (stand + 4.5)));
/** What the ball is worth where he has it now, as a log: a promise made in front of goal is a better one. */
let stand = 0;
/** The leanings his side plays by. */
let lean: Ways = ways[0];
/** How long he has had it, in seconds. */
let held = 0;
/** How close they are to him. */
let close = 0;
/** How much he minds losing it, while he is making up his mind. */
let fear = 1;
/**
 * Every idea is priced the same way: the chance it works x what that is worth x what ideas of this sort have proved to be
 * worth for every goal they promised x how much he likes them, less the chance it fails x what that costs x how much he minds.
 */
function add(sort: Sort, kind: Option['kind'], who: number, x: number, y: number, air: boolean, p: number, worth: number, like: number, cost: number, wait = 0): void {
  let o = pool[n];
  if (!o) { o = { kind, who, x, y, air, p, u: 0, sort, look: 0, gain: 0, risk: 0 }; pool[n] = o; }
  // he knows from experience how his first impression usually turns out
  const odds = comesOff(sort, p);
  o.kind = kind; o.who = who; o.x = x; o.y = y; o.air = air; o.p = odds; o.sort = sort; o.look = p; o.gain = worth; o.risk = cost;
  o.u = brings(sort, odds * worth) * like - (1 - odds) * cost * COST[sort] * fear - wait;
  n++;
}

/** What it is worth to have the ball at a spot: threat, room, and who is left to beat. */
export function spotValue(S: MatchState, side: Side, x: number, y: number, skip = -1, flight = 0): number {
  sense(S, side, x, y, skip, flight);
  return worthOf(fx(S, side, x), fy(S, side, y), feel.open, feel.clear);
}

/** What decides it, besides the spot: how much room there is, and how clear the way to goal. */
export const feel = { open: 0, clear: 0 };
export function sense(S: MatchState, side: Side, x: number, y: number, skip = -1, flight = 0): void {
  const ax = fx(S, side, x), ay = fy(S, side, y);
  const flip = S.dir[side] < 0;
  let nd = 1e9, gs = 0;
  // defenders do not stand and watch it arrive
  const shift = Math.max(0, flight - 0.45) * 4.6;
  const s = from((1 - side) as Side);
  for (let i = s; i < s + 11; i++) {
    const q = S.P[i]!;
    if (q.off || i === skip) continue;
    let ox = flip ? W - q.x : q.x, oy = flip ? H - q.y : q.y;
    if (shift > 0 && q.pos !== 'GK') {
      const mx = ax + 2 - ox, my = ay - oy;
      const md = Math.sqrt(mx * mx + my * my) || 1;
      const k = Math.min(1, shift / md);
      ox += mx * k; oy += my * k;
    }
    const dx = ox - ax, dy = oy - ay;
    const d = dx * dx + dy * dy;
    if (d < nd) nd = d;
    if (dx > -6 && q.pos !== 'GK') {
      // a man a stride behind you is still in the way
      const lat = oy - (ay + (CY - ay) * (Math.max(0, dx) / (W + 1 - ax)));
      gs += Math.exp(-(lat * lat) / 90) * (dx > -1 ? 1 : (dx + 6) / 5);
    }
  }
  feel.open = 1 - Math.exp(-Math.sqrt(nd) / 3.4);
  feel.clear = Math.exp(-gs * 1.05);
}

const T5 = new Float64Array(6);
const SX = new Float64Array(6);
const SY = new Float64Array(6);

/** Chance a pass along the ground gets there, given everyone who might nip in. */
function laneOdds(S: MatchState, side: Side, x0: number, y0: number, x1: number, y1: number, v0: number, recvT: number, blur: number): number {
  const dx = x1 - x0, dy = y1 - y0;
  const d = hyp(dx, dy) || 1;
  let t = 0, v = v0;
  for (let j = 1; j <= 5; j++) {
    const s = (d * j) / 5;
    const nv = Math.max(1, rollSpeedAt(v0, s));
    t += (2 * (d / 5)) / (v + nv);
    v = nv;
    T5[j] = t; SX[j] = x0 + (dx * j) / 5; SY[j] = y0 + (dy * j) / 5;
  }
  const end = Math.max(t, recvT);
  let ok = 1;
  const s = from((1 - side) as Side);
  for (let i = s; i < s + 11; i++) {
    const q = S.P[i]!;
    if (q.off || q.down > S.tick) continue;
    const rx = q.x - x0, ry = q.y - y0;
    const along = clamp((rx * dx + ry * dy) / (d * d), 0, 1);
    const px = rx - dx * along, py = ry - dy * along;
    if (px * px + py * py > (end * 8 + 1.5) * (end * 8 + 1.5)) continue;
    // the man right on top of him can only stick out a leg
    if (rx * rx + ry * ry < 10 && along < 0.9) { ok *= along > 0 ? 0.92 : 1; continue; }
    let worst = -9;
    for (let j = 1; j <= 4; j++) {
      const m = T5[j]! - reachTime(q, SX[j]!, SY[j]!);
      if (m > worst) worst = m;
    }
    let cut = sig((worst - 0.24 + blur) / 0.14) * 0.84;
    const tr = reachTime(q, x1, y1);
    if (tr < end + 0.25) {
      const duel = 0.05 + 0.62 * sig((recvT - tr) / 0.16);
      if (duel > cut) cut = duel;
    }
    ok *= 1 - cut;
  }
  return ok;
}

/** Same question for a ball in the air: only the landing matters. */
/** How much being better in the air is believed to settle it. */
const UP = 3;
function airOdds(S: MatchState, side: Side, r: MP, x1: number, y1: number, T: number, recvT: number, d: number): number {
  const end = Math.max(T, recvT);
  let ok = recvT > T + 0.5 ? 0.5 : 0.93;
  const s = from((1 - side) as Side);
  for (let i = s; i < s + 11; i++) {
    const q = S.P[i]!;
    if (q.off) continue;
    const tr = reachTime(q, x1, y1);
    if (tr < end + 0.3) {
      // if they both go up, who wins it? Everybody can see who is a head taller, and who cannot jump
      const air = UP * (0.72 * (r.sk.heading - q.sk.heading) + 0.36 * (r.sk.jumping - q.sk.jumping) + 1.9 * (r.height - q.height) + 0.24 * (r.sk.strength - q.sk.strength));
      const keeper = q.pos === 'GK' && hyp(q.x - x1, q.y - y1) < 9 ? 0.25 : 0;
      ok *= 1 - c01(0.05 + 0.6 * sig((recvT - tr) / 0.3 - 0.1 - air) + keeper);
    }
    // somebody standing right in front of him
    const nx = q.x - S.ball.x, ny = q.y - S.ball.y;
    if (nx * nx + ny * ny < 12 && nx * (x1 - S.ball.x) + ny * (y1 - S.ball.y) > 0) ok *= 0.72;
  }
  return ok * (1 - 0.0045 * d);
}

export function shotBlockers(S: MatchState, side: Side, x: number, y: number): number {
  const gx = S.dir[side] > 0 ? W : 0;
  let cnt = 0;
  const s = from((1 - side) as Side);
  const dx = gx - x, dy = CY - y;
  const d = hyp(dx, dy) || 1;
  for (let i = s; i < s + 11; i++) {
    const q = S.P[i]!;
    if (q.off || q.pos === 'GK') continue;
    const rx = q.x - x, ry = q.y - y;
    const a = (rx * dx + ry * dy) / d;
    if (a < 0.5 || a > d) continue;
    const lat = Math.abs(rx * dy - ry * dx) / d;
    const half = 0.7 + 2.6 * (a / d);
    if (lat < half) cnt += 1.15 - 0.5 * (lat / half);
  }
  return cnt;
}

export function keeperOf(S: MatchState, side: Side): MP | null {
  const s = from(side);
  for (let i = s; i < s + 11; i++) if (S.P[i]!.pos === 'GK' && !S.P[i]!.off) return S.P[i]!;
  return null;
}

/** How far the keeper is from where he ought to be for this shot. */
export function keeperOut(S: MatchState, side: Side, x: number, y: number): number {
  const k = keeperOf(S, (1 - side) as Side);
  if (!k) return 2.5;
  const gx = S.dir[side] > 0 ? W : 0;
  const dx = gx - x, dy = CY - y;
  const d = hyp(dx, dy) || 1;
  const rx = k.x - x, ry = k.y - y;
  const a = (rx * dx + ry * dy) / d;
  if (a < 0) return 2.4;
  const lat = Math.abs(rx * dy - ry * dx) / d;
  return clamp((lat - 0.9 - (d - a) * 0.05) * 0.42, 0, 2.2);
}

/** Appetite for an action: habit, character, role and orders, in that order of honesty. */
function fancy(S: MatchState, p: MP, h: Habit): number {
  const m = p.md, T = S.teams[p.side], t = T.tactic, r = ROLES[t.slots[p.slot]!.role];
  const obey = 0.35 + 0.65 * m.discipline;
  let e = 0.85 * p.hab[HABIT_INDEX[h]]!;
  switch (h) {
    case 'short': e += 0.25 * (0.5 - m.directness) - 0.7 * (t.direct - 0.5) * obey; break;
    case 'long': e += 0.7 * (m.directness - 0.5) + 0.3 * (m.risk - 0.5) + 1.5 * (t.direct - 0.5) * obey + r.long * obey; break;
    case 'through': e += 1.1 * (m.creativity - 0.5) + 0.6 * (m.risk - 0.5) + 0.5 * (t.direct - 0.5) * obey + r.through * obey; break;
    case 'switch': e += 0.6 * (m.creativity - 0.5) + 0.7 * (t.width - 0.5) * obey; break;
    case 'cross': e += -0.8 * wrongWay(p) + r.cross * obey + 0.7 * (t.width - 0.5) * obey + 0.3 * (m.directness - 0.5); break;
    case 'carry': e += 0.9 * (m.dribble - 0.5) + 0.3 * (m.directness - 0.5) - 0.5 * (t.tempo - 0.5) * obey + r.carry * obey; break;
    case 'takeOn': e += 1.7 * (m.dribble - 0.5) + 0.7 * (m.risk - 0.5) + r.carry * obey + 0.25 * p.conf; break;
    case 'shootBox': e += 0.7 * (m.ego - 0.5) + 0.5 * r.shoot * obey + 0.2 * p.conf; break;
    case 'shootFar': e += 1.7 * (m.ego - 0.5) + 0.5 * (m.risk - 0.5) + r.shoot * obey + 0.3 * p.conf; break;
    case 'hold': e += r.hold * obey - 0.8 * (m.tempo - 0.5) - 0.8 * (t.tempo - 0.5) * obey; break;
    default: break;
  }
  return Math.exp(e);
}

/** One idea per team-mate: whichever way of finding him looks best. */
function keepBest(from0: number): void {
  // a man who is only trying things out has to try the ones he would never have thought of, too
  if (trying || n <= from0 + 1) return;
  let b = from0;
  for (let i = from0 + 1; i < n; i++) if (pool[i]!.u > pool[b]!.u) b = i;
  const t = pool[from0]!; pool[from0] = pool[b]!; pool[b] = t;
  n = from0 + 1;
}

/** Round the outside is the way he never goes, for a man brought up on the other flank. */
const awkward = (lost: number, dy: number): number => (dy * lost > 0 ? Math.exp(-0.7 * Math.abs(lost)) : 1);

export interface Choice { opt: Option; press: number }

/**
 * Look up, weigh it, pick. Returns the chosen option.
 * `first` limits him to what can be done without a touch.
 */
export function decide(S: MatchState, p: MP, first: boolean, restart: '' | 'throw' | 'free' | 'corner' | 'goalKick' | 'kickoff' = ''): Choice {
  n = 0; trying = practice.rate > 0 && chance(S.rng, practice.rate);
  const side = p.side, m = p.md, sk = p.sk;
  const T = S.teams[side], tac = T.tactic;
  const R = S.rng;
  lean = ways[side];
  const obey = 0.35 + 0.65 * m.discipline;
  const press = restart ? 0 : pressureOn(S, p);
  const hands = S.ball.hands === 1;
  close = Math.min(2, press);
  held = Math.max(0, S.tick - p.gotAt) / TPS;
  const bx = S.ball.x, by = S.ball.y;
  const ax = fx(S, side, bx), ay = fy(S, side, by);
  const lead = S.score[side] - S.score[1 - side]!;
  const heat = occasion(S);
  const ment = clamp(tac.mentality + T.push, 0, 1);
  // How much he minds giving it away.
  // A man who has lost his temper stops caring.
  fear = Math.exp(lean.wary + 1.5 * (0.5 - m.risk) - 1.2 * p.frus + 0.8 * (0.5 - ment) * obey + (lead > 0 ? 0.35 : lead < 0 ? -0.3 : 0) * heat * obey + 0.25 * p.conf * -0.6);
  const gainW = 1 + lean.forward + 0.6 * (m.directness - 0.5) + 0.2 * (tac.direct - 0.5) * obey + 0.45 * (ment - 0.5) * obey;
  const here = spotValue(S, side, p.x, p.y);
  stand = Math.log(Math.max(1e-4, here));
  // how much better it has to be to tempt him forward is a matter of taste
  const keen = (v: number): number => (v > here ? (here + (v - here) * gainW) / v : 1);
  const hunted = Math.min(1, press) * (1.1 - m.composure);
  // what he sees takes a moment to find, unless he had already looked before it came
  const looked = restart || hands ? 1 : c01((S.tick - p.gotAt) / 14 + 0.7 * sk.anticipation);
  const vis = ef(p, 'vision') * (1 - 0.7 * hunted) * (0.72 + 0.28 * looked);
  const fdx = Math.cos(p.face), fdy = Math.sin(p.face);
  const offX = offsideLine(S, side);
  const noOffside = restart === 'throw' || restart === 'corner' || restart === 'goalKick';
  const passSkill = ef(p, 'passing');
  const steady = steadiness(S, p, Math.min(1.4, press)) * (first || hands || restart ? 1 : unset(S, p));
  const sgm = (0.02 + 0.095 * Math.pow(1 - passSkill, 1.4)) * steady * (first ? 1.3 : 1);
  const fShort = fancy(S, p, 'short'), fLong = fancy(S, p, 'long'), fThru = fancy(S, p, 'through');
  const fSwitch = fancy(S, p, 'switch'), fCross = fancy(S, p, 'cross');
  const wide = Math.abs(ay - CY) > 13 && ax > 72;
  const maxAir = restart === 'throw' ? 14 + 16 * sk.strength : 30 + 34 * (0.5 * sk.technique + 0.5 * (p.pos === 'GK' ? sk.kicking : sk.passing));
  const s0 = from(side);

  for (let i = s0; i < s0 + 11; i++) {
    const q = S.P[i]!;
    if (q === p || q.off || q.down > S.tick) continue;
    const dx = q.x - bx, dy = q.y - by;
    const d = hyp(dx, dy);
    if (d < 2.5 || d > 72) continue;
    if (q.pos === 'GK' && ax > 55) continue;
    const facing = (dx * fdx + dy * fdy) / d;
    const qx = fx(S, side, q.x), qy = fy(S, side, q.y);
    const off = !noOffside && qx > offX + 0.35 && qx > W / 2;
    const bond = p.bonds[q.id] ?? 0.2;
    // Does he even see it?
    let see = 0.1 + 1.25 * vis + 0.13 * facing + 0.25 * (bond - 0.2) - Math.max(0, d - 16) * 0.012;
    if (d < 13) see += 0.35 * (1 - hunted);
    if (restart) see += 0.4;
    if (q.act === Act.RUN) see += 0.12 + 0.3 * (vis - 0.4);
    const seen = rand(R) < see;
    const blur = gauss(R) * 0.24 * (1.1 - vis);
    // and does he see it for what it is? The further off, the more a poor eye flatters it or misses it
    const look = Math.exp(gauss(R) * 0.75 * Math.max(0, 1.05 - vis) * c01(d / 28));
    const foot = footCost(p, Math.atan2(dy, dx)) * (restart ? 1 : behindHim(p, Math.atan2(dy, dx)));
    // Offside men are usually spotted.
    // he judges it by eye, and a yard is easy to miss
    if (!noOffside && qx > W / 2 && qx + gauss(R) * 0.7 * (1.35 - sk.anticipation) > offX + 0.1) continue;

    // who has he got against him, and would he beat him?
    const edge0 = favours(S, p, q) * (restart === 'corner' ? 1 : asked(p, tac.focus, fy(S, side, q.y)));
    const n0 = n;
    if (seen && !(restart === 'throw' && d > maxAir) && d < 44) {
      // to feet, or just ahead of him
      const va = 8 + 0.11 * d + 2.6 * (tac.tempo - 0.5);
      const v0 = Math.min(27, rollLaunch(d, va));
      const tf = d / (v0 * 0.86);
      const edge = 1 + 0.08 * Math.max(0, d - 12);
      const lx = clamp(q.x + q.vx * tf * 0.75, 1, W - 1), ly = clamp(q.y + q.vy * tf * 0.75, edge, H - edge);
      const rt = reachTime(q, lx, ly) - 0.22;
      const lane = laneOdds(S, side, bx, by, lx, ly, v0, rt, blur);
      const dd = hyp(lx - bx, ly - by);
      const aim = 1 / (1 + Math.pow((dd * sgm * foot) / 2.1, 2));
      const ok = lane * aim * (0.985 - 0.05 * c01(1 - q.sk.technique));
      const lateral = Math.abs(ly - by) > 30;
      const kind: KickKind = lateral ? 'switch' : d > 27 ? 'long' : 'short';
      const f = kind === 'switch' ? fSwitch : kind === 'long' ? fLong : fShort;
      const v = spotValue(S, side, lx, ly, -1, tf) * look * edge0;
      const L = lossAt(S, side, bx + (lx - bx) * 0.65, by + (ly - by) * 0.65);
      add(restart === 'throw' ? 'throw' : kind, restart === 'throw' ? 'throw' : kind, i, lx, ly, false, ok, v, keen(v) * f, L);
    }

    // through ball into the space he is attacking
    if (q.pos !== 'GK' && !off && qx > 38 && restart !== 'throw' && restart !== 'corner' && qx < 97 && d < 48) {
      const running = q.act === Act.RUN;
      let seeT = -0.34 + 1.25 * vis + 0.12 * facing + (running ? 0.28 : -0.12) + 0.25 * (bond - 0.2) - Math.max(0, d - 20) * 0.01;
      if (first) seeT -= 0.1;
      if (rand(R) < seeT) {
        const hx = S.dir[side] > 0 ? W : 0;
        const ang = Math.atan2(CY + (q.y - CY) * 0.72 - q.y, (hx - q.x) || 0.1);
        const far = 6 + 7 * c01((W - qx) / 45) + q.sk.pace * 3;
        // how far in front of him: into his stride, or a long way on for him to chase
        let most = -1, tx = 0, ty = 0, air = false, ok = 0, v = 0;
        for (let l = 0; l < 3; l++) {
          const L0 = far * LEADS[l]!;
          const ex = clamp(q.x + Math.cos(ang) * L0, 3, W - 3), ey = clamp(q.y + Math.sin(ang) * L0, 3, H - 3);
          const dd = hyp(ex - bx, ey - by);
          const rt = reachTime(q, ex, ey) - (running ? 0.3 : 0.05);
          const v0 = Math.min(26, rollLaunch(dd, onTo(q)));
          const lane = laneOdds(S, side, bx, by, ex, ey, v0, rt, blur);
          const T = 0.85 + 0.034 * dd;
          const over = dd > 16 && dd < maxAir ? airOdds(S, side, q, ex, ey, Math.max(T, rt - 0.1), rt, dd) * BODY.overTop * (0.62 + 0.25 * passSkill) : 0;
          const up = over > lane + 0.06;
          const aim = 1 / (1 + Math.pow((dd * sgm * foot * (up ? 1.5 : 1)) / 2.4, 2));
          const k = Math.max(lane, over) * aim * 0.95;
          const w = spotValue(S, side, ex, ey, -1, up ? T : Math.max(rt, dd / (v0 * 0.75))) * look * edge0;
          if (k * w > most) { most = k * w; tx = ex; ty = ey; air = up; ok = k; v = w; }
        }
        add('through', 'through', i, tx, ty, air, ok, v, keen(v) * fThru, lossAt(S, side, tx, ty));
      }
    }

    // in the air
    const inBox = qx > W - 15 && Math.abs(qy - CY) < 17;
    const crossing = (wide || restart === 'corner' || (restart === 'free' && ax > 62)) && inBox;
    if (!first && !hands && restart !== 'throw' && (crossing || (d > 19 && d < maxAir)) || (hands && d > 24 && d < maxAir)) {
      const see2 = crossing ? 0.75 : see - 0.1;
      if (rand(R) < see2) {
        const Tf = crossing ? hang(d) : 0.8 + 0.035 * d;
        const ahead = crossing ? 0.8 : 0.6;
        const lx = clamp(q.x + q.vx * Tf * ahead, 1.5, W - 1.5), // a long ball drifts, so he keeps it clear of the touchline
          rim = crossing ? 1.5 : 1.5 + 0.09 * d, ly = clamp(q.y + q.vy * Tf * ahead, rim, H - rim);
        const rt = reachTime(q, lx, ly) - 0.15;
        const ok0 = airOdds(S, side, q, lx, ly, Tf, rt, d);
        const skill = crossing ? ef(p, 'crossing') : p.pos === 'GK' ? ef(p, 'kicking') : 0.5 * passSkill + 0.5 * ef(p, 'technique');
        const s2 = (0.022 + 0.075 * Math.pow(1 - skill, 1.4)) * steady;
        const aim = 1 / (1 + Math.pow((d * s2 * foot) / 2.5, 2));
        const ok = ok0 * aim;
        const kind: KickKind = crossing ? 'cross' : Math.abs(ly - by) > 30 ? 'switch' : 'long';
        const f = kind === 'cross' ? fCross : kind === 'switch' ? fSwitch : fLong;
        const v = crossing
          ? Math.max(spotValue(S, side, lx, ly, -1, Tf), xgFrom(fx(S, side, lx), fy(S, side, ly), 0.6, 1.1, true, 0.1) * (0.7 + 0.6 * q.sk.heading))
          : spotValue(S, side, lx, ly, -1, Tf);
        add(kind, kind, i, lx, ly, true, ok, v * look, (crossing ? 1 : keen(v * look)) * f, lossAt(S, side, lx, ly));
      }
    }
    keepBest(n0);
  }

  // shoot
  const gx = S.dir[side] > 0 ? W : 0;
  const gd = hyp(gx - bx, CY - by);
  if (gd < 36 && restart !== 'throw' && restart !== 'corner' && restart !== 'kickoff' && restart !== 'goalKick' && !hands) {
    const blk = restart === 'free' ? 1.1 : shotBlockers(S, side, bx, by);
    const xg = xgFrom(ax, ay, blk, Math.min(1.2, press), false, keeperOut(S, side, bx, by));
    const box = ax > W - 17 && Math.abs(ay - CY) < 21;
    const mine = 0.7 + 0.6 * (box ? ef(p, 'finishing') : ef(p, 'longShots'));
    const facingGoal = ((gx - bx) * fdx + (CY - by) * fdy) / (gd || 1);
    const turn = (1 - 0.3 * (1 - facingGoal)) / Math.sqrt(footCost(p, Math.atan2(CY - by, gx - bx)));
    const believed = c01(xg * mine * turn * (first ? 0.85 : 1) * Math.exp(gauss(R) * 0.25 * (1.3 - sk.anticipation)));
    const f = fancy(S, p, box ? 'shootBox' : 'shootFar');
    const urge = 1 + 0.45 * heat * (lead <= 0 ? 1 : 0) * (1 - m.composure);
    add(box ? 'shot' : 'far', 'shot', -1, gx, CY, true, believed, 1, f * urge, lossAt(S, side, gx, CY));
  }

  // or simply bring it under control
  if (first) {
    const v = hyp(S.ball.vx, S.ball.vy), sure = clamp(1.03 - 0.02 * v * (1.35 - sk.technique) - 0.35 * press * (1.25 - sk.technique), 0.2, 0.98);
    add('trap', 'hold', -1, p.x, p.y, false, sure, here, fancy(S, p, 'hold'), lossAt(S, side, p.x, p.y));
  }

  // keep it: carry, take him on, hold him off
  if (!first && !hands && !restart) {
    // the longer he dawdles, the more the moment goes
    const heldFor = Math.max(0, S.tick - p.gotAt) / TPS;
    const dwell = 0.00028 * Math.pow(heldFor, 1.6);
    const o = nearestOpp(S, p);
    const opp = o.i >= 0 ? S.P[o.i]! : null;
    const fCarry = fancy(S, p, 'carry');
    // with nobody to give it to, hanging on is all there is
    if (!pool.some((q, i) => i < n && q.who >= 0)) held = 0;
    const speed = p.vmax * withBall(p, roomAt(o.d));
    const base = Math.atan2(CY + (p.y - CY) * 0.6 - p.y, gx - p.x);
    const s1 = from((1 - side) as Side);
    const c0 = n, lost = wrongWay(p) * flankOf(p.pos) * S.dir[side];
    for (let k = 0; k < 8; k++) {
      const a = base + CARRY_ANGLES[k]!;
      const L = 6.2;
      const tx = p.x + Math.cos(a) * L, ty = p.y + Math.sin(a) * L;
      if (tx < 1 || tx > W - 1 || ty < 1 || ty > H - 1) continue;
      const turn = Math.cos(a - p.face);
      const tm = L / speed + (1 - turn) * 0.22;
      let ok = 0.985 * (1 - 0.3 * Math.exp(-(o.d * o.d) / 3.4));
      const mx = p.x + Math.cos(a) * L * 0.5, my = p.y + Math.sin(a) * L * 0.5;
      for (let i = s1; i < s1 + 11; i++) {
        const q = S.P[i]!;
        if (q.off || q.busy > S.tick + 5 || q.down > S.tick) continue;
        const ddx = q.x - tx, ddy = q.y - ty;
        if (ddx * ddx + ddy * ddy > 190) continue;
        const e = Math.max(tm - reachTime(q, tx, ty), tm * 0.5 - reachTime(q, mx, my));
        ok *= 1 - 0.62 * sig((e + 0.04) / 0.17);
      }
      const v = spotValue(S, side, tx, ty);
      add('carry', 'carry', o.i, tx, ty, false, ok, v, keen(v) * fCarry * (lost ? awkward(lost, Math.sin(a)) : 1), lossAt(S, side, tx, ty), dwell);
    }
    keepBest(c0);
    // grass in front of him: he does not see one more stride, he sees himself through on goal
    if (ax > 42 * LX) {
      const c1 = n, flat = p.vmax * withBall(p, 1), at = Math.atan2(CY - p.y, gx - p.x), far = hyp(gx - p.x, CY - p.y) - 11 * LX;
      for (let k = 0; k < 6 && far > 7; k++) {
        const a = at + DRIVE_ANGLES[k % 3]!, L = Math.min(far, k < 3 ? 12 : 22), cx = Math.cos(a), cy = Math.sin(a);
        const tx = clamp(p.x + cx * L, 1, W - 1), ty = clamp(p.y + cy * L, 1, H - 1), set = Math.max(0, flat - (p.vx * cx + p.vy * cy)) / 9;
        let ok = 0.97;
        for (let i = s1; i < s1 + 11; i++) {
          const q = S.P[i]!;
          if (q.off || q.pos === 'GK' || q.down > S.tick) continue;
          let e = -9;
          for (const f of LEADS) e = Math.max(e, (L * f) / flat + set - reachTime(q, p.x + cx * L * f, p.y + cy * L * f));
          ok *= 1 - 0.8 * sig(e / 0.2);
        }
        if (ok < 0.12) continue;
        const v = spotValue(S, side, tx, ty);
        add('drive', 'carry', o.i, tx, ty, false, ok, v, keen(v) * fCarry * (lost ? awkward(lost, Math.sin(a)) : 1), lossAt(S, side, p.x + cx * L * 0.5, p.y + cy * L * 0.5), dwell);
      }
      keepBest(c1);
    }
    if (opp && o.d < 6 && o.d > 0.8 && opp.busy <= S.tick) {
      const ox = fx(S, side, opp.x) - ax;
      if (ox > -0.6) {
        const win = takeOnOdds(p, opp);
        const a = Math.atan2(opp.y - p.y, opp.x - p.x);
        let best = 0, bway = 1, btx = 0, bty = 0;
        for (const w of [-0.6, 0.6]) {
          const tx = clamp(p.x + Math.cos(a + w) * 7.5, 1, W - 1), ty = clamp(p.y + Math.sin(a + w) * 7.5, 1, H - 1);
          const v = spotValue(S, side, tx, ty, opp.idx), way = lost ? awkward(lost, ty - p.y) : 1;
          if (v * way > best * bway) { best = v; bway = way; btx = tx; bty = ty; }
        }
        if (best > 0) add('takeOn', 'takeOn', opp.idx, btx, bty, false, win, best, keen(best) * bway * fancy(S, p, 'takeOn'), lossAt(S, side, p.x, p.y));
      }
    }
    const shield = c01(0.97 - Math.min(1.3, press) * (0.42 - 0.24 * ef(p, 'strength') - 0.1 * sk.technique));
    const waste = tac.wasteTime && lead > 0 && heat > 0.3 ? 1.5 : 1;
    add('hold', 'hold', -1, p.x, p.y, false, shield, here, waste * fancy(S, p, 'hold'), lossAt(S, side, p.x, p.y), dwell * 1.4);
  }

  // get rid
  if ((ax < 40 * LX || restart === 'goalKick') && restart !== 'throw' && restart !== 'kickoff') {
    const cx = clamp(ax + 48 * LX, 0, W - 12 * LX);
    // a cool man only does it when he must
    const nervy = 1 + 2 * press * (0.9 - m.composure), lx = S.dir[side] > 0 ? cx : W - cx, v = spotValue(S, side, lx, by, -1, 2);
    add('clear', 'clear', -1, lx, clamp(by + (by < CY ? -9 : 9) + gauss(R) * 6, 7, H - 7), true, 0.3, v, nervy * (hands ? 0.5 : 1), lossAt(S, side, lx, by));
  }

  if (n === 0) add('hold', 'hold', -1, p.x, p.y, false, 0.5, 0, 1, 0);
  return choose(S, p, press);
}

/** The ball is at head height. Go for goal, find somebody, or get it away? */
export function decideHeader(S: MatchState, p: MP): Choice {
  n = 0; trying = practice.rate > 0 && chance(S.rng, practice.rate);
  const side = p.side, b = S.ball, ax = fx(S, side, b.x), ay = fy(S, side, b.y), press = Math.min(1.2, pressureOn(S, p));
  lean = ways[side]; fear = Math.exp(lean.wary + 1.5 * (0.5 - p.md.risk)); stand = Math.log(Math.max(1e-4, spotValue(S, side, b.x, b.y)));
  const head = ef(p, 'heading'), flip = S.dir[side] < 0;
  const gd = hyp(W - ax, ay - CY);
  if (gd < 18 && ax < W - 0.8) {
    const xg = c01(xgFrom(ax, ay, shotBlockers(S, side, b.x, b.y) * 0.5, press, true, keeperOut(S, side, b.x, b.y)) * (0.5 + 0.9 * head));
    add('header', 'header', -1, flip ? 0 : W, CY, true, xg, 1, fancy(S, p, 'shootBox'), lossAt(S, side, flip ? 0 : W, CY));
  }
  for (let i = from(side), e = i + 11; i < e; i++) {
    const q = S.P[i]!;
    if (q === p || q.off || q.pos === 'GK') continue;
    const x = clamp(q.x + q.vx * 0.7, 1, W - 1), y = clamp(q.y + q.vy * 0.7, 1, H - 1), d = hyp(x - b.x, y - b.y);
    if (d < 3 || d > 19 || rand(S.rng) > 0.35 + 0.75 * ef(p, 'vision')) continue;
    const T = 0.5 + 0.035 * d, ok = airOdds(S, side, q, x, y, T, reachTime(q, x, y) - 0.1, d) / (1 + Math.pow(d * (0.09 + 0.2 * (1 - head)) / 3, 2));
    add('headerPass', 'headerPass', i, x, y, true, ok, spotValue(S, side, x, y, -1, T), 1, lossAt(S, side, x, y));
  }
  if (ax < 60 * LX) {
    const cx = clamp(ax + 18 * LX, 0, W), wx = flip ? W - cx : cx;
    add('clear', 'clear', -1, wx, clamp(b.y + (b.y < CY ? -10 : 10) * (0.4 + rand(S.rng)), 2, H - 2), true, 0.3, spotValue(S, side, wx, b.y, -1, 1.2), 1, lossAt(S, side, wx, b.y));
  }
  if (n === 0) add('headerPass', 'headerPass', -1, b.x + S.dir[side] * 8, b.y, true, 0.3, 0, 1, 0);
  return choose(S, p, press);
}

/** What the last man to make up his mind had weighed, for the lab. */
export const weighed: { sort: Sort; gain: number; risk: number; look: number; tried: boolean; could: boolean; stand: number; press: number } = { sort: 'hold', gain: 0, risk: 0, look: 0, tried: false, could: false, press: 0, stand: 0 };
/** In practice matches men sometimes try an idea just to see. It is the only fair way to learn what each is worth: judged by the times it looked best, every idea disappoints. Nobody does it in a real match. */
export const practice: { rate: number; want: Sort | ''; often: number } = { rate: 0, want: '', often: 0.5 };
let trying = false;
/** One of the ideas in his head becomes the thing he does. */
function choose(S: MatchState, p: MP, press: number): Choice {
  const m = p.md, sk = p.sk, R = S.rng;
  // Clear heads take the best option more often.
  let hi = -1e9;
  for (let i = 0; i < n; i++) if (pool[i]!.u > hi) hi = pool[i]!.u;
  const scramble = 1.45 - 0.55 * sk.anticipation - 0.45 * m.composure + 0.5 * Math.min(1, press) * (1 - m.composure);
  const tau = (0.0005 + 0.07 * Math.abs(hi)) * Math.max(0.4, scramble);
  let total = 0;
  for (let i = 0; i < n; i++) total += Math.exp((pool[i]!.u - hi) / tau);
  let roll = rand(R) * total;
  let pickI = 0;
  for (let i = 0; i < n; i++) {
    roll -= Math.exp((pool[i]!.u - hi) / tau);
    if (roll <= 0) { pickI = i; break; }
  }
  weighed.tried = trying; trying = false;
  if (weighed.tried) {
    const sorts = [...new Set(pool.slice(0, n).map((q) => q.sort))], k = sorts[Math.floor(rand(R) * sorts.length)], of = pool.slice(0, n).map((_, i) => i).filter((i) => pool[i]!.sort === k);
    pickI = of[Math.floor(rand(R) * of.length)]!;
  }
  // asked to work on one thing, he does it whenever he remembers to
  weighed.could = practice.want !== '' && pool.slice(0, n).some((q) => q.sort === practice.want);
  if (weighed.could && (weighed.tried = chance(R, practice.often))) pool.slice(0, n).forEach((q, i) => { if (q.sort === practice.want && (pool[pickI]!.sort !== practice.want || q.u > pool[pickI]!.u)) pickI = i; });
  const o = pool[pickI]!;
  weighed.sort = o.sort; weighed.gain = o.gain; weighed.risk = o.risk; weighed.look = o.look; weighed.stand = stand; weighed.press = press;
  record(S, p, press, o);
  return { opt: { ...o }, press };
}

const LEADS = [0.35, 0.65, 1];
/** How hard a ball should still be rolling when it gets in front of him: the faster he is going the firmer. */
export const onTo = (q: MP): number => 3.4 + 0.5 * hyp(q.vx, q.vy);
const DRIVE_ANGLES = [0, 0.3, -0.3];
const CARRY_ANGLES = [0, 0.5, -0.5, 1.05, -1.05, 1.75, -1.75, Math.PI];

/** His own estimate, coloured by how the duel has gone so far today. */
/** The manager has said where to attack: he looks that way first, as far as he does what he is told. */
function asked(p: MP, focus: Focus, y: number): number {
  if (focus === 'mixed') return 1;
  const off = (y - CY) / CY, there = focus === 'centre' ? 0.5 - Math.abs(off) : focus === 'left' ? -off : off;
  return Math.exp(ways[p.side].ordered * (0.35 + 0.65 * p.md.discipline) * there);
}

/**
 * How much more the ball is worth with a team-mate who has the beating of the man against him, or less with one who has
 * not. Everybody on the pitch can see who is having a hard afternoon, some sooner than others.
 */
function favours(S: MatchState, p: MP, q: MP): number {
  if (q.pos === 'GK' || fx(S, q.side, q.x) < W * 0.4) return 1;
  const o = nearestOpp(S, q);
  if (o.i < 0 || o.d > 12) return 1;
  return Math.exp(ways[p.side].mismatch * (0.4 + 0.6 * p.sk.anticipation) * (takeOnOdds(q, S.P[o.i]!) - 0.42));
}

export function takeOnOdds(p: MP, d: MP): number {
  const att = 0.5 * ef(p, 'dribbling') + 0.2 * ef(p, 'technique') + 0.15 * ef(p, 'agility') + 0.15 * ef(p, 'accel');
  const def = 0.5 * ef(d, 'tackling') + 0.2 * ef(d, 'positioning') + 0.15 * ef(d, 'agility') + 0.15 * ef(d, 'strength');
  const flying = hyp(d.vx, d.vy) > 4 ? 0.25 : 0;
  return sig((att - def) * 4.2 - 0.32 + flying - 0.9 * p.respect[d.idx % 11]!);
}

function record(S: MatchState, p: MP, press: number, chosen: Option): void {
  const idx = Array.from({ length: n }, (_, i) => i).sort((a, b) => pool[b]!.u - pool[a]!.u);
  const seen: Thought['options'] = [];
  let carried = false;
  for (const i of idx) {
    const o = pool[i]!;
    if (o.kind === 'carry') { if (carried && o !== chosen) continue; carried = true; }
    seen.push({ kind: o.kind, x: Math.round(o.x), y: Math.round(o.y), who: o.who, ok: Math.round(o.p * 100) / 100, u: Math.round(o.u * 1e4) / 1e4 });
    if (seen.length >= 5) break;
  }
  const c = { kind: chosen.kind, x: Math.round(chosen.x), y: Math.round(chosen.y), who: chosen.who, ok: Math.round(chosen.p * 100) / 100, u: Math.round(chosen.u * 1e4) / 1e4 };
  const at = seen.findIndex((o) => o.kind === c.kind && o.x === c.x && o.y === c.y);
  if (at >= 0) seen.splice(at, 1);
  // startled out of his first idea, all in a moment: only the last one counts
  const was = S.thoughts[S.thoughts.length - 1];
  if (was && was.t === S.tick && was.p === p.idx) S.thoughts.pop();
  S.thoughts.push({ t: S.tick, p: p.idx, id: p.id, pressure: Math.round(press * 100) / 100, options: [c, ...seen.slice(0, 4)] });
}


