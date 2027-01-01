/**
 * The body every player is made from, and how to bend it. It is built ahead of
 * time by tools/body and comes as one file: a dressed man standing with his
 * arms out, who knows which bones each bit of him follows.
 */
import * as T from 'three';
import { J, makeBody, type Body } from './body.ts';
import file from './player.bin?url';

export const BONES = 18;
const AT = { pelvis: 0, chest: 1, neck: 2, head: 3, up: 4, fore: 6, hand: 8, thigh: 10, shin: 12, foot: 14, toe: 16 } as const;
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
  rest(head.joints);
  const morph = (k: string): Morph => { const m = head.morphs[k]!; return { i: new Uint16Array(b, o + m.i, m.count), d: Float32Array.from(new Int8Array(b, o + m.d, m.count * 3), (v) => (v / 127) * m.top) }; };
  const whole = head.meshes.head.count, like = HEADS.map((k) => new Uint16Array(b, o + head.meshes[k].like!, head.meshes[k].count));
  const spread = (add: (all: Float32Array) => void): Float32Array[] => { const all = new Float32Array(whole * 3); add(all); return like.map((l) => { const out = new Float32Array(l.length * 3); l.forEach((v, i) => { for (let c = 0; c < 3; c++) out[i * 3 + c] = all[v * 3 + c]!; }); return out; }); };
  const on = (all: Float32Array, m: Morph, k: number): void => { m.i.forEach((v, i) => { for (let c = 0; c < 3; c++) all[v * 3 + c] = all[v * 3 + c]! + m.d[i * 3 + c]! * k; }); };
  for (const k of MOVES) spread((all) => on(all, morph(k), 1)).forEach((d, i) => mesh[HEADS[i]!].setAttribute(k, new T.BufferAttribute(d, 3)));
  const ways = new Map(SHAPES.map((k) => [k, morph(k)]));
  return { mesh, shape: (s) => spread((all) => { for (const k of SHAPES) if (s[k]) on(all, ways.get(k)!, s[k]); }).map((d, i) => { const p = mesh[HEADS[i]!].attributes.position!.array; return d.map((v, j) => v + p[j]!); }) };
}

// ── Bones ───────────────────────────────────────────────────────────────────

const X = new T.Vector3(), Y = new T.Vector3(), Z = new T.Vector3(), U = new T.Vector3(), F = new T.Vector3(), R = new T.Vector3(), HINGE = new T.Vector3(), M = new T.Matrix4(), S = new T.Vector3();
const REST = Array.from({ length: BONES }, () => new T.Matrix4()), LONG = new Float32Array(BONES).fill(1);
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
  Y.copy(U); X.set(...b.chest); fromFront(); give(AT.chest, J.hips, trunk); F.copy(X);
  const nk = way(J.neck, J.head, Y); X.set(...b.look).add(F); fromFront(); give(AT.neck, J.neck, nk);
  Y.set(...b.crown); X.set(...b.look); fromFront(); give(AT.head, J.head);
  for (const q of [0, 1]) {
    // an elbow is a hinge: both bones turn about the same pin
    const l1 = way(J.shoulder + q, J.elbow + q, U), l2 = way(J.elbow + q, J.hand + q, Y);
    HINGE.crossVectors(U, Y); X.crossVectors(U, F); HINGE.addScaledVector(X, 0.12).normalize();
    Z.copy(HINGE).negate(); X.copy(Y); Y.copy(U); fromSide(); give(AT.up + q, J.shoulder + q, l1);
    way(J.elbow + q, J.hand + q, Y); Z.copy(HINGE).negate(); fromSide(); give(AT.fore + q, J.elbow + q, l2); give(AT.hand + q, J.hand + q);
    const t1 = way(J.hip + q, J.knee + q, Y); Z.copy(R).negate(); fromSide(); give(AT.thigh + q, J.hip + q, t1);
    const t2 = way(J.knee + q, J.ankle + q, Y); Z.copy(R).negate(); fromSide(); give(AT.shin + q, J.knee + q, t2);
    way(J.ankle + q, J.toe + q, Y); Z.copy(R).negate(); fromSide(); give(AT.foot + q, J.ankle + q);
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
