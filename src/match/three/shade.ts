/**
 * Shadows on the grass. Four floodlights give a man four shadows, sharp at his
 * boots and softer the further up him they come from, and there is always a
 * darker patch right under him. One of the four comes from the shadow map, so
 * that men shade each other too; these are the other three and the patch.
 *
 * Each is a flat piece on the ground that knows where his limbs fall on it, so
 * all of them together are drawn in one go.
 */
import * as T from 'three';
import { clamp, FULL_H as H, FULL_W as W } from '../../engine/pitch.ts';
import { J, type Body } from './body.ts';

/** From, to, and how thick, in metres. */
const LIMBS: ReadonlyArray<readonly [number, number, number]> = [[J.hips, J.neck, 0.17], [J.neck, J.head, 0.1], ...[0, 1].flatMap((q) => [[J.hip + q, J.knee + q, 0.085], [J.knee + q, J.ankle + q, 0.055], [J.ankle + q, J.toe + q, 0.045], [J.shoulder + q, J.elbow + q, 0.05], [J.elbow + q, J.hand + q, 0.04]] as Array<[number, number, number]>)];
const LAMPS: ReadonlyArray<readonly [number, number, number, number]> = [[W + 34, 44, -34, 0.2], [-34, 44, -34, 0.17], [W + 34, 44, H + 34, 0.15], [0, 0, 0, 0.5]];
const SOLE = 0.07, NL = LIMBS.length, KINDS = LAMPS.length;

export class Shade {
  readonly mesh: T.Mesh;
  private limbs: Float32Array; private tex: T.DataTexture; private box: T.InstancedBufferAttribute; private dark: T.InstancedBufferAttribute; private way: T.InstancedBufferAttribute; private many: number;

  constructor(men: number) {
    this.many = (men + 1) * KINDS;
    this.limbs = new Float32Array(NL * 2 * this.many * 4);
    this.tex = new T.DataTexture(this.limbs, NL * 2, this.many, T.RGBAFormat, T.FloatType);
    const g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0]), 3)); g.setIndex([0, 2, 1, 0, 3, 2]);
    this.box = new T.InstancedBufferAttribute(new Float32Array(this.many * 4), 4); this.dark = new T.InstancedBufferAttribute(new Float32Array(this.many * 2), 2); this.way = new T.InstancedBufferAttribute(new Float32Array(this.many * 2), 2); g.setAttribute('way', this.way); g.setAttribute('box', this.box); g.setAttribute('dark', this.dark); g.instanceCount = this.many;
    const m = new T.ShaderMaterial({
      transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.ZeroFactor, blendDst: T.OneMinusSrcAlphaFactor, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
      uniforms: { limbs: { value: this.tex } },
      vertexShader: 'attribute vec4 box; attribute vec2 dark, way; varying vec2 p; varying vec2 d; flat varying int row; void main(){ vec2 q_ = mix(box.xy, box.zw, position.xy); p = q_.x * way + q_.y * vec2(-way.y, way.x); d = dark; row = gl_InstanceID; gl_Position = projectionMatrix * viewMatrix * vec4(p.x, .016, p.y, 1.);\n// it falls across the grass and the soles of his boots as well as on the ground\nvec4 q = projectionMatrix * viewMatrix * vec4(p.x, .05, p.y, 1.); gl_Position.z = q.z / q.w * gl_Position.w; }',
      fragmentShader: `uniform sampler2D limbs; varying vec2 p; varying vec2 d; flat varying int row;
        void main(){ float lit = 1.;
          for (int i = 0; i < ${NL}; i++) {
            vec4 a = texelFetch(limbs, ivec2(i * 2, row), 0), b = texelFetch(limbs, ivec2(i * 2 + 1, row), 0);
            if (a.w <= 0.) continue;
            vec2 ab = b.xy - a.xy, ap = p - a.xy; float k = clamp(dot(ap, ab) / max(dot(ab, ab), 1e-5), 0., 1.), h = mix(a.z, b.z, k);
            float soft = .022 + h * d.y, c = smoothstep(a.w + soft, a.w - soft, length(ap - ab * k)) * min(1., a.w / soft);
            lit = min(lit, 1. - c);
          }
          gl_FragColor = vec4(0., 0., 0., (1. - lit) * d.x); }`,
    });
    this.mesh = new T.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = -1;
  }

  /** Man i, or the ball when there is no body, `size` being how big he is. */
  lay(i: number, b: Body | null, size: number, ball?: T.Vector3): void {
    for (let n = 0; n < KINDS; n++) {
      const row = i * KINDS + n, lamp = LAMPS[n]!, under = n === KINDS - 1, at = b?.at, show = b ? b.here : true;
      const cx = at ? at[0]! : ball!.x, cz = at ? at[2]! : ball!.z, high = lamp[1], sx = under ? 0 : (cx - lamp[0]) / high, sz = under ? 0 : (cz - lamp[2]) / high, soft = under ? 0.55 : 0.05, slant = Math.hypot(sx, sz), wx = slant ? sx / slant : 1, wz = slant ? sz / slant : 0;
      let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
      for (let q = 0; q < NL; q++) {
        const o = (row * NL * 2 + q * 2) * 4, l = LIMBS[q]!, r = at ? l[2] * size : q ? 0 : 0.115;
        for (const e of [0, 1] as const) {
          const j = l[e] * 3, X = at ? at[j]! : ball!.x, Y = Math.max(0, (at ? at[j + 1]! : ball!.y) - SOLE), Z = at ? at[j + 2]! : ball!.z, h = Math.min(Y, 4), px = X + sx * h, pz = Z + sz * h, w = r + 0.022 + h * soft, pu = px * wx + pz * wz, pv = pz * wx - px * wz;
          this.limbs[o + e * 4] = px; this.limbs[o + e * 4 + 1] = pz; this.limbs[o + e * 4 + 2] = h; this.limbs[o + e * 4 + 3] = r;
          // what is well above the ground takes no light from under him
          if (r && (!under || h < 1)) { x0 = Math.min(x0, pu - w); x1 = Math.max(x1, pu + w); z0 = Math.min(z0, pv - w); z1 = Math.max(z1, pv + w); }
        }
      }
      if (!show || x1 < x0) this.box.setXYZW(row, 0, 0, 0, 0); else this.box.setXYZW(row, x0, z0, x1, z1);
      // the piece lies along the shadow, so there is little round it to work out for nothing
      this.way.setXY(row, wx, wz); this.dark.setXY(row, lamp[3] * (ball && !under ? clamp(1.4 - ball.y * 0.2, 0, 1) : 1), soft);
    }
  }
  done(): void { this.tex.needsUpdate = true; this.box.needsUpdate = true; this.way.needsUpdate = true; this.dark.needsUpdate = true; }
  close(): void { this.tex.dispose(); }
}
