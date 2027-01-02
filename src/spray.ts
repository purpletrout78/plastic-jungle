import * as T from 'three'; import { BASES, ground } from './map';
/** A stretch of old hose, lying where the last watering left it. */
export function hoseRun(from: [number, number], way: number, len: number, mat: T.Material, y0: number) {
  const pts: T.Vector3[] = [], n = 14; for (let i = 0; i <= n; i++) { const t = (i / n) * len, w = Math.sin(t * 0.34 + from[0]) * 2.4 * Math.min(1, i / 3), x = from[0] + Math.sin(way) * t + Math.cos(way) * w, z = from[1] + Math.cos(way) * t - Math.sin(way) * w; if (i > 2 && BASES.some((b) => Math.hypot(b.x - x, b.z - z) < 21)) break; pts.push(new T.Vector3(x, i ? Math.max(ground(x, z) + 0.2, i === 1 ? y0 - 0.4 : -99) : y0, z)); }
  pts[pts.length - 1].y -= 1.6;
  const g = new T.TubeGeometry(new T.CatmullRomCurve3(pts), 110, 0.38, 9), c = new Float32Array(g.attributes.position.count * 3), a = new T.Color('#2f9a4a'), b = new T.Color('#f0d33a'); for (let i = 0; i < c.length / 3; i++) { const k = i % 10 === 2 || i % 10 === 7 ? b : a; c.set([k.r, k.g, k.b], i * 3); } g.setAttribute('color', new T.BufferAttribute(c, 3));
  const m = new T.Mesh(g, mat); m.castShadow = m.receiveShadow = true; return m;
}
const DROPS = 150, FLY = 1.15;
/** Lawn sprinklers at work: the head ticks round, and every drop is worked out from the clock alone. */
export class Sprinklers {
  group = new T.Group(); private heads: T.InstancedMesh; private drops: T.InstancedMesh; private m = new T.Matrix4(); private q = new T.Quaternion(); private p = new T.Vector3(); private s = new T.Vector3(); private e = new T.Euler(); private up = new T.Vector3(0, 0, 1); private v = new T.Vector3();
  constructor(private at: { x: number; y: number; z: number; s: number; yaw: number }[], head: T.BufferGeometry, mat: T.Material) {
    this.heads = new T.InstancedMesh(head, mat, at.length); this.heads.castShadow = true; this.heads.setColorAt(0, new T.Color('#ffffff')); for (let i = 1; i < at.length; i++) this.heads.setColorAt(i, new T.Color('#ffffff'));
    this.drops = new T.InstancedMesh(new T.SphereGeometry(1, 8, 6), new T.MeshStandardMaterial({ color: '#e2f6ff', roughness: 0.08, transparent: true, opacity: 0.72, emissive: '#9fd4ee', emissiveIntensity: 0.18, depthWrite: false }), at.length * DROPS); this.heads.frustumCulled = this.drops.frustumCulled = false; this.group.add(this.heads, this.drops);
  }
  /** Where the head points: it steps round in clicks, the way they do. */
  private turn(t: number, i: number) { const k = t * 7 + i * 13, f = Math.floor(k), u = Math.min(1, (k - f) * 2.4); return (f + u * u * (3 - 2 * u)) * 0.115; }
  update(t: number, eye: T.Vector3) {
    let n = 0; this.at.forEach((o, i) => {
      const a = o.yaw + this.turn(t, i); this.heads.setMatrixAt(i, this.m.compose(this.p.set(o.x, o.y, o.z), this.q.setFromEuler(this.e.set(0, a, 0)), this.s.setScalar(o.s))); if (Math.hypot(eye.x - o.x, eye.z - o.z) > 75) return;
      for (let j = 0; j < DROPS; j++) {
        const h = Math.abs(Math.sin(j * 127.1 + i * 31.7) * 43758.5) % 1, g = Math.abs(Math.sin(j * 269.5 + i * 7.3) * 23421.3) % 1, age = (t / FLY + j / DROPS) % 1, T0 = age * FLY, b = o.yaw + this.turn(t - T0, i) + (h - 0.5) * 0.24 * (0.3 + age), sp = 9.5 + g * 3.2 - (h > 0.75 ? 4.5 : 0), vy = 5.2 + (g - 0.5) * 1.4, d = 1.7 * o.s + sp * T0 * (1 - 0.18 * age), y = o.y + 4 * o.s + vy * T0 - 7.6 * T0 * T0;
        const x = o.x + Math.sin(b) * d, z = o.z + Math.cos(b) * d; if (y < o.y - 1.5 || y < ground(x, z) || Math.abs(x - eye.x) + Math.abs(y - eye.y) + Math.abs(z - eye.z) < 3.5) continue; const z0 = (0.025 + 0.035 * g) * Math.min(1, age * 8 + 0.4); this.v.set(Math.sin(b) * sp, vy - 15.2 * T0, Math.cos(b) * sp).normalize(); this.drops.setMatrixAt(n++, this.m.compose(this.p.set(x, y, z), this.q.setFromUnitVectors(this.up, this.v), this.s.set(z0, z0, z0 * 2.6)));
      }
    }); this.drops.count = n; this.heads.instanceMatrix.needsUpdate = this.drops.instanceMatrix.needsUpdate = true;
  }
}
