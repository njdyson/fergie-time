import { type MP } from './types.ts';
import { DT, clamp, hyp } from './pitch.ts';

/** Top speed right now. */
export function refreshLegs(p: MP): void {
  p.vmax = (7.42 + 1.45 * p.sk.pace) * (0.86 + 0.14 * p.energy) * (0.9 + 0.1 * p.wind) * (1 - 0.35 * p.hurt);
}

/** Bodies have mass: nobody turns on a sixpence at full tilt. */
export function move(p: MP, holdBall: boolean): void {
  const dx = p.tx - p.x, dy = p.ty - p.y;
  const d = hyp(dx, dy);
  const acc = (4.5 + 1.55 * p.sk.accel) * (0.75 + 0.25 * p.energy);
  const brake = acc * 1.45;
  let want = p.vmax * p.urg * (holdBall ? 0.62 + 0.2 * p.sk.dribbling : 1);
  want = Math.min(want, Math.sqrt(2 * brake * 0.8 * d), d / DT);
  if (d < 0.15) want = 0;
  const wx = d > 1e-6 ? (dx / d) * want : 0, wy = d > 1e-6 ? (dy / d) * want : 0;
  let ax = wx - p.vx, ay = wy - p.vy;
  const need = hyp(ax, ay);
  const slowing = want < hyp(p.vx, p.vy);
  const lim = (slowing ? brake : acc) * (0.97 + 0.11 * p.sk.agility) * DT;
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
  p.energy = Math.max(0.05, p.energy - (0.0000035 + 0.000095 * f * f * f * f * f + 0.000004 * f + 0.000016 * Math.min(need, lim)) * (1.4 - 0.72 * p.sk.stamina));
  p.wind = clamp(p.wind + (f > 0.78 ? -0.011 * (1.1 - 0.6 * p.sk.stamina) : 0.0052 * (0.74 + 0.6 * p.sk.stamina)), 0, 1);
}

export function turn(p: MP, to: number, rate = 0.75): void {
  let d = to - p.face;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  p.face += clamp(d, -rate, rate);
}
