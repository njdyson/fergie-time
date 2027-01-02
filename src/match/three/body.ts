/**
 * One man's body at one moment: where his joints are, worked out from how fast
 * he is going, where he is in his stride and what he is doing to the ball.
 *
 * How he walks, runs, stands, kicks and jumps comes from recordings of real
 * people (recorded.ts). Dives, tackles, throws and celebrations are made here.
 * A foot on the ground goes backwards under him exactly as fast as he goes
 * forwards, so boots do not skate.
 *
 * Inside here a point is [forwards, up, to his right], in metres from the spot
 * he is standing on. What comes out is in the stadium's own space: x along the
 * pitch, y up, z across it.
 */
import { clamp } from '../../engine/pitch.ts';
import { planted, AT, cycle, into as towards, leap, mirror, moment, ready, stand, stride, strike } from './recorded.ts';
import { angle, CLOSE, JOLT, type Motion, type Move, REF, type Rub, SLIDE, type Where } from './motion.ts';

type V = [number, number, number];
/** Joints, three numbers each. Left comes before right. */
export const J = { hips: 0, neck: 1, head: 2, hip: 3, knee: 5, ankle: 7, toe: 9, shoulder: 11, elbow: 13, hand: 15 } as const;
export interface Body {
  here: boolean;
  at: Float32Array;
  /** which way chest, hips and face point, and the top of the head */
  chest: V; pelvis: V; look: V; crown: V;
  /** for each hand: which way his fingers point, which way his palm faces, and how much that matters. Left alone, a hand carries on from the arm */
  palm: Float32Array;
  /** how far each hand is closed: 0 is open, about 1 is a fist */
  curl: Float32Array;
  /** which way each kneecap faces. A knee is a hinge, so thigh and shin both turn with it */
  knees: [V, V];
  /** an assistant's flag: which hand it is in, or -1, and which way it points */
  flag: { hand: number; way: V; at: V };
  /** the middle of a ball between his hands */
  held: V;
  /** his face: smile (or the other thing), mouth open, eyes shut, frown */
  mien: [number, number, number, number];
  /** how far his eyes are turned past where his head points: to his right, and up */
  eyes: [number, number];
}
export const makeBody = (): Body => ({ here: false, at: new Float32Array(17 * 3), chest: [1, 0, 0], pelvis: [1, 0, 0], look: [1, 0, 0], crown: [0, 1, 0], palm: new Float32Array(14), curl: new Float32Array(2), knees: [[1, 0, 0], [1, 0, 0]], flag: { hand: -1, way: [0, -1, 0], at: [0, 0, 0] }, held: [0, 0, 0], mien: [0, 0, 0, 0], eyes: [0, 0] });

const THIGH = 0.45, SHIN = 0.43, UPPER = 0.275, FORE = 0.268;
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
function bend(a: V, b: V, l1: number, l2: number, pole: V): [V, V, V] {
  let d: V = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], n = Math.hypot(d[0], d[1], d[2]) || 1e-6;
  const most = (l1 + l2) * 0.997;
  d = [d[0] / n, d[1] / n, d[2] / n];
  if (n > most) { n = most; b = plus(a, d, n); }
  n = Math.max(n, Math.abs(l1 - l2) + 0.02);
  const c = (l1 * l1 + n * n - l2 * l2) / (2 * n), h = Math.sqrt(Math.max(0, l1 * l1 - c * c)), dot = pole[0] * d[0] + pole[1] * d[1] + pole[2] * d[2], u = unit([pole[0] - d[0] * dot, pole[1] - d[1] * dot, pole[2] - d[2] * dot]);
  return [plus(plus(a, d, c), u, h), b, u];
}

/** Which way a boot can point, given the shin above it (`sh`, pointing down) and the way his kneecap faces: an ankle bends a long way down, not far up, and hardly sideways. */
function ankled(way: V, sh: V, cap: V, up: number, floor: number): V {
  for (let n = 0; n < 4; n++) { way = jointed(way[1] < floor ? unit([way[0], floor * Math.hypot(way[0], way[2]), way[2]]) : way, sh, cap, up); if (way[1] >= floor) break; } // and not through the grass
  return way;
}
function jointed(way: V, sh: V, cap: V, up: number): V {
  const on = cap[0] * sh[0] + cap[1] * sh[1] + cap[2] * sh[2], f = unit(plus(cap, sh, -on)), s = cross(sh, f), dot = (a: V): number => way[0] * a[0] + way[1] * a[1] + way[2] * a[2];
  const a = clamp(Math.atan2(dot(sh), dot(f)), -up, 0.95), b = clamp(Math.asin(clamp(dot(s), -1, 1)), -0.5, 0.5), k = Math.cos(b);
  return plus(plus(plus([0, 0, 0], f, Math.cos(a) * k), sh, Math.sin(a) * k), s, Math.sin(b));
}

/** A boot up at the height of his hips needs the knee in front of it. */
const high = (y: number): number => clamp((y - 0.5) * 2.5, 0, 1);

const w: Where = { here: false, x: 0, y: 0, face: 0, phase: 0, v: 0, vx: 0, vy: 0, af: 0, ar: 0 }, other: Where = { ...w }, then: Where = { ...w };
const rub: Rub = { k: 0, x: 0, y: 0 };
/** how long after the goal the scorer takes off */
const LEAP = 21;
/** him, and what he is turning into */
const Rec = moment(), Q = moment(), K = moment();
const ball: [number, number, number] = [0, 0, 0];
/** from the middle of the ball to the back of a hand on it, and from a wrist to the middle of a palm */
const ROUND = 0.137, PALM = 0.085;
/** where a ball is carried */
const AT_CHEST: V = [0.3, 1.2, 0];

/** `tall` is his height in metres; `id` is anything fixed about him, so that two men do not celebrate alike. */
export function pose(mo: Motion, i: number, t: number, tall: number, id: number, out: Body): Body {
  mo.man(i, t, w); out.here = w.here;
  if (!w.here) return out;
  const size = tall / 1.8, c = Math.cos(w.face), s = Math.sin(w.face), { v } = w, keeper = i % 11 === 0;
  const into = (x: number, y: number, z: number): V => [((x - w.x) * c + (y - w.y) * s) / size, z / size, (-(x - w.x) * s + (y - w.y) * c) / size];
  const on = mo.watch(t, ball), b = into(ball[0], ball[1], ball[2]), away = Math.hypot(b[0], b[2]), m = mo.move(i, t), sure = mo.sure, tau = m ? (t - m.t) / 10 : 0, mood = mo.mood(i, t), since = mood ? t - mo.party(t)!.t : 0;
  const met = m ? into(m.x, m.y, m.z) : b;

  // ── How he moves, before anything in particular
  const mf = v > 0.05 ? (w.vx * c + w.vy * s) / v : 1, mr = v > 0.05 ? (-w.vx * s + w.vy * c) / v : 0, taking = m !== null && m.from < m.t && tau < 0, alert = !mood && !taking && v < 2.4 ? (1 - v / 2.4) * (keeper ? 1 : 0.6) * ease((32 - away) / 7) : 0;
  stride(v, w.phase, Rec, mf);
  // going sideways or backwards, his feet go that way and his knees still point forwards
  for (const q of AT.feet) { const along = Rec[q]!; Rec[q] = along * mf; Rec[q + 2] = along * mr + Rec[q + 2]! * (1 + 0.5 * Math.abs(mr)); }
  const calm = 1 - ease((v - 0.15) / 0.9);
  if (calm > 0) {
    const secs = t / 10 + id * 3.7, flip = id % 2 === 1;
    stand(id % ready, secs, Q); if (flip) mirror(Q);
    if (alert > 0) { stand(ready, secs, K); if (flip) mirror(K); towards(Q, K, alert); }
    towards(Rec, Q, calm);
  }
  // a boot that is down stays where it came down, however he turns or stops over it
  const swivel = [0, 0];
  if (calm < 1 && !mood) for (const q of [0, 1]) {
    const walk = 1 - ease((v - 1.4) / 1.4), mid = planted(v) + q * 0.5, half = 0.095 + 0.1 * walk, du = angle((w.phase - mid) * Math.PI * 2) / (Math.PI * 2), k0 = (1 - ease((Math.abs(du) - half) / 0.15)) * (1 - calm);
    if (k0 <= 0) continue;
    let when = t - du * cycle(v, mf) * 10; for (let n = 0; n < 2; n++) { mo.man(i, when, then); if (!then.here) break; when -= (then.phase - (w.phase - du)) * cycle(then.v, then.v > 0.05 ? (then.vx * Math.cos(then.face) + then.vy * Math.sin(then.face)) / then.v : 1) * 10; }
    when = clamp(when, t - 9, t + 9); mo.man(i, when, then); if (!then.here || Math.hypot(then.x - w.x, then.y - w.y) > 4) continue;
    const c0 = Math.cos(then.face), s0 = Math.sin(then.face), go = Math.max(then.v, 0.05), f = (then.vx * c0 + then.vy * s0) / go, g = (-then.vx * s0 + then.vy * c0) / go;
    stride(then.v, then.phase, K, then.v > 0.05 ? f : 1); const o = AT.feet[q]!, x = K[o]! * f * size, z = (K[o]! * g + K[o + 2]! * (1 + 0.5 * Math.abs(g))) * size, down = into(then.x + x * c0 - z * s0, then.y + x * s0 + z * c0, 0), dx = down[0] - Rec[o]!, dz = down[2] - Rec[o + 2]!, far = Math.hypot(dx, dz), k = k0 * ease((9 - Math.abs(when - t)) / 4) * Math.min(1, 0.55 / (far || 1));
    Rec[o] = Rec[o]! + dx * k; Rec[o + 2] = Rec[o + 2]! + dz * k; swivel[q] = clamp(angle(then.face - w.face) * k, -0.55, 0.55);
  }
  /** seconds before and after the ball is met that a kick or a header has hold of him, and what it makes of him */
  let ours = 0;
  if (m?.kind === 'kick') {
    const big = clamp((m.power - 7) / 17, 0, 1); ours = ease((tau + 0.45) / 0.25) * ease((0.6 - tau) / 0.35) * mix(0.45, 1, big) * sure;
    strike(id + m.t, tau, Q); if (m.side < 0) mirror(Q); towards(Rec, Q, ours);
  }
  const need = m?.kind === 'head' ? clamp(m.z / size - 1.66, -0.35, 0.85) : 0, air = Math.sqrt((2 * Math.max(0.04, need)) / 9.81);
  if (m?.kind === 'head' && need > 0.04) { ours = ease((tau + 0.5) / 0.25) * ease((0.5 - tau) / 0.25) * sure; leap(tau * Math.max(1, 0.3 / air), Q); if (id % 2) mirror(Q); towards(Rec, Q, ours * Math.min(1, need / 0.2)); }

  const at3 = (q: number): V => [Rec[q]!, Rec[q + 1]!, Rec[q + 2]!], own = 1 + ((id % 7) - 3) * 0.05; // no two men run quite alike
  // ── Hips and back
  let lean = Math.atan2(Rec[AT.spine]!, Rec[AT.spine + 1]!) + ((id % 5) - 2) * 0.012 + clamp(w.af * 0.03, mf < 0 ? -0.05 : -0.1, 0.24), tip = Math.asin(clamp(Rec[AT.spine + 2]!, -1, 1)) + clamp(w.ar * 0.035, -0.28, 0.28), twist = Rec[AT.chest]! * own, up = Rec[AT.hips + 1]!, hop = 0;
  const turned = Rec[AT.pelvis]!, sit: V = [Rec[AT.hips]!, 0, Rec[AT.hips + 2]!];

  // ── Legs and arms
  const feet: V[] = [at3(AT.feet[0]), at3(AT.feet[1])], toes: number[] = [Rec[AT.toes[0]]!, Rec[AT.toes[1]]!], knees: V[] = [at3(AT.knees[0]), at3(AT.knees[1])], elbows: V[] = [at3(AT.elbows[0]), at3(AT.elbows[1])];
  // standing about, nobody keeps his feet together
  const slow = ease((1 - v) / 0.7) * (0.095 + (id % 4) * 0.012); for (const q of [0, 1]) { const o = q ? 1 : -1, z = feet[q]![2] * o; if (z < slow) feet[q]![2] = o * (z + (slow - z) * Math.min(1, (slow - z) / 0.05)); }
  const arms: V[] = [at3(AT.hands[0]), at3(AT.hands[1])].map((h): V => [h[0] * own, h[1], h[2]]), natural: V[] = [arms[0]!, arms[1]!];
  const reach: V[] = [[0, -0.5, 0], [0, -0.5, 0]], grip = [0, 0]; // where a hand has to be, measured from the ground, and how firmly
const fingers: V[] = [[0, -1, 0], [0, -1, 0]], palms: V[] = [[0, 0, 1], [0, 0, -1]], flatHand = [0, 0], elbowTo: V[] = [[0, 0, 0], [0, 0, 0]];
  /** Both hands on a ball at `p`: fingers along `a`, and round the far side of it from `f`, which is where it is going or coming from. */
  const hold = (p: V, k: number, a: V = [0.93, 0.36, 0], f: V = [-0.36, 0.93, 0], behind = 0.3): void => {
    const along = unit(a), to = unit(plus(f, along, -(f[0] * along[0] + f[1] * along[1] + f[2] * along[2]))); let l = cross(along, to); if (l[2] < 0) l = [-l[0], -l[1], -l[2]];
    for (const q of [0, 1]) { const o = unit(plus(plus([0, 0, 0], to, -behind), l, q ? 1 : -1)); reach[q] = plus(plus(p, o, ROUND), along, -PALM); fingers[q] = along; palms[q] = [-o[0], -o[1], -o[2]]; grip[q] = k; flatHand[q] = k; }
  };

  // ── With the ball in his hands
  const held = mo.hands(t) === i;
  if (held && !(m && (m.kind === 'dive' || m.kind === 'gather') && tau < 1.6)) { const go = m?.punt && tau < 0.1 ? ease((tau + 0.75) / 0.35) : 0; hold(blend(AT_CHEST, [0.44, 1.02, 0], go), m?.punt ? ease((-tau - 0.12) / 0.16) : 1); }

  let roll = 0, flat = 0, legsOut = 0, fist = 0, stretch = 0;
  const splay = [0, 0]; // how far a boot is turned out
  /** One hand flat behind a ball at `p`, or a fist. `to` is the way it is being sent, `along` the way his arm points. */
  const palm = (q: number, p: V, k: number, along: V, to: V, far = ROUND): void => { const a = unit(along), n = unit(plus(to, a, -(to[0] * a[0] + to[1] * a[1] + to[2] * a[2]))); reach[q] = plus(plus(p, n, -far), a, -PALM); fingers[q] = a; palms[q] = n; grip[q] = k; flatHand[q] = k; };

  // ── A keeper waiting for it: knees bent, hands out in front of him
  const set = keeper && !held && !mood && !taking ? alert * ease((30 - away) / 10) * (0.4 + 0.6 * on) * (m ? ease(-tau / 0.4) : 1) : 0;
  if (set > 0) { up -= 0.09 * set; lean += 0.2 * set; for (const q of [0, 1]) { const o = q ? 1 : -1; feet[q]![2] += o * 0.07 * set; arms[q] = blend(arms[q]!, [0.3, -0.27, o * 0.13], set); } }

  // ── Up against somebody: he leans on him, holds him off with the nearer arm and keeps the other one out
  const busy = !m ? 0 : m.kind === 'trap' || (m.kind === 'lunge' && !m.fast) ? 0.5 : m.kind === 'kick' ? Math.max(ours, ease(1 - Math.abs(tau) / 0.5) * sure) : 1, free_ = keeper || held || mood ? 0 : 1 - busy * (m && m.kind !== 'kick' ? sure : 1);
  mo.rub(i, t, rub); const press = rub.k * free_;
  if (press > 0.01) {
    const pf = (rub.x * c + rub.y * s) / size, pr_ = (-rub.x * s + rub.y * c) / size, d = Math.hypot(pf, pr_) || 1, f = pf / d, r = pr_ / d, slow_ = 1 - ease((v - 2) / 3);
    tip += 0.19 * r * press; lean += press * (f > 0 ? 0.1 * f : 0.16 * f * slow_); up -= press * (0.035 + 0.035 * slow_);
    for (const q of [0, 1]) {
      const o = q ? 1 : -1, near = ease((o * r + (id % 2 === q ? 0.3 : -0.1) * (1 - Math.abs(r)) + 0.15) / 0.45), k = press * near * (0.72 + 0.28 * Math.sin(t * 0.3 + id));
      feet[q]![2] += o * 0.05 * press * slow_;
      // the back of a forearm to the side or behind, a hand on the back of a man in front
      const gap = Math.max(0.24, d - 0.2); reach[q] = [f * gap + 0.1 * (1 - Math.abs(f)), f < -0.3 ? 1.02 : 1.16, r * gap + o * 0.07 * Math.abs(f)]; grip[q] = k * 0.85;
      fingers[q] = unit([0.5 + f * 0.3, 0.45, r * 0.5]); palms[q] = f > -0.3 ? [f, 0, r] : [-f, -0.3, -r]; flatHand[q] = k * 0.8;
      arms[q] = blend(arms[q]!, [-0.02, -0.2, o * 0.36], press * (1 - near) * 0.6);
    }
  }
  // ── Knocked off his stride
  const jolt = mood || held ? null : mo.jolt(i, t);
  if (jolt) {
    const u = (t - jolt.t) / 10, k = ease((u + 0.1) / 0.22) * ease((JOLT / 10 - u) / 0.6) * jolt.hard * (1 - busy), f = jolt.x * c + jolt.y * s, r = -jolt.x * s + jolt.y * c;
    lean += 0.34 * f * k + 0.1 * k; tip += 0.3 * r * k; twist += 0.3 * r * k; up -= 0.07 * k;
    for (const q of [0, 1]) { const o = q ? 1 : -1; grip[q] = grip[q]! * (1 - k); flatHand[q] = flatHand[q]! * (1 - k); arms[q] = blend(arms[q]!, [0.14 * o * r + 0.08, -0.08 - 0.1 * o * r, o * 0.46], k * 0.85); }
  }

  // ── What he is doing to the ball
  if (m) switch (m.kind) {
    case 'kick': {
      // the recorded kick, with the boot taken to where this ball is and the other foot planted beside it
      const q = m.side > 0 ? 1 : 0, o = 1 - q, big = clamp((m.power - 7) / 17, 0, 1), sd = m.side;
      // the inside of the boot for a pass, laces for a shot, and for a ball off the ground he leans away and swings round at it
      const soft = ease((15.5 - m.power) / 4) * ease((0.45 - met[1]) / 0.2), lofted = ease((met[1] - 0.38) / 0.32), drive = ease((m.power - 19) / 5) * (1 - lofted), spring = clamp(met[1] - 0.95, 0, 0.35) * Math.max(0, 1 - (tau / 0.3) ** 2) * sure, hit: V = [met[0] - mix(0.1, 0.15, soft), Math.max(0.1, met[1] + 0.02 - spring), met[2] - sd * 0.07 * soft];
      const natural2: V[] = [[...feet[0]!], [...feet[1]!]]; // his feet as recorded
      strike(id + m.t, 0, Q); if (m.side < 0) mirror(Q);
      const near = ease(1 - Math.abs(tau + 0.01) / 0.2) * sure, f = AT.feet[q]!, go: V = blend(feet[q]!, plus(hit, plus([0, 0, 0], plus(at3(f), [Q[f]!, Q[f + 1]!, Q[f + 2]!], -1), ours)), near);
      feet[q] = blend(go, hit, ease(1 - Math.abs(tau) / 0.14) * sure); feet[q]![1] += met[1] * 0.4 * near * ease(tau / 0.12); toes[q] = mix(toes[q]!, mix(-0.6, 0.12, soft), near); splay[q] = sd * 1.05 * soft * ease(1 - Math.abs(tau) / 0.3) * sure;
      const plant = ease((tau + 0.2) / 0.12) * ease((0.2 - tau) / 0.14) * sure; feet[o] = blend(feet[o]!, [met[0] - mix(0.12, 0.3, lofted), 0.077, mix(met[2] - sd * 0.27, -sd * 0.04, lofted)], plant); toes[o] = mix(toes[o]!, 0, plant);
      tip -= near * sd * 0.1 * big;
      if (lofted > 0) { const k = lofted * ease((tau + 0.3) / 0.25) * ease((0.45 - tau) / 0.35) * sure; hop += spring; lean -= 0.42 * k; tip -= sd * 0.26 * k;
        // back and out to the side, round and up through the ball, and down in front of him, wherever he has got to by then
        const at0: V = [Math.max(hit[0], mix(0.3, 0.66, ease((tau + 0.1) / 0.1))), hit[1], clamp(hit[2], -0.3, 0.45)];
        const own = tau > 0 ? natural2[q]! : feet[q]!, w0 = lofted * ease((tau + 0.34) / 0.14) * ease((0.5 - tau) / 0.22) * sure, arc = path([[-0.34, [-0.45, 0.3, sd * 0.2]], [-0.15, [-0.3, mix(0.4, 0.62, lofted), sd * 0.5]], [-0.07, [0.2, mix(0.5, at0[1], 0.3), sd * 0.5]], [0, at0], [0.13, [0.74, at0[1] - 0.1, -sd * 0.08]], [0.45, [0.3, 0.14, sd * 0.1]]], tau);
        feet[q] = blend(blend(natural2[q]!, own, Math.max(1 - lofted, ease(1 - Math.abs(tau) / 0.09))), arc, w0); knees[q] = blend(knees[q]!, path([[-0.34, [0.9, -0.3, sd * 0.2]], [-0.12, [0.85, 0.25, sd * 0.35]], [0, [0.35, 0.9, sd * 0.12]], [0.3, [0.8, 0.5, sd * 0.1]]], tau), w0); twist -= sd * 0.35 * k * clamp(tau / 0.15, -1, 1); arms[o] = blend(arms[o]!, [0.12, -0.06, -sd * 0.48], k * 0.8); arms[q] = blend(arms[q]!, [-0.25, -0.2, sd * 0.36], k * 0.7); }
      // struck so hard that it takes him off the ground, and he comes down on the boot he hit it with
      if (drive > 0 && tau > 0) { const u = (tau - 0.06) / 0.3, j = u > 0 && u < 1 ? 4 * u * (1 - u) : 0; hop += 0.13 * j * drive * sure; feet[o] = blend(feet[o]!, [-0.3, 0.26, -sd * 0.1], j * drive * sure * 0.8); }
      if (drive > 0) lean += 0.14 * drive * ease(1 - Math.abs(tau - 0.06) / 0.26) * sure;
      break;
    }
    case 'head': {
      const k = ours || ease((tau + 0.5) / 0.25) * ease((0.5 - tau) / 0.25) * sure;
      if (need > 0.04 && Math.abs(tau) < air) hop = need * (1 - (tau / air) ** 2) * sure;
      if (need < 0) up += need * 0.8 * k;
      const snap = path([[-0.5, [0, 0, 0]], [-0.1, [-0.3, 0, 0]], [0.07, [0.42, 0, 0]], [0.5, [0, 0, 0]]], tau)[0] * sure * (m.got ? 1 : 0.5); lean = mix(lean, 0.06, k) + snap;
      if (need > 0.04) {
        // up off one foot with the other knee leading, back arched, and then head and legs come through together
        const q = id % 2, o = 1 - q, high = ease(need / 0.25) * ease(1.15 - Math.abs(tau) / air) * sure, rising = ease(-tau / (air * 0.6)), bow = path([[-0.3, [0, 0, 0]], [-0.08, [-0.3, 0, 0]], [0.1, [0.1, 0, 0]], [0.3, [0, 0, 0]]], tau)[0];
        feet[q] = blend(feet[q]!, blend([bow - 0.06, 0.2, (q ? 1 : -1) * 0.13], [0.14, 0.45, (q ? 1 : -1) * 0.12], rising), high); feet[o] = blend(feet[o]!, [bow - 0.1, 0.13, (o ? 1 : -1) * 0.12], high); knees[q] = blend(knees[q]!, [1, 0.2, 0], high); for (const z of [0, 1]) toes[z] = mix(toes[z]!, -0.7, high);
      }
      // elbows out for balance
      for (const q of [0, 1]) arms[q] = blend(arms[q]!, [0.2 - snap * 0.9, -0.04, (q ? 1 : -1) * 0.34], k * 0.75);
      break;
    }
    case 'trap': { const q = m.side > 0 ? 1 : 0, k = ease(1 - Math.abs(tau) / 0.25) * sure; feet[q] = blend(feet[q]!, [met[0] - 0.12, clamp(met[1], 0.12, 0.75), met[2]], k); toes[q] = mix(toes[q]!, 0.25, k); up -= 0.04 * k; for (const z of [0, 1]) arms[z] = blend(arms[z]!, [0.05, -0.28, (z ? 1 : -1) * 0.36], k * 0.7); break; }
    case 'chest': { const k = ease(1 - Math.abs(tau) / 0.33) * sure; lean -= 0.38 * k; up -= 0.07 * k; for (const z of [0, 1]) arms[z] = blend(arms[z]!, [-0.12, -0.16, (z ? 1 : -1) * 0.46], k); break; }
    case 'lunge': {
      if (m.fast) {
        // on the ground on one hip, one leg out at the ball and the other folded under him, a hand down behind
        const q = m.side > 0 ? 1 : 0, o = 1 - q, k = ease((tau + 0.48) / 0.4) * ease((1.2 - tau) / 0.65) * sure, out = ease((tau + 0.32) / 0.28) * ease((0.7 - tau) / 0.45), sd = m.side;
        up = mix(up, 0.23, k); lean = mix(lean, -0.62 + 0.3 * ease((tau - 0.3) / 0.5), k); tip = mix(tip, -sd * 0.3, k); twist *= 1 - k; sit[0] *= 1 - k; sit[2] *= 1 - k;
        feet[q] = blend(feet[q]!, blend([0.5, 0.12, sd * 0.1], [clamp(met[0] - 0.02, 0.6, 0.85), 0.13, clamp(met[2], -0.45, 0.45)], out), k); toes[q] = mix(toes[q]!, 0.75, k); knees[q] = blend(knees[q]!, [mix(1, 0.5, out), mix(0.1, 0.8, out), 0], k);
        feet[o] = blend(feet[o]!, [0.1, 0.1, -sd * 0.02], k); toes[o] = mix(toes[o]!, -0.9, k); knees[o] = blend(knees[o]!, [0.9, 0.12, -sd * 0.9], k);
        reach[o] = [-0.42, 0.06, -sd * 0.36]; grip[o] = k; fingers[o] = [-0.7, -0.1, -sd * 0.7]; palms[o] = [0, -1, 0]; flatHand[o] = k; arms[q] = blend(arms[q]!, [0.16, 0.02, sd * 0.5], k);
        break;
      }
      const q = m.side > 0 ? 1 : 0, k = ease((tau + 0.42) / 0.37) * ease((0.45 - tau) / 0.3) * sure;
      feet[q] = blend(feet[q]!, [clamp(met[0] - 0.05, 0.45, 0.95), 0.1, clamp(met[2], -0.5, 0.5)], k); toes[q] = mix(toes[q]!, 0.3, k); knees[q] = blend(knees[q]!, [0.7, 0.7, 0], k); feet[1 - q] = blend(feet[1 - q]!, [-0.42, 0.12, -m.side * 0.12], k);
      up -= 0.27 * k; lean += 0.16 * k; for (const z of [0, 1]) arms[z] = blend(arms[z]!, [-0.1, -0.12, (z ? 1 : -1) * 0.5], k); break;
    }
    case 'throw': {
      // picked up, held while he looks, taken back behind his head, and then the whole of him goes through it
      const wait = (m.from - m.t) / 10, back = -0.36, k = ease((tau - wait) / 0.5) * ease((0.5 - tau) / 0.3), lift = ease((tau + 1.25) / 0.7), up0: V = [met[0], met[1] + 0.125, met[2] * 0.5];
      const c = tau < -1.25 ? AT_CHEST : path([[-1.25, AT_CHEST], [-0.8, [0.1, 1.98, 0]], [back, [-0.25, 1.83, 0]], [0, up0], [0.18, [0.74, 1.5, 0]], [0.5, [0.36, 1.02, 0]]], tau), whip = path([[back, [0, 0, 0]], [0, [1, 0, 0]], [0.2, [1, 0, 0]], [0.5, [0, 0, 0]]], tau)[0];
      // which way his arms are pointing, which is where his fingers go
      const arm = unit([c[0] - 0.02, c[1] - 1.36, 0]), fing: V = unit(blend([0.93, 0.36, 0], blend(unit([arm[0] - 0.5, arm[1], 0]), arm, ease(whip)), lift)), fwd: V = blend([-0.36, 0.93, 0], [fing[1], -fing[0], 0], lift);
      hold(c, k, fing, fwd, mix(0.3, 0.75, lift));
      for (const q of [0, 1]) elbowTo[q] = plus([0, 0, 0], unit([0.75, 0.1, (q ? 1 : -1) * 0.8]), lift * k * (1 - whip));
      const down = tau < wait + 0.9 ? ease((tau - wait + 0.1) / 0.35) * ease((wait + 0.85 - tau) / 0.45) : 0; // for the ball at his feet
      if (down > 0 && wait < -1.9) { up -= 0.3 * down; lean += 0.95 * down; for (const q of [0, 1]) { reach[q] = blend(reach[q]!, [0.36, 0.2, (q ? 1 : -1) * 0.14], down); } }
      const arch = path([[-1.1, [0, 0, 0]], [back, [-0.3, 0, 0]], [-0.08, [0.1, 0, 0]], [0.14, [0.34, 0, 0]], [0.6, [0, 0, 0]]], tau)[0]; lean += arch; if (tau > -1.1) sit[0] += -arch * 0.16; twist *= 1 - k; tip *= 1 - k;
      // one foot in front of the other, and the back one stays on the grass until the ball has gone
      const set = ease((tau + 0.5) / 0.25) * ease((0.55 - tau) / 0.25), a = id % 2; feet[a] = blend(feet[a]!, [0.2, 0.077, (a ? 1 : -1) * 0.12], set); feet[1 - a] = blend(feet[1 - a]!, [-0.3, 0.13, (a ? -1 : 1) * 0.12], set); toes[1 - a] = mix(toes[1 - a]!, -0.6, set); toes[a] = mix(toes[a]!, 0, set); break;
    }
    case 'gather': {
      const k = ease((tau + 0.4) / 0.3) * ease((0.6 - tau) / 0.3), low = clamp(1 - met[1] / 0.9, 0, 1), q = m.side > 0 ? 1 : 0, o = 1 - q;
      const need = clamp(met[1] - 2.05, 0, 0.6), air = 0.3; hop = need * Math.max(0, 1 - (tau / air) ** 2);
      up -= 0.4 * low * k; lean += 0.72 * low * k;
      // a knee behind the ball along the ground, and a knee up in front of him in the air
      if (low > 0) { feet[o] = blend(feet[o]!, [-0.3, 0.1, (o ? 1 : -1) * 0.2], low * k); toes[o] = mix(toes[o]!, -1.1, low * k); feet[q] = blend(feet[q]!, [0.16, 0.08, (q ? 1 : -1) * 0.16], low * k); }
      const drive = ease(need / 0.25) * ease((tau + 0.3) / 0.2) * ease((0.32 - tau) / 0.2); feet[q] = blend(feet[q]!, [0.1, 0.5, (q ? 1 : -1) * 0.11], drive); toes[q] = mix(toes[q]!, -0.5, drive); knees[q] = blend(knees[q]!, [1, 0.3, 0], drive);
      if (m.how === 'punch') {
        // both fists from under his chin and up through it
        const go = ease((tau + 0.16) / 0.16) * ease((0.5 - tau) / 0.3), from: V = [0.27, 1.42 + hop, 0], c = blend(from, plus(met, [0.12, 0.08, 0], clamp(tau / 0.12, 0, 1)), go), way = unit([c[0], c[1] - 1.35 - hop, 0]); fist = k; lean += 0.12 * go * k;
        for (const z of [0, 1]) { const d = z ? 1 : -1; reach[z] = plus([c[0], c[1], c[2] * go + d * 0.06], way, -0.19 * go); grip[z] = k; fingers[z] = way; palms[z] = [0, 0, -d]; flatHand[z] = k; }
        break;
      }
      if (m.how === 'push') {
        // turned away with the nearer hand, and the other up beside it
        const c = plus(met, [0, 0.125, 0]), to: V = unit([0.5, met[1] > 1.6 ? 0.8 : 0.1, m.side * 0.9]), past = clamp(tau / 0.16, 0, 1);
        palm(q, plus(c, to, 0.16 * past), k, [0.5, c[1] - 1.35, met[2] * 0.5], [1, 0.1, 0]); palm(o, plus(c, [-0.06, -0.05, -m.side * 0.24]), k, [0.5, c[1] - 1.35, 0], [1, 0.1, 0]);
        break;
      }
      const j = tau > 0 && m.got && held ? ease(tau / 0.5) : 0, c: V = [met[0], met[1] + 0.125 - (m.got ? 0 : 0.15), met[2]], a = low > 0.5 ? unit([0.5, -1, 0]) : unit([0.35, clamp((c[1] - 1.2) * 2, -1, 1) || 0.1, 0]);
      hold(blend(c, AT_CHEST, j), k, blend(a, [0.93, 0.36, 0], j), blend([1, 0, 0], [-0.36, 0.93, 0], j), mix(0.8, 0.3, j));
      if (held && tau > 0) { grip[0] = grip[1] = 1; }
      break;
    }
    case 'dive': {
      // a dip, off the nearer foot, stretched out at the ball, down on his side and over on to it, then knees, one foot, and up
      const sd = m.side, near = sd > 0 ? 1 : 0, top = 1 - near, kept = m.got && m.how === 'hold', sad = mood === 2, hurry = m.got && !kept;
      const go = ease((tau + 0.34) / 0.34), dip = ease((tau + 0.5) / 0.2) * (1 - go), hp = clamp(met[1] - Math.cos(m.tilt) * 1.15, 0.3, 1.15), land = ease((tau - 0.03) / 0.3);
      const t0 = hurry ? 0.75 : sad ? 1.25 : 1.15, kneel = ease((tau - t0) / (sad ? 1 : 0.6)), rise = sad ? 0 : ease((tau - t0 - 0.5) / 0.75), down = land * (1 - kneel);
      const stand0 = up, lean0 = lean; roll = mix(m.tilt * go, 1.5, land) * (1 - kneel); flat = Math.min(go, 1 - kneel); legsOut = sd; stretch = 1 - land;
      up = mix(mix(stand0 - 0.17 * dip, hp, go), 0.2, land); up = mix(mix(up, sad ? 0.34 : 0.48, kneel), stand0, rise);
      lean = mix(lean0 + 0.25 * dip, 0, go) + 0.16 * down; lean = mix(mix(lean, sad ? 0.34 : 0.5, kneel), lean0, rise); tip *= 1 - go; twist = mix(twist * (1 - go), 0.3 * sd * (m.got ? 1 : 0.4), down);
      if (rise < 1) for (const q of [0, 1]) {
        // he drives off this foot, which is the last of him to leave the grass
        const o = q ? 1 : -1, w = Math.max(go, kneel) * (1 - ease((rise - 0.35) / 0.65)), step = q === top ? ease((tau - t0 - 0.35) / 0.35) * (sad ? 0 : 1) : 0;
        feet[q] = blend(feet[q]!, blend([sad ? -0.3 : -0.38, 0.09, o * 0.15], [0.2, 0.08, o * 0.16], step), w); toes[q] = mix(toes[q]!, mix(-1.35, 0, step), w); knees[q] = blend(knees[q]!, [1, mix(-0.5, 0.4, step), 0], w);
      }
      const k = ease((tau + 0.36) / 0.26), c: V = [met[0], met[1] + 0.125, met[2]], s0: V = [0, up + Math.cos(roll) * 0.45, Math.sin(roll) * sd * 0.45], line = unit(plus(c, s0, -1));
      if (kept) {
        // both hands, then hugged in to his chest
        hold(blend(c, [0.24, 0.2, sd * 0.8], land), k, unit(blend(line, [0.2, 0, sd], land)), [1, 0.15, 0], 0.8);
        const r0: V[] = [reach[0]!, reach[1]!], f0: V[] = [fingers[0]!, fingers[1]!], p0: V[] = [palms[0]!, palms[1]!], hug = ease((tau - 0.1) / 0.45);
        if (hug > 0) { hold([0.27, 0.19, sd * 0.4], 1, [0.35, 0, sd], [-1, 0, 0], 0.5); for (const q of [0, 1]) { reach[q] = blend(r0[q]!, reach[q]!, hug); fingers[q] = unit(blend(f0[q]!, fingers[q]!, hug)); palms[q] = unit(blend(p0[q]!, palms[q]!, hug)); } }
        if (kneel > 0) { const r1: V[] = [reach[0]!, reach[1]!], f1: V[] = [fingers[0]!, fingers[1]!], p1: V[] = [palms[0]!, palms[1]!]; hold([mix(0.42, 0.3, rise), mix(0.72, 1.2, rise), 0], 1); for (const q of [0, 1]) { reach[q] = blend(r1[q]!, reach[q]!, kneel); fingers[q] = unit(blend(f1[q]!, fingers[q]!, kneel)); palms[q] = unit(blend(p1[q]!, palms[q]!, kneel)); } }
      } else {
        // at full stretch with one hand, the upper one for a high ball and the lower one for a low ball, and the other not far behind
        const lead = met[1] > 1.35 ? top : near, past = clamp(tau / 0.15, 0, 1) * (m.got ? 0.15 : 0), aim = m.got ? c : plus(s0, line, Math.min(0.82, Math.hypot(c[0] - s0[0], c[1] - s0[1], c[2] - s0[2]) - 0.25));
        palm(lead, plus(aim, unit([0.4, 0.4, sd]), past), k, line, [1, 0.1, 0]); palm(1 - lead, plus(plus(aim, line, -0.2), [0, lead === top ? -0.16 : 0.2, 0]), k * 0.85, line, [1, 0.1, 0]);
        // hands out to break his fall, and then to push himself up
        const flatOut: V[] = [[0.2, 0.06, sd * 0.86], [0.34, 0.07, sd * 0.62]], up1 = 1 - ease((tau - t0 - 0.35) / 0.4);
        for (const q of [0, 1]) {
          const g = flatOut[q === near ? 0 : 1]!, h: V = sad ? [0.3, 0.42, (q ? 1 : -1) * 0.15] : [0.4, 0.07, (q ? 1 : -1) * 0.2];
          reach[q] = blend(blend(reach[q]!, g, land), h, kneel); fingers[q] = unit(blend(fingers[q]!, [0.4, -0.05, sd * 0.8], land)); palms[q] = unit(blend(palms[q]!, [0.05, -1, 0], land)); grip[q] = mix(grip[q]!, 1, land) * (sad ? 1 : up1); flatHand[q] = flatHand[q]! * (sad ? 1 - kneel : up1);
        }
      }
      break;
    }
    case 'fall': {
      if (!m.fast) {
        // caught on the leg: down on his side, knees up, both hands round his shin, and then up again in his own time
        const go = ease((tau + 0.05) / 0.5), rise = ease((tau - 2.1) / 1.05), d = go * (1 - rise), sd = m.side, rock = 0.05 * Math.sin(tau * 5) * ease((tau - 0.5) / 0.4);
        roll = 1.42 * ease((tau - 0.02) / 0.5) * (1 - ease((tau - 2) / 0.8)); up = mix(up, 0.19, d); lean = mix(lean, 0.35 + rock, d); tip *= 1 - d; twist *= 1 - d; sit[0] *= 1 - d; sit[2] *= 1 - d;
        // his legs go the other way from his head along the grass
        for (const q of [0, 1]) { const low = (q ? 1 : -1) === sd, hurt = !low; feet[q] = blend(feet[q]!, [hurt ? 0.3 : 0.06, hurt ? 0.3 : 0.1, -sd * (hurt ? 0.5 : 0.62)], d); toes[q] = mix(toes[q]!, -0.5, d); knees[q] = blend(knees[q]!, [1, hurt ? 0.5 : 0.1, sd * 0.3], d); const c = ease((tau - 0.35) / 0.35) * (1 - ease((tau - 1.9) / 0.5)); reach[q] = [0.38, hurt ? 0.34 : 0.22, -sd * 0.3]; grip[q] = c; }
        break;
      }
      const go = ease((tau + 0.1) / 0.45), rise = ease((tau - 2.2) / 1); roll = 0; flat = go * (1 - rise); up = mix(up, 0.24, flat); lean = mix(lean, 1.32, flat); legsOut = 0;
      for (const q of [0, 1]) { feet[q] = blend(feet[q]!, [-0.72 - q * 0.08, 0.1 + 0.28 * q * Math.max(0, 1 - tau), (q ? 1 : -1) * 0.14], flat); toes[q] = mix(toes[q]!, -1.3, flat); reach[q] = [0.72, 0.07, (q ? 1 : -1) * 0.3]; grip[q] = flat; }
      break;
    }
  }

  // ── A goal
  if (mood === 1 && !(m && m.kind === 'dive')) {
    const party = mo.party(t)!, { rite, mates } = party, hero = party.hero === i, k = ease(since / 6), beat = Math.sin(t * 1.15 + id), style = id % 3, slot = mates.indexOf(i), close = hero || (slot >= 0 && slot < CLOSE[rite]);
    const wave = (): void => { if (style === 2) { const q = id % 2; arms[q] = blend(arms[q]!, [0.12, 0.34 + 0.17 * Math.max(0, beat), (q ? 1 : -1) * 0.1], k); } else if (style === 1 && !hero) { for (const q of [0, 1]) arms[q] = blend(arms[q]!, [0.3, 0.02, (q ? 1 : -1) * (-0.1 + 0.07 * beat)], k); } else for (const q of [0, 1]) arms[q] = blend(arms[q]!, [0.1, 0.5 + 0.05 * beat, (q ? 1 : -1) * 0.18], k); };
    let solo = k;
    if (hero && rite === 'slide' && since > SLIDE) {
      // down on his knees, leaning back, arms out
      const d = ease((since - SLIDE) / 5); up = mix(up, 0.5, d); lean = mix(lean, -0.24, d); flat = d; solo = 0;
      for (const q of [0, 1]) { const o = q ? 1 : -1; feet[q] = [mix(feet[q]![0], -0.42, d), mix(feet[q]![1], 0.09, d), o * 0.16]; toes[q] = mix(toes[q]!, -1.45, d); arms[q] = blend(blend(arms[q]!, [0.1, 0.5, o * 0.18], k), [-0.05, 0.2 + 0.03 * beat, o * 0.54], d); }
    } else if (hero && rite === 'line') { for (const q of [0, 1]) arms[q] = blend(arms[q]!, [-0.05, 0.1 + 0.07 * beat * (q ? 1 : -1), (q ? 1 : -1) * 0.56], k); tip += 0.12 * beat * k; }
    else wave();
    if (hero && rite === 'leap') {
      // up off one foot with a fist in the air
      const u = (since - LEAP) / 7, j = u > 0 && u < 1 ? 4 * u * (1 - u) : 0, q = id % 2, o = q ? 1 : -1, near = ease(1 - Math.abs(u - 0.5) / 0.9); hop += 0.62 * j; feet[q] = blend(feet[q]!, [-0.34, 0.42, o * 0.12], j); knees[q] = blend(knees[q]!, [1, 0, 0], j);
      arms[q] = blend(arms[q]!, [0.14, 0.53, o * 0.02], near); arms[1 - q] = blend(arms[1 - q]!, [0.1, -0.12, -o * 0.34], near); solo *= 1 - near;
    }
    // an arm round whoever is beside him
    let held = 0;
    if (close && !flat) for (const j of [party.hero, ...mates.slice(0, CLOSE[rite])]) {
      if (j === i) continue;
      mo.man(j, t, other); if (!other.here) continue;
      const p = into(other.x, other.y, 0), d = Math.hypot(p[0], p[2]), q = p[2] > 0 ? 1 : 0, g = ease((1.25 - d) / 0.35) * ease(Math.abs(p[2]) / 0.3) * ease((2.6 - Math.max(v, other.v)) / 1.4) * ease(since / 20);
      if (g <= grip[q]!) continue;
      const low = rite === 'slide' && j === party.hero ? 0.42 : 0; grip[q] = g; reach[q] = [p[0] * 0.92 + 0.02, 1.47 - low, p[2] * 0.92]; held = Math.max(held, g);
    }
    if (held > 0) { lean = mix(lean, rite === 'line' ? 0.02 : 0.3, held); tip *= 1 - held; }
    if (v < 1.6 && !flat) hop += mix(Math.abs(Math.sin(t * 0.52 + id)) * 0.2 * solo, Math.abs(Math.sin(t * 0.5)) * (rite === 'slide' ? 0.03 : 0.15), held) * (1 - ease((v - 0.9) / 0.7));
    for (const q of [0, 1]) reach[q]![1] += hop;
    lean -= 0.05 * k * (1 - held);
  } else if (mood === 2 && !flat) {
    const k = ease((since - 4) / 8), kind = id % 3; lean += 0.1 * k;
    if (keeper) { // sat back on his heels, head down
      const d = ease((since - 8) / 9); legsOut = 0; up = mix(up, 0.34, d); lean = mix(lean, 0.34, d); flat = d * 0.999;
      for (const q of [0, 1]) { const o = q ? 1 : -1; feet[q] = [mix(feet[q]![0], -0.3, d), mix(feet[q]![1], 0.09, d), o * 0.15]; toes[q] = mix(toes[q]!, -1.45, d); reach[q] = [0.3, 0.42, o * 0.15]; grip[q] = d; }
      // and some of them take it out on the grass
      const th = id % 2 ? ease((since - 27) / 4) * ease((50 - since) / 6) : 0; if (th > 0) { lean += 0.3 * th; fist = th; for (const q of [0, 1]) reach[q] = blend(reach[q]!, [0.46, 0.07 + (q ? 0.34 * Math.abs(Math.sin(since * 0.42)) : 0), (q ? 1 : -1) * 0.17], th); }
    } else
    for (const q of [0, 1]) { if (kind === 0) { reach[q] = [0.04, 1.69, (q ? 1 : -1) * 0.13]; grip[q] = k; } else if (kind === 1) { reach[q] = [0.06, 0.99, (q ? 1 : -1) * 0.2]; grip[q] = k; } }
  }

  // ── What has just happened, and what he makes of it
  const pang = mood || m || held || flat || v > 6 ? null : mo.pang(i, t), pk = pang ? ease((t - pang.t) / 4) * ease((pang.to - t) / 6) * ease((5.4 - v) / 0.5) : 0, how = (id + (pang?.t ?? 0)) % 4;
  const still = ease((2.6 - v) / 0.8);
  if (pang?.kind === 'rue') { lean += pk * (how === 2 ? 0.55 * still : how === 1 ? 0.16 : how === 0 ? -0.08 : 0.06); if (how === 2) up -= 0.1 * pk * still; }
  if (pang && pk > 0) for (const q of [0, 1]) {
    const o = q ? 1 : -1;
    if (pang.kind === 'rue') {
      // hands on his head, over his face, on his knees or on his hips
      const nx = sit[0] + Math.sin(lean) * 0.56, ny = up + Math.cos(lean) * 0.56;
      reach[q] = how === 0 ? [nx + 0.01, ny + 0.215, o * 0.155] : how === 1 ? [nx + 0.14, ny + 0.06, o * 0.07] : how === 2 ? [0.3, 0.6, o * 0.16] : [0.06, 0.99, o * 0.2]; grip[q] = pk * (how > 1 ? still : 1);
      if (how === 0) { fingers[q] = unit([-0.25, 0.55, -o * 0.75]); palms[q] = unit([0, -0.75, -o * 0.55]); flatHand[q] = pk; elbowTo[q] = [0.45, 0.1, o * 0.9]; }
      if (how === 1) { fingers[q] = [-0.05, 0.95, -o * 0.25]; palms[q] = [-1, 0, 0]; flatHand[q] = pk; }
    } else if (pang.kind === 'mate') { const clap = 0.09 + 0.1 * Math.abs(Math.sin(t * 0.95 + id)); if (how % 2) { reach[q] = [0.36, 1.24 + 0.05 * o, o * clap]; grip[q] = pk; fingers[q] = [0.75, 0.6, 0]; palms[q] = [0, 0, -o]; flatHand[q] = pk; } else arms[q] = blend(arms[q]!, [0.3, -0.2, o * 0.16], pk); }
    else if (pang.kind === 'appeal') arms[q] = blend(arms[q]!, how % 2 || q === 0 ? [0.3, -0.17 + 0.05 * Math.sin(t * 0.7 + id), o * 0.3] : [0.2, 0.47, o * 0.08], pk), fingers[q] = how % 2 || q === 0 ? unit([0.7, 0.15, o * 0.6]) : [0.3, 0.95, 0], palms[q] = how % 2 || q === 0 ? [0, 1, 0] : [1, 0, 0], flatHand[q] = pk;
    else { reach[q] = [0.4, 1.14, o * 0.25]; grip[q] = pk; fingers[q] = [0.5, 0.85, o * 0.1]; palms[q] = [1, -0.4, 0]; flatHand[q] = pk; }
  }

  // ── A referee's signals: the whistle up to his mouth, and then an arm out
  const call = i >= REF ? mo.call(t, i) : null, carries = i > REF ? mo.flagHand(i, t) : -1, staff: V = [0.18, -1, carries ? 0.12 : -0.12];
  if (call) {
    const s0 = t - call.t, blow = call.blows ? ease(s0 / 3) * ease((9 - s0) / 3) : 0, out_ = ease((s0 - (call.blows ? 8 : 1)) / 4) * ease((call.to - t) / 5), f = call.x * c + call.y * s, r = -call.x * s + call.y * c, q = call.hand ?? (r < 0 && !call.blows ? 0 : r < -0.5 ? 0 : 1), o = q ? 1 : -1;
    if (out_ > 0) { const a = unit([f, call.up ?? 0.16, r * o < -0.2 ? -0.2 * o : r]); for (let n = 0; n < 3; n++) staff[n] = mix(staff[n]!, a[n]!, out_); arms[q] = blend(arms[q]!, [a[0] * 0.53, a[1] * 0.53, a[2] * 0.53], out_); fingers[q] = a; palms[q] = [0, -1, 0]; flatHand[q] = out_; }
    if (blow > 0) { const nx = sit[0] + Math.sin(lean) * 0.56, ny = up + Math.cos(lean) * 0.56; reach[1] = [nx + 0.185, ny - 0.03, 0.07]; grip[1] = blow; fist = Math.max(fist, blow * 0.75); fingers[1] = unit([-0.3, 0.8, -0.35]); palms[1] = unit([-0.8, -0.2, -0.3]); flatHand[1] = blow * 0.6; elbowTo[1] = [0.35, -0.3, 0.9]; }
  }

  // ── His face
  const near0 = m ? ease(1 - Math.abs(tau) / 0.28) : 0, roar = 0.5 + 0.5 * Math.sin(t * 0.21 + id * 1.7), set4 = (a: number, b_: number, c_: number, d: number): void => { const o = out.mien; o[0] = a; o[1] = b_; o[2] = c_; o[3] = d; };
  if (mood === 1) { if (id % 3 === 0) set4(0.95, 0.08 + 0.16 * roar, 0.18, 0); else set4(0.6, 0.35 + 0.45 * roar, 0.22 * roar, 0.15 * roar); }
  else if (mood === 2) set4(-0.3, id % 3 === 1 ? 0.14 : 0.03, id % 3 === 0 ? 0.3 : 0.08, 0.8);
  else if (m?.kind === 'fall') set4(-0.4, 0.3 * ease((2.2 - tau) / 1), 0.75 * ease((2 - tau) / 1), 0.9);
  else if (m?.kind === 'head') set4(-0.15, 0.1 * near0, 0.85 * ease(1 - Math.abs(tau) / 0.16), 0.5 * near0);
  else if (m?.kind === 'dive') set4(-0.1, 0.3 * ease(1 - Math.abs(tau) / 0.5), 0.1, 0.5);
  else if (m?.kind === 'kick' && m.power > 15) set4(-0.15, 0.16 * near0, 0.12 * near0, 0.55 * near0);
  else if (pang && pk > 0) { if (pang.kind === 'rue') set4(-0.3 * pk, how === 0 ? 0.3 * pk : 0.05, how % 2 ? 0.6 * pk : 0.1, 0.8 * pk); else if (pang.kind === 'mate') set4(0.15, 0.05, 0, 0.1); else set4(-0.25 * pk, pang.kind === 'appeal' ? (0.25 + 0.35 * roar) * pk : 0.12, 0, 0.6 * pk); }
  else if (press > 0.3 || jolt) set4(-0.15, 0.08, 0.1, 0.6 * Math.max(ease((press - 0.3) / 0.4), jolt ? 0.5 : 0));
  else set4(0.06, clamp((v - 5.5) / 18, 0, 0.12), 0, clamp(v / 32, 0, 0.25));

  // ── Put him together
  const side = m?.side ?? 1, U0: V = [0, Math.cos(roll), Math.sin(roll) * (roll ? side : 1)], R0: V = cross([1, 0, 0], U0);
  const flatness = Math.min(1, flat), hips: V = [sit[0] * (1 - flatness), up + hop, sit[2] * (1 - flatness)], lf = Math.sin(lean), lu = Math.cos(lean), U: V = unit(plus([lf, U0[1] * lu, U0[2] * lu], R0, Math.sin(tip))), F0: V = unit([lu, -U0[1] * lf, -U0[2] * lf]), R1: V = cross(F0, U), F: V = unit(plus([F0[0] * Math.cos(twist), F0[1] * Math.cos(twist), F0[2] * Math.cos(twist)], R1, Math.sin(twist))), R: V = cross(F, U);
  const neck = plus(hips, U, 0.56), hipsTo = turned * (1 - flatness), pel: V = unit(plus([Math.cos(hipsTo), 0, 0], R0, Math.sin(hipsTo))), pr = cross(pel, U0);
  const at = out.at, put = (j: number, p: V): void => { const x = p[0] * size, y = Math.max(0.03, p[1] * size), z = p[2] * size; at[j * 3] = w.x + x * c - z * s; at[j * 3 + 1] = y; at[j * 3 + 2] = w.y + x * s + z * c; };
  const world = (p: V, o: V): void => { o[0] = p[0] * c - p[2] * s; o[1] = p[1]; o[2] = p[0] * s + p[2] * c; };

  // eyes on the ball, as far as a neck will turn
  out.flag.hand = carries; if (carries >= 0) world(unit(staff), out.flag.way);
  const headAt = plus(plus(neck, unit(blend(U, U0, 0.45)), 0.15), F, 0.022), see: V = pang && pk > 0.4 && pang.kind === 'rue' ? [1.6, how === 0 ? 1.9 : how === 1 ? 1.2 : 0.3, 0] : mood === 2 && (keeper || id % 3 === 2) ? [1, keeper ? 0.1 : 1.1, 0] : mood ? [1, headAt[1] + 0.1, 0] : (held && !(m && tau < 0.5)) || (m?.kind === 'throw' && tau < 0 && grip[0]! > 0.5 && tau > (m.from - m.t) / 10 + 0.9) ? [8, 1.3, 0] : taking && tau < -1.2 && Math.sin(t * 0.13 + id) > -0.3 ? [8, 1.3, 0] : b;
  let g = unit([see[0] - headAt[0], (see[1] - headAt[1]) * 0.8, see[2] - headAt[2]]);
  if (g[1] < -0.28) g = unit([g[0], -0.28 + (g[1] + 0.28) * 0.45, g[2]]); // his eyes do the rest
  const ahead = g[0] * F[0] + g[1] * F[1] + g[2] * F[2]; if (ahead < 0.35) g = unit(plus(g, F, 0.35 - ahead + 0.55));
  const hr = cross(g, unit(blend(U, U0, 0.6))), crown = unit(cross(hr, g)), to = unit(plus(see, headAt, -1)), dot3 = (a: V, c_: V): number => a[0] * c_[0] + a[1] * c_[1] + a[2] * c_[2];
  out.eyes[0] = clamp(dot3(to, unit(hr)) * 0.9, -0.42, 0.42); out.eyes[1] = clamp(dot3(to, crown) * 0.7, -0.26, 0.2);

  /** How far a point `room` thick has to go to be outside his shirt, which is an oval all the way up. */
  const clear = (p: V, room: number, sd: number): V => {
    const d = plus(p, hips, -1), h = d[0] * U[0] + d[1] * U[1] + d[2] * U[2], f = d[0] * F[0] + d[1] * F[1] + d[2] * F[2] - 0.01, r = d[0] * R[0] + d[1] * R[1] + d[2] * R[2] + sd * 0.02;
    const far = Math.max(0.15, Math.hypot(f / (0.13 + room), r / (0.172 + 0.03 * clamp(h / 0.3, 0, 1) + room))), k = far < 1 ? (1 / far - 1) * ease((h + 0.16) / 0.1) * ease((0.56 - h) / 0.1) : 0;
    return plus(plus([0, 0, 0], F, f * k), R, r * k);
  };
  put(J.hips, hips); put(J.neck, neck); put(J.head, headAt); world(F, out.chest); world(pel, out.pelvis); world(g, out.look); world(crown, out.crown);
  const middle: V = [0, 0, 0];
  for (const q of [0, 1]) {
    const sd = q ? 1 : -1, hip = plus(plus(hips, pr, sd * 0.095), U0, -0.03);
    let foot: V = [feet[q]![0], feet[q]![1] + hop * (hop > 0 ? 1 : 0), feet[q]![2]];
    if (legsOut) { // trailing behind him in the air and along the ground
      const near = sd === legsOut, o = plus(plus(plus(hips, U0, near ? mix(-0.7, -0.84, stretch) : mix(-0.5, -0.6, stretch)), [1, 0, 0], near ? mix(0.02, -0.14, stretch) : mix(0.34, 0.26, stretch)), R0, sd * 0.1), off = near ? ease((flat - 0.35) / 0.65) : flat; foot = blend(near && stretch > 0 ? blend(foot, [-0.02, 0.08, sd * 0.16], ease(flat / 0.2)) : foot, [o[0], Math.max(0.08, o[1]), o[2]], off);
    }
    const up_ = m?.kind === 'kick' && m.z > 0.4 && q === (m.side > 0 ? 1 : 0) ? 0 : 1;
    if (m?.kind === 'trap' && !flat && foot[0] > hip[0] && q === (m.side > 0 ? 1 : 0)) {
      // a boot can only be that high if it is well out in front of him
      const dx = foot[0] - hip[0], dz = foot[2] - hip[2], dy = foot[1] - hip[1], out_ = Math.hypot(dx, dz) || 1e-3, least = 0.62 * ease((dy + 0.5) / 0.35);
      if (out_ < least) foot = [hip[0] + (dx / out_) * least, foot[1], hip[2] + (dz / out_) * least];
    }
    let out_ = legsOut ? unit(blend(knees[q]!, [1, 0.1, 0], ease(flat / 0.6))) : flat ? unit([pel[0], mix(0.05, -0.6, m?.kind === 'fall' || mood ? flat : 0), pel[2] + sd * 0.12]) : unit(plus(knees[q]!, [Math.max(0, 0.25 - knees[q]![0]) + high(foot[1]) * up_, high(foot[1]) * up_, 0]));
    // a knee asked to point straight along its own leg has to choose: the way it would bend by itself
    const leg = unit(plus(foot, hip, -1)), on = out_[0] * leg[0] + out_[1] * leg[1] + out_[2] * leg[2], lost = clamp((0.45 - Math.sqrt(Math.max(0, 1 - on * on))) / 0.45, 0, 1), ahead_ = leg[0] * pel[0] + leg[2] * pel[2];
    if (lost > 0) out_ = plus(out_, [-leg[1] * pel[0], ahead_, -leg[1] * pel[2]], lost * 0.9);
    const [knee, ankle, cap] = bend(hip, foot, THIGH, SHIN, out_);
    const sh: V = unit([ankle[0] - knee[0], ankle[1] - knee[1], ankle[2] - knee[2]]), tp = toes[q]!, yaw = splay[q]! + swivel[q]! * (1 - Math.min(1, ours)), px = pel[0] * Math.cos(yaw) - pel[2] * Math.sin(yaw), pz = pel[0] * Math.sin(yaw) + pel[2] * Math.cos(yaw), level: V = [px * Math.cos(tp), Math.sin(tp), pz * Math.cos(tp)], square = unit(plus(cross(cross(sh, [1, 0, 0]), sh), [0, 0, 0])), aim = unit(plus(unit(blend(level, square, legsOut || (flat > 0.3 && !mood) ? flat * 0.8 : 0)), [0, -0.18 * (1 - flat), 0])), way = ankled(aim, sh, cap, mix(1.1, 0.45, ease((ankle[1] - 0.1) / 0.14)), mood || flat || m?.kind === 'dive' || m?.kind === 'fall' ? -9 : (0.032 / size - ankle[1]) / 0.19);
    world(cap, out.knees[q]!);
    put(J.hip + q, hip); put(J.knee + q, knee); put(J.ankle + q, ankle); put(J.toe + q, plus(ankle, [way[0] * 0.19, way[1] * 0.19, way[2] * 0.19]));
    const a = arms[q]!, raised = ease(((grip[q]! > 0.5 ? reach[q]![1] - neck[1] + 0.05 : a[1]) + 0.05) / 0.5), shoulder = plus(plus(plus(neck, R, sd * (0.178 - 0.022 * raised)), U, -0.07 + 0.055 * raised), F, 0.026 + grip[q]! * 0.01), n = natural[q]!, home = plus(plus(plus(shoulder, F, n[0]), U, n[1]), R, n[2]), free = plus(plus(plus(shoulder, F, a[0]), U, a[1]), R, a[2]); let want = blend(free, [reach[q]![0], reach[q]![1], reach[q]![2]], grip[q]!);
    want = plus(want, clear(want, 0.045, sd));
    const moved = Math.hypot(want[0] - home[0], want[1] - home[1], want[2] - home[2]), elbowed = 1 - ease(moved / 0.25), above = clamp((want[1] - shoulder[1]) * 2, 0, 1), pole0: V = unit(blend(plus(plus(plus([0, 0, 0], F, mix(-0.9, 0.25, above)), U, mix(-0.5, -0.1, above)), R, sd * mix(0.35, 1, above)), plus(plus(plus([0, 0, 0], F, elbows[q]![0]), U, elbows[q]![1]), R, elbows[q]![2]), elbowed)), e0 = elbowTo[q]!;
    let pole: V = e0[0] || e0[2] ? unit(plus(pole0, plus(plus(plus([0, 0, 0], F, e0[0]), U, e0[1]), R, e0[2]), 3)) : pole0, [elbow, hand] = bend(shoulder, want, UPPER, FORE, pole);
    // an arm goes round him, not through him: his elbow, the middle of his forearm, his wrist and the ends of his fingers all stay outside his shirt
    for (let n = 0; n < 5; n++) {
      const out_ = clear(elbow, 0.06, sd), half = clear(blend(elbow, hand, 0.5), 0.06, sd), wrist = clear(hand, 0.055, sd), tips = clear(plus(hand, unit(plus(hand, elbow, -1)), 0.15), 0.045, sd);
      want = plus(plus(plus(hand, wrist), half, 0.5), tips, 0.6); if (!(out_[0] || out_[2] || half[0] || half[2] || wrist[0] || wrist[2] || tips[0] || tips[2])) break;
      pole = unit(plus(plus(pole, out_, 10), half, 5)); [elbow, hand] = bend(shoulder, want, UPPER, FORE, pole);
    }
    put(J.shoulder + q, shoulder); put(J.elbow + q, elbow); put(J.hand + q, hand);
    // hands
    const fw: V = [0, 0, 0]; world(fingers[q]!, fw); out.palm.set(fw, q * 7); world(palms[q]!, fw); out.palm.set(fw, q * 7 + 3); out.palm[q * 7 + 6] = flatHand[q]!; out.curl[q] = (keeper ? 0.3 : mix(0.5, 0.95, ease(v / 6))) * (1 - fist) + fist * 1.05; if (!fist) out.curl[q] = out.curl[q]! * (1 - 0.9 * Math.max(flatHand[q]!, m?.kind === 'fall' || (mood !== 2 && grip[q]! > 0) ? grip[q]! : 0));
    if (q === carries) {
      // his fist is closed on the stick, which comes out past his thumb and carries on the line of his arm
      const st = unit(staff), side: V = [-0.7 * Math.max(0, -st[1]), -0.6, sd * 1.2 * Math.max(0, st[1])], p = unit(plus(side, st, -(side[0] * st[0] + side[1] * st[1] + side[2] * st[2]))), f = unit(plus(st, p, 0.8)), thumb = unit(plus(plus(st, p, -1), f, -(f[0] * (st[0] - p[0]) + f[1] * (st[1] - p[1]) + f[2] * (st[2] - p[2])))), n = cross(thumb, f);
      for (let e = 0; e < 3; e++) n[e] = n[e]! * sd;
      const g = plus(plus(hand, f, 0.085), n, 0.028), o = out.flag.at; o[0] = w.x + (g[0] * c - g[2] * s) * size; o[1] = g[1] * size; o[2] = w.y + (g[0] * s + g[2] * c) * size;
      world(f, fw); out.palm.set(fw, q * 7); world(n, fw); out.palm.set(fw, q * 7 + 3); out.palm[q * 7 + 6] = 1; out.curl[q] = 1.5;
    }
    const mid = plus(plus(hand, fingers[q]!, PALM), palms[q]!, ROUND); for (let c = 0; c < 3; c++) middle[c] = middle[c]! + mid[c]! / 2;
  }
  out.held = [w.x + (middle[0] * c - middle[2] * s) * size, middle[1] * size, w.y + (middle[0] * s + middle[2] * c) * size];
  return out;
}
export type { Move };
