/**
 * Grass. From a distance it is a flat picture; within a few metres of a low
 * camera real blades stand up out of it, which is what puts boots in the grass
 * and not on it. The blades never move: as the camera goes, the ones left
 * behind are used again in front.
 */
import * as T from 'three';
import { FULL_H as H, FULL_W as W } from '../../engine/pitch.ts';

const CY = H / 2, n = (v: number): string => v.toFixed(5);
/** The colour of the pitch at a spot: mown one way and then the other, and worn down the middle and in front of goal. `patchy` is slow noise either side of nothing. */
export const TURF = `float wear_(float across, float out_){ float a = across / 7., b = across / 4.5, c = out_ / 3.5; return max(exp(-a * a) * .35, exp(-b * b - c * c)); }
vec3 turfAt(vec2 at, float patchy){
  float on = step(0., at.x) * step(at.x, ${n(W)}) * step(0., at.y) * step(at.y, ${n(H)}), row = smoothstep(-.06, .06, sin(at.x * ${n(Math.PI / (W / 18))}));
  vec3 turf = mix(vec3(.022,.135,.030), vec3(.036,.19,.042), mix(.35, row, on));
  float worn = on * (.5 + patchy * 5.) * wear_(at.y - 34., 52.5 - abs(at.x - 52.5) - 3.5);
  return mix(turf, vec3(.105,.125,.04), clamp(worn, 0., .55)) * (1. + patchy * .5); }
float lightAt(vec2 at){ return mix(1.22, .72, smoothstep(.1, 1.15, length((at - vec2(${n(W / 2)}, ${n(CY)})) / vec2(64., 46.)))); }`;
/** How much paint there is at a spot. */
const CHALK = `float box_(vec2 p, vec2 c, vec2 h){ vec2 d = abs(p - c) - h; return abs(length(max(d, 0.)) + min(max(d.x, d.y), 0.)); }
float chalkAt(vec2 p){ vec2 q = vec2(min(p.x, ${n(W)} - p.x), p.y - ${n(CY)}); float d = box_(p, vec2(${n(W / 2)}, ${n(CY)}), vec2(${n(W / 2)}, ${n(CY)}));
  if (d > .2 && q.x < 0.) return 0.;
  d = min(d, abs(p.x - ${n(W / 2)}) + step(${n(CY)}, abs(q.y))); d = min(d, abs(length(p - vec2(${n(W / 2)}, ${n(CY)})) - 9.15));
  d = min(d, box_(q, vec2(0.), vec2(16.5, 20.16))); d = min(d, box_(q, vec2(0.), vec2(5.5, 9.16))); d = min(d, abs(length(q - vec2(11., 0.)) - 9.15) + step(q.x, 16.5)); d = min(d, max(0., length(q - vec2(11., 0.)) - .1));
  return 1. - step(.066, d); }`;
const ACROSS = 13;

export class Turf {
  readonly mesh: T.Mesh;
  private u = { mid: { value: new T.Vector2() }, tall: { value: 1 } };
  constructor(few: boolean) {
    // a tuft: a handful of blades, each one triangle
    const each = 9, pos: number[] = [], r = (i: number): number => { const v = Math.sin(i * 91.7 + 3.1) * 43758.5453; return v - Math.floor(v); };
    for (let i = 0; i < each; i++) {
      const a = r(i) * 6.283, x = (r(i + 20) - 0.5) * 0.11, z = (r(i + 40) - 0.5) * 0.11, h = 0.02 + r(i + 60) * 0.016, w = 0.0032, lx = (r(i + 80) - 0.5) * 0.026, lz = (r(i + 90) - 0.5) * 0.026;
      pos.push(x - Math.cos(a) * w, 0, z - Math.sin(a) * w, x + Math.cos(a) * w, 0, z + Math.sin(a) * w, x + lx, h, z + lz);
    }
    const many = few ? 6000 : 15000, g = new T.InstancedBufferGeometry(), seed = new Float32Array(many * 4);
    for (let i = 0; i < many; i++) seed.set([((i * 0.754877666) % 1) * ACROSS, ((i * 0.569840291) % 1) * ACROSS, r(i * 1.37) * 6.283, r(i * 2.11)], i * 4);
    g.setAttribute('position', new T.BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('normal', new T.BufferAttribute(new Float32Array(pos.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setAttribute('seed', new T.InstancedBufferAttribute(seed, 4)); g.instanceCount = many;
    const m = new T.MeshLambertMaterial({ side: T.DoubleSide });
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.u);
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 seed; uniform vec2 mid; uniform float tall; varying vec2 vAt; varying vec2 vUp; varying float vChalk;\n${CHALK}`)
        .replace('#include <begin_vertex>', `vec2 o = mid + mod(seed.xy - mid, ${ACROSS}.) - ${n(ACROSS / 2)}; float c = cos(seed.z), d = sin(seed.z), k = tall * (.6 + .7 * seed.w) * smoothstep(${n(ACROSS / 2)}, ${n(ACROSS / 2 - 3)}, length(o - mid));
        // mowing lays it over, one way and then the other
        float lie = sin(o.x * ${n(Math.PI / (W / 18))}) > 0. ? 1. : -1.; vec3 transformed = vec3(o.x + position.x * c - position.z * d, position.y * k, o.y + position.x * d + position.z * c + lie * position.y * k * .45);
        // one too short to see is folded away
        if (k < .2) transformed = vec3(o.x, -1., o.y);
        vAt = o; vUp = vec2(position.y / .034, seed.w); vChalk = chalkAt(transformed.xz);`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vAt; varying vec2 vUp; varying float vChalk;\n${TURF}`).replace('#include <map_fragment>', 'vec3 own_ = turfAt(vAt, 0.); own_.r = min(own_.r, own_.g * .4); diffuseColor.rgb = mix(own_ * mix(.7, 1.3, vUp.x) * (.7 + .5 * vUp.y) * vec3(.8, 1., 1.02), vec3(.9, 1., .88) * mix(.5, 1., vUp.x), vChalk * .9) * lightAt(vAt); diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(.3, .6, .1))), diffuseColor.rgb, .8);')
        // both sides of a blade face the sky, as far as the light is concerned
        .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;');
    };
    this.mesh = new T.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.receiveShadow = true; this.mesh.visible = false;
  }
  /** Blades round wherever a low camera is looking; none when it is too high up to see them. */
  grow(eye: T.Vector3, aim: T.Vector3): void {
    const up = Math.min(1, Math.max(0, (4.6 - eye.y) / 1.6)); this.mesh.visible = up > 0.01; if (!this.mesh.visible) return;
    const dx = aim.x - eye.x, dz = aim.z - eye.z, d = Math.hypot(dx, dz) || 1, on = Math.min(d, ACROSS / 2 - 0.8);
    this.u.tall.value = up; this.u.mid.value.set(eye.x + (dx / d) * on, eye.z + (dz / d) * on);
  }
}
