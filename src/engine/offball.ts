/** Life without the ball when your side has it. */
import { ways } from './ways.ts';
import { KEEP_AT, drill, type Offer } from './drill.ts';
import { BRINGS } from './worth.data.ts';
import { chance, gauss, rand } from './rng.ts';
import { Act, HABIT_INDEX, type MatchState, type MP, type Side, type Slot, type Tactic } from './types.ts';
import { CY, FULL_H, FULL_W, H, LX, LY, W, c01, clamp, from, fx, fy, hyp, offsideLine, reachTime, sig, threatF } from './pitch.ts';
import { ROLES, USUAL_SPOT } from './roles.ts';
import { learn } from './mind.ts';

/** Slots this deep belong to the back line. */
export const BACK = 0.12;

const MID = FULL_H / 2;

/** How far up the pitch, in metres from his own goal, a side starts to take an interest in the ball. */
export const engage = (t: Tactic): number => 51 + 62 * t.press;

export interface Pt { x: number; y: number }
const out: Pt = { x: 0, y: 0 };

/** Where the shape wants him, in his attacking frame. The shape is the same on any pitch, only closer together on a small one. */
export function homeSpot(S: MatchState, p: MP, inPoss: boolean): Pt {
  if (p.pos === 'GK') return keeperSpot(S, p, inPoss);
  const h = shapeSpot(S, p, inPoss);
  h.x *= LX; h.y *= LY;
  return h;
}

function keeperSpot(S: MatchState, p: MP, inPoss: boolean): Pt {
  const r = ROLES[S.teams[p.side].tactic.slots[p.slot]!.role];
  const bx = clamp(fx(S, p.side, S.ball.x), 0, W), by = clamp(fy(S, p.side, S.ball.y), 0, H);
  if (inPoss) { out.x = clamp(5 + (bx - 30) * 0.2 + r.up, 4, 26 * LX); out.y = CY + (by - CY) * 0.12; return out; }
  const d = Math.max(4, hyp(bx, by - CY));
  const off = clamp(1.1 + d * (0.07 + r.up * 0.012) + 1.2 * (p.sk.oneOnOne - 0.5), 0.9, d > 45 ? 16 : 7);
  out.x = clamp(bx * (off / d), 0.5, 20); out.y = CY + (by - CY) * (off / d);
  return out;
}

const at: Slot = { pos: 'CM', role: 'boxToBox', x: 0, y: 0, ox: 0, oy: 0 };
/** The place he was given, as he remembers it: in a job he does not know, his feet take him part of the way back to the one he does. */
function pulled(p: MP, s: Slot): Slot {
  if (p.fit >= 0.99 || p.base === s.pos || p.base === 'GK') return s;
  const u = USUAL_SPOT[p.base], k = 0.35 * (1 - p.fit) * (1.3 - 0.6 * p.md.discipline);
  at.pos = s.pos; at.role = s.role;
  at.x = s.x + (u.x - s.x) * k; at.y = s.y + (u.y - s.y) * k;
  at.ox = s.ox + (u.ox - s.ox) * k; at.oy = s.oy + (u.oy - s.oy) * k;
  // he still knows whether he is in the back line or not
  if (s.ox < BACK) at.ox = Math.min(at.ox, BACK - 0.01); else at.ox = Math.max(at.ox, BACK);
  return at;
}

/** The same in the metres of a full-size pitch. */
function shapeSpot(S: MatchState, p: MP, inPoss: boolean): Pt {
  const T = S.teams[p.side], t = T.tactic, slot = pulled(p, t.slots[p.slot]!), r = ROLES[slot.role];
  const bx = clamp(fx(S, p.side, S.ball.x), 0, W) / LX, by = clamp(fy(S, p.side, S.ball.y), 0, H) / LY;
  const ment = clamp(t.mentality + T.push, 0, 1), lean = ways[p.side];
  if (inPoss) {
    const k = 0.66 - 0.3 * slot.x;
    out.x = slot.x * FULL_W + (bx - 52) * k + r.up * (0.5 + 0.5 * p.md.workRate) + (ment - 0.45) * 30 * (slot.x + 0.2) + lean.up;
    const s = slot.y - 0.5;
    out.y = MID + s * FULL_H * (0.84 + lean.spread + 0.3 * t.width) + Math.sign(s) * r.wide + (by - MID) * 0.16;
    // where we want to play is where we put our men
    if (t.focus === 'centre') out.y = MID + (out.y - MID) * 0.84;
    else if (t.focus !== 'mixed') out.y += (t.focus === 'left' ? -8 : 8) * c01((slot.x - 0.15) / 0.25);
    out.x = clamp(out.x, 5, 98);
    out.y = clamp(out.y, 2.5, FULL_H - 2.5);
    return out;
  }
  // out of possession
  // a side that is not hunting drops off and waits: it takes its bearings from where it means to start, not from a centre half on the edge of his own box
  const up = Math.min(bx, engage(t));
  const depth = lean.depth - 8 * (t.compact - 0.5) + 26 * (t.press - 0.5);
  const s = slot.oy - 0.5;
  const wid = lean.width - 16 * (t.compact - 0.5) + (up > 60 ? 6 : 0);
  // a defender stands on his own line, everyone else takes his bearings from the lot of them
  out.x = (slot.ox < BACK ? p.line : T.lineX) + slot.ox * depth * clamp(0.4 + up / 84, 0.48, 1.12);
  if (slot.ox > 0.8) out.x = Math.max(out.x, Math.min(up - 4 + 16 * (t.press - 0.5), T.lineX + depth + 16 * (ment - 0.3)));
  // a side that is not hunting leaves its forwards up the pitch: a man less to defend with, and somewhere to hit when they win it
  if (slot.ox > 0.8) out.x = Math.max(out.x, Math.min(48, up + 9 + 40 * (0.55 - t.press)));
  // near their own goal the midfield gets goal-side of the ball
  if (slot.ox > 0.15 && slot.ox < 0.8 && up < 55) {
    const back = up - lean.behind + 9 * slot.ox + 34 * (ment - 0.5);
    out.x = Math.min(out.x, Math.max(T.lineX + 3.5, back));
  }
  if (slot.ox > 0.8) out.x = Math.min(out.x, Math.max(T.lineX + 12, up - 2 + 30 * (t.press - 0.5) + (1 - lean.front) * 30));
  // the unit slides with the ball, but near its own goal the goal is the thing to stand in front of
  out.y = MID + s * wid + (by - MID) * (0.6 - 0.14 * slot.ox) * (0.55 + 0.45 * c01((up - 6) / 26));
  out.x = clamp(out.x, 2, 88);
  out.y = clamp(out.y, 2, FULL_H - 2);
  return out;
}

function openness(S: MatchState, side: Side, x: number, y: number): number {
  let nd = 1e9;
  const s = from((1 - side) as Side);
  for (let i = s; i < s + 11; i++) {
    const q = S.P[i]!;
    if (q.off) continue;
    const dx = q.x + q.vx * 0.4 - x, dy = q.y + q.vy * 0.4 - y;
    const d = dx * dx + dy * dy;
    if (d < nd) nd = d;
  }
  return 1 - Math.exp(-Math.sqrt(nd) / 4.2);
}

/** Can the ball get to him from where it is now? */
function laneClear(S: MatchState, side: Side, x: number, y: number): number {
  const b = S.ball;
  const dx = x - b.x, dy = y - b.y;
  const l2 = dx * dx + dy * dy || 1;
  let c = 1;
  const s = from((1 - side) as Side);
  for (let i = s; i < s + 11; i++) {
    const q = S.P[i]!;
    if (q.off) continue;
    const rx = q.x - b.x, ry = q.y - b.y;
    const f = (rx * dx + ry * dy) / l2;
    if (f < 0.05 || f > 1) continue;
    const px = rx - dx * f, py = ry - dy * f;
    const lat = Math.sqrt(px * px + py * py);
    const w = 0.9 + 2.6 * f * Math.sqrt(l2) / 20;
    if (lat < w) c *= 0.35 + 0.65 * (lat / w);
  }
  return c;
}

/** What a metre a second the wrong way costs him, and how much better another idea must look before he drops this one. */
const BX = 0.02;
const TURN = 0.0015, STICK = 2;
/** What it costs to burst. */
const RUSH = 0.003;
/** What a metre costs in goals: an ordinary man with a quarter less in his legs from the start costs his side about a sixth of a goal (lab), and ten kilometres takes half of what he has. */
export const LEGS = 0.00003;
export function thinkAttack(S: MatchState, p: MP): void {
  const R = S.rng, side = p.side, b = S.ball, m = p.md;
  const T = S.teams[side], t = T.tactic, role = ROLES[t.slots[p.slot]!.role];
  const flip = S.dir[side] < 0;
  p.think = S.tick + 4 + Math.round(rand(R) * 4 * (1.4 - p.sk.anticipation));
  const h = homeSpot(S, p, true);
  const hx = h.x, hy = h.y;
  if (p.pos === 'GK') { put(S, p, hx, hy, 0.45, Act.KEEP); return; }

  if (p.act === Act.RUN) {
    if (p.runUntil > S.tick) { holdLine(S, p); return; }
    // all that way and nobody looked up
    learn(p, 'runBehind', false, 0.1, 1.2);
  }

  const c = b.own >= 0 ? S.P[b.own]! : b.target >= 0 ? S.P[b.target]! : null;
  const ax = fx(S, side, p.x), ay = fy(S, side, p.y);
  const bx = fx(S, side, b.x), by = fy(S, side, b.y);
  const line = offsideLine(S, side);
  const obey = 0.35 + 0.65 * m.discipline;
  const ment = clamp(t.mentality + T.push, 0, 1);
  if (p.act === Act.BOX && bx > W - 31 * LX && chance(R, 0.5)) return;

  // Where would the ball be worth having, and would it reach him there? Every
  // idea is priced the same way: chance of getting it x what it is worth x how
  // much he fancies it, less what it costs his legs and the shape.
  const drop = role.drop * obey + 0.6 * p.hab[HABIT_INDEX.dropShort]! + 0.2 * (m.creativity - 0.5);
  const roam = Math.max(2.5, role.roam * (1.3 - 0.6 * m.discipline) * (0.7 + 0.6 * m.creativity));
  const near = hyp(bx - ax, by - ay);
  const legs = LEGS * (1.7 - 1.4 * m.workRate) * (1.7 - p.energy);
  const blur = 0.16 * (1.4 - p.sk.anticipation);
  const forward = Math.exp((ment - 0.15) * obey);
  let best = -1e9, tx = hx, ty = hy, act = Act.SUPPORT as Act;
  const trying = drill.rate > 0 && drill.ball && c !== null && c !== p && c.side === side && b.hands === 0 && chance(R, drill.rate), on: Offer[] = [];
  const lean = ways[side];
  const weigh = (kind: Act, x: number, y: number, get: number, worth: number, like: number, leave: number, legs: number): void => {
    const wx = flip ? W - x : x, wy = flip ? H - y : y, k = BRINGS[kind === Act.RUN ? 'run' : kind === Act.BOX ? 'box' : 'support'];
    const gain = get * worth * crowd(S, p, wx, wy);
    if (trying) on.push([kind, -1, [gain], leave, x, y]);
    const u = k[1]! * gain * like * Math.exp((kind === Act.RUN ? lean.run : kind === Act.BOX ? lean.box : 0) + blur * gauss(R)) - k[0]! * leave * Math.exp(lean.leave) - legs;
    if (u > best) { best = u; tx = x; ty = y; act = kind; }
  };
  // stopping and setting off the other way takes more out of him than carrying on
  const avx = fx(S, side, p.x + p.vx) - ax, avy = fy(S, side, p.y + p.vy) - ay, v = hyp(avx, avy);
  const back = (x: number, y: number): number => { const d = hyp(x - ax, y - ay); return d < 1 ? 0 : TURN * (v - (avx * (x - ax) + avy * (y - ay)) / d); };
  const leaving = (x: number, y: number): number => (hyp(x - hx, y - hy) / (roam + 4)) * (0.0025 + 0.0035 * m.discipline);

  // a pocket: where he was already going, his place, where he is, short for the ball, or somewhere about
  const going = p.act === Act.SUPPORT;
  for (let k = going ? -1 : 0; k < 8; k++) {
    let x: number, y: number;
    if (k < 0) { x = fx(S, side, p.tx); y = fy(S, side, p.ty); } else
    if (k === 0) { x = hx; y = hy; }
    else if (k === 1) { x = ax; y = ay; }
    else if (k === 2 && (drop > 0.1 || near < 24) && near < 34) {
      const a = Math.atan2(ay - by, ax - bx), dd = 9 + rand(R) * 5;
      x = bx + Math.cos(a) * dd; y = by + Math.sin(a) * dd;
    } else {
      const a = rand(R) * Math.PI * 2, rr = Math.sqrt(rand(R)) * roam;
      x = hx + Math.cos(a) * rr; y = hy + Math.sin(a) * rr;
    }
    x = clamp(x, 3, W - 5); y = clamp(y, 1.5, H - 1.5);
    if (x > line - 0.4 && x > bx) x = Math.max(line - 0.6, 30 * LX);
    const wx = flip ? W - x : x, wy = flip ? H - y : y;
    const db = hyp(x - bx, y - by), open = openness(S, side, wx, wy);
    const lane = db < 40 ? laneClear(S, side, wx, wy) : 0.6;
    // the men around the ball owe him an angle
    const get = open * (0.4 + 0.6 * lane) * (near < 26 && db > 6 && db < 24 ? 1.35 : 1)
      // seeing it through beats changing his mind
      * (k < 0 ? STICK : 1);
    weigh(Act.SUPPORT, x, y, get, lean.pocket + threatF(x, y) * (t.slots[p.slot]!.x < 0.35 ? 0.35 : 1) * forward, 1,
      leaving(x, y) * (k === 2 ? 0.7 - 0.5 * clamp(drop, 0, 1) : 1), legs * hyp(x - ax, y - ay) + back(x, y) + (db < 7 ? (7 - db) * 0.0014 : 0));
  }

  const ready = c && c !== p && b.hands === 0 ? (c.kick === null && S.tick - c.gotAt > 1 ? 1 : 0.55) * c01(0.45 + 0.55 * Math.cos(c.face) * S.dir[side]) : 0;
  // in behind: a race he thinks he can win, if the man on the ball can see it
  if (ready > 0 && ax > line - 15 && ax < W - 8 && ax > 40 * LX && line < W - 13) {
    const x = Math.min(W - 6, line + 14), y = CY + (ay - CY) * (0.45 + rand(R) * 0.5);
    const wx = flip ? W - x : x, wy = flip ? H - y : y;
    const race = sig((soonest(S, (1 - side) as Side, wx, wy) - reachTime(p, wx, wy) + 0.55) / 0.35);
    const like = Math.exp(1.5 * role.run * obey + 1.1 * p.hab[HABIT_INDEX.runBehind]! + 0.8 * (m.directness - 0.5) + 0.8 * (t.direct - 0.5) * obey);
    weigh(Act.RUN, x, y, 0.5 * ready * race * Math.exp(-near / 40), threatF(x, y) + 0.03, like * forward, leaving(x, y) * 0.25, (RUSH + legs * 10) * (1.9 - 1.2 * p.wind));
  }
  // the box, when a cross or a cut-back could come
  if (c && c !== p && bx > W - 35 * LX && ax > W - 47 * LX && (Math.abs(by - CY) > 11 * LY || bx > W - 19 * LX)) {
    const like = Math.exp(2.2 * (role.box * obey + 0.25 * (m.ego - 0.5) - 0.35));
    for (let k = p.act === Act.BOX ? -1 : 0; k < 5; k++) {
      const x = k < 0 ? fx(S, side, p.tx) : W - 4 - rand(R) * 13 * LX, y = k < 0 ? fy(S, side, p.ty) : CY + (rand(R) - 0.5) * 18 * LY;
      const wx = flip ? W - x : x, wy = flip ? H - y : y;
      const flagged = x > line + 0.3 && x > bx ? 0.25 : 1;
      weigh(Act.BOX, x, y, (k < 0 ? STICK : 1) * (0.3 + openness(S, side, wx, wy)) * flagged * Math.exp(-hyp(x - ax, y - ay) / 25), threatF(x, y) + BX, like * forward, leaving(x, y) * 0.3, legs * hyp(x - ax, y - ay));
    }
  }

  if (trying && on.length) {
    // one of each sort, the best of it, or back to his place
    const jobs: Offer[] = [];
    for (const k of [Act.SUPPORT, Act.RUN, Act.BOX]) { const q = on.filter((o) => o[0] === k).sort((i, j) => j[2][0]! - i[2][0]!); if (q.length) jobs.push(q[0]!); }
    const did = Math.floor(rand(R) * (jobs.length + 1)), o = jobs[did];
    act = o ? o[0] : Act.SUPPORT; tx = o ? o[4]! : hx; ty = o ? o[5]! : hy; p.think = S.tick + KEEP_AT;
    drill.log.push({ t: S.tick, side, did: o ? did : -1, on: jobs, now: threatF(bx, by), x: bx, ball: true });
  }
  if (act === Act.RUN) {
    p.act = Act.RUN; p.runUntil = S.tick + 24; p.ax = -1;
    p.tx = flip ? W - tx : tx; p.ty = flip ? H - ty : ty;
    holdLine(S, p);
    return;
  }
  if (act === Act.BOX) {
    // level with the last man until it comes
    if (b.own >= 0 && tx > line - 0.5 && tx > bx) tx = Math.max(bx, line - 0.5);
    put(S, p, tx, ty, 0.58 + 0.25 * m.workRate, Act.BOX); return; }
  const gap = hyp(tx - ax, ty - ay);
  const urg = clamp(0.15 + gap * 0.015 + 0.14 * (m.workRate - 0.5) + (tx > ax + 8 ? 0.1 * (0.5 + ment) : 0), 0.18, 0.86);
  put(S, p, tx, ty, urg * (0.72 + 0.28 * p.energy), Act.SUPPORT);
}

/** How soon the quickest of them, keeper included, could be there. */
function soonest(S: MatchState, side: Side, x: number, y: number): number {
  let t = 9;
  for (let i = from(side), e = i + 11; i < e; i++) { const q = S.P[i]!; if (!q.off) t = Math.min(t, reachTime(q, x, y)); }
  return t;
}

function crowd(S: MatchState, p: MP, x: number, y: number): number {
  let k = 1;
  const s = from(p.side);
  for (let i = s; i < s + 11; i++) {
    const q = S.P[i]!;
    if (q === p || q.off) continue;
    const dx = q.tx - x, dy = q.ty - y;
    const d2 = dx * dx + dy * dy;
    if (d2 < 49) k *= 0.62 + 0.38 * (Math.sqrt(d2) / 7);
  }
  return k;
}

/** Stay level until it is played, as well as he can judge it. */
export function holdLine(S: MatchState, p: MP): void {
  const b = S.ball;
  const played = b.own < 0 && b.lastSide === p.side;
  // flat out once it is on its way, and not before: until then he is getting himself moving
  p.urg = played ? 1 : 0.84;
  if (played) { p.think = S.tick + 3; return; }
  const line = offsideLine(S, p.side);
  const ax = fx(S, p.side, p.x);
  // how far short of it he stays: the sharper he is the finer he cuts it, and the less he concentrates the more it varies
  const slack = 0.25 - 0.7 * (p.sk.anticipation - 0.5) + 1.2 * (rand(S.rng) - 0.5) * (1.5 - p.sk.concentration);
  // it never came, and he is off: back he comes
  if (ax > line + 0.5) { const x = Math.max(W / 2, line - 1.5); p.tx = S.dir[p.side] > 0 ? x : W - x; p.urg = 0.8; p.think = S.tick + 3; return; }
  const speed = Math.max(0, (S.dir[p.side] > 0 ? p.vx : -p.vx));
  if (ax + speed * 0.35 > line - slack) p.urg = ax > line - slack ? 0.04 : 0.3;
  p.think = S.tick + 1;
}

export function put(S: MatchState, p: MP, x: number, y: number, urg: number, act: Act): void {
  const flip = S.dir[p.side] < 0;
  p.tx = flip ? W - x : x;
  p.ty = flip ? H - y : y;
  p.urg = urg;
  p.act = act;
}
