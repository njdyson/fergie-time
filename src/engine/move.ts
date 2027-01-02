import { BODY } from './body.ts';
import { Act, type MatchState, type MP } from './types.ts';
import { DT, W, c01, clamp, hyp } from './pitch.ts';

/** Top speed right now. */
export function refreshLegs(p: MP): void {
  p.vmax = (7.42 + 1.45 * p.sk.pace) * (0.86 + 0.14 * p.energy) * (0.8 + 0.2 * p.wind) * (1 - 0.35 * p.hurt);
}

/** A man on his feet and about where he wants to be stays put. Nobody shuffles about for the sake of half a metre, unless it matters. */
function settled(p: MP): number {
  if (p.act !== Act.SUPPORT && p.act !== Act.SHAPE && p.act !== Act.MARK && p.act !== Act.COVER) return 0.15;
  return hyp(p.vx, p.vy) < 0.4 ? 0.3 + 1.5 * Math.max(0, 1 - p.urg) : 0.15;
}

/** Share of his pace he keeps with the ball: little steps with a man near him, and his head down and off when there is grass in front of him. */
export const withBall = (p: MP, room: number): number => BODY.withBall + 0.2 * p.sk.dribbling + BODY.openField * room;
/** How much room that is, from how far off the nearest of them is. */
export const roomAt = (d: number): number => c01((d - 2.5) / 6);

/**
 * Bodies have mass: nobody turns on a sixpence at full tilt. A man going to a spot slows down to stop there; a man
 * going with somebody (`gx`, `gy` is how that man is moving) slows down only to his pace, or he would never get round him.
 */
export function move(p: MP, holdBall: boolean, gx = 0, gy = 0, room = 0): void {
  const dx = p.tx - p.x, dy = p.ty - p.y;
  const d = hyp(dx, dy);
  const acc = (4.5 + 1.55 * p.sk.accel) * (0.75 + 0.25 * p.energy);
  const brake = acc * 1.45;
  let want = p.vmax * p.urg * (holdBall ? withBall(p, room) : 1);
  let wx: number, wy: number;
  if (gx || gy) {
    const near = Math.min(Math.sqrt(2 * brake * 0.8 * d), d / DT);
    wx = gx + (d > 1e-6 ? (dx / d) * near : 0); wy = gy + (d > 1e-6 ? (dy / d) * near : 0);
    const w = hyp(wx, wy);
    if (w > want) { wx *= want / w; wy *= want / w; } else want = w;
  } else {
    want = Math.min(want, Math.sqrt(2 * brake * 0.8 * d), d / DT);
    if (d < (holdBall ? 0.15 : settled(p))) want = 0;
    wx = d > 1e-6 ? (dx / d) * want : 0; wy = d > 1e-6 ? (dy / d) * want : 0;
  }
  let ax = wx - p.vx, ay = wy - p.vy;
  const need = hyp(ax, ay);
  const slowing = want < hyp(p.vx, p.vy);
  // setting off the way he is not facing, he has to get his hips round first; a man who can defend stands half turned
  const back = slowing || need < 1e-6 || holdBall ? 0 : Math.max(0, 0.3 - (ax * Math.cos(p.face) + ay * Math.sin(p.face)) / need) / 1.3;
  const lim = (slowing ? brake : acc * (1 - BODY.hips * back * (1.5 - 0.5 * p.sk.agility - 0.5 * p.sk.positioning))) * (0.97 + 0.11 * p.sk.agility) * DT;
  if (need > lim) { ax *= lim / need; ay *= lim / need; }
  p.vx += ax; p.vy += ay;
  p.x = clamp(p.x + p.vx * DT, -2.5, 107.5);
  p.y = clamp(p.y + p.vy * DT, -2.5, 70.5);
  const v = hyp(p.vx, p.vy);
  p.st.ticks++;
  const m = v * DT;
  p.st.dist += m;
  const f = v / p.vmax;
  if (v > 7) p.st.sprint += m;
  p.energy = Math.max(0.05, p.energy - (0.0000015 + 0.00019 * f * f * f * f * f + 0.000002 * f + 0.000012 * Math.min(need, lim)) * (1.4 - 0.72 * p.sk.stamina));
  p.wind = clamp(p.wind + (f > 0.78 ? -0.011 * (1.1 - 0.6 * p.sk.stamina) : 0.0052 * (0.74 + 0.6 * p.sk.stamina)), 0, 1);
}

/** How close two men can get, chest to chest. */
const ROOM = 0.65;
/** Moved by somebody else, which makes the step he was taking longer or shorter. */
function shift(p: MP, x: number, y: number): void {
  p.x += x; p.y += y;
  p.st.dist += hyp(p.vx * DT + x, p.vy * DT + y) - hyp(p.vx, p.vy) * DT;
}
/** Two men cannot stand in the same place. They brush past or lean on each other, and the stronger one gives less ground. */
export function bodies(S: MatchState): void {
  const P = S.P;
  for (let i = 0; i < 22; i++) {
    const p = P[i]!;
    if (p.off) continue;
    for (let j = i + 1; j < 22; j++) {
      const q = P[j]!;
      let dx = q.x - p.x, dy = q.y - p.y;
      if (q.off || dx > ROOM || dx < -ROOM || dy > ROOM || dy < -ROOM) continue;
      let d = hyp(dx, dy);
      if (d >= ROOM) continue;
      // exactly on top of each other: one goes up the pitch and one down it
      if (d < 0.01) { dx = p.x < W / 2 ? 1 : -1; dy = 0; d = 1; }
      const ux = dx / d, uy = dy / d, give = Math.min(0.2, (ROOM - Math.min(d, ROOM)) * 0.5 || ROOM * 0.25);
      const a = p.down > S.tick ? 9 : 0.5 + p.sk.strength, b = q.down > S.tick ? 9 : 0.5 + q.sk.strength, pg = b / (a + b), qg = a / (a + b);
      shift(p, -ux * give * pg, -uy * give * pg); shift(q, ux * give * qg, uy * give * qg);
      const into = (p.vx - q.vx) * ux + (p.vy - q.vy) * uy;
      if (into > 0) { const k = into * 0.6; p.vx -= ux * k * pg; p.vy -= uy * k * pg; q.vx += ux * k * qg; q.vy += uy * k * qg; }
    }
  }
}

export function turn(p: MP, to: number, rate = 0.75): void {
  let d = to - p.face;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  p.face += clamp(d, -rate, rate);
}
