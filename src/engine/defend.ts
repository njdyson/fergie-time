/** Defending: a unit that shares one ball, one goal and eleven opinions. */
import { ways } from './ways.ts';
import { chance, gauss, rand } from './rng.ts';
import { Act, type MatchState, type MP, type Side } from './types.ts';
import { CY, DT, H, LX, LY, W, c01, clamp, dist, from, fx, fy, hyp, pressureOn, reachTime, sig, threat, xgFrom, GOAL_HALF } from './pitch.ts';
import { ROLES } from './roles.ts';
import { BACK, LEGS, homeSpot, put, engage } from './offball.ts';
import { KEEP_AT, drill, type Offer } from './drill.ts';
import { SAVES } from './worth.data.ts';

/**
 * The back line. Nobody draws it: every defender has his own idea of how far up
 * to stand and one eye on the men beside him. A line appears when they read
 * each other, and a man playing everyone onside appears when one of them does not.
 */
export function holdBack(S: MatchState, side: Side): void {
  const T = S.teams[side], t = T.tactic, b = S.ball, bx = Math.min(fx(S, side, b.x) / LX, engage(t)), att = (1 - side) as Side;
  const lever = 0.75 * (t.line - 0.5) + 0.25 * (clamp(t.mentality + T.push, 0, 1) - 0.5);
  // a man on the ball with his head up can put it behind you; one with somebody on his toes cannot
  const c = b.own >= 0 && S.P[b.own]!.side === att ? S.P[b.own]! : null;
  const free = c ? c01(1 - pressureOn(S, c)) * c01(0.5 - 0.7 * Math.cos(c.face) * S.dir[side]) : 0.3;
  let sum = 0, k = 0;
  const lean = ways[side];
  for (let i = from(side), e = i + 11; i < e; i++) {
    const p = S.P[i]!;
    if (p.off || p.pos === 'GK' || t.slots[p.slot]!.ox >= BACK) continue;
    // the quickest man who could run off him, and where the man either side of him is
    let fear = 0, near = 0, w = 0;
    for (let j = from(att), f = j + 11; j < f; j++) {
      const q = S.P[j]!;
      if (q.off || q.pos === 'GK' || Math.abs(q.y - p.y) > 14 || fx(S, side, q.x) / LX > p.line + 16) continue;
      fear = Math.max(fear, clamp(q.vmax - p.vmax + 0.35 * p.respect[q.idx % 11]!, -0.8, 1.2) + 0.8);
    }
    for (let j = from(side), f = j + 11; j < f; j++) {
      const m = S.P[j]!;
      if (m === p || m.off || m.pos === 'GK' || t.slots[m.slot]!.ox >= BACK) continue;
      const g = Math.exp(-Math.abs(m.y - p.y) / 14); near += g * m.line; w += g;
    }
    const obey = 0.6 + 0.4 * p.md.discipline;
    let want = lean.lineBase + bx * lean.lineRise + (lever * 32 * obey) * c01(bx / 45) + (t.offsideTrap ? 3.5 * c01((bx - 20) / 25) : 0) + (1.4 - 1.7 * free - 1.4 * fear) * c01((bx - 18) / 25);
    if (bx < 26) want = Math.min(want, Math.max(5.5, bx * 0.62));
    want = clamp(want, 4.5, 58);
    const listen = w > 0 ? 0.3 + 0.35 * p.sk.positioning + 0.25 * p.sk.concentration : 0;
    want += (near / (w || 1) - want) * listen;
    // reading it early is half of it
    const quick = 1.5 + p.sk.anticipation;
    p.line += clamp(want - p.line, (t.offsideTrap ? -0.42 : -0.62) * quick, (t.offsideTrap ? 0.6 : 0.45) * quick);
    sum += p.line; k++;
  }
  if (k > 0) T.lineX = sum / k;
}

// ── Every man for himself, and all of them watching each other ──────────────
//
// Nobody hands out jobs. Each defender looks up at his own moments and prices
// the same few things in the same currency as the man on the ball: how much
// would it take off their chance of a goal? Go to the ball, get behind the man
// who has, pick somebody up, or keep your place. He counts what a team-mate is
// already doing, so a unit appears when they read each other well, and a hole
// appears when they do not.

const danger = new Float64Array(22);
/** With somebody on the ball, how near to it, in metres, a man holding his place will stand. */
const ROOM = 9;
const TRAP = 3;

/** What each opponent could do to us from where he is heading, if the ball found him. */
function readDanger(S: MatchState, att: Side, carrier: MP | null): void {
  const b = S.ball, sharp = S.teams[1 - att]!.sharp;
  for (let i = from(att), e = i + 11; i < e; i++) {
    const q = S.P[i]!;
    if (q.off || q.pos === 'GK') { danger[i] = 0; continue; }
    const x = q.x + q.vx * 0.7, y = q.y + q.vy * 0.7;
    const there = q === carrier ? 1 : 0.8 * Math.exp(-hyp(x - b.x, y - b.y) / 34);
    // in front of goal one touch is enough
    danger[i] = (threat(S, att, x, y) + 0.25 * xgFrom(fx(S, att, x), fy(S, att, y), 0.4, 0.9, true, 0)) * there * Math.exp(ways[1 - att]!.marked * sharp[i % 11]!);
  }
}

/** How far the ball is from being in front of their own goal, 0 to 1. There they crowd round it, and rightly: it takes more than one man to shut out a shot. */
const clear = (S: MatchState, side: Side): number => c01((fx(S, side, S.ball.x) / LX - 22) / 14);

/** The part of a job nobody else has taken, and how clearly it is his to take. */
function mine(S: MatchState, p: MP, q: MP, act: Act, x: number, y: number): number {
  const me = reachTime(p, x, y), full = act === Act.PRESS ? 0.88 + 0.12 * clear(S, p.side) : 0.88;
  let k = 1;
  for (let i = from(p.side), e = i + 11; i < e; i++) {
    const m = S.P[i]!;
    if (m === p || m.off || m.pos === 'GK' || m.down > S.tick) continue;
    const t = reachTime(m, x, y);
    // one man goes to the ball: a second who cannot be there sooner adds nothing, unless it is in front of their own goal
    if (m.who === q.idx && m.act === act) k *= 1 - full * sig((me - t + 0.7) / 0.3);
    // a free man who is closer will surely go
    else if (m.act === Act.SHAPE && t < me) k *= 1 - 0.6 * sig((me - t - 0.4) / 0.2);
  }
  return k;
}

export function thinkDefend(S: MatchState, p: MP): void {
  const R = S.rng, side = p.side, att = (1 - side) as Side, b = S.ball, m = p.md, sk = p.sk;
  const T = S.teams[side], t = T.tactic, slot = t.slots[p.slot]!;
  // sharp men look up often
  p.think = S.tick + 3 + Math.round(rand(R) * 5 * (1.5 - sk.anticipation));
  // and now and then a man simply switches off
  if (!chance(R, 0.55 + 0.45 * sk.concentration * (0.4 + 0.6 * p.energy))) { p.think += 6; return; }
  const carrier = carrierOf(S, att);
  readDanger(S, att, carrier);
  const h = homeSpot(S, p, false), hx = fx(S, side, h.x), hy = fy(S, side, h.y);
  const obey = 0.35 + 0.65 * m.discipline;
  const blur = 1.2 * (1.1 - sk.positioning);
  // what his place is worth, and what it costs his legs to leave it
  // (a place is only worth keeping if somebody is about to use it)
  let use = 0;
  for (let i = from(att), e = i + 11; i < e; i++) { const q = S.P[i]!; if (!q.off && q.pos !== 'GK' && q !== carrier) use += Math.exp(-hyp(q.x - hx, q.y - hy) / 12); }
  const hole = (0.25 + 0.95 * c01(use)) * (threat(S, att, hx, hy) * 0.3 + 0.0011) * (0.45 + 1.1 * m.discipline) * (1.3 - 0.6 * t.marking);
  const effort = LEGS * (1.7 - 1.4 * m.workRate) * (1.7 - p.energy) * (1.5 - 0.5 * p.wind);
  const gap = (x: number, y: number): number => hole * Math.pow(hyp(x - hx, y - hy) / 13, 1.4), legs = (x: number, y: number): number => effort * hyp(x - p.x, y - p.y);
  const trying = drill.rate > 0 && !drill.ball && carrier !== null && b.hands === 0 && chance(R, drill.rate), on: Offer[] = [];
  let act: Act = Act.SHAPE, who = -1, best = 0;
  const lean = ways[side];
  const weigh = (a: Act, q: number, parts: number[], urge: number, x: number, y: number, his = 1): void => {
    const k = SAVES[a === Act.PRESS ? 'press' : a === Act.COVER ? 'cover' : 'mark'], h = gap(x, y);
    if (trying) on.push([a, q, parts, h]);
    let u = 0; for (let i = 0; i < parts.length; i++) u += k[i + 1]! * parts[i]!;
    u = u * urge * Math.exp(a === Act.PRESS ? lean.press : a === Act.COVER ? lean.cover : lean.mark) - k[0]! * h * Math.exp(lean.hole) - legs(x, y);
    // seeing a job through beats changing your mind, so long as it is still his
    if (p.act === a && p.who === q) u += (0.2 * Math.abs(u) + 0.0006) * his;
    if (u > best) { best = u; act = a; who = q; }
  };
  if (carrier && b.hands === 0) {
    const cx = carrier.x + carrier.vx * 0.35, cy = carrier.y + carrier.vy * 0.35;
    const goal = S.dir[side] > 0 ? 0 : W, d = Math.max(1, hyp(goal - cx, CY - cy));
    // he is stopped from in front: what counts is who can get there, and a man on his heels cannot
    const ahead = Math.min(d, 0.45 * hyp(carrier.vx, carrier.vy)), mx = cx + ((goal - cx) / d) * ahead, my = cy + ((CY - cy) / d) * ahead;
    const near = Math.exp(-Math.max(0, reachTime(p, mx, my) - 0.5) / 1.5);
    const fresh = c01(1 - (S.tick - S.turnover) / 60);
    // however patient the plan, nobody stands off a man in front of their own goal
    const go = t.press + (Math.max(t.press, 0.7) - t.press) * c01((44 - fx(S, side, b.x) / LX) / 18);
    const told = Math.exp((1.4 * (go - 0.5) + 1.4 * (t.counterPress + 0.05) * fresh + 2 * ROLES[slot.role].press) * obey);
    const keen = Math.exp(1.1 * (m.aggression - 0.5) + 0.5 * (m.workRate - 0.5) - 0.8 * p.respect[carrier.idx % 11]! - (p.yellow ? 0.25 : 0));
    // stop them there, and have it ourselves this close to their goal
    // and if nobody else is there to meet him, he will not stop where he is
    const see = Math.exp(blur * gauss(R));
    const his = mine(S, p, carrier, Act.PRESS, mx, my), me = near * his;
    weigh(Act.PRESS, carrier.idx, [danger[carrier.idx]! * me, threat(S, side, cx, cy) * me, loose(S, p, carrier) * me], told * keen * see, cx, cy, his);
    const sx = cx + ((goal - cx) / d) * 5, sy = cy + ((CY - cy) / d) * 5;
    if (p.act !== Act.PRESS || trying) weigh(Act.COVER, carrier.idx, [danger[carrier.idx]! * near * mine(S, p, carrier, Act.COVER, sx, sy)], Math.sqrt(told) * see, sx, sy);
  }
  // A hunt is no good if the man on the ball can simply give it to somebody else. While one of us is at him, whoever is near
  // enough to help him out is worth shutting off: it is how the ball is won, and a ball won there is worth having.
  let hunt = 0;
  if (carrier && b.hands === 0) for (let i = from(side), e = i + 11; i < e; i++) { const m = S.P[i]!; if (m !== p && !m.off && m.act === Act.PRESS && m.who === carrier.idx) hunt = Math.max(hunt, Math.exp(-Math.max(0, dist(m, carrier) - 2) / 5)); }
  hunt *= TRAP * t.press * t.press * obey;
  for (let i = from(att), e = i + 11; i < e; i++) {
    const q = S.P[i]!;
    const shut = hunt > 0.01 && q !== carrier && !q.off && q.pos !== 'GK' ? hunt * threat(S, side, q.x, q.y) * Math.exp(-hyp(q.x - b.x, q.y - b.y) / 14) : 0;
    if (danger[i]! + shut < 0.0015 || q === carrier) continue;
    if (hyp(q.x - p.x, q.y - p.y) > 26) continue;
    const near = Math.exp(-Math.max(0, reachTime(p, q.x, q.y) - 0.6) / 1.6);
    const told = Math.exp(1.3 * (t.marking - 0.5) * obey);
    weigh(Act.MARK, i, [(danger[i]! + shut) * near * mine(S, p, q, Act.MARK, q.x, q.y)], told * Math.exp(1.2 * (1.1 - sk.marking) * gauss(R)), q.x, q.y);
  }
  if (trying && on.length) {
    // of the men he might pick up, the one who most needs it
    const marks = on.filter((o) => o[0] === Act.MARK).sort((a, c) => c[2][0]! - a[2][0]!).slice(0, 1), jobs = [...on.filter((o) => o[0] !== Act.MARK), ...marks], did = Math.floor(rand(R) * (jobs.length + 1));
    act = jobs[did]?.[0] ?? Act.SHAPE; who = jobs[did]?.[1] ?? -1; p.think = S.tick + KEEP_AT;
    drill.log.push({ t: S.tick, side, did: did < jobs.length ? did : -1, on: jobs, now: danger[carrier!.idx]!, x: fx(S, side, b.x), ball: false });
  }
  p.act = act; p.who = who;
  steer(S, p);
}

/** How much worse it gets if he is left to run at goal, and it is this man or nobody. */
function loose(S: MatchState, p: MP, q: MP): number {
  const goal = S.dir[p.side] > 0 ? 0 : W, dx = goal - q.x, dy = CY - q.y, l = Math.max(1, hyp(dx, dy)), run = Math.min(16, l * 0.6);
  let k = 1;
  for (let i = from(p.side), e = i + 11; i < e; i++) {
    const m = S.P[i]!;
    if (m === p || m.off || m.pos === 'GK' || m.down > S.tick) continue;
    if (m.who === q.idx && m.act !== Act.MARK) { k *= 0.35; continue; }
    const along = ((m.x - q.x) * dx + (m.y - q.y) * dy) / l;
    if (along > 0 && along < run + 6) k *= 1 - 0.75 * Math.exp(-Math.abs((m.x - q.x) * dy - (m.y - q.y) * dx) / l / 7);
  }
  return k * Math.max(0, threat(S, q.side, q.x + (dx / l) * run, q.y + (dy / l) * run) - threat(S, q.side, q.x, q.y));
}

function carrierOf(S: MatchState, att: Side): MP | null {
  const b = S.ball;
  return b.own >= 0 && S.P[b.own]!.side === att ? S.P[b.own]! : b.own < 0 && b.target >= 0 && S.P[b.target]!.side === att ? S.P[b.target]! : null;
}

/** He knows his job. Where does that put him this instant? */
/** Seconds ahead that a marker plays his man's movement. */
const LEAD = 0.35;
export function steer(S: MatchState, p: MP): void {
  const side = p.side, t = S.teams[side].tactic, b = S.ball;
  if (p.act === Act.CHASE && b.own < 0) return;
  if (p.act === Act.DIVE && b.sp >= 0) return;
  const h = homeSpot(S, p, false), hx = h.x, hy = h.y;
  if (p.pos === 'GK') { put(S, p, hx, hy, 0.85, Act.KEEP); return; }
  const bx = fx(S, side, b.x), goal = S.dir[side] > 0 ? 0 : W;
  const q = p.who >= 0 ? S.P[p.who]! : null;
  const live = q && !q.off && q.side !== side;
  if (live && (p.act === Act.PRESS || p.act === Act.COVER)) {
    // Running at him is how you get left behind. A good defender goes to where the man will be, and is waiting there.
    const read = c01(0.55 * p.sk.positioning + 0.45 * p.sk.tackling), lead = 0.35 + (p.act === Act.PRESS ? 1.1 * read * c01(dist(p, q) / 8) : 0);
    const cx = q.x + q.vx * lead, cy = q.y + q.vy * lead, d = Math.max(1, hyp(goal - cx, CY - cy));
    const ux = (goal - cx) / d, uy = (CY - cy) / d;
    if (p.act === Act.PRESS) {
      // a man who has been beaten gives him a yard, and so does a man on a booking
      const wary = 0.6 + 1.3 * Math.max(0, p.respect[q.idx % 11]!) + 0.7 * (0.5 - p.md.aggression) + (p.yellow ? 0.4 : 0);
      const bite = clamp(0.34 + 0.24 * t.press + 0.35 * (p.md.aggression - 0.5) + c01((60 - bx / LX) / 20) * 0.7, 0, 1);
      // a man running back towards his own goal, or boxed in by the line, cannot hurt anybody: that is the time to get tight
      const v = hyp(q.vx, q.vy), edge = Math.min(q.y, H - q.y) / LY;
      const going = v > 0.8 ? -(q.vx * ux + q.vy * uy) / v : -(Math.cos(q.face) * ux + Math.sin(q.face) * uy), stuck = clamp(c01(0.35 + going) + 0.5 * c01((7 - edge) / 5) * c01(1 + going), 0, 1) * (0.5 + 0.5 * read);
      const away = dist(p, q), stand = clamp((away > 7 ? 2.2 : 0.3 + 0.5 * read + wary * 0.35 + 2.4 * (1 - bite) * (1 - 0.6 * deepness(S, p))) * (1 - 0.8 * stuck), 0.3, 3.6);
      p.tx = cx + ux * stand; p.ty = cy + uy * stand;
      // the last few yards are taken under control, by men who know how
      const inFront = (p.x - q.x) * ux + (p.y - q.y) * uy > 0;
      p.urg = clamp(0.54 + 0.36 * t.press + 0.24 * (p.md.workRate - 0.5) + 0.26 * deepness(S, p), 0.45, 1) * (0.7 + 0.3 * p.wind) * (inFront ? 1 - 0.55 * read * c01((5 - away) / 3) : 1);
      p.urg += Math.max(0, 0.86 * (0.7 + 0.3 * p.wind) - p.urg) * stuck;
      // in front he gives ground as the man comes on, or stands his ground; the bolder he is the less he gives
      const give = inFront ? 1 - bite : 1;
      p.gx = q.vx * give; p.gy = q.vy * give;
      // on the man's shoulder there is no way through him, only round
      if (!inFront && away < 2.5) { const s = (p.x - q.x) * -uy + (p.y - q.y) * ux < 0 ? -1 : 1; p.tx += -uy * s * 1.3 + ux; p.ty += ux * s * 1.3 + uy; }
      // beaten, he turns and runs to get goal side again
      if (!inFront) p.urg = Math.max(p.urg, (0.8 + 0.2 * p.md.workRate) * (0.75 + 0.25 * deepness(S, p)));
    } else {
      const room = clear(S, side), back = (8 - 2.4 * Math.max(t.press, deepness(S, p))) * room + 3.8 * (1 - room);
      p.tx = cx + ux * back + (p.x - cx) * 0.12; p.ty = cy + uy * back + (p.y - cy) * 0.12;
      p.gx = q.vx; p.gy = q.vy;
      p.urg = clamp(0.5 + 0.5 * t.press + 0.15 * deepness(S, p), 0, 1);
    }
    return;
  }
  if (live && p.act === Act.MARK) {
    p.gx = q.vx; p.gy = q.vy;
    const near = c01((46 - fx(S, side, q.x) / LX) / 26);
    const d = Math.max(1, hyp(goal - q.x, CY - q.y));
    const tight = clamp(0.35 + 0.55 * near + 0.5 * (t.marking - 0.5), 0.1, 1);
    const gap = clamp(3 - 2.1 * tight - 3.4 * (p.sk.marking - 0.5), 0.8, 3.8);
    // He goes with his man, but stays between him and the goal: when the man drops off he is followed, not overtaken.
    const gx = (goal - q.x) / d, gy = (CY - q.y) / d, off = Math.max(0, -(q.vx * gx + q.vy * gy)) * LEAD;
    // half an eye on the ball, but never so far round that the man is between him and his goal
    const shade = Math.min(0.05, (0.8 * gap) / (hyp(b.x - q.x, b.y - q.y) || 1));
    const mx = q.x + q.vx * LEAD + gx * (gap + off) + (b.x - q.x) * shade, my = q.y + q.vy * LEAD + gy * (gap + off) + (b.y - q.y) * shade;
    let tx = fx(S, side, mx);
    const ty = fy(S, side, my), back = t.slots[p.slot]!.ox < BACK;
    if (back && t.offsideTrap && q.act === Act.RUN && bx > 26 * LX && p.sk.concentration > 0.35) tx = Math.max(tx, p.line * LX + 1.6);
    else if (back && bx > 30 * LX) tx = Math.min(tx, p.line * LX + 7);
    put(S, p, clamp(tx, 1, W - 15 * LX), clamp(ty, 1, H - 1), chaseUrg(S, p, tx, ty, q.act === Act.RUN ? 1 : 0.44 + 0.36 * t.marking + 0.3 * near), Act.MARK);
    return;
  }
  // the undisciplined wander; the naive stand in the wrong place; tired minds do both
  const drift = (1 - p.md.discipline) * 3 + (1 - p.sk.positioning) * 9 + (1 - p.sk.concentration) * 3 * (1.6 - p.energy);
  let x = hx + Math.sin(S.tick * 0.011 + p.idx * 2.1) * drift * 0.5, y = hy + Math.cos(S.tick * 0.013 + p.idx * 1.7) * drift * 0.5;
  // Somebody has gone to the ball: there is nothing for him to do on top of the pair of them, and plenty to mind a few yards off.
  const fbx = fx(S, side, b.x), fby = fy(S, side, b.y), off = hyp(x - fbx, y - fby);
  if (off < ROOM) {
    let on = 0; for (let i = from(side), e = i + 11; i < e; i++) { const m = S.P[i]!; if (m !== p && !m.off && (m.act === Act.PRESS || m.act === Act.CHASE)) on = Math.max(on, Math.exp(-Math.max(0, hyp(m.x - b.x, m.y - b.y) - 3) / 4)); }
    const k = on * (0.4 + 0.6 * p.sk.positioning) * (ROOM - off) * clear(S, side), wx = off > 0.5 ? (x - fbx) / off : -1, wy = off > 0.5 ? (y - fby) / off : 0;
    x += wx * k; y += wy * k;
  }
  put(S, p, x, y, chaseUrg(S, p, x, y, 0.42), Act.SHAPE);
  p.who = -1;
}

/** How badly he is needed back. */
function deepness(S: MatchState, p: MP): number { return c01((62 - fx(S, p.side, S.ball.x) / LX) / 30); }

function chaseUrg(S: MatchState, p: MP, x: number, y: number, floor: number): number {
  const gap = hyp(x - fx(S, p.side, p.x), y - fy(S, p.side, p.y));
  const recover = fx(S, p.side, p.x) > x + 6 ? 0.1 : 0;
  // the wrong side of the ball, he runs
  const out = c01((fx(S, p.side, p.x) - fx(S, p.side, S.ball.x) + 4) / 6) * c01((70 - fx(S, p.side, S.ball.x) / LX) / 20) * c01(gap / 6);
  return Math.max(ways[p.side].hurry * out * (0.7 + 0.3 * p.md.workRate) * (0.7 + 0.3 * p.wind), clamp((Math.min(0.64 + 0.2 * deepness(S, p), floor * 0.4 + gap * (0.018 + 0.027 * deepness(S, p))) + recover * (0.6 + deepness(S, p))) * (0.72 + 0.56 * p.md.workRate) * (0.8 + 0.2 * p.energy) * (0.87 + 0.26 * S.teams[p.side].tactic.press), 0.16, 0.68 + 0.2 * deepness(S, p) * c01((gap - 4) / 12)));
}

/** When the ball is loose, the men who can get there first go. */
export function assignChase(S: MatchState): void {
  const b = S.ball, P = S.path;
  if (b.own >= 0 || P.n < 2) return;
  const now = S.tick - P.from;
  const isShot = b.kind === 'shot' || b.kind === 'header';
  const since = S.tick - b.kickedAt;
  if (isShot && since < 6) return;
  const best: [number, number] = [-1, -1], bt: [number, number] = [1e9, 1e9], bk: [number, number] = [0, 0];
  const second: [number, number] = [-1, -1], st: [number, number] = [1e9, 1e9], sk: [number, number] = [0, 0];
  for (let i = 0; i < 22; i++) {
    const p = S.P[i]!;
    if (p.off || p.down > S.tick || (i === b.kicker && since < 4)) continue;
    if (p.side === b.lastSide && b.offs & (1 << (i % 11)) && chance(S.rng, 0.4 + 0.6 * p.sk.concentration)) continue;
    const gk = p.pos === 'GK';
    // it takes a moment to read it
    const react = Math.max(0, (p.side === b.lastSide ? 1.2 : 3.4 - 2.2 * p.sk.anticipation) - since) * DT;
    const top = p.height + 0.1 + 0.42 * p.sk.jumping;
    let kk = -1, tt = 1e9;
    for (let k = Math.max(1, now); k < P.n; k++) {
      if (P.z[k]! > (gk ? 2.6 : k < P.n - 1 ? top : 9)) continue;
      const x = P.x[k]!, y = P.y[k]!;
      if (x < 0 || x > W || y < 0 || y > H) break;
      if (gk && !keeperMay(S, p, x, y)) continue;
      const t = (k - now) * DT;
      const r = reachTime(p, x, y) - 0.16 + react;
      if (r <= t) { tt = t; kk = k; break; }
      if (k === P.n - 1) { tt = r + 0.3; kk = k; }
    }
    if (kk < 0) {
      if (gk) continue;
      // he cannot catch it before it runs out; go anyway if close
      kk = Math.max(1, P.n - 2);
      tt = 5 + reachTime(p, clamp(P.x[kk]!, 0, W), clamp(P.y[kk]!, 0, H));
    }
    if (i === b.target) tt -= 0.45;
    tt += 0.3 * (0.5 - p.md.workRate) + (p.busy > S.tick ? 0.4 : 0);
    const s = p.side;
    if (tt < bt[s]) {
      second[s] = best[s]; st[s] = bt[s]; sk[s] = bk[s];
      best[s] = i; bt[s] = tt; bk[s] = kk;
    } else if (tt < st[s]) { second[s] = i; st[s] = tt; sk[s] = kk; }
  }
  for (let i = 0; i < 22; i++) {
    const p = S.P[i]!;
    if (p.act === Act.CHASE && i !== best[p.side]) { p.act = Act.SHAPE; p.think = Math.min(p.think, S.tick); }
  }
  for (const s of [0, 1] as const) {
    const i = best[s];
    if (i < 0) continue;
    // An interceptor who has no chance holds his ground instead of diving in.
    const other = bt[(1 - s) as Side];
    if (s !== b.lastSide && bt[s] > other + 0.9 && isPassish(b.kind) && b.target >= 0 && fx(S, s, P.x[bk[s]]!) > 25) continue;
    const tight = Math.abs(bt[0] - bt[1]) < 0.7;
    go(S, S.P[i]!, bk[s], tight);
    const j = second[s];
    if (j >= 0 && ((b.kind === '' && st[s] < bt[s] + 0.5 && st[s] < other + 0.6) || (b.kind === 'cross' && st[s] < other + 0.8))) go(S, S.P[j]!, sk[s], true);
  }
  // it is rolling in and nobody has shot: whatever else he had in mind, the keeper gets back for it
  if (!isShot) for (const s of [0, 1] as const) {
    const k = S.P.find((p) => p.side === s && p.pos === 'GK' && !p.off), at = k ? rollsIn(S, s, now) : -1;
    if (k && at >= 0 && k.down <= S.tick && !(k.act === Act.CHASE && reachTime(k, k.tx, k.ty) < Math.max(0, hyp(b.x - k.tx, b.y - k.ty) / Math.max(1, hyp(b.vx, b.vy))))) go(S, k, at, true);
  }
}

/** Where on its path the ball gets to this side's goal line between the posts, or -1. */
function rollsIn(S: MatchState, side: Side, now: number): number {
  const P = S.path;
  for (let k = Math.max(1, now); k < P.n; k++) if (fx(S, side, P.x[k]!) <= 0.5) return Math.abs(P.y[k]! - CY) < GOAL_HALF && P.z[k]! < 2.5 ? k : -1;
  return -1;
}

const isPassish = (k: string): boolean => k !== '' && k !== 'clear' && k !== 'shot' && k !== 'header';

function go(S: MatchState, p: MP, k: number, rush: boolean): void {
  const P = S.path;
  p.act = Act.CHASE;
  p.tx = clamp(P.x[k]!, 0.2, W - 0.2); p.ty = clamp(P.y[k]!, 0.2, H - 0.2);
  // no need to sprint for a ball that is coming to you
  const left = Math.max(0.15, (k - (S.tick - P.from)) * DT);
  const need = hyp(p.tx - p.x, p.ty - p.y) / left / p.vmax;
  p.urg = rush ? 1 : clamp(need * 1.12 + 0.12, 0.3, 1);
  p.think = S.tick + 2;
}

/** How far out a keeper will come for one. */
function keeperMay(S: MatchState, k: MP, x: number, y: number): boolean {
  const ax = fx(S, k.side, x);
  const bold = ROLES[S.teams[k.side].tactic.slots[k.slot]!.role].up / 5;
  const lim = 11 + 5 * k.sk.command + bold * 12;
  if (ax > lim) return false;
  if (Math.abs(y - CY) > 10 + 9 * k.sk.command + bold * 4) return false;
  // is he first?
  const mine = reachTime(k, x, y);
  const s = from((1 - k.side) as Side);
  for (let i = s; i < s + 11; i++) {
    const q = S.P[i]!;
    if (!q.off && reachTime(q, x, y) < mine - 0.1 + 0.25 * (k.sk.anticipation - 0.5)) return ax < 5.5 && Math.abs(y - CY) < 7;
  }
  return true;
}
