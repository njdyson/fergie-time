/**
 * Hair with some depth to it. The scalp is drawn a dozen times over, each a
 * little further out, and only the strands that are still going at that height
 * show. It is for whoever is close; from further off the painted head will do.
 */
import * as T from 'three';
import type { Bones } from './figure.ts';

const LAYERS = 12;
export class Hair {
  readonly mesh: T.SkinnedMesh;
  private u = { tint: { value: new T.Color() }, len: { value: 0.01 }, curl: { value: 0 } };
  constructor(bones: Bones) {
    const m = new T.MeshStandardMaterial({ roughness: 0.88, alphaToCoverage: true, side: T.DoubleSide });
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.u);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float grow; uniform float len, curl; varying vec3 vRoot; varying vec2 vHigh;')
        .replace('#include <begin_vertex>', `float h = (float(gl_InstanceID) + 1.) / ${LAYERS}.; vRoot = position; vHigh = vec2(h, grow);
        // combed back and down, unless it is the sort that stands up by itself
        vec3 transformed = position + normal * len * grow * h * mix(1., 1.25, curl) + vec3(-.8, -.55, 0.) * len * grow * h * h * (1. - curl);`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        uniform vec3 tint; uniform float len, curl; varying vec3 vRoot; varying vec2 vHigh;
        float dice(vec3 p){ p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
        float cloud(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(mix(dice(i), dice(i + vec3(1,0,0)), f.x), mix(dice(i + vec3(0,1,0)), dice(i + vec3(1,1,0)), f.x), f.y), mix(mix(dice(i + vec3(0,0,1)), dice(i + vec3(1,0,1)), f.x), mix(dice(i + vec3(0,1,1)), dice(i + vec3(1,1,1)), f.x), f.y), f.z); }`)
        .replace('#include <map_fragment>', `
        // strands lie along his head, so they are longer one way than the other; locks are what several of them do together
        // straight hair runs from his forehead back; curls go nowhere in particular
        float wob = cloud(vRoot * 60.) - .5; vec3 swept = vec3(vRoot.x * 55. + wob, atan(vRoot.z, vRoot.y - 1.685) * .09 * 620. + wob * 3.5, 3.), q = mix(swept, vRoot * 430. + wob * 5. * vHigh.x, curl), locks = mix(swept * vec3(.35, .11, 1.), vRoot * 150., curl); float lock = cloud(locks), one = dice(floor(q));
        vec3 f = fract(q) - .5; float across = mix(abs(f.y), length(f), curl), sides = mix(smoothstep(1.625, 1.735, vRoot.y) * .8 + .2, 1., curl);
        float tall = (.25 + .5 * lock + .4 * one) * smoothstep(0., .9, vHigh.y) * sides, a = smoothstep(.0, .12, tall - vHigh.x) * smoothstep(.6, .36, across * (.55 + vHigh.x * .6)) * step(.02, vHigh.y);
        if (a < .06) discard;
        diffuseColor = vec4(tint * (.42 + .7 * vHigh.x) * (.8 + .35 * one) * (.88 + .22 * lock), a);`);
    };
    this.mesh = new T.SkinnedMesh(new T.BufferGeometry(), m); this.mesh.bind(bones, new T.Matrix4()); this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; this.mesh.matrixAutoUpdate = false; this.mesh.visible = false;
  }
  /** `head` is his own head, whose `grow` says where hair grows on it. */
  wear(head: T.BufferGeometry, tint: string, big: boolean, curl: number): void {
    this.mesh.geometry.dispose();
    const g = new T.InstancedBufferGeometry(), grow = head.attributes.grow!, from = head.index!, keep: number[] = [];
    for (let i = 0; i < from.count; i += 3) { const a = from.getX(i), b = from.getX(i + 1), c = from.getX(i + 2); if (grow.getX(a) + grow.getX(b) + grow.getX(c) > 0) keep.push(a, b, c); }
    for (const k of ['position', 'normal', 'skinIndex', 'skinWeight', 'grow']) g.setAttribute(k, head.attributes[k]!);
    g.setIndex(keep); g.instanceCount = LAYERS; this.mesh.geometry = g;
    this.u.tint.value.set(tint); this.u.len.value = big ? 0.017 : 0.0095; this.u.curl.value = curl;
    this.any = keep.length > 0;
  }
  any = false;
}
