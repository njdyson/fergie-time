import type { BallState, MatchState } from './types.ts';
import { DRAG, DT, G, H, ROLL_A, ROLL_B, W, airLaunch, hyp } from './pitch.ts';

export function newBall(): BallState {
  return {
    x: W / 2, y: H / 2, z: 0, vx: 0, vy: 0, vz: 0, curl: 0, own: -1, last: -1, lastSide: 0,
    kicker: -1, kickedAt: -999, kind: '', target: -1, fromX: W / 2, fromY: H / 2,
    offs: 0, xg: 0, p: 0, hands: 0, sp: -1, touched: -1, toucher: -1, touchAt: 0, touchFor: 0, knock: 0, touchDir: 0,
  };
}

interface Body { x: number; y: number; z: number; vx: number; vy: number; vz: number; curl: number }

export function integrate(b: Body): void {
  if (b.z > 0.001 || b.vz > 0.01) {
    const sp = Math.sqrt(b.vx * b.vx + b.vy * b.vy + b.vz * b.vz);
    const k = DRAG * sp;
    const ax = -k * b.vx - b.curl * b.vy;
    const ay = -k * b.vy + b.curl * b.vx;
    const az = -G - k * b.vz;
    b.x += b.vx * DT + 0.5 * ax * DT * DT;
    b.y += b.vy * DT + 0.5 * ay * DT * DT;
    b.z += b.vz * DT + 0.5 * az * DT * DT;
    b.vx += ax * DT;
    b.vy += ay * DT;
    b.vz += az * DT;
    if (b.z <= 0) {
      b.z = 0;
      const vz = -b.vz * 0.56;
      b.vx *= 0.76; b.vy *= 0.76;
      b.vz = vz > 1.1 ? vz : 0;
      b.curl *= 0.3;
    }
  } else {
    b.z = 0; b.vz = 0;
    const v = hyp(b.vx, b.vy);
    if (v < 0.12) { b.vx = 0; b.vy = 0; return; }
    const nv = Math.max(0, v - (ROLL_A + ROLL_B * v * v) * DT);
    const m = (v + nv) * 0.5 / v;
    b.x += b.vx * DT * m;
    b.y += b.vy * DT * m;
    b.vx *= nv / v;
    b.vy *= nv / v;
  }
}

const tmp: Body = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, curl: 0 };
const PATH_MAX = 55;

/** Where a free ball is going. Everyone on the pitch reads this, some better than others. */
export function predict(S: MatchState): void {
  const b = S.ball, P = S.path;
  tmp.x = b.x; tmp.y = b.y; tmp.z = b.z; tmp.vx = b.vx; tmp.vy = b.vy; tmp.vz = b.vz; tmp.curl = b.curl;
  P.from = S.tick;
  P.x.length = 0; P.y.length = 0; P.z.length = 0;
  let k = 0;
  for (; k < PATH_MAX; k++) {
    P.x.push(tmp.x); P.y.push(tmp.y); P.z.push(tmp.z);
    if (tmp.x < -1.5 || tmp.x > W + 1.5 || tmp.y < -1.5 || tmp.y > H + 1.5) { k++; break; }
    integrate(tmp);
  }
  P.n = k;
}

/** Launch velocity that lands on a point after T seconds at height z1, correcting for drag. */
export function loft(dx: number, dy: number, T: number, z0: number, z1: number): { vh: number; vz: number } {
  const d = hyp(dx, dy);
  let vh = airLaunch(d, T);
  let vz = (z1 - z0) / T + 0.5 * G * T;
  const n = Math.max(1, Math.round(T / DT));
  for (let it = 0; it < 2; it++) {
    tmp.x = 0; tmp.y = 0; tmp.z = z0 + 0.002; tmp.vx = vh; tmp.vy = 0; tmp.vz = vz; tmp.curl = 0;
    let i = 0;
    for (; i < n; i++) {
      const pz = tmp.z;
      integrate(tmp);
      if (tmp.z <= 0 && pz > 0) { i++; break; }
    }
    vh *= Math.min(1.25, Math.max(0.8, d / Math.max(0.5, tmp.x)));
    vz += (z1 - tmp.z) / T * 0.9 + (n - i) * DT * G * 0.45;
  }
  return { vh, vz };
}
