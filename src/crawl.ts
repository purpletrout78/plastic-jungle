import * as T from 'three';
import { bend, bone, type Emit } from './rig';
/** The insects, as jointed toys: a body, a head that looks and bites, a tail that flexes, and six legs that each find their own footing. */
type P3 = [number, number, number];
interface Plan { h: number; hips: P3[]; feet: [number, number][]; lf: number; lt: number; head: P3; tail?: P3; jaw?: P3; feel?: P3; cases?: P3; wing?: P3; wingName?: string; air?: boolean; step: number; size: number }
export const PLANS: Record<'ant' | 'beetle' | 'roach' | 'wasp' | 'fly' | 'lady', Plan> = {
  ant: { h: 0.6, hips: [[0.18, -0.1, 0.25], [0.18, -0.1, 0.01], [0.18, -0.1, -0.23]], feet: [[0.78, 0.92], [0.98, 0.02], [0.82, -0.95]], lf: 0.56, lt: 0.72, head: [0, 0.09, 0.47], tail: [0, 0.03, -0.55], jaw: [0.17, -0.14, 0.54], feel: [0.137, 0.14, 0.57], step: 0.34, size: 1 },
  beetle: { h: 1.12, hips: [[0.88, -0.3, 0.72], [0.88, -0.3, -0.1], [0.88, -0.3, -0.85]], feet: [[1.85, 1.7], [2.2, -0.1], [1.95, -2.0]], lf: 1.12, lt: 1.45, head: [0, -0.06, 1.42], cases: [0, 0.32, 0.5], step: 0.5, size: 2 },
  roach: { h: 0.78, hips: [[0.8, -0.26, 0.7], [0.8, -0.26, -0.05], [0.8, -0.26, -0.8]], feet: [[1.7, 1.7], [2.1, -0.2], [1.8, -2.3]], lf: 1.1, lt: 1.5, head: [0, 0.0, 1.08], feel: [0.17, 0.13, 0.8], cases: [0, 0.3, 0.45], step: 0.6, size: 2 },
  wasp: { h: 0, hips: [[0.19, -0.28, 0.2], [0.19, -0.28, 0], [0.19, -0.28, -0.2]], feet: [[0.26, 0.5], [0.34, -0.12], [0.3, -0.62]], lf: 0.4, lt: 0.56, head: [0, 0.06, 0.44], tail: [0, -0.07, -0.52], jaw: [0.13, -0.24, 0.32], feel: [0.075, 0.1, 0.39], wing: [0.24, 0.24, 0.02], wingName: 'waspwing', air: true, step: 0, size: 1 },
  fly: { h: 0, hips: [[0.22, -0.31, 0.22], [0.22, -0.31, 0], [0.22, -0.31, -0.2]], feet: [[0.3, 0.5], [0.4, -0.05], [0.36, -0.55]], lf: 0.4, lt: 0.55, head: [0, 0.03, 0.45], tail: [0, 0, -0.32], wing: [0.29, 0.22, -0.04], wingName: 'flywing', air: true, step: 0, size: 1 },
  lady: { h: 0.6, hips: [[0.66, -0.16, 0.5], [0.72, -0.16, 0], [0.66, -0.16, -0.55]], feet: [[1.24, 0.98], [1.44, -0.02], [1.24, -1.14]], lf: 0.52, lt: 0.6, head: [0, -0.02, 1.06], feel: [0.2, 0.36, 0.12], cases: [0, 0.2, 0.62], wing: [0.34, 0.5, 0.1], wingName: 'flywing', step: 0.36, size: 1.4 },
};
export type BugKind = keyof typeof PLANS;
/** ph: strides taken. mv: 0 still, 1 travelling. atk: 0 to 1 through a bite, falling. t: seconds. dead: seconds since it died, or -1. */
export interface BugSay { ph: number; mv: number; atk: number; t: number; v: number; dead: number; look: number; groom?: number; /** 0 on the ground, 1 in full flight, for one that does both. */ fly?: number }
const V = T.Vector3, { sin, cos, PI, max, min, abs, exp } = Math, cl = (x: number) => max(0, min(1, x)), ss = (t: number) => { t = cl(t); return t * t * (3 - 2 * t); }, fr = (v: number) => v - Math.floor(v), mix = (a: number, b: number, t: number) => a + (b - a) * t;
const eu = new T.Euler(0, 0, 0, 'YXZ'), q = new T.Quaternion(), p = new V(), one = new V(1, 1, 1), B = new T.Matrix4(), HD = new T.Matrix4(), W = new T.Matrix4(), M = new T.Matrix4(), N = new T.Matrix4(), a = new V(), b = new V(), c = new V(), d = new V(), k = new V();
const at = (m: T.Matrix4, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, s = 1) => m.compose(p.set(x, y, z), q.setFromEuler(eu.set(rx, ry, rz)), s === 1 ? one : k.set(s, s, s));
export function bug(kind: BugKind, base: T.Matrix4, s: BugSay, emit: Emit, wings: Emit = emit) {
  const fl = s.dead >= 0 ? 0 : s.fly ?? 0, L = PLANS[kind], big = L.size, n = kind + '_', { t, v, mv } = s, say = (x: string, m: T.Matrix4, e = emit) => e(x, W.multiplyMatrices(base, m)), dead = s.dead >= 0, D = max(0, s.dead), kick = dead ? exp(-D * 1.3) * sin(D * 23) : 0;
  // a bite: draw back, lunge, settle. atk runs 1 to 0
  const u = 1 - s.atk, go = s.atk > 0 ? (u < 0.35 ? -ss(u / 0.35) * 0.45 : u < 0.55 ? mix(-0.45, 1, ss((u - 0.35) / 0.2)) : 1 - ss((u - 0.55) / 0.45)) : 0, wide = s.atk > 0 ? (u < 0.45 ? ss(u / 0.3) : 1 - ss((u - 0.45) / 0.1)) : 0;
  const ph = s.ph * 2 * PI, bob = mv * abs(sin(ph)) * 0.05 * big, sway = mv * sin(ph), br = sin(t * 2.1 + v);
  if (dead) { const f = cl(D / 0.42), hop = sin(f * PI) * 0.9 * big ** 0.5, land = D > 0.42 ? exp(-(D - 0.42) * 7) * abs(sin((D - 0.42) * 16)) * 0.16 * big : 0, lie = kind === 'beetle' ? 1.0 : kind === 'roach' ? 0.62 : 0.42; at(B, 0, mix(L.h, lie, f) + hop + land, 0, kick * 0.05, 0, PI * ss(f) + (1 - f) * 0.2 + exp(-D * 1.6) * sin(D * 9) * 0.12); }
  else if (L.air) at(B, sin(t * 2.3 + v) * 0.05, sin(t * 4.1 + v * 2) * 0.09 - go * 0.12, go * 0.55, 0.12 + mv * 0.26 - go * 0.55 - (s.atk > 0 ? 0.35 * (1 - u) : 0), sin(t * 1.7 + v) * 0.08, sin(t * 3.1 + v) * 0.1);
  else at(B, sway * 0.02 * big, L.h + bob + br * 0.012 * big - go * (kind === 'beetle' ? 0.16 : 0.02), go * 0.34 * big, -go * 0.16 + mv * cos(ph * 2) * 0.03, sway * 0.07, sway * 0.045);
  if (fl) B.multiply(at(M, 0, sin(t * 4.3 + v) * 0.06 * fl, 0, 0.16 * mv * fl, 0, sin(t * 2.7 + v) * 0.05 * fl)); else if (!dead && !L.air) { const j = 0.035 * mv * sin(ph * 2 + 0.6) + 0.05 * go; B.scale(k.set(1 - j * 0.6, 1 + j, 1 - j * 0.6)); } // rubber gives a little at every step
  say(n + 'body', B);
  // head, jaws and feelers
  const nod = dead ? 0.35 + kick * 0.2 : L.air ? -0.1 - mv * 0.15 : kind === 'beetle' ? -go * 0.75 + 0.05 * br : -go * 0.3 + 0.06 * br + mv * cos(ph * 2 + 1) * 0.05, turn = dead ? 0.25 : s.look * 0.5 + sin(t * 0.7 + v) * 0.16 * (1 - mv * 0.6) - sway * 0.06; HD.multiplyMatrices(B, at(M, ...L.head, nod, turn, dead ? 0 : sin(t * 0.9 + v * 3) * 0.08)); say(n + 'head', HD);
  if (L.jaw) for (const i of [1, -1]) say(n + (i > 0 ? 'jawL' : 'jawR'), N.multiplyMatrices(HD, at(M, i * L.jaw[0], L.jaw[1], L.jaw[2], 0, i * (dead ? 0.5 : 0.1 + 0.07 * max(0, sin(t * 5 + v)) + wide * 0.75 - max(0, go) * 0.28), 0)));
  if (L.feel) for (const i of [1, -1]) { const w = t * (mv > 0.5 ? 7 : 3.4) + v + i * 0.9, g = i > 0 ? s.groom ?? 0 : 0; say(n + (i > 0 ? 'feelL' : 'feelR'), N.multiplyMatrices(HD, at(M, i * L.feel[0], L.feel[1], L.feel[2], dead ? 0.9 : sin(w) * 0.2 - max(0, go) * -0.4 - 0.05 + g * 0.95, i * (sin(w * 0.73) * 0.2 + 0.08 - g * 0.5), dead ? -i * 0.4 : i * sin(w * 0.5) * 0.08))); }
  if (L.tail) say(n + 'tail', N.multiplyMatrices(B, at(M, ...L.tail, dead ? -0.7 * ss(D * 2) : L.air ? (kind === 'wasp' ? 0.12 - wide * 0.2 - max(0, go) * 1.25 + br * 0.07 : br * 0.05) : br * 0.05 + go * 0.25 - mv * cos(ph * 2) * 0.04, sway * -0.1, 0)));
  if (L.cases) for (const i of [1, -1]) { const o = dead ? 0.25 + 0.5 * exp(-D * 2) * abs(sin(D * 14)) : max(wide * 0.36, fl * (1.25 + sin(t * 31 + v) * 0.03)); say(n + (i > 0 ? 'caseL' : 'caseR'), N.multiplyMatrices(B, at(M, i * (0.01 + o * 0.12), L.cases[1] + o * 0.1 + (kind === 'roach' && i > 0 ? 0.03 : 0), L.cases[2], o * 0.45, -i * o * 0.7, -i * o * 0.12))); }
  if (L.wing && (L.air || fl > 0.05 || dead)) { const f = dead ? 0.15 + abs(kick) * 0.4 : sin(t * 74 + v) * 0.85 + 0.12; for (const i of [1, -1]) { at(M, i * L.wing[0], L.wing[1], L.wing[2], 0.1, 0, i * f, L.air ? 1 : dead ? 1.2 : 2.3 * fl); if (i < 0) M.multiply(N.makeScale(-1, 1, 1)); say(L.wingName!, N.multiplyMatrices(B, M), wings); } }
  // legs: three on the ground at any moment while it walks
  for (const i of [1, -1]) for (let j = 0; j < 3; j++) {
    const H = L.hips[j], F = L.feet[j], f = fr(s.ph + ((j + (i > 0 ? 0 : 1)) % 2) * 0.5), st = 0.56; a.set(i * H[0], H[1], H[2]).applyMatrix4(B);
    if (dead) { const c1 = ss(D / 0.7), tw = kick * 0.12 * big + sin(t * 13 + j * 2 + i) * 0.05 * exp(-D) * big; b.set(i * mix(F[0], F[0] * 0.3, c1), -mix(L.h, -0.1, c1) - 0.75 * big ** 0.5 * c1 * 0.9, mix(F[1], F[1] * 0.35, c1)); b.x += tw; b.applyMatrix4(B); d.set(i * 1, 0.6, 0).transformDirection(B); }
    else if (L.air || fl > 0.35) { const r = max(0, go) * 0.22, w = sin(t * 5 + j * 1.3 + i) * 0.03; b.set(i * (F[0] + w), H[1] - 0.62 + j * 0.03 + r * 0.6 - mv * 0.04, F[1] + (j ? -1 : 1) * mv * -0.12 + r).applyMatrix4(B); d.set(i * 1, 0.55, 0.35 - j * 0.35).transformDirection(B); }
    else { const A = L.step * mv, z = f < st ? A * (1 - (2 * f) / st) : A * (2 * ss((f - st) / (1 - st)) - 1), y = f < st ? 0 : sin(((f - st) / (1 - st)) * PI) * 0.26 * big * mv; b.set(i * F[0], 0.03 * big + y, F[1] + z); const g = j === 0 && i > 0 ? s.groom ?? 0 : 0; if (g) { c.set(0.3, L.h + 0.32 + sin(t * 9) * 0.09, 1.0 + cos(t * 9) * 0.1); b.lerp(c, g); } if (j === 0 && kind === 'beetle' && go > 0) b.y += go * 0.5; d.set(i * 0.62, 1, (F[1] - H[2]) * 0.12); }
    bend(c, a, b, d, L.lf, L.lt); k.copy(d); say(n + 'femur', bone(M, a, c, k, L.lf)); k.subVectors(c, a).multiplyScalar(-1).add(d.set(0, 0.2, 0)).negate(); say(n + 'tibia', bone(M, c, b, k, L.lt));
  }
}
/** How far one stride takes it. */
export const paceOf = (kind: BugKind) => (2 * PLANS[kind].step) / 0.56;
