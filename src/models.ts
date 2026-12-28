import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng } from './map';

type V3 = [number, number, number];
/** One coloured piece of a model: a shape, where it sits, how it is turned and stretched. */
function P(g: T.BufferGeometry, c: string | number, p: V3 = [0, 0, 0], r: V3 = [0, 0, 0], s: V3 | number = 1) {
  g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv'); g.applyMatrix4(new T.Matrix4().compose(new T.Vector3(...p), new T.Quaternion().setFromEuler(new T.Euler(...r)), typeof s === 'number' ? new T.Vector3(s, s, s) : new T.Vector3(...s)));
  const col = new T.Color(c), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([col.r, col.g, col.b], i * 3); g.setAttribute('color', new T.BufferAttribute(a, 3)); return g;
}
const join = (...g: T.BufferGeometry[]) => mergeGeometries(g)!;
const ball = (r: number, d = 12) => new T.SphereGeometry(r, d, Math.ceil(d * 0.7)), caps = (r: number, l: number) => new T.CapsuleGeometry(r, l, 4, 10), tube = (a: number, b: number, h: number, n = 10) => new T.CylinderGeometry(a, b, h, n), box = (x: number, y: number, z: number) => new T.BoxGeometry(x, y, z);
/** A box with its edges taken off, which is what makes moulded plastic look moulded. */
function slab(x: number, y: number, z: number, b = 0.06) { const s = new T.Shape(), w = x / 2 - b, h = y / 2 - b; s.moveTo(-w, -h); s.lineTo(w, -h); s.lineTo(w, h); s.lineTo(-w, h); const g = new T.ExtrudeGeometry(s, { depth: z - b * 2, bevelSize: b, bevelThickness: b, bevelSegments: 2 }); g.translate(0, 0, -z / 2 + b); return g; }

// army parts are near-white: the army's colour is multiplied in, so a figure is one colour of plastic
const A = '#ffffff', B = '#d4d4d4', D = '#a2a2a2', X = '#6b6b6b', GOLD = '#ffe9a0';
const HP = Math.PI / 2;
function torso(hero: boolean) {
  const g = [P(caps(0.27, 0.34), A, [0, 1.14, 0], [0, 0, 0], [1.12, 1, 0.82]), P(slab(0.62, 0.13, 0.48), D, [0, 0.9, 0]), P(ball(0.2), A, [0, 1.66, 0.01]), P(ball(0.065, 6), B, [0, 1.64, 0.2]), P(slab(0.4, 0.44, 0.2), B, [0, 1.2, -0.31]), P(tube(0.09, 0.09, 0.44, 8), D, [0, 1.49, -0.31], [0, 0, HP]),
    P(slab(0.13, 0.16, 0.1, 0.02), B, [-0.2, 0.89, 0.22]), P(slab(0.13, 0.16, 0.1, 0.02), B, [0.02, 0.89, 0.24]), P(ball(0.13, 8), A, [0.31, 1.38, 0]), P(ball(0.13, 8), A, [-0.31, 1.38, 0])];
  if (hero) g.push(P(ball(0.25), GOLD, [-0.04, 1.79, -0.01], [0, 0, 0.22], [1.12, 0.42, 1.15]), P(tube(0.215, 0.215, 0.07, 14), X, [0, 1.72, 0]), P(tube(0.014, 0.014, 1.3, 5), D, [-0.15, 2, -0.36], [-0.16, 0, 0]), P(ball(0.05, 6), GOLD, [-0.15, 2.64, -0.46]), P(slab(0.2, 0.06, 0.2, 0.02), GOLD, [0.33, 1.49, 0]), P(slab(0.2, 0.06, 0.2, 0.02), GOLD, [-0.33, 1.49, 0]));
  else g.push(P(new T.SphereGeometry(0.275, 14, 6, 0, 6.3, 0, HP), A, [0, 1.69, 0]), P(tube(0.32, 0.3, 0.05, 16), B, [0, 1.69, 0.01], [0.08, 0, 0])); return join(...g);
}
// arms and weapon turn about the shoulder line
const arm = (hand: V3, sh: V3, c = A) => { const a = new T.Vector3(...sh), b = new T.Vector3(...hand), m = a.clone().add(b).multiplyScalar(0.5), q = new T.Euler().setFromQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), b.clone().sub(a).normalize())); return join(P(caps(0.092, a.distanceTo(b) - 0.08), c, [m.x, m.y, m.z], [q.x, q.y, q.z]), P(ball(0.1, 8), B, hand)); };
const arms = (r: V3, l: V3) => join(arm(r, [-0.32, 0, 0]), arm(l, [0.32, 0, 0]));
const rifle = join(arms([-0.1, -0.12, 0.26], [0.06, -0.06, 0.62]), P(slab(0.09, 0.15, 0.62, 0.02), X, [-0.06, -0.03, 0.36]), P(tube(0.03, 0.03, 0.66, 7), D, [-0.06, 0, 0.94], [HP, 0, 0]), P(slab(0.08, 0.24, 0.1, 0.02), D, [-0.06, -0.2, 0.42], [-0.2, 0, 0]), P(slab(0.08, 0.14, 0.24, 0.02), D, [-0.06, -0.08, 0.02]));
const bazooka = join(arms([-0.3, 0.02, 0.36], [0.0, -0.02, 0.58]), P(tube(0.12, 0.12, 1.5, 12), D, [-0.26, 0.2, 0.28], [HP, 0, 0]), P(tube(0.2, 0.12, 0.2, 12), X, [-0.26, 0.2, -0.54], [-HP, 0, 0]), P(new T.ConeGeometry(0.11, 0.3, 10), GOLD, [-0.26, 0.2, 1.1], [HP, 0, 0]));
const flamer = join(arms([-0.1, -0.16, 0.28], [0.04, -0.1, 0.66]), P(tube(0.055, 0.055, 0.95, 8), X, [-0.06, -0.06, 0.66], [HP, 0, 0]), P(tube(0.1, 0.07, 0.16, 8), GOLD, [-0.06, -0.06, 1.16], [HP, 0, 0]), P(caps(0.12, 0.3), GOLD, [0.14, -0.2, -0.42]), P(caps(0.12, 0.3), GOLD, [-0.14, -0.2, -0.42]));
const leg = join(P(caps(0.125, 0.22), A, [0, -0.18, 0.01]), P(caps(0.105, 0.22), A, [0, -0.5, 0]), P(slab(0.2, 0.17, 0.36, 0.05), D, [0, -0.76, 0.06]));
const crew = (x: number, z: number, yaw: number) => { const g = join(P(caps(0.26, 0.28), A, [0, 0.78, 0], [0.25, 0, 0]), P(ball(0.19), A, [0, 1.2, 0.1]), P(new T.SphereGeometry(0.27, 12, 6, 0, 6.3, 0, HP), A, [0, 1.22, 0.1]), P(tube(0.31, 0.29, 0.05, 14), B, [0, 1.22, 0.1]), P(caps(0.12, 0.34), A, [0.16, 0.42, 0.16], [HP, 0, 0]), P(caps(0.12, 0.34), A, [-0.16, 0.2, -0.1], [HP, 0, 0]), P(caps(0.1, 0.26), A, [0.16, 0.2, 0.36]), P(caps(0.08, 0.42), A, [0.26, 0.84, 0.28], [1.2, 0, 0]), P(caps(0.08, 0.42), A, [-0.26, 0.84, 0.28], [1.2, 0, 0])); g.rotateY(yaw); g.translate(x, 0, z); return g; };
const mortar = join(crew(-0.75, -0.15, 0.9), crew(0.75, -0.25, -0.9), P(tube(0.17, 0.2, 1.45, 14), D, [0, 0.82, 0.18], [0.42, 0, 0]), P(tube(0.21, 0.21, 0.12, 14), X, [0, 1.44, 0.46], [0.42, 0, 0]), P(tube(0.5, 0.56, 0.12, 16), X, [0, 0.06, -0.12]), P(tube(0.04, 0.04, 1.15, 6), X, [0.25, 0.55, 0.52], [-0.35, 0, 0.3]), P(tube(0.04, 0.04, 1.15, 6), X, [-0.25, 0.55, 0.52], [-0.35, 0, -0.3]));
function tankHull() {
  const g = [P(slab(2.3, 0.75, 4.3, 0.16), A, [0, 1, 0]), P(slab(2.2, 0.5, 1.1, 0.12), A, [0, 1.02, 2.05], [0.55, 0, 0]), P(slab(1.7, 0.16, 1.1, 0.05), B, [0, 1.44, -1.4]), P(tube(0.17, 0.17, 0.7, 8), D, [0.7, 1.28, -2.25], [HP, 0, 0]), P(tube(0.17, 0.17, 0.7, 8), D, [-0.7, 1.28, -2.25], [HP, 0, 0]), P(ball(0.15, 8), GOLD, [0.75, 1.25, 2.3]), P(ball(0.15, 8), GOLD, [-0.75, 1.25, 2.3])];
  for (const s of [-1, 1]) { g.push(P(slab(0.72, 0.12, 4.9, 0.05), B, [s * 1.45, 1.2, 0])); for (let i = 0; i < 5; i++) g.push(P(tube(0.4, 0.4, 0.66, 14), i % 2 ? D : B, [s * 1.45, 0.48, -1.7 + i * 0.85], [0, 0, HP])); for (let i = 0; i < 17; i++) g.push(P(box(0.7, 0.1, 0.2), X, [s * 1.45, 0.07, -1.95 + i * 0.245]), P(box(0.7, 0.1, 0.2), X, [s * 1.45, 1.0, -1.95 + i * 0.245])); for (const e of [-1, 1]) for (let i = 1; i < 6; i++) { const a = (i / 6) * Math.PI; g.push(P(box(0.7, 0.1, 0.2), X, [s * 1.45, 0.53 + Math.cos(a) * 0.47, e * (2 + Math.sin(a) * 0.45)], [e * a, 0, 0])); } } return join(...g);
}
const turret = join(P(tube(0.95, 1.18, 0.7, 10), A, [0, 1.82, -0.1]), P(slab(0.9, 0.5, 0.6, 0.1), B, [0, 1.86, 0.95]), P(tube(0.15, 0.17, 2.5, 12), A, [0, 1.9, 2.3], [HP, 0, 0]), P(tube(0.24, 0.24, 0.42, 12), D, [0, 1.9, 3.5], [HP, 0, 0]), P(tube(0.36, 0.4, 0.22, 12), B, [-0.35, 2.28, -0.25]), P(tube(0.02, 0.02, 1.7, 5), D, [0.6, 2.9, -0.7], [-0.15, 0, 0]), P(slab(1.2, 0.4, 0.5, 0.08), D, [0, 1.85, -1.2]));
const heliBody = join(P(ball(1, 18), A, [0, 0.1, 0.5], [0, 0, 0], [0.95, 0.95, 1.5]), P(ball(0.8, 16), '#3a4650', [0, 0.3, 1.25], [0, 0, 0], [0.93, 0.86, 1.05]), P(new T.CylinderGeometry(0.15, 0.5, 3.6, 10), A, [0, 0.3, -2.4], [-HP - 0.05, 0, 0]), P(slab(0.12, 1.2, 0.7, 0.04), B, [0, 0.85, -4.05], [-0.3, 0, 0]), P(slab(1.6, 0.1, 0.45, 0.04), B, [0, 0.4, -3.5]), P(slab(0.7, 0.45, 1.3, 0.12), B, [0, 1.05, 0.1]), P(tube(0.08, 0.08, 0.6, 8), D, [0, 1.5, 0.1]), P(slab(3, 0.12, 0.6, 0.04), B, [0, -0.1, 0.1]),
  ...[-1, 1].flatMap((s) => [P(caps(0.08, 2.6), D, [s * 0.75, -1.15, 0.4], [HP, 0, 0]), P(tube(0.05, 0.05, 0.6, 6), D, [s * 0.65, -0.85, 1.1], [0, 0, s * 0.35]), P(tube(0.05, 0.05, 0.6, 6), D, [s * 0.65, -0.85, -0.3], [0, 0, s * 0.35]), P(tube(0.24, 0.24, 1.1, 12), D, [s * 1.35, -0.25, 0.2], [HP, 0, 0]), P(new T.ConeGeometry(0.16, 0.3, 10), GOLD, [s * 1.35, -0.25, 0.85], [HP, 0, 0])]), P(tube(0.12, 0.12, 0.9, 8), X, [0, -0.75, 1.6], [HP, 0, 0]));
const rotor = join(P(slab(9, 0.06, 0.34, 0.02), X), P(slab(0.34, 0.06, 9, 0.02), X), P(tube(0.2, 0.2, 0.2, 10), D));
const tailRotor = join(P(slab(0.05, 1.5, 0.14, 0.02), X), P(slab(0.05, 0.14, 1.5, 0.02), X));

// insects keep their own colours
const R = '#a3341f', RD = '#5d1a12', RL = '#d2573a';
const legs = (list: [number, number, number][], span: number, h: number, w: number, c: string) => join(...list.map(([s, z, fan]) => { const k = new T.Vector3(s * span * 0.55, h * 1.65, z + fan * 0.45), f = new T.Vector3(s * span, 0.02, z + fan), a = new T.Vector3(s * 0.12, h, z); const seg = (p: T.Vector3, q: T.Vector3, r: number) => { const m = p.clone().add(q).multiplyScalar(0.5), e = new T.Euler().setFromQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), q.clone().sub(p).normalize())); return P(new T.CylinderGeometry(r * 0.6, r, p.distanceTo(q), 5), c, [m.x, m.y, m.z], [e.x, e.y, e.z]); }; return join(seg(a, k, w), seg(k, f, w * 0.8)); }));
const antBody = join(P(ball(0.42, 14), RD, [0, 0.62, -0.85], [0.2, 0, 0], [1, 0.9, 1.35]), P(tube(0.425, 0.425, 0.06, 14), RL, [0, 0.66, -0.8], [HP + 0.2, 0, 0], [0.98, 1, 0.9]), P(ball(0.13, 8), R, [0, 0.55, -0.28]), P(ball(0.25, 12), R, [0, 0.58, 0.08], [0, 0, 0], [0.9, 0.9, 1.35]), P(ball(0.33, 14), RL, [0, 0.68, 0.66], [0.2, 0, 0], [1.08, 0.88, 1]), P(ball(0.09, 8), '#140b08', [0.27, 0.78, 0.8]), P(ball(0.09, 8), '#140b08', [-0.27, 0.78, 0.8]), P(new T.ConeGeometry(0.07, 0.34, 6), RD, [0.13, 0.56, 1.02], [HP, 0, 0.5]), P(new T.ConeGeometry(0.07, 0.34, 6), RD, [-0.13, 0.56, 1.02], [HP, 0, -0.5]), ...[-1, 1].flatMap((s) => [P(tube(0.02, 0.03, 0.45, 5), RD, [s * 0.2, 1.05, 0.85], [0.3, 0, -s * 0.5]), P(tube(0.015, 0.02, 0.42, 5), RD, [s * 0.36, 1.28, 1.08], [1.2, 0, -s * 0.3])]));
const antA = legs([[1, 0.2, 0.55], [-1, 0.05, 0], [1, -0.1, -0.6]], 0.95, 0.5, 0.06, RD), antB = legs([[-1, 0.2, 0.55], [1, 0.05, 0], [-1, -0.1, -0.6]], 0.95, 0.5, 0.06, RD);
const SH = '#2b6e5b', SD = '#173b39', SL = '#4fb089';
const beetleBody = join(P(ball(1.25, 20), SH, [0.04, 1.2, -0.5], [0, 0, 0], [1.02, 0.78, 1.35]), P(box(0.05, 0.1, 3), SD, [0, 2.14, -0.5], [0, 0, 0]), P(ball(0.95, 16), SL, [0, 1.2, 1.05], [0, 0, 0], [1.08, 0.72, 0.62]), P(ball(0.5, 14), SD, [0, 1, 1.75], [0, 0, 0], [1.1, 0.8, 0.9]), P(ball(0.1, 8), '#ffd36b', [0.44, 1.18, 1.95]), P(ball(0.1, 8), '#ffd36b', [-0.44, 1.18, 1.95]), P(new T.ConeGeometry(0.24, 1.9, 10), SD, [0, 1.7, 2.5], [0.85, 0, 0]), P(new T.ConeGeometry(0.14, 0.8, 8), SD, [0, 1.95, 1.5], [0.4, 0, 0]), P(ball(0.16, 8), SL, [0.55, 1.95, -0.2], [0, 0, 0], [1, 0.4, 1.6]), P(ball(0.2, 8), SL, [-0.6, 1.85, -0.9], [0, 0, 0], [1, 0.4, 1.6]));
const beetleA = legs([[1, 0.9, 0.7], [-1, 0, 0], [1, -0.9, -0.7]], 2.1, 0.8, 0.14, SD), beetleB = legs([[-1, 0.9, 0.7], [1, 0, 0], [-1, -0.9, -0.7]], 2.1, 0.8, 0.14, SD);
const Y = '#ffc928', BK = '#2a1c12';
const waspBody = join(P(ball(0.34, 14), BK, [0, 0, 0.15], [0, 0, 0], [0.95, 0.95, 1.2]), P(ball(0.28, 12), Y, [0, -0.02, 0.62]), P(ball(0.12, 8), '#4b1410', [0.19, 0.06, 0.74]), P(ball(0.12, 8), '#4b1410', [-0.19, 0.06, 0.74]), ...[0, 1, 2, 3].map((i) => P(ball(0.34 - i * 0.055, 12), i % 2 ? BK : Y, [0, -0.1 - i * 0.12, -0.35 - i * 0.26], [0, 0, 0], [1, 1, 0.75])), P(new T.ConeGeometry(0.06, 0.45, 6), BK, [0, -0.6, -1.4], [-HP - 0.4, 0, 0]), ...[-1, 1].flatMap((s) => [P(tube(0.02, 0.02, 0.6, 4), BK, [s * 0.2, -0.5, 0.15], [0.3, 0, s * 0.3]), P(tube(0.015, 0.02, 0.4, 4), BK, [s * 0.12, 0.3, 0.85], [0.7, 0, -s * 0.3])]));
const wing = join(P(ball(0.5, 10), '#e8f6ff', [0.68, 0, -0.1], [0, 0.35, 0], [1.25, 0.03, 0.42]));
// indoor insects: cockroach (replaces beetle), housefly (replaces wasp), crumbNest (replaces hill)
const CH = '#4d2410', CL = '#6e3418', CD = '#2e1308', CA = '#a05828';
const curve = (pts: V3[], r0: number, r1: number, c: string, n = 5) => join(...pts.slice(0, -1).map((p, i) => {
  const a = new T.Vector3(...p), b = new T.Vector3(...pts[i + 1]), t0 = i / (pts.length - 1), t1 = (i + 1) / (pts.length - 1);
  const m = a.clone().add(b).multiplyScalar(0.5), e = new T.Euler().setFromQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), b.clone().sub(a).normalize()));
  return P(new T.CylinderGeometry(r0 + (r1 - r0) * t1, r0 + (r1 - r0) * t0, a.distanceTo(b) * 1.06, n), c, [m.x, m.y, m.z], [e.x, e.y, e.z]);
}));
const roachBody = join(
  P(ball(1.12, 12), CD, [0, 0.84, -0.25], [0, 0, 0], [1.02, 0.42, 1.38]),
  P(ball(1.16, 14), CH, [0, 1.18, -0.58], [0, 0, 0], [1.04, 0.68, 1.44]),
  P(ball(0.95, 12), CL, [0.34, 1.38, -0.62], [0.05, 0.08, -0.18], [0.76, 0.56, 1.56]),
  P(ball(0.95, 12), CL, [-0.34, 1.38, -0.62], [0.05, -0.08, 0.18], [0.76, 0.56, 1.56]),
  P(box(0.06, 0.08, 2.7), CD, [0, 1.94, -0.68], [0.04, 0, 0]),
  P(tube(1.06, 1.12, 0.12, 10), CD, [0, 1.02, -1.15], [HP + 0.08, 0, 0], [0.98, 1, 0.48]),
  P(tube(0.88, 0.96, 0.12, 10), CD, [0, 0.98, -1.62], [HP + 0.12, 0, 0], [0.98, 1, 0.46]),
  P(ball(0.98, 12), CA, [0, 1.32, 1.02], [0.22, 0, 0], [1.08, 0.42, 0.78]),
  P(ball(0.76, 10), CH, [0, 1.44, 0.96], [0.2, 0, 0], [1.04, 0.38, 0.72]),
  P(ball(0.5, 10), CD, [0, 0.96, 1.72], [0.25, 0, 0], [0.92, 0.72, 0.64]),
  P(ball(0.11, 6), '#0c0806', [0.34, 1.02, 1.96]), P(ball(0.11, 6), '#0c0806', [-0.34, 1.02, 1.96]),
  ...[-1, 1].flatMap((s) => [
    curve([[s * 0.24, 1.06, 1.96], [s * 0.56, 1.5, 2.55], [s * 0.86, 1.88, 3.15], [s * 1.12, 2.15, 3.65]], 0.045, 0.014, CA, 4),
    P(new T.ConeGeometry(0.06, 0.36, 5), CA, [s * 0.16, 0.76, 2.08], [HP + 0.3, 0, s * 0.35]),
    P(new T.ConeGeometry(0.08, 0.68, 5), CD, [s * 0.42, 0.92, -2.35], [-HP + 0.28, s * 0.38, 0]),
  ]),
);
const roachSpines = (list: [number, number, number][]) => join(...list.map(([s, z, fan]) => join(
  P(new T.ConeGeometry(0.055, 0.26, 4), CD, [s * 1.38, 0.88, z + fan * 0.58], [0, 0, -s * 0.95]),
  P(new T.ConeGeometry(0.048, 0.22, 4), CD, [s * 1.66, 0.52, z + fan * 0.76], [0, 0, -s * 0.85]),
)));
const rA: [number, number, number][] = [[1, 0.9, 0.75], [-1, 0, 0], [1, -0.9, -0.75]], rB: [number, number, number][] = [[-1, 0.9, 0.75], [1, 0, 0], [-1, -0.9, -0.75]];
const roachA = join(legs(rA, 2.1, 0.75, 0.11, CD), roachSpines(rA)), roachB = join(legs(rB, 2.1, 0.75, 0.11, CD), roachSpines(rB));
const FM = '#1e262e', FB = '#2b3c46', FD = '#14191e', FE = '#b82820';
const flyBody = join(
  P(ball(0.38, 12), FM, [0, 0.05, 0.1], [0, 0, 0], [1.04, 1.0, 1.18]),
  P(box(0.05, 0.08, 0.72), FD, [0.13, 0.4, 0.08]), P(box(0.05, 0.08, 0.72), FD, [-0.13, 0.4, 0.08]),
  P(ball(0.46, 12), FB, [0, -0.18, -0.68], [-0.22, 0, 0], [1.08, 0.94, 1.24]),
  P(tube(0.45, 0.43, 0.09, 12), FD, [0, -0.13, -0.52], [HP - 0.22, 0, 0], [1.04, 1, 0.92]),
  P(tube(0.41, 0.36, 0.09, 12), FM, [0, -0.21, -0.82], [HP - 0.22, 0, 0], [1.02, 1, 0.9]),
  P(ball(0.28, 10), FD, [0, -0.02, 0.58], [0, 0, 0], [1.06, 0.95, 0.9]),
  P(ball(0.24, 12), FE, [0.19, 0.04, 0.7], [0, 0.25, 0], [0.85, 1.08, 0.98]),
  P(ball(0.24, 12), FE, [-0.19, 0.04, 0.7], [0, -0.25, 0], [0.85, 1.08, 0.98]),
  P(tube(0.05, 0.09, 0.28, 6), FD, [0, -0.28, 0.74], [0.55, 0, 0]),
  ...[-1, 1].flatMap((s) => [
    P(tube(0.02, 0.024, 0.18, 4), FD, [s * 0.07, 0.14, 0.88], [0.9, 0, -s * 0.3]),
    P(tube(0.028, 0.024, 0.34, 4), FD, [s * 0.22, -0.34, 0.28], [0.35, 0, s * 0.35]),
    P(tube(0.028, 0.024, 0.34, 4), FD, [s * 0.24, -0.36, 0.02], [0, 0, s * 0.42]),
    P(tube(0.028, 0.024, 0.36, 4), FD, [s * 0.22, -0.35, -0.26], [-0.45, 0, s * 0.38]),
  ]),
);
const flyWing = join(
  P(ball(0.5, 10), '#d9eaf5', [0.66, 0, -0.14], [0, 0.28, 0], [1.3, 0.025, 0.54]),
  P(box(1.12, 0.024, 0.045), '#5f717f', [0.56, 0.015, 0.06], [0, 0.2, 0]),
  P(box(0.86, 0.02, 0.03), '#6e8292', [0.68, 0.014, -0.12], [0, 0.42, 0]),
  P(box(0.62, 0.02, 0.028), '#6e8292', [0.56, 0.014, -0.22], [0, 0.08, 0]),
);
function crumbNest() {
  const r = rng(17), g = [
    P(new T.CylinderGeometry(1.58, 5.15, 3.85, 18, 3), '#b88240', [0, 1.62, 0]),
    P(tube(1.62, 1.88, 0.52, 14), '#8f5522', [0, 3.56, 0]),
    P(tube(1.12, 1.12, 0.14, 14), '#170b06', [0, 3.82, 0]),
    // dark side tunnel entrance framed by toasted biscuit chunks
    P(tube(1.05, 1.05, 0.72, 12), '#170b06', [0, 0.85, 3.65], [HP, 0, 0]),
    P(slab(2.4, 0.58, 1.25, 0.12), '#d6a056', [0, 2.02, 3.6], [0.12, 0.06, -0.05]),
    P(slab(0.85, 1.8, 1.35, 0.12), '#c4863c', [-1.25, 1.05, 3.45], [0, -0.25, 0.1]),
    P(slab(0.85, 1.75, 1.3, 0.12), '#c98d44', [1.22, 1.0, 3.42], [0, 0.28, -0.12]),
  ];
  const cc = ['#d69c4e', '#b57430', '#e6b868', '#8e5422'];
  for (let i = 0; i < 40; i++) {
    const a = r() * 6.28, t = r(), d = 5.0 - t * 3.15, x = Math.sin(a) * d, z = Math.cos(a) * d;
    if (z > 2.4 && Math.abs(x) < 1.35 && t < 0.48) continue;
    g.push(P(new T.IcosahedronGeometry(0.28 + r() * 0.42, 0), cc[i % 4], [x, t * 3.25 + 0.05, z], [r() * 3, r() * 3, r() * 3], [1 + r() * 0.35, 0.8 + r() * 0.3, 1]));
  }
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * 6.28 + 0.4, d = 3.1 + r() * 1.65, x = Math.sin(a) * d, z = Math.cos(a) * d;
    if (z > 2.6 && Math.abs(x) < 1.6) continue;
    g.push(P(slab(1.1 + r() * 0.65, 0.34, 0.95 + r() * 0.55, 0.08), i % 2 ? '#d9a458' : '#c2853e', [x, 0.35 + r() * 1.75, z], [r() * 0.7 - 0.35, r() * 6.28, r() * 0.6 - 0.3]));
  }
  const sc = ['#fffdf6', '#f2ebd8', '#e6eef5'];
  for (let i = 0; i < 16; i++) {
    const a = r() * 6.28, d = 3.3 + r() * 1.9, x = Math.sin(a) * d, z = Math.cos(a) * d;
    g.push(P(box(0.24 + r() * 0.16, 0.2 + r() * 0.14, 0.24 + r() * 0.16), sc[i % 3], [x, 0.12 + (d < 4.2 ? 0.5 : 0), z], [r() * 2, r() * 2, r() * 2]));
  }
  return join(...g);
}
function hill() { const r = rng(5), g = [P(new T.CylinderGeometry(1.5, 5.3, 4.2, 22, 4), '#9a6238', [0, 1.5, 0]), P(tube(1.5, 1.7, 0.5, 16), '#7c4a29', [0, 3.6, 0]), P(tube(1.05, 1.05, 0.12, 16), '#1d0f0a', [0, 3.85, 0])]; for (let i = 0; i < 46; i++) { const a = r() * 6.28, t = r(), d = 5.2 - t * 3.4; g.push(P(new T.IcosahedronGeometry(0.25 + r() * 0.4, 0), ['#b5794a', '#8a5530', '#c98f5c'][i % 3], [Math.sin(a) * d, t * 3.2 - 0.1, Math.cos(a) * d], [r() * 3, r() * 3, 0])); } return join(...g); }

function bunkerBase() {
  const S1 = '#d8b878', S2 = '#c2a268', DK = '#1e2124';
  const g: T.BufferGeometry[] = [
    // sunken plinth so sloped terrain never leaves floating corners
    P(slab(3.6, 0.62, 3.2, 0.08), D, [0, -0.05, -0.08]),
    // interior deck under the gun mount
    P(slab(2.6, 0.14, 2.0, 0.03), '#24272a', [0, 1.09, -0.05]),
    // low armored front & angled cheek breastwork beneath the firing slit
    P(slab(2.45, 0.92, 0.72, 0.08), A, [0, 0.7, 0.92]),
    P(slab(1.18, 0.92, 0.7, 0.08), A, [1.32, 0.7, 0.56], [0, 0.72, 0]),
    P(slab(1.18, 0.92, 0.7, 0.08), A, [-1.32, 0.7, 0.56], [0, -0.72, 0]),
    // thick side & rear armored pillbox walls
    P(slab(0.68, 1.66, 1.62, 0.08), A, [1.46, 1.05, -0.52], [0, 0.14, 0]),
    P(slab(0.68, 1.66, 1.62, 0.08), A, [-1.46, 1.05, -0.52], [0, -0.14, 0]),
    P(slab(2.96, 1.66, 0.72, 0.08), A, [0, 1.05, -1.18]),
    // slender outer roof struts framing the wide panoramic embrasure
    P(tube(0.11, 0.13, 0.72, 8), D, [1.54, 1.48, 0.22]),
    P(tube(0.11, 0.13, 0.72, 8), D, [-1.54, 1.48, 0.22]),
    // dark recessed interior back wall behind the traversing gun
    P(slab(2.45, 0.66, 0.7, 0.02), DK, [0, 1.46, -0.56]),
    // rear bunker access door with frame and handle
    P(slab(1.06, 1.32, 0.1, 0.03), B, [0, 0.88, -1.52]),
    P(slab(0.84, 1.16, 0.12, 0.02), X, [0, 0.84, -1.56]),
    P(ball(0.06, 6), GOLD, [0.28, 0.84, -1.64]),
    // heavy overhanging roof slab + brow trim + cupola hatch + facing chevron
    P(slab(3.76, 0.36, 3.32, 0.09), B, [0, 1.92, -0.04]),
    P(slab(3.26, 0.14, 0.44, 0.04), D, [0, 1.77, 1.36]),
    P(slab(2.74, 0.16, 2.12, 0.06), A, [0, 2.13, -0.24]),
    P(tube(0.55, 0.62, 0.18, 12), D, [0, 2.24, -0.48]),
    P(tube(0.42, 0.42, 0.06, 12), B, [0, 2.34, -0.48]),
    P(new T.ConeGeometry(0.4, 0.72, 3), GOLD, [0, 2.15, 0.92], [HP, 0, 0], [1, 1, 0.22]),
    // radio antenna on rear-left roof
    P(tube(0.02, 0.032, 1.05, 5), D, [-1.22, 2.6, -1.04]),
    P(ball(0.055, 6), GOLD, [-1.22, 3.14, -1.04]),
    // corner reinforcement ribs (team-color trim)
    P(slab(0.24, 1.72, 0.24, 0.04), B, [1.56, 1.02, -1.3]),
    P(slab(0.24, 1.72, 0.24, 0.04), B, [-1.56, 1.02, -1.3]),
  ];
  // two staggered courses of sandbags around the front arc and side flanks
  for (let i = 0; i < 7; i++) {
    const a = -1.2 + (i / 6) * 2.4;
    g.push(P(caps(0.18, 0.44), i % 2 ? S2 : S1, [Math.sin(a) * 1.98, 0.24, 0.12 + Math.cos(a) * 1.56], [0, a + HP, HP], [0.85, 1, 1.3]));
  }
  for (let i = 0; i < 6; i++) {
    const a = -1.0 + (i / 5) * 2.0;
    g.push(P(caps(0.17, 0.42), i % 2 ? S1 : S2, [Math.sin(a) * 1.9, 0.5, 0.14 + Math.cos(a) * 1.5], [0, a + HP, HP], [0.82, 1, 1.26]));
  }
  for (const s of [-1, 1]) {
    g.push(P(caps(0.18, 0.44), S1, [s * 1.96, 0.24, -0.58], [HP, 0, 0], [1.2, 1, 0.85]));
    g.push(P(caps(0.18, 0.44), S2, [s * 1.96, 0.24, -1.16], [HP, 0, 0], [1.2, 1, 0.85]));
    g.push(P(caps(0.17, 0.42), S2, [s * 1.9, 0.5, -0.86], [HP, 0, 0], [1.18, 1, 0.82]));
  }
  return join(...g);
}
function bunkerGun() {
  const g: T.BufferGeometry[] = [
    // tripod / pedestal mount seated at [0, 1.38, 0.45]
    P(tube(0.1, 0.14, 0.34, 8), D, [0, 1.2, 0.45]),
    P(tube(0.18, 0.22, 0.08, 10), X, [0, 1.06, 0.45]),
    P(tube(0.032, 0.036, 0.48, 6), X, [0.16, 1.12, 0.28], [0.55, 0, -0.55]),
    P(tube(0.032, 0.036, 0.48, 6), X, [-0.16, 1.12, 0.28], [0.55, 0, 0.55]),
    // armored receiver cradle and compact gun shield
    P(slab(0.38, 0.24, 0.68, 0.03), X, [0, 1.38, 0.46]),
    P(slab(0.68, 0.34, 0.07, 0.02), D, [0, 1.44, 0.78]),
    // ammo cans (brass box pops cleanly inside the slit)
    P(slab(0.16, 0.22, 0.26, 0.02), GOLD, [0.28, 1.36, 0.46]),
    P(slab(0.13, 0.19, 0.22, 0.02), B, [-0.26, 1.36, 0.46]),
    // rear spade grips
    P(tube(0.026, 0.026, 0.24, 6), X, [0.11, 1.36, 0.05]),
    P(tube(0.026, 0.026, 0.24, 6), X, [-0.11, 1.36, 0.05]),
    P(slab(0.28, 0.05, 0.05, 0.01), D, [0, 1.44, 0.06]),
  ];
  // twin heavy machine-gun barrels pointing +Z
  for (const s of [-1, 1]) {
    const x = s * 0.11;
    g.push(
      P(tube(0.06, 0.06, 0.86, 8), D, [x, 1.42, 1.12], [HP, 0, 0]),
      P(tube(0.032, 0.035, 1.18, 8), X, [x, 1.42, 1.34], [HP, 0, 0]),
      P(tube(0.048, 0.038, 0.16, 8), D, [x, 1.42, 1.94], [HP, 0, 0]),
    );
  }
  return join(...g);
}

const arch = (r: number, len: number, segs = 16) => new T.CylinderGeometry(r, r, len, segs, 1, false, -HP, Math.PI);
const bag = (r = 0.16, l = 0.36) => new T.CapsuleGeometry(r, l, 2, 7);
function star(outer: number, inner: number, depth: number, b = 0.015) {
  const s = new T.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + HP, r = i % 2 ? inner : outer;
    if (i) s.lineTo(Math.cos(a) * r, Math.sin(a) * r); else s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  s.closePath();
  const g = new T.ExtrudeGeometry(s, { depth, bevelSize: b, bevelThickness: b, bevelSegments: 1 });
  g.translate(0, 0, -depth / 2);
  return g;
}
function wedge(w: number, d: number, h: number, b = 0.04) {
  const s = new T.Shape();
  s.moveTo(-d / 2, 0); s.lineTo(d / 2, 0); s.lineTo(-d / 2 + 0.08, h); s.closePath();
  const g = new T.ExtrudeGeometry(s, { depth: w - b * 2, bevelSize: b, bevelThickness: b, bevelSegments: 1 });
  g.translate(0, 0, -w / 2 + b); g.rotateY(HP);
  return g;
}

function barracks() {
  const S1 = '#cbb584', S2 = '#b8a272', DK = '#1e2124';
  const g: T.BufferGeometry[] = [
    // foundation plinth seated at y = 0
    P(slab(5.4, 0.35, 5.2, 0.08), D, [0, 0.175, 0]),
    // lower skirt wall + eaves trim + arched Quonset barrel
    P(slab(4.36, 0.56, 4.38, 0.05), B, [0, 0.63, 0]),
    P(slab(4.56, 0.12, 4.54, 0.03), D, [0, 0.9, 0]),
    P(arch(2.15, 4.4, 16), A, [0, 0.85, 0], [-HP, 0, 0]),
    // front arched vestibule doorway facing +Z
    P(slab(2.04, 0.09, 0.62, 0.025), D, [0, 0.395, 2.28]),
    P(slab(0.32, 1.18, 0.44, 0.04), B, [0.78, 0.94, 2.38]),
    P(slab(0.32, 1.18, 0.44, 0.04), B, [-0.78, 0.94, 2.38]),
    P(arch(0.92, 0.36, 12), D, [0, 1.44, 2.32], [-HP, 0, 0]),
    P(new T.TorusGeometry(0.78, 0.14, 6, 12, Math.PI), B, [0, 1.44, 2.48]),
    P(box(1.26, 1.04, 0.14), DK, [0, 0.92, 2.36]),
    P(arch(0.63, 0.14, 12), DK, [0, 1.44, 2.36], [-HP, 0, 0]),
    // gold star emblem medallion over front doorway
    P(tube(0.36, 0.36, 0.08, 12), D, [0, 2.66, 2.25], [HP, 0, 0]),
    P(star(0.3, 0.125, 0.07), GOLD, [0, 2.66, 2.32]),
    // rear service door
    P(slab(1.12, 1.34, 0.18, 0.03), B, [0, 1.02, -2.24]),
    P(box(0.84, 1.16, 0.1), X, [0, 0.98, -2.3]),
    P(ball(0.055, 6), GOLD, [0.28, 0.98, -2.38]),
    // primary ridge turbine vent + secondary rear pipe vent
    P(slab(0.76, 0.32, 0.92, 0.05), D, [0, 3.0, -0.35]),
    P(tube(0.24, 0.28, 0.22, 8), B, [0, 3.22, -0.35]),
    P(new T.ConeGeometry(0.42, 0.22, 8), D, [0, 3.38, -0.35]),
    P(tube(0.14, 0.16, 0.32, 8), D, [0, 3.04, -1.42]),
    P(tube(0.2, 0.2, 0.06, 8), X, [0, 3.22, -1.42]),
  ];
  // 4 raised Quonset arch ribs framing 3 window bays per side
  for (const z of [-2.12, -0.72, 0.72, 2.12]) {
    g.push(P(arch(2.24, 0.22, 16), B, [0, 0.85, z], [-HP, 0, 0]));
  }
  for (const s of [-1, 1]) {
    // 3 side windows with dark recessed frames, panes, mullions, and brow awnings
    for (const z of [-1.42, 0, 1.42]) {
      g.push(
        P(slab(0.42, 0.68, 0.78, 0.04), X, [s * 2.04, 1.24, z]),
        P(box(0.08, 0.46, 0.56), DK, [s * 2.23, 1.24, z]),
        P(box(0.04, 0.48, 0.05), X, [s * 2.27, 1.24, z]),
        P(box(0.04, 0.05, 0.58), X, [s * 2.27, 1.24, z]),
        P(slab(0.28, 0.07, 0.84, 0.02), D, [s * 2.2, 1.6, z], [0, 0, -s * 0.25]),
      );
    }
    // two courses of sandbags wrapping each front corner
    g.push(
      P(bag(), S1, [s * 1.48, 0.48, 2.34], [0, 0, HP], [0.85, 1, 1.2]),
      P(bag(), S2, [s * 2.12, 0.48, 2.3], [0, -s * 0.3, HP], [0.85, 1, 1.2]),
      P(bag(), S1, [s * 2.42, 0.48, 1.78], [HP, 0, 0], [1.2, 1, 0.85]),
      P(bag(0.15, 0.34), S2, [s * 1.66, 0.72, 2.32], [0, -s * 0.12, HP], [0.82, 1, 1.18]),
      P(bag(0.15, 0.34), S1, [s * 2.26, 0.72, 2.08], [0, -s * 0.78, HP], [0.82, 1, 1.18]),
    );
  }
  return join(...g);
}

function armory() {
  const DK = '#1d2024';
  const g: T.BufferGeometry[] = [
    // wide beveled foundation plinth seated at y = 0
    P(slab(6.2, 0.4, 5.8, 0.1), D, [0, 0.2, 0]),
    // heavy industrial core + upper clerestory block + dark side window band
    P(slab(4.8, 1.48, 4.6, 0.1), A, [0, 1.14, -0.15]),
    P(slab(4.56, 0.88, 4.44, 0.08), B, [0, 2.22, -0.15]),
    P(box(4.62, 0.3, 3.3), X, [0, 2.22, -0.15]),
    P(box(4.66, 0.18, 3.24), DK, [0, 2.22, -0.15]),
    // wide vehicle bay portal facing +Z
    P(slab(0.66, 1.98, 0.64, 0.06), B, [1.68, 1.39, 2.24]),
    P(slab(0.66, 1.98, 0.64, 0.06), B, [-1.68, 1.39, 2.24]),
    P(slab(4.18, 0.62, 0.76, 0.07), B, [0, 2.4, 2.3]),
    P(box(2.74, 1.72, 0.14), DK, [0, 1.26, 2.12]),
    // partially raised slatted garage shutter
    P(box(2.72, 0.56, 0.1), X, [0, 1.82, 2.22]),
    P(box(2.7, 0.05, 0.13), D, [0, 1.62, 2.23]),
    P(box(2.7, 0.05, 0.13), D, [0, 1.82, 2.23]),
    P(box(2.7, 0.05, 0.13), D, [0, 2.0, 2.23]),
    // gold hazard stripe backing on lintel
    P(box(3.74, 0.34, 0.04), DK, [0, 2.4, 2.68]),
    // sloped vehicle entry ramp
    P(slab(2.86, 0.16, 0.72, 0.04), D, [0, 0.24, 2.66], [0.22, 0, 0]),
    // rear service door between exhaust housings
    P(slab(1.06, 1.28, 0.16, 0.03), B, [0, 1.04, -2.44]),
    P(box(0.8, 1.08, 0.1), X, [0, 0.99, -2.5]),
    P(ball(0.055, 6), GOLD, [0.26, 0.99, -2.57]),
  ];
  for (let i = 0; i < 8; i++) {
    g.push(P(box(0.18, 0.22, 0.05), GOLD, [-1.54 + i * 0.44, 2.4, 2.69], [0, 0, 0.52]));
  }
  // 3 stepped sawtooth industrial roof ridges with framed forward-facing skylights
  for (const z of [1.24, -0.14, -1.52]) {
    g.push(
      P(wedge(3.96, 1.38, 0.72), A, [0, 2.62, z]),
      P(box(3.52, 0.28, 0.08), DK, [0, 2.95, z + 0.66], [-0.11, 0, 0]),
      P(box(0.08, 0.3, 0.1), B, [-0.88, 2.95, z + 0.66], [-0.11, 0, 0]),
      P(box(0.08, 0.3, 0.1), B, [0.88, 2.95, z + 0.66], [-0.11, 0, 0]),
    );
  }
  for (const s of [-1, 1]) {
    // sloped side armor skirt, parapet coping, corner bollard, and twin rear smokestacks
    g.push(
      P(slab(0.54, 1.82, 4.5, 0.08), B, [s * 2.28, 1.24, -0.15], [0, 0, s * 0.18]),
      P(slab(0.32, 0.54, 4.46, 0.05), D, [s * 2.16, 2.86, -0.15]),
      P(tube(0.14, 0.16, 0.56, 8), D, [s * 1.98, 0.68, 2.58]),
      P(tube(0.148, 0.148, 0.15, 8), GOLD, [s * 1.98, 0.9, 2.58]),
      P(slab(0.92, 1.88, 0.86, 0.06), D, [s * 1.48, 1.34, -2.36]),
      P(tube(0.4, 0.45, 0.24, 10), D, [s * 1.48, 2.38, -2.36]),
      P(tube(0.28, 0.38, 1.24, 10), X, [s * 1.48, 3.08, -2.36]),
      P(tube(0.36, 0.37, 0.09, 10), D, [s * 1.48, 2.92, -2.36]),
      P(tube(0.305, 0.32, 0.12, 10), GOLD, [s * 1.48, 3.46, -2.36]),
      P(tube(0.34, 0.3, 0.14, 10), D, [s * 1.48, 3.74, -2.36]),
      P(tube(0.21, 0.21, 0.04, 10), DK, [s * 1.48, 3.8, -2.36]),
    );
    // 3 armored side buttresses seated on the plinth
    for (const z of [-1.75, -0.15, 1.45]) {
      g.push(
        P(slab(0.68, 2.1, 0.52, 0.06), D, [s * 2.42, 1.28, z], [0, 0, s * 0.22]),
        P(slab(0.64, 0.24, 0.6, 0.04), B, [s * 2.3, 2.3, z]),
      );
    }
  }
  return join(...g);
}

function helipad() {
  const DK = '#1e2124';
  const g: T.BufferGeometry[] = [
    // raised octagonal landing deck (base at y = 0, top at y = 0.45) with dark apron and team-color rim
    P(tube(3.7, 3.9, 0.45, 8), D, [0, 0.225, 0], [0, Math.PI / 8, 0]),
    P(tube(2.96, 2.96, 0.03, 8), X, [0, 0.455, 0], [0, Math.PI / 8, 0]),
    P(new T.TorusGeometry(3.32, 0.21, 6, 8), A, [0, 0.47, 0], [HP, 0, Math.PI / 8], [1, 1, 0.56]),
    // bold gold circle and non-overlapping H landing marking at y = 0.48
    P(new T.TorusGeometry(2.12, 0.08, 5, 16), GOLD, [0, 0.47, 0], [HP, 0, 0], [1, 1, 0.42]),
    P(box(0.54, 0.06, 2.48), GOLD, [-0.82, 0.48, 0]),
    P(box(0.54, 0.06, 2.48), GOLD, [0.82, 0.48, 0]),
    P(box(1.1, 0.06, 0.54), GOLD, [0, 0.48, 0]),
    // facing chevron on the +Z curb edge
    P(new T.ConeGeometry(0.28, 0.42, 3), GOLD, [0, 0.615, 3.07], [HP, 0, 0], [1, 1, 0.24]),
    // raised +X side equipment platform with control box and fuel-drum cluster
    P(slab(0.84, 0.58, 2.36, 0.06), D, [3.26, 0.29, 0]),
    P(slab(0.56, 0.9, 0.68, 0.05), B, [3.24, 1.03, -0.5]),
    P(slab(0.14, 0.34, 0.5, 0.02), DK, [2.98, 1.25, -0.5], [0, 0, 0.32]),
    P(ball(0.08, 6), GOLD, [3.24, 1.55, -0.5]),
    P(tube(0.018, 0.024, 0.66, 5), D, [3.38, 1.79, -0.72]),
    P(slab(0.42, 0.3, 0.36, 0.03), X, [3.28, 0.73, -0.98]),
    // two ribbed fuel drums with gold bands and filler caps
    P(tube(0.24, 0.24, 0.72, 10), A, [3.26, 0.94, 0.22]),
    P(tube(0.26, 0.26, 0.05, 10), D, [3.26, 0.75, 0.22]),
    P(tube(0.26, 0.26, 0.05, 10), D, [3.26, 1.13, 0.22]),
    P(tube(0.255, 0.255, 0.09, 10), GOLD, [3.26, 0.94, 0.22]),
    P(tube(0.05, 0.05, 0.05, 6), GOLD, [3.34, 1.32, 0.16]),
    P(tube(0.24, 0.24, 0.72, 10), B, [3.22, 0.94, 0.78]),
    P(tube(0.26, 0.26, 0.05, 10), D, [3.22, 0.75, 0.78]),
    P(tube(0.26, 0.26, 0.05, 10), D, [3.22, 1.13, 0.78]),
    P(tube(0.255, 0.255, 0.09, 10), GOLD, [3.22, 0.94, 0.78]),
    P(tube(0.05, 0.05, 0.05, 6), GOLD, [3.3, 1.32, 0.72]),
    // windsock pole rising on the back edge (y ~ 2.4)
    P(tube(0.18, 0.22, 0.16, 8), B, [0, 0.58, -3.07]),
    P(tube(0.045, 0.06, 1.84, 6), D, [0, 1.48, -3.07]),
    P(ball(0.07, 6), GOLD, [0, 2.43, -3.07]),
    P(tube(0.025, 0.025, 0.22, 5), D, [0.11, 2.26, -3.07], [0, 0, -HP]),
    P(tube(0.13, 0.16, 0.26, 8), GOLD, [0.34, 2.24, -3.07], [0, 0, -HP - 0.12]),
    P(tube(0.1, 0.13, 0.24, 8), A, [0.58, 2.2, -3.07], [0, 0, -HP - 0.17]),
    P(tube(0.065, 0.1, 0.22, 8), GOLD, [0.8, 2.15, -3.07], [0, 0, -HP - 0.22]),
  ];
  // 4 corner beacon bollards with gold lights along the diagonal rim mid-edges
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const x = sx * 2.17, z = sz * 2.17;
    g.push(
      P(tube(0.18, 0.22, 0.14, 8), B, [x, 0.58, z]),
      P(tube(0.11, 0.13, 0.5, 8), X, [x, 0.88, z]),
      P(ball(0.15, 8), GOLD, [x, 1.18, z]),
      P(tube(0.15, 0.15, 0.05, 8), D, [x, 1.33, z]),
    );
  }
  return join(...g);
}

export const rigs: Record<string, T.BufferGeometry[]> = {
  soldier: [torso(false), rifle, leg, leg], hero: [torso(true), rifle, leg, leg], bazooka: [bazooka], flamer: [flamer], mortar: [mortar], tank: [tankHull(), turret], heli: [heliBody, rotor, tailRotor], bunker: [bunkerBase(), bunkerGun()],
  barracks: [barracks()], armory: [armory()], helipad: [helipad()],
  ant: [antBody, antA, antB], beetle: [beetleBody, beetleA, beetleB], wasp: [waspBody, wing, wing], hill: [hill()],
  cockroach: [roachBody, roachA, roachB], fly: [flyBody, flyWing, flyWing], crumbNest: [crumbNest()],
};

// ---- the garden. Each is drawn at scale 1 and stretched by its prop
/** A long drooping leaf with a folded midrib. */
function leaf(len: number, w: number, droop: number, up: number, c1: string, c2: string, segs = 6) {
  const pos: number[] = [], col: number[] = [], a = new T.Color(c1), b = new T.Color(c2), pts: [T.Vector3, number][] = []; let p = new T.Vector3(), ang = up; for (let i = 0; i <= segs; i++) { const t = i / segs; pts.push([p.clone(), w * Math.sin(Math.PI * Math.min(1, 0.1 + t * 0.9)) ** 0.8]); p = p.clone().add(new T.Vector3(0, Math.sin(ang), Math.cos(ang)).multiplyScalar(len / segs)); ang -= droop / segs; }
  for (let i = 0; i < segs; i++) { const [p0, w0] = pts[i], [p1, w1] = pts[i + 1], fold = 0.28; for (const s of [-1, 1]) { const e0 = new T.Vector3(s * w0, p0.y + w0 * fold, p0.z), e1 = new T.Vector3(s * w1, p1.y + w1 * fold, p1.z), v = s > 0 ? [p0, p1, e0, e0, p1, e1] : [p0, e0, p1, p1, e0, e1], cs = s > 0 ? [a, a, b, b, a, b] : [a, b, a, a, b, b]; v.forEach((q, k) => { pos.push(q.x, q.y, q.z); col.push(cs[k].r, cs[k].g, cs[k].b); }); } }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); return g;
}
function fern() { const g = [P(new T.CylinderGeometry(0.42, 0.8, 8.4, 9, 4), '#7a8f3e', [0, 4, 0])]; for (let i = 0; i < 6; i++) g.push(P(tube(0.62 - i * 0.03, 0.72 - i * 0.04, 0.22, 9), '#5c7330', [0, 1 + i * 1.3, 0])); for (let i = 0; i < 9; i++) { const l = leaf(7.4 - (i % 3) * 0.9, 1.25, 1.7, 0.75 - (i % 3) * 0.24, '#b9d94f', i % 2 ? '#3f9440' : '#2f8043'); l.rotateY((i / 9) * 6.28 + (i % 3) * 0.2); l.translate(0, 7.9 - (i % 3) * 0.5, 0); g.push(l); } for (let i = 0; i < 4; i++) { const l = leaf(3, 0.7, 1.2, 1, '#a6cf4a', '#3d8a3c', 4); l.rotateY(i * 1.57 + 0.5); g.push(l); } return join(...g); }
function daisy() { const g = [P(new T.CylinderGeometry(0.22, 0.4, 11, 7), '#5fa03e', [0, 5.4, 0]), P(ball(1.1, 14), '#ffc52e', [0, 11.1, 0.1], [0.3, 0, 0], [1, 0.5, 1])]; for (let i = 0; i < 12; i++) { const l = leaf(3, 0.62, 0.7, 0.3, '#ffffff', '#f2e9ff', 4); l.rotateY((i / 12) * 6.28); l.rotateX(0.3); l.translate(0, 10.9, 0); g.push(l); } for (let i = 0; i < 5; i++) { const l = leaf(3.6, 0.7, 1.4, 1.1, '#8fc749', '#3f9440', 5); l.rotateY(i * 1.26); g.push(l); } return join(...g); }
function mushroom() { const g = [P(new T.CylinderGeometry(0.72, 1, 3.6, 14), '#f6e6c8', [0, 1.7, 0]), P(new T.SphereGeometry(2.7, 22, 10, 0, 6.3, 0, HP), '#e2412f', [0, 3.35, 0], [0, 0, 0], [1, 0.72, 1]), P(new T.CylinderGeometry(2.68, 0.8, 0.45, 22), '#f2d7ae', [0, 3.14, 0]), P(tube(1.15, 0.95, 0.18, 14), '#fff3da', [0, 2.5, 0])]; const r = rng(3); for (let i = 0; i < 11; i++) { const a = i * 2.4, t = 0.15 + (i / 11) * 1.15, y = Math.cos(t), s = Math.sin(t); g.push(P(ball(0.2 + r() * 0.22, 8), '#fff6e8', [Math.sin(a) * s * 2.66, 3.35 + y * 1.92, Math.cos(a) * s * 2.66], [0, 0, 0], [1, 0.65, 1])); } return join(...g); }
function rock() { const g = new T.IcosahedronGeometry(2.75, 3), p = g.attributes.position, v = new T.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const k = 1 + 0.09 * Math.sin(v.x * 1.7 + 1) * Math.cos(v.z * 1.5) + 0.06 * Math.sin(v.y * 3 + v.x); p.setXYZ(i, v.x * k, Math.max(-0.8, v.y * k * 0.78 + 0.85), v.z * k); } const moss = new T.SphereGeometry(1.7, 14, 6, 0, 6.3, 0, 1.2); return join(P(g, '#9aa6ad'), P(moss, '#7fa53f', [0.4, 1.75, -0.2], [0, 0, -0.1], [1.1, 0.75, 1])); }
function can() { const g = [P(tube(3, 3, 7.8, 32), '#d8dde0', [0, 3.9, 0]), P(tube(3.04, 3.04, 5, 32), '#e8473b', [0, 3.9, 0]), P(tube(3.06, 3.06, 0.6, 32), '#fff1d2', [0, 5.7, 0]), P(tube(3.06, 3.06, 0.6, 32), '#fff1d2', [0, 2.1, 0]), P(new T.CircleGeometry(1.25, 24), '#fff1d2', [0, 3.9, 3.09]), P(ball(0.8, 14), '#e8473b', [0, 3.8, 3.05], [0, 0, 0], [1, 1, 0.12]), P(tube(0.12, 0.2, 0.5, 6), '#5fa03e', [0, 4.7, 3.1])]; for (const y of [0.15, 1, 6.9, 7.75]) g.push(P(new T.TorusGeometry(3.04, 0.12, 6, 32), '#f4f7f8', [0, y, 0], [HP, 0, 0])); g.push(P(tube(2.8, 2.8, 0.1, 32), '#aab4ba', [0, 7.65, 0]), P(tube(2.9, 2.9, 0.1, 32), '#cfd6da', [1.8, 9.9, 0], [0, 0, -1.15])); return join(...g); }
function block() { const g = [P(slab(3.6, 3.6, 3.6, 0.22), '#e9bd7c', [0, 1.8, 0])], c = ['#e5483d', '#3a7de0', '#f3b52f', '#4aa653']; for (let i = 0; i < 4; i++) { const a = i * HP, q = new T.Vector3(0, 0, 1.79).applyAxisAngle(new T.Vector3(0, 1, 0), a); for (const s of [-1, 1]) { g.push(P(box(2.9, 0.26, 0.1), c[i], [q.x, 1.8 + s * 1.3, q.z], [0, a, 0])); const e = new T.Vector3(s * 1.32, 1.8, 1.79).applyAxisAngle(new T.Vector3(0, 1, 0), a); g.push(P(box(0.26, 2.86, 0.1), c[i], [e.x, e.y, e.z], [0, a, 0])); }
  const strokes: [number, number, number, number, number][] = [[[-0.42, 0, 0.24, 1.7, -0.3], [0.42, 0, 0.24, 1.7, 0.3], [0, -0.2, 0.8, 0.22, 0]], [[-0.4, 0, 0.26, 1.6, 0], [0.1, 0.68, 0.8, 0.24, 0], [0.1, 0, 0.7, 0.24, 0], [0.1, -0.68, 0.8, 0.24, 0], [0.5, 0.35, 0.24, 0.6, 0], [0.5, -0.35, 0.24, 0.6, 0]], [[-0.45, 0, 0.26, 1.5, 0], [0.1, 0.68, 0.9, 0.26, 0], [0.1, -0.68, 0.9, 0.26, 0]], [[-0.45, 0, 0.26, 1.6, 0], [0, 0.68, 1, 0.26, 0], [0, 0, 0.8, 0.24, 0]]][i] as any; for (const [x, y, w, h, t] of strokes) { const e = new T.Vector3(x, 1.8 + y, 1.8).applyAxisAngle(new T.Vector3(0, 1, 0), a); g.push(P(box(w, h, 0.12), c[(i + 1) % 4], [e.x, e.y, e.z], new T.Euler().setFromQuaternion(new T.Quaternion().setFromEuler(new T.Euler(0, a, 0)).multiply(new T.Quaternion().setFromEuler(new T.Euler(0, 0, t)))).toArray().slice(0, 3) as V3)); } } return join(...g); }
function pencil() { return join(P(tube(0.62, 0.62, 10, 6), '#f5b428', [0, 4.6, 0]), P(tube(0.66, 0.66, 0.9, 12), '#c9ced2', [0, 10, 0]), P(tube(0.62, 0.62, 1.2, 12), '#f08a96', [0, 11, 0]), P(ball(0.62, 12), '#f08a96', [0, 11.6, 0], [0, 0, 0], [1, 0.5, 1]), P(new T.ConeGeometry(1.4, 0.7, 14), '#8a5d38', [0, 0.2, 0])); }
// ---- kitchen table & computer desk props
function mug() {
  return join(
    P(tube(2.2, 2.08, 0.28, 20), '#dfd5c3', [0, 0.14, 0]),
    P(tube(2.4, 2.32, 5.47, 22), '#f4ede0', [0, 3.015, 0]),
    P(tube(2.43, 2.41, 0.62, 22), '#3d7b8c', [0, 3.2, 0]),
    P(tube(2.42, 2.4, 0.2, 22), '#d99a36', [0, 2.66, 0]),
    P(new T.TorusGeometry(2.16, 0.24, 8, 22), '#f4ede0', [0, 5.96, 0], [HP, 0, 0]),
    P(tube(2.08, 2.08, 0.14, 20), '#3b2113', [0, 5.84, 0]),
    P(tube(1.62, 1.62, 0.06, 18), '#6b4024', [0.16, 5.92, -0.1]),
    P(new T.TorusGeometry(1.52, 0.29, 8, 16, Math.PI * 1.04), '#f4ede0', [2.26, 3.2, 0], [0, 0, -HP * 1.02]),
  );
}
function cereal() {
  const g: T.BufferGeometry[] = [
    P(slab(5.2, 10.2, 2.2, 0.12), '#f5bd2a', [0, 5.1, 0]),
    P(slab(4.95, 0.34, 0.42, 0.05), '#e3a818', [0, 10.33, 0]),
    P(box(5.04, 2.05, 2.26), '#d93126', [0, 8.2, 0]),
    P(box(5.08, 0.26, 2.28), '#f27c1e', [0, 7.04, 0]),
    P(box(5.04, 0.56, 2.26), '#fff4dc', [0, 1.4, 0]),
    P(box(0.08, 4.1, 1.32), '#fff7e6', [2.62, 4.4, 0]),
    P(box(0.09, 0.48, 1.34), '#2c2620', [2.62, 6.22, 0]),
  ];
  for (const s of [-1, 1]) {
    g.push(
      P(box(3.4, 0.52, 0.08), '#fff8e8', [0, 8.5, s * 1.15]),
      P(box(2.55, 0.34, 0.08), '#ffe27a', [0, 7.82, s * 1.15]),
      P(tube(1.55, 1.55, 0.06, 16), '#fff8e8', [0, 4.35, s * 1.11], [HP, 0, 0]),
      P(new T.SphereGeometry(1.06, 14, 6, 0, 6.3, HP, HP), '#2c64b5', [0, 4.2, s * 1.15], [0, 0, 0], [1, 0.72, 0.22]),
      P(ball(0.24, 7), '#f5a623', [-0.46, 4.42, s * 1.19]), P(ball(0.22, 7), '#e66322', [0.02, 4.5, s * 1.19]), P(ball(0.23, 7), '#62a838', [0.46, 4.38, s * 1.19]),
    );
  }
  return join(...g);
}
function plate() {
  const g: T.BufferGeometry[] = [];
  for (let i = 0; i < 3; i++) {
    const y = i * 0.86, ox = i === 1 ? 0.12 : i === 2 ? -0.08 : 0, oz = i === 1 ? -0.08 : i === 2 ? 0.1 : 0;
    g.push(
      P(tube(2.05, 1.85, 0.28, 22), '#e5e0d6', [ox, y + 0.14, oz]),
      P(tube(3.2, 2.02, 0.56, 22), '#f5f2eb', [ox, y + 0.54, oz]),
      P(new T.TorusGeometry(3.04, 0.09, 6, 22), '#2756a8', [ox, y + 0.8, oz], [HP, 0, 0]),
      P(new T.TorusGeometry(2.14, 0.06, 6, 22), '#3b6ec2', [ox, y + 0.84, oz], [HP, 0, 0]),
    );
  }
  return join(...g);
}
function shaker() {
  const g: T.BufferGeometry[] = [
    P(tube(1.48, 1.52, 0.55, 10), '#b7d6e0', [0, 0.275, 0]),
    P(tube(1.44, 1.48, 2.55, 10), '#f5f4f0', [0, 1.825, 0]),
    P(tube(1.36, 1.44, 0.9, 10), '#c9e2e8', [0, 3.55, 0]),
    P(tube(1.18, 1.34, 0.48, 14), '#9fa8ae', [0, 4.24, 0]),
    P(new T.TorusGeometry(1.22, 0.09, 6, 16), '#d2dae0', [0, 4.44, 0], [HP, 0, 0]),
    P(new T.SphereGeometry(1.16, 16, 8, 0, 6.3, 0, HP), '#c5ccd2', [0, 4.44, 0], [0, 0, 0], [1, 0.83, 1]),
    P(tube(0.11, 0.11, 0.08, 6), '#24292e', [0, 5.39, 0]),
  ];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * 6.28;
    g.push(P(tube(0.095, 0.095, 0.08, 6), '#24292e', [Math.sin(a) * 0.48, 5.29, Math.cos(a) * 0.48], [Math.cos(a) * 0.36, 0, -Math.sin(a) * 0.36]));
  }
  return join(...g);
}
function bottle() {
  return join(
    P(tube(1.95, 2.05, 5.4, 16), '#cc241d', [0, 2.7, 0], [0, 0, 0], [1.08, 1, 0.84]),
    P(new T.SphereGeometry(1.95, 16, 8, 0, 6.3, 0, HP), '#cc241d', [0, 5.4, 0], [0, 0, 0], [1.08, 0.72, 0.84]),
    P(tube(0.76, 1.15, 1.0, 14), '#cc241d', [0, 7.1, 0]),
    P(tube(2.04, 2.08, 2.8, 16), '#f6efe0', [0, 3.15, 0], [0, 0, 0], [1.09, 1, 0.85]),
    P(tube(2.07, 2.09, 0.24, 16), '#2c7d3f', [0, 4.44, 0], [0, 0, 0], [1.09, 1, 0.85]),
    P(tube(2.09, 2.11, 0.24, 16), '#2c7d3f', [0, 1.86, 0], [0, 0, 0], [1.09, 1, 0.85]),
    P(ball(0.68, 10), '#d42c22', [0, 3.15, 1.72], [0, 0, 0], [1, 1, 0.16]),
    P(ball(0.68, 10), '#d42c22', [0, 3.15, -1.72], [0, 0, 0], [1, 1, 0.16]),
    P(tube(0.84, 0.88, 0.92, 14), '#f2f1ed', [0, 8.05, 0]),
    P(tube(0.54, 0.72, 0.68, 12), '#d9d8d2', [0, 8.85, 0]),
    P(slab(0.32, 0.26, 0.42, 0.04), '#f2f1ed', [0, 8.62, -0.78]),
    P(tube(0.2, 0.28, 0.12, 8), '#b81d17', [0, 9.16, 0]),
  );
}
function crumb() {
  const r = rng(29), g = [
    P(slab(2.65, 1.55, 1.9, 0.2), '#e3bc78', [-0.45, 1.08, -0.2], [0.18, 0.25, -0.2]),
    P(slab(2.72, 1.62, 0.46, 0.14), '#9e5d28', [-0.62, 1.28, -1.04], [0.18, 0.25, -0.2]),
    P(slab(2.55, 2.1, 0.4, 0.08), '#d9a959', [0.85, 1.38, 0.55], [-0.28, -0.45, 0.24]),
    P(new T.IcosahedronGeometry(1.12, 0), '#c78c46', [-1.25, 0.82, 1.05], [0.4, 1.1, 0.2], [1.15, 0.72, 0.98]),
    P(slab(0.85, 0.52, 0.72, 0.08), '#eab868', [0.25, 2.34, -0.45], [0.35, 0.7, -0.25]),
  ];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * 6.28 + 0.3, d = 1.65 + r() * 0.85;
    g.push(P(new T.IcosahedronGeometry(0.32 + r() * 0.24, 0), ['#eab868', '#bd7c35', '#915422'][i % 3], [Math.sin(a) * d, 0.42 + r() * 0.18, Math.cos(a) * d], [r() * 3, r() * 3, r() * 3]));
  }
  for (const [dx, dy] of [[-0.5, 0.4], [0.4, 0.4], [-0.45, -0.4], [0.45, -0.4]]) {
    g.push(P(ball(0.08, 5), '#9e6828', [0.85 + dx * 0.9, 1.38 + dy, 0.76], [0, 0, 0], [1, 1, 0.4]));
  }
  return join(...g);
}
function hardcover(w: number, h: number, d: number, cov: string, y: number, yaw: number, ox: number, oz: number, ribbon = false) {
  const ct = 0.14, bt = h - ct * 2, g = join(
    P(slab(w - 0.18, bt, d - 0.24, 0.03), '#f0e6cc', [0.06, h / 2, 0]),
    P(box(w - 0.14, 0.05, d - 0.2), '#d5c7a3', [0.06, h * 0.36, 0]),
    P(box(w - 0.14, 0.05, d - 0.2), '#d5c7a3', [0.06, h * 0.64, 0]),
    P(slab(w, ct, d, 0.03), cov, [0, ct / 2, 0]),
    P(slab(w, ct, d, 0.03), cov, [0, h - ct / 2, 0]),
    P(slab(0.28, h, d, 0.05), cov, [-w / 2 + 0.14, h / 2, 0]),
    P(box(0.06, h - 0.12, d * 0.78), '#d4a642', [-w / 2 - 0.01, h / 2, 0]),
    P(box(w * 0.52, 0.05, d * 0.38), '#d4a642', [0.1, h + 0.01, 0]),
    ...(ribbon ? [P(box(0.95, 0.06, 0.32), '#c9382f', [w / 2 - 0.25, h * 0.52, 0.28]), P(box(0.08, 0.62, 0.32), '#c9382f', [w / 2 - 0.02, h * 0.28, 0.28], [0, 0, 0.18])] : []),
  );
  g.rotateY(yaw); g.translate(ox, y, oz); return g;
}
function book() {
  return join(
    hardcover(5.4, 1.38, 4.0, '#1f3354', 0, 0.08, 0, 0),
    hardcover(4.9, 1.36, 3.65, '#6b222e', 1.38, -0.18, 0.22, -0.16),
    hardcover(4.5, 1.46, 3.4, '#244c34', 2.74, 0.22, -0.18, 0.18, true),
  );
}
function keycap() {
  return join(
    P(slab(4.45, 0.36, 4.45, 0.06), '#2a3038', [0, 0.18, 0]),
    P(new T.CylinderGeometry(2.26, 3.1, 1.98, 4), '#dcd3c0', [0, 1.32, 0], [0, Math.PI / 4, 0]),
    P(slab(3.04, 0.22, 3.04, 0.08), '#e6decc', [0, 2.26, -0.02], [0.06, 0, 0]),
    P(box(1.9, 0.08, 0.42), '#d85c36', [0, 2.36, -0.58], [0.06, 0, 0]),
    P(box(1.15, 0.08, 0.28), '#2c323b', [-0.36, 2.39, 0.32], [0.06, 0, 0]),
    P(box(0.58, 0.08, 0.28), '#2c323b', [0.68, 2.39, 0.32], [0.06, 0, 0]),
  );
}
function soda() {
  return join(
    P(tube(1.82, 1.56, 0.55, 20), '#c4ccd2', [0, 0.275, 0]),
    P(tube(1.84, 1.84, 5.9, 22), '#1a1f24', [0, 3.5, 0]),
    P(tube(1.87, 1.87, 0.92, 22), '#14d6c4', [0, 5.35, 0]),
    P(tube(1.87, 1.87, 0.38, 22), '#14d6c4', [0, 1.55, 0]),
    P(box(0.62, 3.1, 3.74), '#14d6c4', [0, 3.48, 0], [0, 0, 0.3]),
    P(box(0.28, 2.6, 3.78), '#9ef5ec', [0, 3.52, 0], [0, 0, 0.3]),
    P(tube(1.56, 1.84, 0.55, 22), '#b8c2c9', [0, 6.725, 0]),
    P(new T.TorusGeometry(1.52, 0.14, 7, 22), '#e1e6ea', [0, 7.08, 0], [HP, 0, 0]),
    P(tube(1.42, 1.42, 0.08, 20), '#8e98a0', [0, 7.0, 0]),
    P(tube(0.36, 0.36, 0.06, 10), '#1a1f24', [0, 7.05, 0.62], [0, 0, 0], [1.2, 1, 0.85]),
    P(slab(0.48, 0.08, 0.88, 0.02), '#dde3e8', [0, 7.22, -0.04], [-0.28, 0, 0]),
  );
}
function speaker() {
  return join(
    P(slab(1.1, 0.28, 3.4, 0.05), '#121518', [-1.45, 0.14, 0]),
    P(slab(1.1, 0.28, 3.4, 0.05), '#121518', [1.45, 0.14, 0]),
    P(slab(4.4, 8.72, 4.0, 0.22), '#1f2429', [0, 4.64, 0]),
    P(slab(3.96, 8.12, 0.22, 0.08), '#2a3038', [0, 4.64, 1.98]),
    // lower woofer
    P(new T.TorusGeometry(1.38, 0.13, 8, 22), '#9aa3ab', [0, 3.05, 2.08]),
    P(new T.TorusGeometry(1.22, 0.11, 7, 20), '#14171b', [0, 3.05, 2.1]),
    P(tube(1.18, 0.52, 0.22, 20), '#242930', [0, 3.05, 2.02], [HP, 0, 0]),
    P(ball(0.48, 12), '#3c444e', [0, 3.05, 2.08], [0, 0, 0], [1, 1, 0.52]),
    // upper tweeter
    P(new T.TorusGeometry(0.84, 0.1, 7, 18), '#9aa3ab', [0, 6.38, 2.08]),
    P(new T.TorusGeometry(0.72, 0.08, 6, 18), '#14171b', [0, 6.38, 2.1]),
    P(ball(0.38, 12), '#3f4852', [0, 6.38, 2.08], [0, 0, 0], [1, 1, 0.48]),
    // bass port, power LED, rear panel
    P(new T.TorusGeometry(0.38, 0.06, 6, 14), '#8a939c', [-0.92, 1.04, 2.08]),
    P(tube(0.34, 0.34, 0.08, 14), '#0c0e10', [-0.92, 1.04, 2.08], [HP, 0, 0]),
    P(ball(0.15, 8), '#42ff70', [1.26, 1.04, 2.14]),
    P(box(2.1, 1.7, 0.12), '#2c323a', [0, 2.4, -2.02]),
    P(tube(0.16, 0.16, 0.22, 8), '#cc332b', [-0.45, 2.2, -2.14], [HP, 0, 0]),
    P(tube(0.16, 0.16, 0.22, 8), '#d4a642', [0.45, 2.2, -2.14], [HP, 0, 0]),
  );
}
function sticky() {
  return join(
    P(slab(4.24, 0.14, 4.24, 0.02), '#b89c72', [0, 0.07, 0]),
    P(slab(4.2, 1.94, 4.2, 0.04), '#f7dd48', [0, 1.11, 0]),
    P(box(4.24, 0.08, 4.24), '#e0c228', [0, 0.52, 0]),
    P(box(4.24, 0.08, 4.24), '#e0c228', [0, 1.04, 0]),
    P(box(4.24, 0.08, 4.24), '#e0c228', [0, 1.56, 0]),
    // top sheet with curled-up front-right corner & faint scribble lines
    P(box(4.16, 0.04, 4.16), '#ffe95c', [0, 2.09, 0]),
    P(box(2.55, 0.05, 0.16), '#3d5478', [-0.45, 2.12, -0.95]),
    P(box(2.1, 0.05, 0.14), '#3d5478', [-0.68, 2.12, -0.25]),
    P(box(1.55, 0.05, 0.14), '#3d5478', [-0.95, 2.12, 0.42]),
    P(box(1.45, 0.04, 0.85), '#ffec66', [1.18, 2.18, 1.32], [-0.14, -0.78, 0.08]),
    P(box(1.18, 0.04, 0.58), '#fff078', [1.46, 2.34, 1.58], [-0.34, -0.78, 0.16]),
    P(box(0.84, 0.04, 0.36), '#ebd03a', [1.62, 2.48, 1.72], [-0.52, -0.78, 0.22]),
  );
}
export const props: Record<string, T.BufferGeometry> = { fern: fern(), daisy: daisy(), mushroom: mushroom(), rock: rock(), can: can(), block: block(), pencil: pencil(), mug: mug(), cereal: cereal(), plate: plate(), shaker: shaker(), bottle: bottle(), crumb: crumb(), book: book(), keycap: keycap(), soda: soda(), speaker: speaker(), sticky: sticky() };
export const PROP_H: Record<string, number> = { fern: 11, mushroom: 5.2, rock: 3, can: 8, block: 3.6, daisy: 12, pencil: 13, mug: 6.2, cereal: 10.5, plate: 2.6, shaker: 5.4, bottle: 9.2, crumb: 2.8, book: 4.2, keycap: 2.4, soda: 7.4, speaker: 9.0, sticky: 2.6 };
export function tuft(blades: number, h: number, w: number, spread: number, seed: number) { const r = rng(seed), pos: number[] = [], col: number[] = [], nor: number[] = []; for (let i = 0; i < blades; i++) { const a = r() * 6.28, d = r() * spread, x = Math.sin(a) * d, z = Math.cos(a) * d, hh = h * (0.6 + r() * 0.5), l = 0.25 + r() * 0.5, f = r() * 6.28, fx = Math.sin(f), fz = Math.cos(f), ww = w * (0.7 + r() * 0.5); const at = (t: number, s: number) => [x + fx * l * hh * t * t * 0.7 + fz * s * ww * (1 - t * 0.6), hh * (t - 0.12 * t * t), z + fz * l * hh * t * t * 0.7 - fx * s * ww * (1 - t * 0.6)]; const v = [at(0, -1), at(0, 1), at(0.55, -1), at(0.55, -1), at(0, 1), at(0.55, 1), at(0.55, -1), at(0.55, 1), at(1, 0)], t = [0, 0, 0.55, 0.55, 0, 0.55, 0.55, 0.55, 1]; v.forEach((q, k) => { pos.push(...q); const c = 0.62 + t[k] * 0.55; col.push(c, c, c * (1 - t[k] * 0.15)); nor.push(fx * 0.25, 1, fz * 0.25); }); } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); return g; }
/** A base: a fort of toy bricks with a gun on top, open toward the jungle. */
export function fort() { const g: T.BufferGeometry[] = [P(tube(13, 13.6, 0.4, 40), '#cdb98b', [0, -0.1, 0]), P(tube(4, 4, 0.1, 28), '#8f8f8f', [0, 0.14, 8]), P(new T.TorusGeometry(3.2, 0.14, 6, 28), A, [0, 0.2, 8], [HP, 0, 0]), P(box(0.5, 0.06, 2.6), A, [-0.8, 0.2, 8]), P(box(0.5, 0.06, 2.6), A, [0.8, 0.2, 8]), P(box(1.6, 0.06, 0.5), A, [0, 0.2, 8])]; for (let i = 0; i < 15; i++) { const a = -HP - 1.35 + (i / 14) * 2.7, x = Math.sin(a) * 12.4, z = Math.cos(a) * 12.4; for (let j = 0; j < 2 + (i % 2); j++) { g.push(P(slab(2.5, 1.2, 1.3, 0.08), [A, B, D][(i + j) % 3], [x, 0.7 + j * 1.2, z], [0, a, 0])); if (j === 1 + (i % 2)) for (const s of [-0.6, 0.6]) g.push(P(tube(0.32, 0.32, 0.24, 10), B, [x + Math.cos(a) * s, 1.4 + j * 1.2, z - Math.sin(a) * s])); } } g.push(P(slab(4, 3, 4, 0.2), B, [-9, 1.5, 0]), P(slab(4.6, 0.6, 4.6, 0.12), A, [-9, 3.3, 0]), P(ball(1.1, 14), D, [-9, 3.9, 0]), P(tube(0.14, 0.14, 2.4, 8), X, [-7.8, 4.2, 0.4], [0, 0, -HP]), P(tube(0.14, 0.14, 2.4, 8), X, [-7.8, 4.2, -0.4], [0, 0, -HP])); return join(...g); }
