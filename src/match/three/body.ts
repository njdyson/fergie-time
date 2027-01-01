/**
 * One man's body at one moment: where his joints are, worked out from how fast
 * he is going, where he is in his stride and what he is doing to the ball.
 *
 * A foot on the ground goes backwards under him exactly as fast as he goes
 * forwards, so boots do not skate. Everything else hangs off that.
 *
 * Inside here a point is [forwards, up, to his right], in metres from the spot
 * he is standing on. What comes out is in the stadium's own space: x along the
 * pitch, y up, z across it.
 */
import { clamp } from '../../engine/pitch.ts';
import { cycle, type Motion, type Move, type Where } from './motion.ts';

type V = [number, number, number];
/** Joints, three numbers each. Left comes before right. */
export const J = { hips: 0, neck: 1, head: 2, hip: 3, knee: 5, ankle: 7, toe: 9, shoulder: 11, elbow: 13, hand: 15 } as const;
export interface Body {
  here: boolean;
  at: Float32Array;
  /** which way chest, hips and face point, and the top of the head */
  chest: V; pelvis: V; look: V; crown: V;
}
export const makeBody = (): Body => ({ here: false, at: new Float32Array(17 * 3), chest: [1, 0, 0], pelvis: [1, 0, 0], look: [1, 0, 0], crown: [0, 1, 0] });

const THIGH = 0.45, SHIN = 0.43, UPPER = 0.29, FORE = 0.27, TAU = Math.PI * 2;
const ease = (k: number): number => { const x = clamp(k, 0, 1); return x * x * (3 - 2 * x); };
const mix = (a: number, b: number, k: number): number => a + (b - a) * k;
const blend = (a: V, b: V, k: number): V => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];
const plus = (a: V, b: V, k = 1): V => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const unit = (a: V): V => { const d = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / d, a[1] / d, a[2] / d]; };
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** Through a list of [when, where] smoothly. */
function path(keys: Array<[number, V]>, t: number): V {
  let k = 0; while (k + 2 < keys.length && keys[k + 1]![0] <= t) k++;
  const a = keys[k]!, b = keys[k + 1]!;
  return blend(a[1], b[1], ease((t - a[0]) / (b[0] - a[0])));
}
/** The joint between two bones, bending towards `pole`. If the far end is out of reach it is brought in. */
function bend(a: V, b: V, l1: number, l2: number, pole: V): [V, V] {
  let d: V = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], n = Math.hypot(d[0], d[1], d[2]) || 1e-6;
  const most = (l1 + l2) * 0.997;
  d = [d[0] / n, d[1] / n, d[2] / n];
  if (n > most) { n = most; b = plus(a, d, n); }
  n = Math.max(n, Math.abs(l1 - l2) + 0.02);
  const c = (l1 * l1 + n * n - l2 * l2) / (2 * n), h = Math.sqrt(Math.max(0, l1 * l1 - c * c)), dot = pole[0] * d[0] + pole[1] * d[1] + pole[2] * d[2], u = unit([pole[0] - d[0] * dot, pole[1] - d[1] * dot, pole[2] - d[2] * dot]);
  return [plus(plus(a, d, c), u, h), b];
}

const w: Where = { here: false, x: 0, y: 0, face: 0, phase: 0, v: 0, vx: 0, vy: 0, af: 0, ar: 0 };
const ball: [number, number, number] = [0, 0, 0];

/** `tall` is his height in metres; `id` is anything fixed about him, so that two men do not celebrate alike. */
export function pose(mo: Motion, i: number, t: number, tall: number, id: number, out: Body): Body {
  mo.man(i, t, w); out.here = w.here;
  if (!w.here) return out;
  const size = tall / 1.8, c = Math.cos(w.face), s = Math.sin(w.face), { v } = w, keeper = i % 11 === 0;
  const into = (x: number, y: number, z: number): V => [((x - w.x) * c + (y - w.y) * s) / size, z / size, (-(x - w.x) * s + (y - w.y) * c) / size];
  mo.ball(t, ball);
  const b = into(ball[0], ball[1], ball[2]), away = Math.hypot(b[0], b[2]), m = mo.move(i, t), tau = m ? (t - m.t) / 10 : 0, mood = mo.mood(i, t), since = mood ? t - mo.party(t)!.t : 0;
  const met = m ? into(m.x, m.y, m.z) : b, run = clamp((v - 1.6) / 5, 0, 1);

  // ── Hips and back
  let lean = 0.05 + run * 0.16 + clamp(w.af * 0.035, -0.22, 0.3), tip = clamp(w.ar * 0.035, -0.28, 0.28), twist = 0, up = 0.9 - run * 0.035, hop = 0;
  const alert = !mood && v < 2.4 && away < 28 ? (1 - v / 2.4) * (keeper ? 1 : 0.55) : 0;
  up -= alert * 0.1; lean += alert * 0.24;
  // down on every step, and off the ground between them at speed
  up += Math.cos(TAU * 2 * (w.phase - 0.12)) * -0.028 * Math.min(1, v / 2);

  // ── Legs: the stride
  const T = cycle(v), L = 0.92 * (1 - Math.exp(-v / 0.7)), down = clamp(v > 0.05 ? L / v / T : 0.7, 0.16, 0.64), mf = v > 0.05 ? (w.vx * c + w.vy * s) / v : 1, mr = v > 0.05 ? (-w.vx * s + w.vy * c) / v : 0;
  const stance = mix(0.1, 0.065, run) + alert * (keeper ? 0.14 : 0.08), feet: V[] = [], toes: number[] = [];
  for (const q of [0, 1]) {
    const f = (((w.phase + q * 0.5) % 1) + 1) % 1, side = q ? 1 : -1;
    let along: number, lift = 0.075, toe = 0;
    if (f < down) { const k = f / down; along = L * (0.42 - k) / size; const roll = Math.max(0, (k - 0.55) / 0.45) * Math.min(1, v / 1.5); lift += roll * roll * 0.13; toe = -roll * 0.75 + (k < 0.15 && v < 3 ? (0.15 - k) * 1.4 * Math.min(1, v) : 0); }
    else {
      const k = (f - down) / (1 - down), e = ease(k); along = (L * (-0.58 + e) + Math.sin(Math.PI * k) * k * 0.16 * run) / size;
      lift += Math.sin(Math.PI * Math.pow(k, 0.6)) * mix(0.07, 0.44, run) * Math.min(1, v / 0.8) + (1 - k) * (1 - k) * 0.13 * Math.min(1, v / 1.5); toe = mix(-0.75 * Math.min(1, v / 1.5), run < 0.4 ? 0.2 : 0, e);
    }
    feet.push([along * mf, lift, along * mr + side * stance]); toes.push(toe);
  }

  // ── Arms: against the legs
  const swing = Math.sin(TAU * (w.phase + 0.1)) * Math.min(1, v / 1.2), arms: V[] = [0, 1].map((q): V => {
    const side = q ? 1 : -1, a = -side * swing * mix(0.35, 0.95, run), fold = mix(0.35, 1.75, Math.min(1, run * 1.6)) + alert * 0.7 + Math.max(0, a) * 0.4;
    const ua = a - run * 0.25 + alert * 0.25, x = Math.sin(ua) * UPPER + Math.sin(ua + fold) * FORE, y = -Math.cos(ua) * UPPER - Math.cos(ua + fold) * FORE;
    return [x, y, side * (0.07 + alert * 0.16 - run * 0.1 * Math.max(0, x) * 2)];
  });
  const reach: V[] = [[0, -0.5, 0], [0, -0.5, 0]], grip = [0, 0]; // where a hand has to be, measured from the ground, and how firmly
  const hold = (p: V, k: number, wide = 0.11): void => { for (const q of [0, 1]) { reach[q] = [p[0] - 0.02, p[1], p[2] + (q ? wide : -wide)]; grip[q] = k; } };
  twist = swing * 0.16 * (0.4 + run);

  // ── With the ball in his hands
  const held = mo.hands(t) === i;
  if (held && !(m && (m.kind === 'dive' || m.kind === 'gather') && tau < 1.6)) hold([0.3, 1.16, 0], 1);

  let roll = 0, flat = 0, legsOut = 0;

  // ── What he is doing to the ball
  if (m) switch (m.kind) {
    case 'kick': {
      const q = m.side > 0 ? 1 : 0, o = 1 - q, big = clamp((m.power - 7) / 17, 0, 1), k = ease((tau + 0.36) / 0.16) * ease((0.45 - tau) / 0.24), hit: V = [met[0] - 0.1, Math.max(0.1, met[1] + 0.02), met[2]];
      const at = path([[-0.36, feet[q]!], [-0.13, [-0.34 - 0.34 * big, 0.3 + 0.42 * big, m.side * 0.16]], [0, hit], [0.13, [0.5 + 0.28 * big, 0.3 + 0.62 * big + met[1] * 0.4, m.side * (0.08 - 0.2 * big)]], [0.45, [0.18, 0.12, m.side * 0.1]]], tau);
      feet[q] = blend(feet[q]!, at, k); toes[q] = mix(toes[q]!, -0.7, k);
      // the other foot is planted beside the ball and he goes over it
      const plant = ease((tau + 0.22) / 0.1) * ease((0.24 - tau) / 0.14); feet[o] = blend(feet[o]!, [met[0] - 0.1, 0.075, met[2] - m.side * 0.26], plant); toes[o] = mix(toes[o]!, 0, plant);
      lean += k * (tau < 0 ? -0.12 * big : 0.1); tip -= k * m.side * 0.2 * big; twist += k * m.side * mix(0.5, -0.45, ease((tau + 0.13) / 0.26)) * (0.3 + big * 0.7); up -= k * 0.035;
      arms[o] = blend(arms[o]!, path([[-0.36, arms[o]!], [-0.1, [-0.2, 0.02, (o ? 1 : -1) * 0.5]], [0.14, [0.34, -0.1, (o ? 1 : -1) * 0.2]], [0.45, arms[o]!]], tau), k * (0.35 + big * 0.65));
      arms[q] = blend(arms[q]!, path([[-0.36, arms[q]!], [-0.1, [0.25, -0.25, m.side * 0.3]], [0.14, [-0.35, -0.2, m.side * 0.4]], [0.45, arms[q]!]], tau), k * (0.35 + big * 0.65));
      break;
    }
    case 'head': {
      const need = clamp(m.z / size - 1.66, -0.35, 0.85), air = Math.sqrt((2 * Math.max(0.04, need)) / 9.81), k = ease((tau + 0.5) / 0.25) * ease((0.5 - tau) / 0.25);
      if (need > 0.04 && Math.abs(tau) < air) hop = need * (1 - (tau / air) ** 2);
      else up -= 0.17 * ease(1 - Math.abs(Math.abs(tau) - air - 0.07) / 0.14);
      if (need < 0) up += need * 0.8 * k;
      const snap = path([[-0.5, [0, 0, 0]], [-0.1, [-0.3, 0, 0]], [0.07, [0.42, 0, 0]], [0.5, [0, 0, 0]]], tau)[0]; lean = mix(lean, 0.06, k) + snap;
      if (hop > 0) { const h = hop / Math.max(0.05, need); feet[0] = blend(feet[0]!, [-0.28, 0.32, -0.11], h * 0.9); feet[1] = blend(feet[1]!, [-0.12, 0.17, 0.11], h * 0.9); toes[0] = toes[1] = -0.8 * h; }
      for (const q of [0, 1]) arms[q] = blend(arms[q]!, [0.22 - snap * 0.9, 0.02, (q ? 1 : -1) * 0.34], k);
      break;
    }
    case 'trap': { const q = m.side > 0 ? 1 : 0, k = ease(1 - Math.abs(tau) / 0.25); feet[q] = blend(feet[q]!, [met[0] - 0.12, clamp(met[1], 0.12, 0.75), met[2]], k); toes[q] = mix(toes[q]!, 0.25, k); up -= 0.04 * k; for (const z of [0, 1]) arms[z] = blend(arms[z]!, [0.05, -0.28, (z ? 1 : -1) * 0.36], k * 0.7); break; }
    case 'chest': { const k = ease(1 - Math.abs(tau) / 0.33); lean -= 0.38 * k; up -= 0.07 * k; for (const z of [0, 1]) arms[z] = blend(arms[z]!, [-0.12, -0.16, (z ? 1 : -1) * 0.46], k); break; }
    case 'lunge': {
      const q = m.side > 0 ? 1 : 0, k = ease((tau + 0.25) / 0.2) * ease((0.45 - tau) / 0.3);
      feet[q] = blend(feet[q]!, [Math.min(0.95, met[0] - 0.05), 0.1, met[2]], k); toes[q] = mix(toes[q]!, 0.3, k); feet[1 - q] = blend(feet[1 - q]!, [-0.42, 0.12, -m.side * 0.12], k);
      up -= 0.27 * k; lean += 0.16 * k; for (const z of [0, 1]) arms[z] = blend(arms[z]!, [-0.1, -0.12, (z ? 1 : -1) * 0.5], k); break;
    }
    case 'throw': {
      // over the head with both hands, arched back, then through it
      const k = ease((tau + 1.6) / 0.5) * ease((0.4 - tau) / 0.25), p = path([[-1.6, [0.3, 1.0, 0]], [-1, [0.05, 2.0, 0]], [-0.2, [-0.24, 1.96, 0]], [0, [0.2, 2.1, 0]], [0.16, [0.5, 1.5, 0]], [0.4, [0.3, 1.0, 0]]], tau);
      hold(p, k); lean += k * path([[-1.6, [0, 0, 0]], [-0.2, [-0.34, 0, 0]], [0.1, [0.2, 0, 0]], [0.4, [0, 0, 0]]], tau)[0]; feet[1] = blend(feet[1]!, [-0.28, 0.1, 0.1], k * ease(tau + 1)); break;
    }
    case 'gather': {
      const k = ease((tau + 0.4) / 0.3) * ease((0.6 - tau) / 0.3), low = clamp(1 - met[1] / 0.9, 0, 1), need = clamp(met[1] - 2.05, 0, 0.6);
      up -= 0.42 * low * k; lean += 0.75 * low * k; hop = need * Math.max(0, 1 - (tau / 0.3) ** 2); hold(tau <= 0 || !m.got ? [met[0], met[1] - (m.got ? 0 : 0.15), met[2]] : blend(met, [0.3, 1.16, 0], held ? ease(tau / 0.5) : 0), k);
      if (held && tau > 0) { grip[0] = grip[1] = 1; }
      break;
    }
    case 'dive': {
      // off one foot, flat out at the ball, down on his side, then up again
      const go = ease((tau + 0.42) / 0.4), rise = ease((tau - 1.35) / 0.85), hp = clamp(met[1] - Math.cos(m.tilt) * 1.15, 0.3, 1.15), land = ease((tau - 0.02) / 0.3);
      roll = mix(m.tilt * go, 1.5, land) * (1 - rise); flat = Math.min(go, 1 - rise); legsOut = m.side;
      up = mix(mix(up, hp, go), 0.2, land) * (1 - rise) + up * rise; lean *= 1 - flat; tip = 0; twist = 0;
      const ground: V = [0.16, 0.13, m.side * 0.95], far: V = m.got ? met : blend([0.1, hp + 0.2, m.side * 0.9], met, 0.8);
      const k = ease((tau + 0.34) / 0.26) * (1 - rise), to = tau <= 0 ? far : blend(far, ground, land); hold(to, k, 0.1); reach[0]![1] += 0.05; reach[1]![1] += 0.05;
      if (held && rise > 0) hold(blend(to, [0.3, 1.16, 0], rise), 1);
      break;
    }
    case 'fall': {
      const go = ease((tau + 0.1) / 0.45), rise = ease((tau - 2.2) / 1); roll = 0; flat = go * (1 - rise); up = mix(up, 0.24, flat); lean = mix(lean, 1.32, flat); legsOut = 0;
      for (const q of [0, 1]) { feet[q] = blend(feet[q]!, [-0.72 - q * 0.08, 0.1 + 0.28 * q * Math.max(0, 1 - tau), (q ? 1 : -1) * 0.14], flat); toes[q] = mix(toes[q]!, -1.3, flat); reach[q] = [0.72, 0.07, (q ? 1 : -1) * 0.3]; grip[q] = flat; }
      break;
    }
  }

  // ── A goal
  if (mood === 1 && !(m && m.kind === 'dive')) {
    const k = ease(since / 6), hero = mo.party(t)!.hero === i, style = id % 4, beat = Math.sin(t * 1.15 + id);
    if (hero && style === 0) { for (const q of [0, 1]) arms[q] = blend(arms[q]!, [-0.05, 0.1 + 0.07 * beat * (q ? 1 : -1), (q ? 1 : -1) * 0.56], k); tip += 0.12 * beat * k; }
    else if (hero && style === 1 && since > 24) {
      // on his knees
      const d = ease((since - 24) / 5); up = mix(up, 0.5, d); lean = mix(lean, -0.22, d); flat = d; for (const q of [0, 1]) { feet[q] = [mix(feet[q]![0], -0.42, d), mix(feet[q]![1], 0.09, d), (q ? 1 : -1) * 0.16]; toes[q] = mix(toes[q]!, -1.45, d); arms[q] = blend(arms[q]!, [-0.05, 0.2, (q ? 1 : -1) * 0.54], k); }
    } else if (style === 2 || (!hero && style === 1)) { const q = id % 2; arms[q] = blend(arms[q]!, [0.12, 0.34 + 0.17 * Math.max(0, beat), (q ? 1 : -1) * 0.1], k); }
    else for (const q of [0, 1]) arms[q] = blend(arms[q]!, [0.1, 0.5 + 0.05 * beat, (q ? 1 : -1) * 0.18], k);
    if (v < 1.6 && !flat) hop = Math.max(hop, Math.abs(Math.sin(t * 0.52 + id)) * 0.2 * k);
    lean -= 0.1 * k;
  } else if (mood === 2 && !flat) {
    const k = ease((since - 4) / 8), kind = id % 3; lean += 0.1 * k;
    for (const q of [0, 1]) { if (kind === 0) { reach[q] = [0.04, 1.69, (q ? 1 : -1) * 0.13]; grip[q] = k; } else if (kind === 1) { reach[q] = [0.06, 0.99, (q ? 1 : -1) * 0.2]; grip[q] = k; } }
  }

  // ── Put him together
  const side = m?.side ?? 1, U0: V = [0, Math.cos(roll), Math.sin(roll) * (roll ? side : 1)], R0: V = cross([1, 0, 0], U0);
  const hips: V = [0, up + hop, 0], lf = Math.sin(lean), lu = Math.cos(lean), U: V = unit(plus([lf, U0[1] * lu, U0[2] * lu], R0, Math.sin(tip))), F0: V = unit([lu, -U0[1] * lf, -U0[2] * lf]), R1: V = cross(F0, U), F: V = unit(plus([F0[0] * Math.cos(twist), F0[1] * Math.cos(twist), F0[2] * Math.cos(twist)], R1, Math.sin(twist))), R: V = cross(F, U);
  const neck = plus(hips, U, 0.56), pel: V = unit(plus([1, 0, 0], R0, -twist * 0.5)), pr = cross(pel, U0);
  const at = out.at, put = (j: number, p: V): void => { const x = p[0] * size, y = Math.max(0.03, p[1] * size), z = p[2] * size; at[j * 3] = w.x + x * c - z * s; at[j * 3 + 1] = y; at[j * 3 + 2] = w.y + x * s + z * c; };
  const world = (p: V, o: V): void => { o[0] = p[0] * c - p[2] * s; o[1] = p[1]; o[2] = p[0] * s + p[2] * c; };

  // eyes on the ball, as far as a neck will turn
  const headAt = plus(plus(neck, unit(blend(U, U0, 0.45)), 0.15), F, 0.022), see: V = mood === 2 && id % 3 === 2 ? [1, 1.1, 0] : mood ? [1, headAt[1] + 0.1, 0] : b;
  let g = unit([see[0] - headAt[0], (see[1] - headAt[1]) * 0.8, see[2] - headAt[2]]);
  const ahead = g[0] * F[0] + g[1] * F[1] + g[2] * F[2]; if (ahead < 0.35) g = unit(plus(g, F, 0.35 - ahead + 0.55));
  const hr = cross(g, unit(blend(U, U0, 0.6))), crown = unit(cross(hr, g));

  put(J.hips, hips); put(J.neck, neck); put(J.head, headAt); world(F, out.chest); world(pel, out.pelvis); world(g, out.look); world(crown, out.crown);
  for (const q of [0, 1]) {
    const sd = q ? 1 : -1, hip = plus(plus(hips, pr, sd * 0.095), U0, -0.03);
    let foot: V = [feet[q]![0], feet[q]![1] + hop * (hop > 0 ? 1 : 0), feet[q]![2]];
    if (legsOut) { // trailing behind him in the air and along the ground
      const near = sd === legsOut, o = plus(plus(plus(hips, U0, near ? -0.8 : -0.66), [1, 0, 0], near ? -0.1 : 0.22), R0, sd * 0.1); foot = blend(foot, [o[0], Math.max(0.08, o[1]), o[2]], flat);
    }
    const [knee, ankle] = bend(hip, foot, THIGH, SHIN, legsOut && flat > 0.3 ? [1, 0.1, 0] : unit([pel[0], mix(0.05, -0.6, m?.kind === 'fall' || (mood === 1 && flat) ? flat : 0), pel[2] + sd * 0.12]));
    const sh: V = unit([ankle[0] - knee[0], ankle[1] - knee[1], ankle[2] - knee[2]]), tp = toes[q]!, level: V = [pel[0] * Math.cos(tp), Math.sin(tp), pel[2] * Math.cos(tp)], square = unit(plus(cross(cross(sh, [1, 0, 0]), sh), [0, 0, 0])), way = unit(blend(level, square, legsOut || (flat > 0.3 && mood !== 1) ? flat * 0.8 : 0));
    put(J.hip + q, hip); put(J.knee + q, knee); put(J.ankle + q, ankle); put(J.toe + q, plus(ankle, [way[0] * 0.19, way[1] * 0.19 - 0.035 * (1 - flat), way[2] * 0.19]));
    const shoulder = plus(plus(neck, R, sd * 0.178), U, -0.07), a = arms[q]!, free = plus(plus(plus(shoulder, F, a[0]), U, a[1]), R, a[2]), want = blend(free, [reach[q]![0], reach[q]![1], reach[q]![2]], grip[q]!);
    const high = clamp((want[1] - shoulder[1]) * 2, 0, 1), [elbow, hand] = bend(shoulder, want, UPPER, FORE, unit(plus(plus(plus([0, 0, 0], F, mix(-0.9, 0.25, high)), U, mix(-0.5, -0.1, high)), R, sd * mix(0.35, 1, high))));
    put(J.shoulder + q, shoulder); put(J.elbow + q, elbow); put(J.hand + q, hand);
  }
  return out;
}
export type { Move };
