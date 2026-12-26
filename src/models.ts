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

export const rigs: Record<string, T.BufferGeometry[]> = {
  soldier: [torso(false), rifle, leg, leg], hero: [torso(true), rifle, leg, leg], bazooka: [bazooka], flamer: [flamer], mortar: [mortar], tank: [tankHull(), turret], heli: [heliBody, rotor, tailRotor], bunker: [bunkerBase(), bunkerGun()],
  ant: [antBody, antA, antB], beetle: [beetleBody, beetleA, beetleB], wasp: [waspBody, wing, wing], hill: [hill()],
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
export const props: Record<string, T.BufferGeometry> = { fern: fern(), daisy: daisy(), mushroom: mushroom(), rock: rock(), can: can(), block: block(), pencil: pencil() };
export const PROP_H: Record<string, number> = { fern: 11, mushroom: 5.2, rock: 3, can: 8, block: 3.6, daisy: 12, pencil: 13 };
export function tuft(blades: number, h: number, w: number, spread: number, seed: number) { const r = rng(seed), pos: number[] = [], col: number[] = [], nor: number[] = []; for (let i = 0; i < blades; i++) { const a = r() * 6.28, d = r() * spread, x = Math.sin(a) * d, z = Math.cos(a) * d, hh = h * (0.6 + r() * 0.5), l = 0.25 + r() * 0.5, f = r() * 6.28, fx = Math.sin(f), fz = Math.cos(f), ww = w * (0.7 + r() * 0.5); const at = (t: number, s: number) => [x + fx * l * hh * t * t * 0.7 + fz * s * ww * (1 - t * 0.6), hh * (t - 0.12 * t * t), z + fz * l * hh * t * t * 0.7 - fx * s * ww * (1 - t * 0.6)]; const v = [at(0, -1), at(0, 1), at(0.55, -1), at(0.55, -1), at(0, 1), at(0.55, 1), at(0.55, -1), at(0.55, 1), at(1, 0)], t = [0, 0, 0.55, 0.55, 0, 0.55, 0.55, 0.55, 1]; v.forEach((q, k) => { pos.push(...q); const c = 0.62 + t[k] * 0.55; col.push(c, c, c * (1 - t[k] * 0.15)); nor.push(fx * 0.25, 1, fz * 0.25); }); } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); return g; }
/** A base: a fort of toy bricks with a gun on top, open toward the jungle. */
export function fort() { const g: T.BufferGeometry[] = [P(tube(13, 13.6, 0.4, 40), '#cdb98b', [0, -0.1, 0]), P(tube(4, 4, 0.1, 28), '#8f8f8f', [0, 0.14, 8]), P(new T.TorusGeometry(3.2, 0.14, 6, 28), A, [0, 0.2, 8], [HP, 0, 0]), P(box(0.5, 0.06, 2.6), A, [-0.8, 0.2, 8]), P(box(0.5, 0.06, 2.6), A, [0.8, 0.2, 8]), P(box(1.6, 0.06, 0.5), A, [0, 0.2, 8])]; for (let i = 0; i < 15; i++) { const a = -HP - 1.35 + (i / 14) * 2.7, x = Math.sin(a) * 12.4, z = Math.cos(a) * 12.4; for (let j = 0; j < 2 + (i % 2); j++) { g.push(P(slab(2.5, 1.2, 1.3, 0.08), [A, B, D][(i + j) % 3], [x, 0.7 + j * 1.2, z], [0, a, 0])); if (j === 1 + (i % 2)) for (const s of [-0.6, 0.6]) g.push(P(tube(0.32, 0.32, 0.24, 10), B, [x + Math.cos(a) * s, 1.4 + j * 1.2, z - Math.sin(a) * s])); } } g.push(P(slab(4, 3, 4, 0.2), B, [-9, 1.5, 0]), P(slab(4.6, 0.6, 4.6, 0.12), A, [-9, 3.3, 0]), P(ball(1.1, 14), D, [-9, 3.9, 0]), P(tube(0.14, 0.14, 2.4, 8), X, [-7.8, 4.2, 0.4], [0, 0, -HP]), P(tube(0.14, 0.14, 2.4, 8), X, [-7.8, 4.2, -0.4], [0, 0, -HP])); return join(...g); }
