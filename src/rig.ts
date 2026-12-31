import * as T from 'three';
import { J, SIZE, MOVES, type Pose, type Say, type Clip } from './moves';

/** Puts the pieces of a figure where its pose says: hips, chest and head in a chain, arms and legs reaching for what they hold and stand on. */
export type Emit = (name: string, m: T.Matrix4) => void;
const V = T.Vector3, v = () => new V(), eu = new T.Euler(0, 0, 0, 'YXZ'), q = new T.Quaternion(), ONE = new V(1, 1, 1), sc = v(), O = new T.Matrix4(), W = new T.Matrix4();
const root = new T.Matrix4(), hips = new T.Matrix4(), chest = new T.Matrix4(), gun = new T.Matrix4(), m1 = new T.Matrix4(), m2 = new T.Matrix4(), a = v(), b = v(), c = v(), d = v(), e = v(), f = v(), g = v(), h = v(), X = v(), Y = v(), Z = v();
const trs = (m: T.Matrix4, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => m.compose(a.set(x, y, z), q.setFromEuler(eu.set(rx, ry, rz)), ONE);
/** A bone hanging from `from` to `to`, its front leaning towards `front`. */
export function bone(o: T.Matrix4, from: T.Vector3, to: T.Vector3, front: T.Vector3, len: number) {
  Y.subVectors(from, to); const l = Y.length() || 1e-6; Y.divideScalar(l); Z.copy(front).addScaledVector(Y, -front.dot(Y)); if (Z.lengthSq() < 1e-8) Z.set(0.01, 0, 1).addScaledVector(Y, -Y.z); Z.normalize(); X.crossVectors(Y, Z); return o.makeBasis(X, Y, Z).scale(sc.set(1, l / len, 1)).setPosition(from);
}
/** Where a knee or an elbow goes, given both ends and which way it likes to point. */
export function bend(o: T.Vector3, A: T.Vector3, B: T.Vector3, like: T.Vector3, l1: number, l2: number) {
  const D = f.subVectors(B, A), L = D.length() || 1e-6, s = Math.max(1, L / (l1 + l2) + 1e-4), p = l1 * s, r = l2 * s; D.divideScalar(L); const x = Math.max(-p, Math.min(p, (L * L + p * p - r * r) / (2 * L))), y = Math.sqrt(Math.max(0, p * p - x * x)); g.copy(like).addScaledVector(D, -like.dot(D)); if (g.lengthSq() < 1e-8) g.set(0, 0, 1).addScaledVector(D, -D.z); g.normalize(); return o.copy(A).addScaledVector(D, x).addScaledVector(g, y);
}
const UA = 0.28, FA = 0.27, TH = 0.4, SH = 0.335, ANKLE = 0.132;
/** For each gun: where the left hand goes from the right hand's grip, whether it holds a handle (1) or cradles the barrel (0), and how the piece itself sits. */
export const GUNS: { n: string; l: [number, number, number]; up: boolean; o: [number, number, number] }[] = [
  { n: 'm_gRifle', l: [0, 0.012, 0.27], up: false, o: [0, 0, 0] }, { n: 'm_gBazooka', l: [0, 0, 0.25], up: true, o: [0, 0, 0] }, { n: 'm_gFlamer', l: [0, 0, 0.34], up: true, o: [0, 0, 0] }, { n: 'shotgun', l: [0, 0.075, 0.42], up: false, o: [0, 0.08, 0.085] }, { n: 'sniper', l: [0, 0.07, 0.42], up: false, o: [0, 0.08, 0.09] }, { n: 'pistol', l: [0.028, -0.03, 0.012], up: true, o: [0, 0, 0] }, { n: 'm_gSmg', l: [0, 0, 0.34], up: true, o: [0, 0, 0] }, { n: 'knife', l: [0.3, -0.06, 0.02], up: true, o: [0, 0, 0] }];
/** Every weapon is black plastic, whoever carries it, so it stands out against his hands and chest. */
export const BLACK = new T.Color('#23272d'), ARMS = new Set([...GUNS.map((g) => g.n), 'm_tube', 'bunkergun']);
export interface Wear { hero: boolean; head: string; w: number; base?: boolean; bare?: boolean; bomb?: boolean }
const cradle = new T.Matrix4().makeBasis(new V(0, -1, 0), new V(0, 0, 1), new V(-1, 0, 0)), wR = new V(-0.03, -0.02, -0.078), wL = new V(0.03, -0.02, -0.078), up = new V(0, 1, 0), wrist = v(), elbow = v(), sho = v(), hand = new T.Matrix4(), grip = new T.Matrix4();
export function man(P: Pose, base: T.Matrix4, wear: Wear, emit: Emit) {
  const say = (n: string, m: T.Matrix4) => emit(n, W.multiplyMatrices(root, m)), sq = P[J.SQ], fat = sq < 0 ? 1 - sq * 0.75 : 1 - sq * 0.4;
  root.copy(base).multiply(trs(m1, P[J.OX], P[J.OY], P[J.OZ])); if (P[J.TUM]) root.multiply(trs(m1, 0, 0.42, 0, P[J.TUM])).multiply(m1.makeTranslation(0, -0.42, 0)); if (sq) root.scale(sc.set(fat, 1 + sq, fat));
  trs(hips, P[J.HX], P[J.HY], P[J.HZ], P[J.HRX], P[J.HRY], P[J.HRZ]); chest.multiplyMatrices(hips, trs(m1, 0, 0.14, 0, P[J.CRX], P[J.CRY], P[J.CRZ])); say(wear.hero ? 'm_hipsO' : 'm_hips', hips); say(wear.hero ? 'm_chestO' : 'm_chest', chest); if (wear.w === 2) say('m_tanks', chest);
  a.set(0, 0.46, 0.02).applyMatrix4(chest); m1.compose(a, q.setFromEuler(eu.set(P[J.NRX], P[J.NRY], P[J.NRZ])), ONE); say(wear.head, m1);
  const G = GUNS[wear.w] ?? GUNS[0]; trs(gun, P[J.GX], P[J.GY], P[J.GZ], P[J.GRX], P[J.GRY], P[J.GRZ]); if (!wear.bare) say(G.n, m2.multiplyMatrices(gun, m1.makeTranslation(...G.o)));
  // legs
  for (const s of [1, -1]) {
    const k = s > 0 ? 0 : J.RX - J.LX, kk = s > 0 ? J.KLX : J.KRX; b.set(s * 0.098, 0.0, 0).applyMatrix4(hips); trs(m2, P[J.LX + k], ANKLE + P[J.LY + k], P[J.LZ + k], P[J.LRX + k], P[J.LRY + k]); c.setFromMatrixPosition(m2); d.set(P[kk], P[kk + 1], P[kk + 2]); bend(e, b, c, d, TH, SH); h.set(P[kk], P[kk + 1], P[kk + 2]); bone(m1, b, e, h, TH); say('m_thigh', m1); bone(m1, e, c, h, SH); say('m_shin', m1); say('m_boot', m2);
  }
  // arms
  for (const s of [1, -1]) {
    const L = s > 0, hold = P[L ? J.ML : J.MR], at = L ? J.ALX : J.ARX, el = L ? J.ELX : J.ERX; sho.set(s * 0.232, 0.352, -0.008).applyMatrix4(chest); grip.copy(gun); if (L) { grip.multiply(m1.makeTranslation(...G.l)); if (!G.up) grip.multiply(cradle); }
    b.copy(L ? wL : wR).applyMatrix4(grip); wrist.set(P[at], P[at + 1], P[at + 2]).lerp(b, hold); d.set(P[el], P[el + 1], P[el + 2]); bend(elbow, sho, wrist, d, UA, FA); h.set(0, 0, 1); bone(m1, sho, elbow, h, UA); say('m_uarm', m1); h.subVectors(sho, elbow); bone(m1, elbow, wrist, h, FA); say('m_farm', m1);
    if (hold > 0.5) { hand.copy(grip); c.copy(L ? wL : wR).applyMatrix4(hand); hand.elements[12] += wrist.x - c.x; hand.elements[13] += wrist.y - c.y; hand.elements[14] += wrist.z - c.z; say(L ? 'm_handL' : 'm_handR', hand); }
    else { Z.subVectors(wrist, elbow).normalize(); if (wrist.y < 0.13 && P[J.HY] < 0.7) Z.setY(Z.y * 0.15).normalize(); X.crossVectors(up, Z); if (X.lengthSq() < 0.02) X.set(1, 0, 0); X.normalize(); Y.crossVectors(Z, X); say(L ? 'm_openL' : 'm_openR', hand.makeBasis(X, Y, Z).setPosition(wrist)); if (wear.bomb && !L) say('m_bomb', m1.makeBasis(X, Z, Y.negate()).setPosition(wrist.x + 0.06, wrist.y + 0.06, wrist.z + 0.05)); }
  }
  if (wear.base) say('m_plate', O.identity());
}
/** What one figure is doing, and how it got there. When the move changes, the old pose fades out of the new one, so nothing ever snaps. */
export class Actor {
  clip: Clip = 'idle'; t = 0; P: Pose = new Float32Array(SIZE); private D: Pose = new Float32Array(SIZE); private since = 9; private fade = 0.2; private fresh = true;
  reset() { this.fresh = true; this.since = 9; this.t = 0; }
  go(clip: Clip, t = 0, fade = 0.2) { if (clip === this.clip) return; this.clip = clip; this.t = t; this.fade = fade; this.since = this.fresh ? 9 : -1; }
  step(dt: number, adv: number, s: Say) {
    const M = MOVES[this.clip], was = this.since < 0 ? this.P.slice() : null; this.t += adv; if (M.loop && this.t > 1e4) this.t -= 1e4; M.f(this.P, this.t, s);
    if (was) { for (let i = 0; i < SIZE; i++) this.D[i] = was[i] - this.P[i]; this.D[J.TUM] = Math.atan2(Math.sin(this.D[J.TUM]), Math.cos(this.D[J.TUM])); this.since = 0; } this.since += dt; const u = this.since / this.fade; if (u < 1) { const k = (1 - u) * (1 - u) * (1 + 2 * u); for (let i = 0; i < SIZE; i++) this.P[i] += this.D[i] * k; } this.fresh = false;
  }
}
