/** The assistants' flags: a stick and a square of cloth that hangs, and streams when he runs. */
import * as T from 'three';
import type { Body } from './body.ts';

const ACROSS = 6, STICK = 0.52, DEEP = 0.27, WIDE = 0.34;
const GRIP = new T.Vector3(), WAY = new T.Vector3(), SIDE = new T.Vector3(), UP = new T.Vector3(0, 1, 0), Q = new T.Vector3(), GO = new T.Vector3();

export class Flag {
  readonly root = new T.Group();
  private stick: T.Mesh; private cloth: T.Mesh; private was = new T.Vector3(); private go = new T.Vector3();
  constructor(colours: [string, string]) {
    this.stick = new T.Mesh(new T.CylinderGeometry(0.009, 0.009, STICK, 6).translate(0, STICK / 2 - 0.08, 0), new T.MeshStandardMaterial({ color: '#dfe4ee', roughness: 0.5 }));
    const g = new T.PlaneGeometry(1, 1, ACROSS, 2), a = new T.Color(colours[0]), b = new T.Color(colours[1]);
    // quarters, in two colours
    const flat = g.toNonIndexed(), uv = flat.attributes.uv!, tint = new Float32Array(uv.count * 3);
    for (let f = 0; f < uv.count; f += 3) { const u = (uv.getX(f) + uv.getX(f + 1) + uv.getX(f + 2)) / 3, v = (uv.getY(f) + uv.getY(f + 1) + uv.getY(f + 2)) / 3, k = (u > 0.5) === (v > 0.5) ? a : b; for (let n = 0; n < 3; n++) k.toArray(tint, (f + n) * 3); }
    g.dispose(); flat.setAttribute('color', new T.BufferAttribute(tint, 3));
    this.cloth = new T.Mesh(flat, new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: 0.8, emissive: '#ffffff', emissiveIntensity: 0.04 }));
    for (const m of [this.stick, this.cloth]) { m.castShadow = true; m.frustumCulled = false; this.root.add(m); }
  }
  /** Put it in his hand. */
  hold(b: Body, shown: boolean, dt: number, time: number): void {
    this.root.visible = shown && b.here && b.flag.hand >= 0; if (!this.root.visible) return;
    GRIP.set(...b.flag.at); WAY.set(...b.flag.way);
    this.stick.position.copy(GRIP); this.stick.quaternion.setFromUnitVectors(UP, WAY);
    if (dt > 0) { GO.copy(GRIP).sub(this.was).divideScalar(dt); if (GO.lengthSq() > 200) GO.set(0, 0, 0); this.go.lerp(GO, 1 - Math.exp(-dt * 7)); }
    this.was.copy(GRIP);
    // it hangs off the stick, and the air takes it backwards
    SIDE.set(-this.go.x * 0.22, -0.75, -this.go.z * 0.22).addScaledVector(Q.set(b.chest[0], 0, b.chest[2]), -0.3); SIDE.addScaledVector(WAY, -SIDE.dot(WAY)); if (SIDE.lengthSq() < 1e-3) SIDE.set(b.chest[2], 0, -b.chest[0]); SIDE.normalize(); Q.crossVectors(WAY, SIDE);
    const p = this.cloth.geometry.attributes.position as T.BufferAttribute, lit = this.cloth.geometry.attributes.normal as T.BufferAttribute, uv = this.cloth.geometry.attributes.uv!, fast = Math.min(1, this.go.length() / 6), top = STICK - 0.08;
    for (let n = 0; n < p.count; n++) { const u = uv.getX(n), v = uv.getY(n), wave = Math.sin(u * 7 - time * (4 + fast * 12)) * u * (0.012 + 0.035 * fast) + Math.sin(u * 3 + v * 2) * u * 0.03, a = top - DEEP * (1 - v), s = u * WIDE; p.setXYZ(n, GRIP.x + WAY.x * a + SIDE.x * s + Q.x * wave, GRIP.y + WAY.y * a + SIDE.y * s + Q.y * wave, GRIP.z + WAY.z * a + SIDE.z * s + Q.z * wave);
      // smooth folds, not a corner at each thread
      const d = -(Math.cos(u * 7 - time * (4 + fast * 12)) * 7 * u * (0.012 + 0.035 * fast) + Math.cos(u * 3 + v * 2) * 3 * u * 0.03) / WIDE, l = Math.hypot(1, d); lit.setXYZ(n, (Q.x + SIDE.x * d) / l, (Q.y + SIDE.y * d) / l, (Q.z + SIDE.z * d) / l); }
    p.needsUpdate = true; lit.needsUpdate = true;
  }
}
