/**
 * The body every player is made from, and how to bend it. It is built ahead of
 * time by tools/body and comes as one file: a dressed man standing with his
 * arms out, who knows which bones each bit of him follows.
 */
import * as T from 'three';
import { J, makeBody, type Body } from './body.ts';
import file from './player.bin?url';

export const BONES = 28;
/** The last five kinds of these are not in the file: an arm turns along its length, a little at a time, so a shoulder follows where the arm points and a wrist follows the hand; and his fingers bend in two places. */
const AT = { round: 18, mid: 20, wrist: 22, knuckle: 24, finger: 26, pelvis: 0, chest: 1, neck: 2, head: 3, up: 4, fore: 6, hand: 8, thigh: 10, shin: 12, foot: 14, toe: 16 } as const;
/** What a corner belongs to, as it is numbered in the file. */
export const PART = { shirt: 0, shorts: 1, sock: 2, boot: 3, bare: 4, hand: 5, head: 6 } as const;
type Mesh = 'near' | 'mid' | 'far' | 'head' | 'headmid' | 'headfar';
/** The heads, from the closest look to the furthest. */
export const HEADS = ['head', 'headmid', 'headfar'] as const;
/** Ways one man's face differs from another's. Each can go either way, 1 being as far as anybody goes. */
export const SHAPES = ['wide', 'long', 'deep', 'full', 'older', 'square', 'oval', 'jaw', 'chin', 'chinlong', 'cheekbone', 'cheek', 'nosewide', 'nosebridge', 'nosehump', 'nosetip', 'noselong', 'mouthwide', 'lips', 'eyesize', 'eyeslant', 'eyefold', 'brow', 'browhigh', 'forehead', 'earwing', 'earsize', 'neckwide'] as const;
export type Shape = Partial<Record<(typeof SHAPES)[number], number>>;
/** Ways a face moves. */
const MOVES = ['blink', 'smile', 'open', 'frown'] as const;
interface Morph { i: Uint16Array; d: Float32Array }
export interface Figure { mesh: Record<Mesh, T.BufferGeometry>; /** the corners of his head, moved to make it this man's: one list for each of HEADS */ shape: (s: Shape) => Float32Array[] }

let got: Promise<Figure> | null = null;
/** Fetched once, the first time it is wanted. */
export const figure = (): Promise<Figure> => (got ??= fetch(file).then((r) => { if (!r.ok) throw new Error('The players did not arrive.'); return r.arrayBuffer(); }).then(read).catch((e) => { got = null; throw e; }));

export function read(b: ArrayBuffer): Figure {
  const n = new DataView(b).getUint32(0, true), o = 4 + n;
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))) as { joints: Record<string, [number, number, number]>; meshes: Record<Mesh, { count: number; tris: number; p: number; n: number; b: number; w: number; m: number; f: number; like?: number }>; morphs: Record<string, { count: number; top: number; i: number; d: number }> };
  const mesh = {} as Figure['mesh'];
  for (const [k, m] of Object.entries(head.meshes) as Array<[Mesh, (typeof head.meshes)[Mesh]]>) {
    const g = new T.BufferGeometry(), c = m.count;
    g.setAttribute('position', new T.BufferAttribute(Float32Array.from(new Int16Array(b, o + m.p, c * 3), (v) => v / 16000), 3));
    g.setAttribute('normal', new T.BufferAttribute(Float32Array.from(new Int8Array(b, o + m.n, c * 3), (v) => v / 127), 3));
    g.setAttribute('skinIndex', new T.BufferAttribute(new Uint8Array(b, o + m.b, c * 4), 4));
    g.setAttribute('skinWeight', new T.BufferAttribute(new Uint8Array(b, o + m.w, c * 4), 4, true));
    // which part, how much sky it sees, how freely it hangs, how far inside the hem
    g.setAttribute('meta', new T.BufferAttribute(new Uint8Array(b, o + m.m, c * 4), 4));
    g.setIndex(new T.BufferAttribute(new Uint16Array(b, o + m.f, m.tris * 3), 1));
    mesh[k] = g;
  }
  for (const k of ['near', 'mid'] as const) iron(mesh[k]);
  for (const k of HEADS) even(mesh[k]);
  for (const g of Object.values(mesh)) upright(g);
  rest(head.joints); for (const g of Object.values(mesh)) twist(g, head.joints);
  const morph = (k: string): Morph => { const m = head.morphs[k]!; return { i: new Uint16Array(b, o + m.i, m.count), d: Float32Array.from(new Int8Array(b, o + m.d, m.count * 3), (v) => (v / 127) * m.top) }; };
  const whole = head.meshes.head.count, like: ArrayLike<number>[] = HEADS.map((k) => Array.from(new Uint16Array(b, o + head.meshes[k].like!, head.meshes[k].count)));
  const ball = balls(mesh.head); for (const q of [0, 1]) round(mesh[HEADS[q]!], like[q] as number[], ball);
  const spread = (add: (all: Float32Array) => void): Float32Array[] => { const all = new Float32Array(whole * 3); add(all); return like.map((l) => { const out = new Float32Array(l.length * 3); for (let i = 0; i < l.length; i++) for (let c = 0; c < 3; c++) out[i * 3 + c] = all[l[i]! * 3 + c]!; return out; }); };
  const on = (all: Float32Array, m: Morph, k: number): void => { m.i.forEach((v, i) => { for (let c = 0; c < 3; c++) all[v * 3 + c] = all[v * 3 + c]! + m.d[i * 3 + c]! * k; }); };
  for (const k of MOVES) spread((all) => on(all, morph(k), 1)).forEach((d, i) => mesh[HEADS[i]!].setAttribute(k, new T.BufferAttribute(d, 3)));
  const ways = new Map(SHAPES.map((k) => [k, morph(k)]));
  return { mesh, shape: (s) => spread((all) => { for (const k of SHAPES) if (s[k]) on(all, ways.get(k)!, s[k]); }).map((d, i) => { const p = mesh[HEADS[i]!].attributes.position!.array; return d.map((v, j) => v + p[j]!); }) };
}

/** He was measured standing to attention, with a hollow back and his chest and stomach pushed out. This stands him easy: the small of his back comes back. */
function upright(g: T.BufferGeometry): void {
  const p = g.attributes.position!, n = g.attributes.normal!, si = g.attributes.skinIndex!, sw = g.attributes.skinWeight!, LOW = 0.95, HIGH = 1.45, FAR = 0.03;
  for (let i = 0; i < p.count; i++) {
    const u = (p.getY(i) - LOW) / (HIGH - LOW); if (u <= 0 || u >= 1) continue;
    let k = 0; for (let c = 0; c < 4; c++) if (si.getComponent(i, c) <= AT.chest) k += sw.getComponent(i, c);
    const s = Math.sin(Math.PI * u); p.setX(i, p.getX(i) - FAR * k * s * s);
    // the slope this puts on him
    const d = (FAR * k * Math.PI * Math.sin(2 * Math.PI * u)) / (HIGH - LOW), nx = n.getX(i), ny = n.getY(i) + d * nx, l = Math.hypot(nx, ny, n.getZ(i)) || 1; n.setXYZ(i, nx / l, ny / l, n.getZ(i) / l);
  }
}

/** Takes out the pinches where his shirt and shorts are folded back on themselves, which show as dark nicks. Says how many folds are left. */
export function iron(g: T.BufferGeometry): number {
  const p = g.attributes.position!, n = g.attributes.normal!, meta = g.attributes.meta!, f = g.index!.array, at = new Map<string, number>(), first: number[] = [], same: number[][] = [], of = new Int32Array(p.count).fill(-1);
  for (let i = 0; i < p.count; i++) { const k = Math.round(meta.getX(i) / 20); if (k > PART.shorts) continue; const key = [k, ...[p.getX(i), p.getY(i), p.getZ(i)].map((v) => Math.round(v * 16000))].join(); let c = at.get(key); if (c === undefined) { c = first.length; at.set(key, c); first.push(i); same.push([]); } of[i] = c; same[c]!.push(i); }
  const tris: Array<[number, number, number]> = [], edges = new Map<number, number[]>(), near = first.map(() => new Set<number>());
  for (let i = 0; i < f.length; i += 3) {
    const t: [number, number, number] = [of[f[i]!]!, of[f[i + 1]!]!, of[f[i + 2]!]!]; if (t[0] < 0) continue; tris.push(t);
    for (const [a, b] of [[t[0], t[1]], [t[1], t[2]], [t[2], t[0]]] as const) { const e = Math.min(a, b) * 65536 + Math.max(a, b), l = edges.get(e); if (l) l.push(tris.length - 1); else edges.set(e, [tris.length - 1]); near[a]!.add(b); near[b]!.add(a); }
  }
  const hem = new Set<number>(); for (const [e, l] of edges) if (l.length === 1) { hem.add(Math.floor(e / 65536)); hem.add(e % 65536); }
  const spot = first.map((i) => new T.Vector3().fromBufferAttribute(p, i)), lie = first.map((i) => new T.Vector3().fromBufferAttribute(n, i)), sky = first.map((i) => meta.getY(i)), moved = new Set<number>(), u = new T.Vector3(), v = new T.Vector3();
  const faces = tris.map(() => new T.Vector3()); let folds = 0;
  for (let go = 0; go < 30; go++) {
    tris.forEach((t, i) => { u.subVectors(spot[t[1]]!, spot[t[0]]!); v.subVectors(spot[t[2]]!, spot[t[0]]!); faces[i]!.crossVectors(u, v).normalize(); });
    const bad = new Set<number>(); folds = 0;
    for (const l of edges.values()) if (l.length === 2 && faces[l[0]!]!.dot(faces[l[1]!]!) < 0.25) { folds++; for (const q of l) for (const c of tris[q]!) if (!hem.has(c)) bad.add(c); }
    if (!bad.size) break;
    for (const c of bad) { moved.add(c); u.set(0, 0, 0); for (const k of near[c]!) u.add(spot[k]!); spot[c]!.lerp(u.divideScalar(near[c]!.size), 0.6); }
  }
  // what is flat now is lit as if it always was
  for (const c of moved) { lie[c]!.set(0, 0, 0); let s = 0, k = 0; for (const o of near[c]!) if (!moved.has(o)) { s += sky[o]!; k++; } if (k) sky[c] = Math.max(sky[c]!, s / k); }
  tris.forEach((t, i) => { for (const c of t) if (moved.has(c)) lie[c]!.add(faces[i]!); });
  for (const c of moved) { const d = lie[c]!.normalize(); for (const i of same[c]!) { p.setXYZ(i, spot[c]!.x, spot[c]!.y, spot[c]!.z); n.setXYZ(i, d.x, d.y, d.z); meta.setY(i, sky[c]!); } }
  return folds;
}

const isEye = (g: T.BufferGeometry, i: number): boolean => { const w = g.attributes.meta!.getW(i); return w > 20 && w < 100; };
/** Where the middle of each eyeball is, left and right, and how big it is: the ball that best fits what there is of it. */
function balls(g: T.BufferGeometry): Array<{ at: T.Vector3; size: number }> {
  return [-1, 1].map((side) => {
    const pts: T.Vector3[] = []; for (let i = 0; i < g.attributes.position!.count; i++) if (isEye(g, i) && g.attributes.position!.getZ(i) * side > 0) pts.push(new T.Vector3().fromBufferAttribute(g.attributes.position!, i));
    const at = pts.reduce((a, v) => a.add(v), new T.Vector3()).divideScalar(pts.length || 1); at.x -= 0.01; let size = 0.0125;
    for (let n = 0; n < 400; n++) { size = pts.reduce((a, v) => a + v.distanceTo(at), 0) / (pts.length || 1); const go = new T.Vector3(); for (const v of pts) { const d = v.clone().sub(at), l = d.length() || 1; go.addScaledVector(d, (l - size) / l); } at.addScaledVector(go, 1.2 / (pts.length || 1)); }
    return { at, size };
  });
}
/** Only the very front of each eye is in the file, and at the corners you could see past it, right through his head. This carries it on round, out of sight behind his eyelids. */
function round(g: T.BufferGeometry, like: number[], ball: Array<{ at: T.Vector3; size: number }>): void {
  const f = Array.from(g.index!.array), p = g.attributes.position!, key = (i: number): string => [p.getX(i), p.getY(i), p.getZ(i)].map((v) => Math.round(v * 16000)).join(), edges = new Map<string, [number, number]>();
  for (let i = 0; i < f.length; i += 3) { if (!isEye(g, f[i]!)) continue; for (let e = 0; e < 3; e++) { const a = f[i + e]!, c = f[i + ((e + 1) % 3)]!; if (!edges.delete(`${key(c)}|${key(a)}`)) edges.set(`${key(a)}|${key(c)}`, [a, c]); } }
  const from: number[] = [], at: T.Vector3[] = [], n0 = p.count, made = new Map<string, number>();
  const ring = (i: number, k: number): number => {
    if (!k) return i; const id = `${key(i)}|${k}`; let c = made.get(id); if (c !== undefined) return c;
    // further round the ball, away from the way he looks
    const b = ball[p.getZ(i) > 0 ? 1 : 0]!, d = new T.Vector3().fromBufferAttribute(p, i).sub(b.at).normalize(), a = Math.acos(Math.min(1, d.x)) + k * 0.5, out = Math.hypot(d.y, d.z) || 1;
    c = n0 + from.length; made.set(id, c); from.push(i); at.push(new T.Vector3(Math.cos(a), (Math.sin(a) * d.y) / out, (Math.sin(a) * d.z) / out).multiplyScalar(b.size).add(b.at)); return c;
  };
  for (const [a, c] of edges.values()) for (const k of [0, 1]) f.push(ring(c, k), ring(a, k), ring(a, k + 1), ring(c, k), ring(a, k + 1), ring(c, k + 1));
  for (const [k, v] of Object.entries(g.attributes) as Array<[string, T.BufferAttribute]>) {
    const size = v.itemSize, more = new (v.array.constructor as new (n: number) => Float32Array)((n0 + from.length) * size); more.set(v.array);
    from.forEach((i, j) => { for (let c = 0; c < size; c++) more[(n0 + j) * size + c] = v.array[i * size + c]!; }); g.setAttribute(k, new T.BufferAttribute(more, size, v.normalized));
  }
  // the edge of an eyelid is whatever skin lies right against the eye: that is where his lashes are
  const meta = g.attributes.meta!; for (let i = 0; i < n0; i++) { if (meta.getW(i) > 20) continue; const b = ball[p.getZ(i) > 0 ? 1 : 0]!, gap = Math.hypot(p.getX(i) - b.at.x, p.getY(i) - b.at.y, p.getZ(i) - b.at.z) - b.size; meta.setZ(i, p.getX(i) > b.at.x + 0.004 ? Math.round(255 * Math.min(1, Math.max(0, (0.0024 - gap) / 0.0013))) : 0); }
  at.forEach((v, j) => { const b = ball[v.z > 0 ? 1 : 0]!; g.attributes.position!.setXYZ(n0 + j, v.x, v.y, v.z); g.attributes.normal!.setXYZ(n0 + j, (v.x - b.at.x) / b.size, (v.y - b.at.y) / b.size, (v.z - b.at.z) / b.size); });
  g.setIndex(f); like.push(...from.map((i) => like[i]!));
}
/** His neck was shaded a corner at a time, which came out as finger marks. This spreads it. */
function even(g: T.BufferGeometry): void {
  const p = g.attributes.position!, meta = g.attributes.meta!, f = g.index!.array, at = new Map<string, number>(), of = new Int32Array(p.count), sky: number[] = [], high: number[] = [];
  for (let i = 0; i < p.count; i++) { const key = [p.getX(i), p.getY(i), p.getZ(i), meta.getW(i) > 20 ? 1 : 0].map((v) => Math.round(v * 16000)).join(); let c = at.get(key); if (c === undefined) { c = sky.length; at.set(key, c); sky.push(meta.getY(i)); high.push(p.getY(i)); } of[i] = c; }
  for (let go = 0; go < 10; go++) {
    const sum = sky.map((v) => v), n = sky.map(() => 1);
    for (let i = 0; i < f.length; i += 3) for (let e = 0; e < 3; e++) { const a = of[f[i + e]!]!, b = of[f[i + ((e + 1) % 3)]!]!; sum[a]! += sky[b]!; n[a]!++; sum[b]! += sky[a]!; n[b]!++; }
    for (let c = 0; c < sky.length; c++) { const k = Math.min(1, Math.max(0, (1.585 - high[c]!) / 0.02)); sky[c] = sky[c]! * (1 - k) + (sum[c]! / n[c]!) * k; }
  }
  for (let i = 0; i < p.count; i++) if (high[of[i]!]! < 1.585) meta.setY(i, Math.round(sky[of[i]!]!));
}

/** Shares what each corner of an arm follows between the bones along it. */
function twist(g: T.BufferGeometry, j: Record<string, [number, number, number]>): void {
  const p = g.attributes.position!, si = g.attributes.skinIndex!.array as Uint8Array, sw = g.attributes.skinWeight!.array as Uint8Array, all = new Float32Array(BONES);
  const soft = (a: number, b: number, v: number): number => { const k = Math.min(1, Math.max(0, (v - a) / (b - a))); return k * k * (3 - 2 * k); };
  const along = (i: number, a: [number, number, number], b: [number, number, number]): number => { const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]; return ((p.getX(i) - a[0]) * d[0]! + (p.getY(i) - a[1]) * d[1]! + (p.getZ(i) - a[2]) * d[2]!) / (d[0]! ** 2 + d[1]! ** 2 + d[2]! ** 2); };
  for (let i = 0; i < p.count; i++) {
    all.fill(0); let any = false; for (let c = 0; c < 4; c++) { const b = si[i * 4 + c]!; all[b] = all[b]! + sw[i * 4 + c]!; if (sw[i * 4 + c] && b >= AT.up && b < AT.thigh) any = true; }
    if (!any) continue;
    for (const [q, s] of ['L', 'R'].entries()) {
      const u = all[AT.up + q]!, f = all[AT.fore + q]!, h = all[AT.hand + q]!;
      if (h) {
        V3.set(p.getX(i), p.getY(i), p.getZ(i)).applyMatrix4(REST[AT.hand + q]!); const thumb = V3.x > 0.0575 && V3.y < 0.125, slant = Math.max(0, -V3.x - 0.02) * 0.45, a = thumb ? 0 : soft(0.1 - slant, 0.122 - slant, V3.y), b = soft(0.138 - slant, 0.158 - slant, V3.y);
        // he was measured with his fingers spread. At rest they lie nearly side by side, and his thumb closer in
        if (h > 60) {
          const x = V3.x, y = V3.y, far = Math.min(1.2, Math.max(0, (y - 0.108) / 0.07)), by = thumb ? 0 : x > 0.022 ? -0.02 : x > -0.007 ? 0 : x > -0.0405 ? 0.013 : 0.026, in_ = soft(0.046, 0.08, x) * (y < 0.125 ? 1 : 0);
          V3.x += by * far - 0.017 * in_; V3.y += 0.008 * in_; V3.applyMatrix4(HAND.copy(REST[AT.hand + q]!).invert()); p.setXYZ(i, V3.x, V3.y, V3.z);
        }
        all[AT.hand + q] = h * (1 - a); all[AT.knuckle + q] = h * a * (1 - b); all[AT.finger + q] = h * a * b;
      }
      if (u) { const k = soft(0.2, 0.95, along(i, j[`shoulder${s}`]!, j[`elbow${s}`]!)); all[AT.up + q] = u * k; all[AT.round + q] = u * (1 - k); }
      if (f) { const t = along(i, j[`elbow${s}`]!, j[`hand${s}`]!), a = Math.min(1, Math.max(0, (t - 0.1) / 0.45)), b = Math.min(1, Math.max(0, (t - 0.55) / 0.4)); all[AT.fore + q] = f * (1 - a); all[AT.mid + q] = f * a * (1 - b); all[AT.wrist + q] = f * a * b; }
    }
    const top = [...all.keys()].sort((a, b) => all[b]! - all[a]!).slice(0, 4), sum = top.reduce((a, b) => a + all[b]!, 0); let left = 255;
    for (let c = 3; c >= 0; c--) { const w = c ? Math.round((all[top[c]!]! / sum) * 255) : left; si[i * 4 + c] = top[c]!; sw[i * 4 + c] = w; left -= w; }
  }
}

// ── Bones ───────────────────────────────────────────────────────────────────

const X = new T.Vector3(), Y = new T.Vector3(), Z = new T.Vector3(), U = new T.Vector3(), F = new T.Vector3(), R = new T.Vector3(), HINGE = new T.Vector3(), M = new T.Matrix4(), S = new T.Vector3();
const CU = new T.Vector3(), CR = new T.Vector3(), V3 = new T.Vector3(), QA = new T.Quaternion(), QB = new T.Quaternion(), QC = new T.Quaternion(), QD = new T.Quaternion(), CHEST = new T.Quaternion(), AWAY = [new T.Vector3(), new T.Vector3()], SET = [new T.Quaternion(), new T.Quaternion()];
const REST = Array.from({ length: BONES }, () => new T.Matrix4()), LONG = new Float32Array(BONES).fill(1);
const HAND = new T.Matrix4(), HINGED = new T.Matrix4();
/** Bending across a hand, this far along it and this deep in it. */
const hinge = (y: number, z: number, a: number): T.Matrix4 => { const c = Math.cos(a), s = Math.sin(a), d = Math.sign(a) * z; return HINGED.set(1 - Math.abs(a) * 0.12, 0, 0, 0, 0, c, -s, y - c * y + s * d, 0, s, c, d - s * y - c * d, 0, 0, 0, 1); };
/** How long each bone is, and which way it points and faces. `to` is given each one in turn. */
function frames(b: Body, size: number, to: (bone: number, m: T.Matrix4) => void, measure = false): void {
  const a = b.at, P = (j: number, v: T.Vector3): T.Vector3 => v.set(a[j * 3]!, a[j * 3 + 1]!, a[j * 3 + 2]!);
  /** Y is set already; X is roughly the front of it */
  const give = (bone: number, j: number, long = 0): void => {
    let k = 1; if (long) { if (measure) LONG[bone] = long; else k = long / LONG[bone]! / size; }
    to(bone, M.makeBasis(X, Y, Z).scale(S.set(size, size * k, size)).setPosition(a[j * 3]!, a[j * 3 + 1]!, a[j * 3 + 2]!));
  };
  const fromFront = (): void => { Z.crossVectors(X, Y).normalize(); X.crossVectors(Y, Z); }, fromSide = (): void => { X.crossVectors(Y, Z).normalize(); Z.crossVectors(X, Y); };
  const way = (i: number, j: number, v: T.Vector3): number => { P(j, v).sub(P(i, S)); const d = v.length() || 1e-6; v.divideScalar(d); return d; };
  const trunk = way(J.hips, J.neck, U);
  // hips sit between what the back is doing and what the legs are doing
  Y.set(0, 0, 0); for (const q of [0, 1]) { way(J.knee + q, J.hip + q, X); Y.add(X); } Y.multiplyScalar(0.22).addScaledVector(U, 0.56).normalize();
  X.set(...b.pelvis); fromFront(); give(AT.pelvis, J.hips); R.copy(Z);
  Y.copy(U); X.set(...b.chest); fromFront(); give(AT.chest, J.hips, trunk); F.copy(X); CU.copy(Y); CR.copy(Z);
  const nk = way(J.neck, J.head, Y); X.set(...b.look).add(F); fromFront(); give(AT.neck, J.neck, nk);
  Y.set(...b.crown); X.set(...b.look); fromFront(); give(AT.head, J.head);
  for (const q of [0, 1]) {
    // an elbow is a hinge: both bones turn about the same pin
    const l1 = way(J.shoulder + q, J.elbow + q, U), l2 = way(J.elbow + q, J.hand + q, Y);
    HINGE.crossVectors(U, Y); X.crossVectors(U, F); HINGE.addScaledVector(X, 0.12).normalize();
    Z.copy(HINGE).negate(); X.copy(Y); Y.copy(U); fromSide(); give(AT.up + q, J.shoulder + q, l1);
// the top of his arm goes where the arm points and no more, or his sleeve is wrung like a cloth
    if (measure) { CHEST.setFromRotationMatrix(M.makeBasis(F, CU, CR)).invert(); AWAY[q]!.copy(Y).applyQuaternion(CHEST); SET[q]!.copy(CHEST).multiply(QA.setFromRotationMatrix(M.makeBasis(X, Y, Z))); }
    QB.setFromRotationMatrix(M.makeBasis(F, CU, CR)); V3.copy(Y).applyQuaternion(QA.copy(QB).invert()); QB.multiply(QC.setFromUnitVectors(AWAY[q]!, V3)).multiply(SET[q]!); const k1 = measure ? 1 : l1 / LONG[AT.up + q]! / size; if (measure) LONG[AT.round + q] = l1;
    to(AT.round + q, M.compose(P(J.shoulder + q, V3), QB, S.set(size, size * k1, size)));
    way(J.elbow + q, J.hand + q, Y); Z.copy(HINGE).negate(); fromSide(); give(AT.fore + q, J.elbow + q, l2);
    // his hand, and the turn his forearm shares out between it and his elbow
    QA.setFromRotationMatrix(M.makeBasis(X, Y, Z)); const w = b.palm, o = q * 7, firm = w[o + 6]!; QB.copy(QA);
    if (firm > 0) { U.set(w[o]!, w[o + 1]!, w[o + 2]!); const sd = q ? 1 : -1; Z.set(w[o + 3]! * sd, w[o + 4]! * sd, w[o + 5]! * sd); X.crossVectors(U, Z).normalize(); Z.crossVectors(X, U).normalize(); QB.slerp(QC.setFromRotationMatrix(M.makeBasis(X, U, Z)), firm); }
    QC.copy(QA).invert().multiply(QB); if (QC.w < 0) QC.set(-QC.x, -QC.y, -QC.z, -QC.w); QC.set(0, QC.y, 0, QC.w); if (QC.lengthSq() < 1e-6) QC.identity(); QC.normalize();
    const k2 = measure ? 1 : l2 / LONG[AT.fore + q]! / size; P(J.elbow + q, V3);
    to(AT.mid + q, M.compose(V3, QD.identity().slerp(QC, 0.5).premultiply(QA), S.set(size, size * k2, size))); to(AT.wrist + q, M.compose(V3, QD.copy(QA).multiply(QC), S.set(size, size * k2, size)));
    to(AT.hand + q, M.compose(P(J.hand + q, V3), QB, S.set(size, size, size)));
    const curl = measure ? 0 : b.curl[q]! * (q ? 1 : -1); HAND.compose(P(J.hand + q, V3), QB, S.set(size, size, size)).multiply(hinge(0.11, 0.012, curl)); to(AT.knuckle + q, M.copy(HAND)); to(AT.finger + q, M.copy(HAND).multiply(hinge(0.149, 0.024, curl * 1.15)));
    const t1 = way(J.hip + q, J.knee + q, Y); X.set(...b.knees[q]!); fromFront(); give(AT.thigh + q, J.hip + q, t1);
    const t2 = way(J.knee + q, J.ankle + q, Y); X.set(...b.knees[q]!); fromFront(); give(AT.shin + q, J.knee + q, t2);
    way(J.ankle + q, J.toe + q, Y); way(J.knee + q, J.ankle + q, U); Z.crossVectors(X.set(...b.knees[q]!), U).normalize(); fromSide(); give(AT.foot + q, J.ankle + q);
    // pushing off, the toes stay flat on the grass
    const t = (J.toe + q) * 3, low = a[t + 1]! < 0.09 * size ? Math.min(1, Math.max(0, -Y.y - 0.3) * 2.2) : 0; if (low && !measure) { Y.y += (-0.12 - Y.y) * low; Y.normalize(); fromSide(); }
    give(AT.toe + q, J.toe + q);
  }
}
function rest(j: Record<string, [number, number, number]>): void {
  const b = makeBody(), put = (i: number, p: [number, number, number]): void => b.at.set(p, i * 3), mid = (k: number): number => (j.hipL![k]! + j.hipR![k]!) / 2;
  put(J.hips, [mid(0), mid(1) + 0.03, 0]); put(J.neck, [-0.005, j.shoulderL![1] + 0.07, 0]); put(J.head, [0.045, 1.668, 0]);
  for (const [q, s] of ['L', 'R'].entries()) { put(J.hip + q, j[`hip${s}`]!); put(J.knee + q, j[`knee${s}`]!); put(J.ankle + q, j[`ankle${s}`]!); put(J.toe + q, j[`toe${s}`]!); put(J.shoulder + q, j[`shoulder${s}`]!); put(J.elbow + q, j[`elbow${s}`]!); put(J.hand + q, j[`hand${s}`]!); }
  frames(b, 1, (i, m) => REST[i]!.copy(m).invert(), true);
}
/** A skeleton that is told where its bones are instead of working it out. */
export class Bones extends T.Skeleton {
  constructor() { super(Array.from({ length: BONES }, () => new T.Bone())); this.computeBoneTexture(); }
  override update(): void { /* set by bendTo() */ }
  bendTo(b: Body, size: number): void { frames(b, size, (i, m) => m.multiply(REST[i]!).toArray(this.boneMatrices!, i * 16)); this.boneTexture!.needsUpdate = true; }
}
