/** How a toy soldier moves. Every move is worked out from the clock, with no recorded animation, so it can run at any speed and melt into the next. */
const NAMES = ['HX', 'HY', 'HZ', 'HRX', 'HRY', 'HRZ', 'CRX', 'CRY', 'CRZ', 'NRX', 'NRY', 'NRZ', 'GX', 'GY', 'GZ', 'GRX', 'GRY', 'GRZ', 'LX', 'LY', 'LZ', 'LRX', 'LRY', 'RX', 'RY', 'RZ', 'RRX', 'RRY', 'KLX', 'KLY', 'KLZ', 'KRX', 'KRY', 'KRZ', 'ML', 'ALX', 'ALY', 'ALZ', 'MR', 'ARX', 'ARY', 'ARZ', 'ELX', 'ELY', 'ELZ', 'ERX', 'ERY', 'ERZ', 'TUM', 'SQ', 'OX', 'OY', 'OZ'] as const;
type Name = (typeof NAMES)[number];
/** Where each number lives. H hips, C chest, N head, G gun, L and R feet, K knees, A free hands, E elbows, M how firmly a hand holds the gun, TUM head over heels, SQ squash, O the whole figure. */
export const J = Object.fromEntries(NAMES.map((n, i) => [n, i])) as Record<Name, number>;
export const SIZE = NAMES.length; export type Pose = Float32Array;
type Bits = Partial<Record<Name, number>>;
export interface Say { pitch: number; kick: number; v: number; dir: number; sp: number; carry: number; w: number }
export const quiet = (): Say => ({ pitch: 0, kick: 0, v: 0, dir: 0, sp: 0, carry: 0, w: 0 });
const { sin, cos, PI, abs, max, min, exp } = Math, TAU = PI * 2, cl = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v), mix = (a: number, b: number, t: number) => a + (b - a) * t, ss = (t: number) => { t = cl(t); return t * t * (3 - 2 * t); }, fr = (v: number) => v - Math.floor(v), out3 = (t: number) => 1 - (1 - cl(t)) ** 3, bump = (t: number, a: number, b: number) => (t <= a || t >= b ? 0 : sin(((t - a) / (b - a)) * PI));
const make = (from: Pose | null, b: Bits) => { const p = from ? from.slice() : new Float32Array(SIZE); for (const k in b) p[J[k as Name]] = b[k as Name]!; return p; };
const put = (p: Pose, b: Bits) => { for (const k in b) p[J[k as Name]] = b[k as Name]!; };
const add = (p: Pose, b: Bits) => { for (const k in b) p[J[k as Name]] += b[k as Name]!; };
export const blend = (o: Pose, a: Pose, b: Pose, t: number) => { for (let i = 0; i < SIZE; i++) o[i] = a[i] + (b[i] - a[i]) * t; };
/** Runs through a list of poses, easing between each two. */
const keys = (o: Pose, t: number, l: [number, Pose, ((t: number) => number)?][]) => { let i = 0; while (i < l.length - 2 && t > l[i + 1][0]) i++; const [a, A] = l[i], [b, B, e] = l[i + 1]; blend(o, A, B, (e ?? ss)(cl((t - a) / (b - a)))); };

// ---- the poses everything else is built from. Left is +X, forward is +Z, up is +Y
export const STAND = make(null, { HY: 0.84, HZ: -0.01, HRY: -0.26, CRX: 0.09, CRY: -0.36, NRZ: 0.09, NRX: 0.05, GX: -0.115, GY: 1.3, GZ: 0.22, LX: 0.14, LZ: 0.17, LRY: 0.12, RX: -0.15, RZ: -0.15, RRY: -0.6, KLX: 0.2, KLZ: 1, KRX: -0.45, KRZ: 1, ML: 1, ALX: 0.32, ALY: 0.86, ALZ: 0.05, MR: 1, ARX: -0.32, ARY: 0.86, ARZ: 0.05, ELX: 0.45, ELY: -1, ELZ: 0.1, ERX: -0.85, ERY: -0.55, ERZ: -0.2 });
/** Gun held across the chest, at rest or on the move. */
const PORT = make(STAND, { HRY: -0.05, CRY: -0.08, CRX: 0.05, NRZ: 0, NRX: 0, GX: -0.17, GY: 1.02, GZ: 0.2, GRX: -0.42, GRY: 0.95, GRZ: 0.1, LX: 0.13, LZ: 0.05, LRY: 0.3, RX: -0.13, RZ: -0.04, RRY: -0.32, KRX: -0.3 });
const CROUCH = make(STAND, { HY: 0.5, HZ: -0.1, HRX: 0.18, CRX: 0.26, LX: 0.16, LZ: 0.24, RX: -0.17, RY: 0.1, RZ: -0.27, RRX: 0.85, RRY: -0.25, KLX: 0.35, KRX: -0.6, KRY: -0.2, GY: 1.0, GZ: 0.26, NRX: 0 });
const KNEEL = make(CROUCH, { HY: 0.475, HZ: -0.08, HRX: 0.05, CRX: 0.16, LX: 0.17, LZ: 0.27, RX: -0.14, RY: 0.045, RZ: -0.4, RRX: 1.35, RRY: -0.1, KRX: -0.25, KRY: -1, KRZ: 0.55, GY: 0.98, GZ: 0.22 });
/** Flat on the belly, propped on the elbows, legs spread, heels in the air. */
const PRONE = make(STAND, { HY: 0.15, HZ: -0.42, HRX: 1.5, HRY: -0.1, CRX: -0.5, CRY: 0, CRZ: 0.05, NRX: -0.02, NRZ: 0.05, GX: -0.1, GY: 0.37, GZ: 0.27, LX: 0.3, LY: -0.06, LZ: -1.1, LRX: 1.75, LRY: 0.5, RX: -0.27, RY: -0.06, RZ: -1.13, RRX: 1.75, RRY: -0.45, KLX: 0.5, KLY: -0.6, KLZ: 0, KRX: -0.5, KRY: -0.6, KRZ: 0, ELX: 0.9, ELY: -0.7, ELZ: 0, ERX: -0.9, ERY: -0.7, ERZ: 0 });
/** Hands down, hips up: half way to the floor. */
const PLANK = make(STAND, { HY: 0.42, HZ: -0.3, HRX: 1.0, HRY: -0.05, CRX: 0.1, CRY: -0.1, NRX: -0.1, GX: -0.26, GY: 0.2, GZ: 0.4, GRX: 0.05, GRY: 0.12, GRZ: 0.5, ML: 0, ALX: 0.26, ALY: 0.05, ALZ: 0.36, LX: 0.17, LY: 0.03, LZ: -0.72, LRX: 1.1, RX: -0.17, RY: 0.03, RZ: -0.55, RRX: 1.1, RRY: 0, KRX: -0.2, KRY: -0.4, KLY: -0.4, ELX: 0.9, ELY: 0, ELZ: -0.5, ERX: -0.9, ERY: 0.2, ERZ: -0.3 });
/** Tucked into a ball, gun hugged to the chest. */
const BALL = make(STAND, { HY: 0.33, HZ: -0.1, HRX: 0.55, HRY: 0.1, CRX: 0.95, CRY: 0.15, NRX: 2.1, NRY: 0, NRZ: 0, GX: -0.16, GY: 0.42, GZ: 0.3, GRX: 0.3, GRY: 1.15, GRZ: 0, LX: 0.12, LY: 0.03, LZ: 0.1, LRX: 0.35, LRY: 0.1, RX: -0.12, RY: 0.05, RZ: 0.03, RRX: 0.5, RRY: -0.1, KLY: 0.8, KRY: 0.8, KRX: -0.2, ELX: 0.8, ELY: -0.4, ELZ: 0 });
const DIVE = make(STAND, { HY: 0.62, HZ: 0.05, HRX: 0.75, HRY: 0, CRX: 0.45, CRY: 0.1, NRX: 0.7, GX: -0.2, GY: 0.62, GZ: 0.42, GRX: 0.2, GRY: 0.9, ML: 0, ALX: 0.22, ALY: 0.14, ALZ: 0.72, LX: 0.13, LZ: 0.1, LRX: 0.4, RX: -0.13, RY: 0.2, RZ: -0.55, RRX: 1.3, RRY: 0 });
/** On the back, arms out, one knee still up. */
const BACK = make(STAND, { HY: 0.15, HZ: -0.05, HRX: -1.52, HRY: 0, CRX: -0.02, CRY: 0.08, NRX: -1.35, NRY: 0.5, NRZ: 0, GX: -0.62, GY: 0.06, GZ: -0.72, GRX: 0, GRY: -0.7, GRZ: 1.5, LX: 0.2, LY: -0.05, LZ: 0.66, LRX: -0.9, LRY: 0.4, RX: -0.24, RY: 0, RZ: 0.36, RRX: -0.1, RRY: -0.3, KLX: 0.4, KLY: 1, KLZ: 0, KRX: -0.3, KRY: 1, KRZ: 0.1, ML: 0, ALX: 0.62, ALY: 0.07, ALZ: -0.72, MR: 0, ARX: -0.6, ARY: 0.07, ARZ: -0.62, ELX: 0.4, ELY: 0.3, ELZ: 0.8, ERX: -0.4, ERY: 0.3, ERZ: 0.8 });
/** Face down, one arm under, one thrown forward. */
const FACE = make(PRONE, { HY: 0.14, HZ: 0.12, HRX: 1.55, CRX: 0.0, CRY: 0.1, NRX: 1.3, NRY: 0.75, NRZ: 0, GX: 0.35, GY: 0.05, GZ: 0.75, GRY: 0.9, GRZ: 1.5, ML: 0, ALX: 0.44, ALY: 0.05, ALZ: 0.98, MR: 0, ARX: -0.4, ARY: 0.05, ARZ: 0.2, LZ: -0.57, RZ: -0.55, RX: -0.32, LY: -0.07, RY: -0.07, ERX: -1, ERY: 0.3, ERZ: 0.3, ELX: 1, ELY: 0.2, ELZ: -0.2 });

/** Turns gun, head and shoulders to where he is aiming, and lets a shot push through all three. */
function aim(p: Pose, s: Say, on = 1) {
  const a = -s.pitch * on, y = p[J.GY] - (p[J.HY] + 0.5), z = p[J.GZ]; p[J.GRX] += a; p[J.GY] += y * (cos(a) - 1) - z * sin(a) * 0.92; p[J.GZ] += z * (cos(a) - 1) + y * sin(a); p[J.CRX] += a * 0.42; p[J.NRX] += a * 0.85;
  const k = s.kick, big = s.w === 1 || s.w === 3 || s.w === 4 ? 2.1 : s.w === 5 ? 1.5 : 1; p[J.GZ] -= k * 0.055 * big; p[J.GRX] -= k * 0.06 * big; p[J.GY] += k * 0.012 * big; p[J.CRX] -= k * 0.07 * big; p[J.CRY] -= k * 0.05 * big; p[J.HZ] -= k * 0.018 * big; p[J.NRX] -= k * 0.04 * big;
  if (s.w === 1) { add(p, { GX: -0.1, GY: 0.02, GZ: 0.12, NRZ: -0.2 }); } // the bazooka rides on the shoulder
}
/** Two legs, any pace, any direction. `ph` counts strides; the feet stay put on the ground while they carry him. */
function gait(p: Pose, ph: number, s: Say, H: number, low = 0) {
  const run = cl((s.sp - 3) / 5), go = cl(s.sp / 1.6), A = mix(0.23, 0.4, run) * (1 - low * 0.35) * go, st = mix(0.62, 0.27, run), lift = mix(0.1, 0.26, run) * (1 - low * 0.4) * go, back = abs(s.dir) > 1.75, dx = sin(s.dir), dz = cos(s.dir), face = back ? Math.atan2(sin(s.dir + PI), cos(s.dir + PI)) : s.dir;
  const foot = (f: number, side: 1 | -1) => {
    let z: number, y: number, r: number; if (f < st) { const t = f / st, u = cl((t - 0.6) / 0.4); z = A * (1 - 2 * t); y = 0.12 * u * u * (0.4 + run); r = -0.32 * cl(1 - t / 0.22) + 0.85 * u * u; } else { const t = (f - st) / (1 - st), e = ss(t); z = A * (2 * e - 1); y = lift * sin(PI * t ** 0.75) + 0.12 * (1 - t) ** 3 * (0.4 + run); r = 0.85 * (1 - t) ** 1.5 + 0.5 * run * sin(PI * t) * (1 - t) - 0.32 * ss((t - 0.55) / 0.45); }
    if (back) r *= -0.35; else z -= 0.07 * run * go; const w = side * (0.115 + low * 0.05) * mix(1, 0.62, run * abs(dz)), k = side > 0 ? 0 : J.RX - J.LX, hz = p[J.HZ]; p[J.LX + k] = w + dx * z * 0.8; p[J.LY + k] = y; p[J.LZ + k] = hz * 0.5 + dz * z; p[J.LRX + k] = r * go; p[J.LRY + k] = face * 0.55 + side * 0.12; if (side > 0) { p[J.KLX] = sin(face * 0.5) + 0.12; p[J.KLY] = 0; p[J.KLZ] = 1; } else { p[J.KRX] = sin(face * 0.5) - 0.12; p[J.KRY] = 0; p[J.KRZ] = 1; }
  };
  foot(fr(ph), 1); foot(fr(ph + 0.5), -1); const c = cos(TAU * fr(ph)), b = cos(2 * TAU * (fr(ph) - st / 2)), swing = mix(0.12, 0.26, run) * go;
  p[J.HY] = H - run * 0.035 * go + mix(0.015, -0.048, run) * b * go; p[J.HX] += cos(TAU * (fr(ph) - st / 2)) * mix(0.035, 0.018, run) * go; p[J.HRY] = p[J.HRY] * (1 - 0.7 * run) + face * 0.5 - swing * c * dz; p[J.HRZ] += -sin(TAU * (fr(ph) - st / 2 + 0.25)) * 0.07 * go; p[J.CRY] = p[J.CRY] * (1 - 0.4 * run * s.carry) - face * 0.45 + swing * 1.5 * c * dz; p[J.HRX] += mix(0.03, 0.17, run) * dz * go; p[J.CRX] += mix(0.02, 0.1, run) * go * (back ? -0.3 : 1); p[J.CRZ] += dx * -0.08 * run; p[J.NRZ] += c * 0.03 * go;
  const bob = (p[J.HY] - H) * 0.7; p[J.GY] += bob + abs(c) * 0.012 * run; p[J.GX] += p[J.HX] * 0.5; p[J.GRZ] += c * 0.05 * run; p[J.GRY] += c * 0.04 * run * s.carry; p[J.GZ] += 0.06 * run;
}
const wander = (t: number, v: number) => sin(t * 0.55 + v * 1.7) * max(0, sin(t * 0.23 + v * 2.9));

export interface Move { label: string; en: string; len: number; loop: boolean; f: (p: Pose, t: number, s: Say) => void }
const tmp = new Float32Array(SIZE), tmp2 = new Float32Array(SIZE);
const carried = (p: Pose, s: Say) => blend(p, STAND, PORT, s.carry);
/** t is seconds for things that happen once, strides for things that travel. */
export const MOVES = {
  idle: { label: 'Parado, respirando', en: 'Idle', len: 5.2, loop: true, f: (p, t, s) => { carried(p, s); const b = sin(t * 2.4 + s.v), sh = sin(t * 0.6 + s.v * 2) * (0.4 + 0.6 * s.carry); add(p, { HY: b * 0.006 - abs(sh) * 0.006, HX: sh * 0.028, HRZ: sh * -0.04, CRZ: sh * 0.05, CRX: b * 0.016, GY: b * 0.011, NRY: wander(t, s.v) * 0.75 * s.carry, NRX: b * 0.01 }); aim(p, s, 1 - s.carry * 0.7); } },
  helmet: { label: 'Ajeitando o capacete', en: 'Fixing his helmet', len: 2.6, loop: true, f: (p, t, s) => { p.set(PORT); const u = ss(t / 0.45) * (1 - ss((t - 1.9) / 0.5)), w = sin(t * 13) * bump(t, 0.6, 1.7); put(p, { ML: 1 - u }); put(p, { ALX: 0.27 + w * 0.015, ALY: 1.72 + w * 0.02, ALZ: 0.12, ELX: 1, ELY: -0.2, ELZ: 0.3 }); add(p, { NRZ: u * 0.16 + w * 0.05, NRX: u * 0.12, CRZ: u * -0.07, HX: u * -0.025, GY: -0.03 * u, GRX: 0.15 * u }); void s; } },
  walk: { label: 'Andando', en: 'Walk', len: 1, loop: true, f: (p, t, s) => { carried(p, s); gait(p, t, s, 0.835); aim(p, s, 1 - s.carry); } },
  run: { label: 'Correndo', en: 'Run', len: 1, loop: true, f: (p, t, s) => { carried(p, s); gait(p, t, s, 0.83); aim(p, s, 1 - s.carry); } },
  sprint: {
    label: 'Disparada', en: 'Sprint', len: 1, loop: true, f: (p, t, s) => {
      p.set(PORT); const q = { ...s, carry: 1 }; put(p, { HRY: 0, CRY: 0 }); gait(p, t, q, 0.82); const c = cos(TAU * fr(t)); add(p, { HRX: 0.12, CRX: 0.1, NRX: -0.06, CRY: c * 0.12 }); // arms pump against the legs, gun in the right fist
      put(p, { ML: 0, ALX: 0.3 - max(0, -c) * 0.14, ALY: 1.03 + abs(c) * 0.1 + (c < 0 ? 0.08 : -0.02), ALZ: 0.12 - c * 0.34, ELX: 0.4, ELY: -0.5, ELZ: -1, GX: -0.31 + max(0, c) * 0.1, GY: 0.96 + (c > 0 ? 0.13 * c : 0.03 * c), GZ: 0.1 + c * 0.27, GRX: 0.05 - c * 0.2, GRY: 0.22 + c * 0.12, GRZ: 0, ERX: -0.4, ERY: -0.5, ERZ: -1 });
    },
  },
  crouch: { label: 'Agachado', en: 'Crouch', len: 4, loop: true, f: (p, t, s) => { p.set(CROUCH); const b = sin(t * 2.4 + s.v); add(p, { HY: b * 0.006, CRX: b * 0.015, GY: b * 0.009, NRY: wander(t, s.v) * 0.4 }); aim(p, s); } },
  sneak: { label: 'Andando agachado', en: 'Crouch walk', len: 1, loop: true, f: (p, t, s) => { p.set(CROUCH); gait(p, t, { ...s, sp: min(s.sp, 4.6) }, 0.55, 1); add(p, { HRX: 0.1, CRX: 0.05, NRX: -0.05 }); aim(p, s); } },
  lie: { label: 'Deitando', en: 'Lie down', len: 0.62, loop: false, f: (p, t, s) => { const u = t / 0.62; keys(p, u, [[0, STAND], [0.24, CROUCH], [0.58, PLANK], [0.84, PRONE, (t) => t * t], [1, PRONE]]); const hit = bump(u, 0.82, 1); add(p, { SQ: -0.12 * hit, NRX: 0.22 * hit, LY: 0.12 * hit, RY: 0.1 * hit }); aim(p, s, ss((u - 0.7) / 0.3)); } },
  prone: { label: 'Deitado', en: 'Prone', len: 4, loop: true, f: (p, t, s) => { p.set(PRONE); const b = sin(t * 2.2 + s.v), k = max(0, sin(t * 0.9 + s.v)) ** 3; add(p, { CRX: b * 0.012, GY: b * 0.005, NRY: wander(t, s.v) * 0.35, LY: k * 0.2, LZ: k * 0.12, LRX: k * 0.5 }); aim(p, s, 0.75); } },
  crawl: {
    label: 'Rastejando', en: 'Crawl', len: 1, loop: true, f: (p, t, s) => {
      p.set(PRONE); const f = fr(t), c = cos(TAU * f), q = sin(TAU * f), up = (g: number) => max(0, sin(TAU * g)); // knee comes up on one side as the other elbow reaches
      add(p, { HY: 0.03 + abs(q) * 0.02, HZ: 0.03 * cos(2 * TAU * f), HRZ: c * 0.22, HRY: c * 0.12, CRZ: -c * 0.2, CRY: -c * 0.22, CRX: 0.1, NRX: 0.02, NRZ: -c * 0.05 });
      put(p, { LX: 0.24 + up(f) * 0.22, LZ: -0.98 + c * -0.2, LY: -0.05 + up(f) * 0.06, RX: -0.24 - up(f + 0.5) * 0.22, RZ: -0.98 + c * 0.2, RY: -0.05 + up(f + 0.5) * 0.06, KLX: 1, KLY: -0.15, KRX: -1, KRY: -0.15, ML: 0, ALX: 0.23, ALY: 0.06 + up(f + 0.5) * 0.12, ALZ: 0.36 + c * 0.2, GX: -0.2, GY: 0.17 + up(f) * 0.13, GZ: 0.34 - c * 0.2, GRX: -0.12, GRY: 0.42 + c * 0.1, GRZ: 0.5 }); void s;
    },
  },
  rise: { label: 'Levantando', en: 'Get up', len: 0.62, loop: false, f: (p, t, s) => { keys(p, t / 0.62, [[0, PRONE], [0.36, PLANK], [0.7, CROUCH], [1, STAND]]); aim(p, s, ss(t / 0.62 - 0.4)); } },
  roll: {
    label: 'Rolando', en: 'Combat roll', len: 0.66, loop: false, f: (p, t, s) => {
      const u = t / 0.66; keys(p, u, [[0, make0], [0.17, DIVE, out3], [0.33, BALL], [0.74, BALL], [0.92, CROUCH], [1, CROUCH]]); const k = cl((u - 0.13) / 0.68); p[J.TUM] = TAU * (k < 0.5 ? 2 * k * k * 0.9 + 0.1 * k : 1 - (1 - k) ** 1.6 * (1 / 0.5 ** 1.6) * 0.525); if (k >= 1) p[J.TUM] = 0; if (k <= 0) p[J.TUM] = 0; add(p, { SQ: -0.1 * bump(u, 0.22, 0.42) - 0.1 * bump(u, 0.78, 1), OY: 0.13 * bump(u, 0.06, 0.34) }); void s;
    },
  },
  jump: { label: 'Pulando', en: 'Jump', len: 0.74, loop: false, f: (p, t, s) => { const u = t / 0.74; carried(p, s); const up = ss(u / 0.18), dn = ss((u - 0.55) / 0.45); add(p, { HY: 0.03 * up, HRX: 0.14 * up, LX: 0.02 * up, SQ: 0.1 * bump(u, 0, 0.4), CRX: -0.06 * up + 0.12 * dn, NRX: 0.12 * dn }); put(p, { LY: mix(mix(0, 0.34, up), 0.03, dn), LZ: mix(mix(p[J.LZ], 0.22, up), 0.2, dn), LRX: mix(0.5 * up, -0.2, dn), RY: mix(mix(0, 0.2, up), 0.02, dn), RZ: mix(mix(p[J.RZ], -0.36, up), -0.1, dn), RRX: mix(1.15 * up, 0.05, dn), RRY: mix(p[J.RRY], 0, up), KRX: -0.15 }); p[J.GY] += 0.05 * up - 0.03 * dn; aim(p, s, 1 - s.carry * 0.6); } },
  land: { label: 'Aterrissando', en: 'Land', len: 0.3, loop: false, f: (p, t, s) => { const u = t / 0.3, k = bump(u, -0.35, 1); carried(p, s); blend(tmp, p, CROUCH, k * 0.62); p.set(tmp); p[J.SQ] = -0.12 * k; aim(p, s, 1 - s.carry * 0.6); } },
  fire: { label: 'Atirando em pé', en: 'Fire standing', len: 1.2, loop: true, f: (p, t, s) => { p.set(STAND); const b = sin(t * 2.4 + s.v); add(p, { HZ: 0.03, HRX: 0.05, CRX: 0.05 + b * 0.01, HY: -0.025, LZ: 0.04, RZ: -0.05 }); aim(p, s); } },
  kneel: { label: 'Atirando ajoelhado', en: 'Fire kneeling', len: 1.2, loop: true, f: (p, t, s) => { p.set(KNEEL); add(p, { CRX: sin(t * 2.4 + s.v) * 0.012 }); aim(p, s); } },
  reload: {
    label: 'Recarregando', en: 'Reload', len: 1.3, loop: false, f: (p, t, s) => {
      const u = t / 1.3, low = s.carry; p.set(low > 0.5 ? CROUCH : STAND); const tip = ss(u / 0.15) * (1 - ss((u - 0.82) / 0.18)), gy = p[J.GY]; add(p, { GX: 0.05 * tip, GY: -0.13 * tip, GZ: 0.02 * tip, GRX: -0.42 * tip, GRY: 0.3 * tip, GRZ: -0.55 * tip, NRX: 0.3 * tip, NRY: 0.12 * tip, CRX: 0.05 * tip }); // old one out and dropped, a new one from the belt, home, and a slap
      const hip = [0.17, p[J.HY] + 0.09, 0.2], mag = [-0.02, gy - 0.33, 0.36], out = [0.07, gy - 0.5, 0.33], P: [number, number[]][] = [[0.1, mag], [0.24, out], [0.42, hip], [0.5, hip], [0.66, out], [0.74, mag], [0.8, out], [0.85, mag]]; const h = u < 0.1 || u > 0.93 ? 1 : 0; let i = 0; while (i < P.length - 2 && u > P[i + 1][0]) i++; const k = ss((u - P[i][0]) / (P[i + 1][0] - P[i][0])), q = (n: number) => mix(P[i][1][n], P[i + 1][1][n], k); put(p, { ML: h ? 1 : max(1 - ss((u - 0.06) / 0.07), ss((u - 0.86) / 0.09)), ALX: q(0), ALY: q(1), ALZ: q(2), ELX: 0.9, ELY: -0.6, ELZ: 0 }); const slap = bump(u, 0.82, 0.92); add(p, { GY: 0.035 * slap, GRX: -0.1 * slap }); aim(p, s, 1 - tip);
    },
  },
  throw: {
    label: 'Jogando granada', en: 'Throw grenade', len: 0.72, loop: false, f: (p, t, s) => {
      const u = t / 0.72, w = ss(u / 0.32), go = out3((u - 0.32) / 0.2), end = ss((u - 0.68) / 0.32); p.set(STAND); // wind up, whip, follow through; the gun waits in the left hand
      const a: Bits = { GX: 0.2, GY: 1.0, GZ: 0.24, GRX: -0.5, GRY: 0.5, MR: 0 }; blend(tmp, p, make(p, a), w * (1 - end)); p.set(tmp); p[J.MR] = u > 0.88 ? ss((u - 0.88) / 0.12) : u < 0.06 ? 1 - u / 0.06 : 0; const T: number[] = go > 0 ? [mix(-0.36, 0.12, go), mix(1.66, 1.02, go) + bump(go, 0, 1) * 0.42, mix(-0.42, 0.68, go)] : [mix(-0.22, -0.36, w), mix(1.0, 1.66, w), mix(0.2, -0.42, w)];
      put(p, { ARX: mix(T[0], -0.2, end), ARY: mix(T[1], 1.24, end), ARZ: mix(T[2], 0.14, end), ERX: -1, ERY: 0.35 * (1 - go), ERZ: -0.4 }); add(p, { HRY: mix(-0.35 * w, 0.42, go) * (1 - end), CRY: mix(-0.35 * w, 0.75, go) * (1 - end), CRX: mix(-0.18 * w, 0.34, go) * (1 - end), HZ: mix(-0.07 * w, 0.1, go) * (1 - end), LZ: 0.13 * go * (1 - end), LY: 0.12 * bump(u, 0.12, 0.42), HY: -0.03 * go * (1 - end), RRX: 0.5 * go * (1 - end), RY: 0.05 * go * (1 - end) });
    },
  },
  bash: { label: 'Coronhada', en: 'Gun butt', len: 0.46, loop: false, f: (p, t, s) => { const u = t / 0.46, w = ss(u / 0.26), go = out3((u - 0.26) / 0.2), end = ss((u - 0.62) / 0.38), k = 1 - end; p.set(STAND); add(p, { GX: mix(-0.1 * w, 0.16, go) * k, GY: mix(0.1 * w, 0.06, go) * k, GZ: mix(-0.12 * w, 0.36, go) * k, GRX: mix(-0.7 * w, -0.25, go) * k, GRY: mix(-0.9 * w, 1.75, go) * k, GRZ: mix(0.2 * w, 0.3, go) * k, HRY: mix(-0.35 * w, 0.5, go) * k, CRY: mix(-0.55 * w, 0.85, go) * k, CRX: 0.3 * go * k, HZ: mix(-0.06 * w, 0.17, go) * k, LZ: 0.24 * go * k, LY: 0.12 * bump(u, 0.14, 0.42), RRX: 0.6 * go * k, RY: 0.06 * go * k, HY: -0.05 * go * k, SQ: -0.06 * bump(u, 0.36, 0.7) }); void s; } },
  slash: { label: 'Facada', en: 'Knife slash', len: 0.44, loop: false, f: (p, t, s) => { const u = t / 0.44, w = ss(u / 0.25), go = out3((u - 0.25) / 0.26), k = 1 - ss((u - 0.62) / 0.38); p.set(STAND); add(p, { GX: mix(-0.34 * w, 0.32, go) * k, GY: mix(0.4 * w, -0.26, go) * k + 0.1 * bump(go, 0, 1), GZ: mix(-0.3 * w, 0.3, go) * k + 0.3 * bump(go, 0, 1), GRX: mix(-0.6 * w, 1.75, go) * k, GRY: mix(-0.5 * w, 0.8, go) * k, GRZ: mix(-0.5 * w, 0.7, go) * k, HRY: mix(-0.4 * w, 0.5, go) * k, CRY: mix(-0.6 * w, 0.8, go) * k, CRX: mix(-0.12 * w, 0.36, go) * k, HZ: mix(-0.06 * w, 0.2, go) * k, LZ: 0.27 * go * k, LY: 0.14 * bump(u, 0.12, 0.42), RRX: 0.6 * go * k, RY: 0.06 * go * k, HY: -0.06 * go * k }); put(p, { ML: 0, ALX: 0.34, ALY: 1.12 + 0.1 * w, ALZ: mix(0.3, -0.12, go * k), ELX: 1, ELY: -0.5, ELZ: 0 }); void s; } },
  dance: {
    label: 'Dancinha', en: 'Dance', len: 2.88, loop: true, f: (p, t, s) => {
      p.set(PORT); const b = t / 0.48, q = b * PI, sw = sin(q), dn = abs(cos(q)), side = Math.floor(b / 4) % 2 ? -1 : 1, pump = fr(b) < 0.5 ? ss(fr(b) * 2) : 1 - ss(fr(b) * 2 - 1); // hips one way, shoulders the other, a fist pumping on the beat
      add(p, { HX: sw * 0.085, HY: -0.055 * dn - 0.02, HRZ: sw * -0.17, HRY: sw * 0.24, CRZ: sw * 0.22, CRY: sw * -0.34, CRX: -0.03 + 0.07 * dn, NRZ: sw * -0.16, NRX: -0.1 + 0.14 * dn, NRY: side * 0.25, SQ: -0.05 * dn, LY: max(0, sw) * 0.07, LRX: max(0, sw) * 0.5, RY: max(0, -sw) * 0.07, RRX: max(0, -sw) * 0.5, LX: 0.05, RX: -0.05 });
      const hi = [side * 0.34, 1.52 + pump * 0.32, 0.16 + (1 - pump) * 0.1]; put(p, { ML: 0, ELX: 1, ELY: -0.35, ELZ: -0.1, KLX: 0.35, KRX: -0.35 }); if (side > 0) put(p, { ALX: hi[0], ALY: hi[1], ALZ: hi[2], GX: -0.33 + sw * 0.04, GY: 0.98 + pump * 0.06, GZ: 0.24, GRX: -0.6, GRY: 0.25, GRZ: 0.1 }); else put(p, { ALX: 0.35 + sw * 0.04, ALY: 0.98 + pump * 0.06, ALZ: 0.2, GX: -0.33, GY: 1.5 + pump * 0.32, GZ: 0.14, GRX: -1.25, GRY: 0.1, GRZ: 0 }); void s;
    },
  },
  cheer: { label: 'Comemorando', en: 'Cheer', len: 1.2, loop: true, f: (p, t, s) => { p.set(PORT); const q = t * TAU * 1.667 + s.v, h = abs(sin(q / 2)), j = h * h, sw = sin(q / 2 + 0.4); add(p, { OY: j * 0.34, HRZ: sw * 0.06, HRY: sw * 0.16, CRX: -0.12, CRZ: sw * -0.08, NRX: -0.3, NRZ: sw * 0.12, SQ: 0.09 * j - 0.1 * (1 - h) ** 4 }); put(p, { HY: 0.84 - 0.12 * (1 - h) ** 3, ML: 0, ALX: 0.38, ALY: 1.86 + 0.08 * sw, ALZ: 0.06, ELX: 1, ELY: 0.1, ELZ: -0.2, GX: -0.34, GY: 1.72 + 0.07 * h, GZ: 0.08, GRX: -1.15, GRY: -0.25, GRZ: 0, ERX: -1, ERY: 0, ERZ: -0.2, LX: 0.13 + j * 0.06, LY: 0.02 + j * 0.05, LZ: 0.06 - j * 0.2, LRX: j * 0.75, RX: -0.13 - j * 0.06, RY: 0.02 + j * 0.03, RZ: -0.04 + j * 0.1, RRX: j * 0.5 }); } },
  salute: { label: 'Continência', en: 'Salute', len: 2, loop: false, f: (p, t, s) => { p.set(PORT); const u = ss(t / 0.22) * (1 - ss((t - 1.55) / 0.3)); blend(tmp, p, make(p, { HY: 0.86, HRY: 0, CRY: 0, CRX: -0.07, GX: 0.31, GY: 0.86, GZ: 0.06, GRX: -1.45, GRY: 0, GRZ: 0, MR: 0, ARX: -0.16, ARY: 1.735, ARZ: 0.14, ERX: -1, ERY: -0.1, ERZ: 0.1, LX: 0.075, LZ: 0, LRY: 0.35, RX: -0.075, RZ: 0, RRY: -0.35 }), u); p.set(tmp); p[J.MR] = u > 0.3 ? 0 : 1; add(p, { SQ: 0.05 * bump(t, 0.05, 0.35), RY: 0.1 * bump(t, 0, 0.2) }); void s; } },
  hit: { label: 'Levando tiro', en: 'Hit', len: 0.34, loop: false, f: (p, t, s) => { const u = t / 0.34, k = exp(-u * 3.4) * cl(u * 9), d = s.v & 1 ? 1 : -1; p.set(STAND); add(p, { CRX: -0.42 * k, CRY: d * 0.45 * k, HRX: -0.1 * k, HZ: -0.1 * k, HY: -0.05 * k, NRX: 0.35 * k, NRZ: d * 0.25 * k, GY: -0.1 * k, GX: d * 0.05 * k, GRX: -0.35 * k, GRY: d * 0.3 * k, RZ: -0.14 * k, SQ: -0.07 * k }); aim(p, s, 1 - k); } },
  back: {
    label: 'Caindo pra trás', en: 'Shot down', len: 1.5, loop: false, f: (p, t, s) => {
      const u = t / 0.5; tmp2.set(STAND); put(tmp2, { HY: 0.8, HZ: -0.2, HRX: -0.5, CRX: -0.45, NRX: -0.75, ML: 0, ALX: 0.62, ALY: 1.62, ALZ: -0.1, MR: 0, ARX: -0.6, ARY: 1.45, ARZ: 0.1, GX: -0.5, GY: 1.35, GZ: 0.35, GRX: -0.7, GRZ: 0.6, LY: 0.18, LZ: 0.42, LRX: -0.6, RZ: 0.05, KLY: 0.5 });
      keys(p, u, [[0, STAND], [0.36, tmp2, out3], [1, BACK, (t) => t * t]]); const a = t - 0.5; if (a > 0) { const b = exp(-a * 6), q = abs(cos(a * 15)); add(p, { HY: 0.12 * b * (1 - q), LY: 0.42 * exp(-a * 5) * cl(a * 16), RY: 0.3 * exp(-a * 6) * cl(a * 16), ALY: 0.16 * b * (1 - q), ARY: 0.2 * b * (1 - q), GY: 0.2 * b * (1 - q), NRX: -0.1 * b, SQ: -0.12 * b * q }); } p[J.HZ] += -0.1 * cl(u); void s;
    },
  },
  front: {
    label: 'Caindo pra frente', en: 'Falls forward', len: 1.5, loop: false, f: (p, t, s) => {
      tmp2.set(KNEEL); put(tmp2, { HY: 0.45, HZ: 0, HRX: 0.1, CRX: 0.35, NRX: 0.6, NRZ: 0.25, ML: 0, ALX: 0.32, ALY: 0.5, ALZ: 0.12, MR: 0, ARX: -0.12, ARY: 0.92, ARZ: 0.2, GX: -0.3, GY: 0.12, GZ: 0.5, GRX: 0, GRY: -0.5, GRZ: 1.4, LX: 0.13, LY: 0.045, LZ: -0.36, LRX: 1.35, KLY: -1, KLZ: 0.55, RZ: -0.34 }); // to the knees, a sway, and down
      keys(p, t, [[0, STAND], [0.3, tmp2, (t) => t * t], [0.62, tmp2], [0.92, FACE, (t) => t * t], [1.5, FACE]]); add(p, { SQ: -0.14 * bump(t, 0.28, 0.46) - 0.13 * bump(t, 0.9, 1.1), CRZ: 0.12 * bump(t, 0.32, 0.72), NRZ: 0.2 * bump(t, 0.3, 0.8), LY: 0.16 * bump(t, 0.9, 1.15), RY: 0.12 * bump(t, 0.92, 1.2), HY: 0.05 * bump(t, 0.95, 1.12) }); void s;
    },
  },
  blown: { label: 'Voando na explosão', en: 'Blown away', len: 1.5, loop: false, f: (p, t, s) => { const fly = 0.72, u = cl(t / fly), w = sin(t * 17 + s.v), w2 = cos(t * 14 + s.v); tmp2.set(STAND); put(tmp2, { HY: 0.7, HRX: 0.1, HRY: 0, CRX: -0.35, CRY: w * 0.3, NRX: -0.2 + w2 * 0.3, ML: 0, ALX: 0.6, ALY: 1.35 + w * 0.3, ALZ: w2 * 0.3, MR: 0, ARX: -0.6, ARY: 1.35 - w * 0.3, ARZ: -w2 * 0.3, GX: -0.8, GY: 1.2 + 0.4 * u, GZ: 0.4, GRX: t * 9, GRZ: 1, LX: 0.36, LY: 0.12, LZ: w * 0.36, LRX: 0.5, RX: -0.36, RY: 0.16, RZ: -w * 0.36, RRX: 0.5, KLX: 0.6, KRX: -0.6 }); keys(p, t, [[0, STAND], [0.12, tmp2], [0.56, tmp2], [fly, BACK], [1.5, BACK]]); p[J.TUM] = t < fly ? -TAU * u : 0; p[J.OY] = 2.1 * 4 * u * (1 - u) * 0.62; const a = t - fly; if (a > 0) { const b = exp(-a * 5), q = abs(cos(a * 13)); add(p, { OY: 0.22 * b * (1 - q), LY: 0.4 * b * cl(a * 14), RY: 0.3 * b * cl(a * 14), SQ: -0.16 * b * q }); } } },
  melt: { label: 'Derretendo no fogo', en: 'Melts', len: 1.9, loop: false, f: (p, t, s) => { p.set(STAND); const w = sin(t * 21 + s.v), w2 = cos(t * 18 + s.v), k = cl(t * 6) * (1 - ss((t - 0.9) / 0.6)); put(p, { ML: 0, MR: 0, ALX: 0.42, ALY: 1.55 + w * 0.2, ALZ: 0.15 + w2 * 0.15, ARX: -0.42, ARY: 1.55 - w * 0.2, ARZ: 0.15 - w2 * 0.15, GX: -0.62, GY: 0.06 + 1.1 * max(0, 1 - t * 3), GZ: 0.35, GRY: 0.6, GRZ: 1.5 }); add(p, { HRZ: w * 0.08 * k, CRZ: w2 * 0.16 * k, NRX: -0.3 * k + 0.7 * ss((t - 0.8) / 0.6), NRZ: w * 0.25 * k, HY: -0.05, LY: max(0, w) * 0.12 * k, RY: max(0, -w) * 0.12 * k }); const m = ss((t - 0.45) / 1.3); add(p, { ALY: -0.8 * m, ARY: -0.8 * m, CRX: 0.35 * m }); p[J.SQ] = -0.86 * m; } },
  ride: {
    label: 'Montado', en: 'Riding', len: 1, loop: true, f: (p, t, s) => { // astride, knees up, hips giving with every step; from the waist up he turns to whatever he shoots at
      p.set(STAND); const run = cl((s.sp - 4) / 9), b = sin(t * TAU * 2 + 0.7), d = 0.6; put(p, { HX: 0, HY: 0.26 + b * 0.035 * (0.3 + run), HZ: -0.08, HRX: 0.06 + run * 0.2, HRY: -0.1, CRX: 0.04 + run * 0.1 - b * 0.03, CRY: -0.5, LX: 0.6, LY: -0.24, LZ: 0.2 - run * 0.12, LRX: 0.12, LRY: 0.45, RX: -0.6, RY: -0.24, RZ: 0.2 - run * 0.12, RRX: 0.12, RRY: -0.45, KLX: 0.7, KLY: 0.9, KLZ: 0.7, KRX: -0.7, KRY: 0.9, KRZ: 0.7 });
      p[J.GY] -= d; p[J.ALY] -= d; p[J.ARY] -= d; p[J.GY] += b * 0.02 * (0.3 + run); if (s.w === 7) put(p, { GX: -0.34, GY: 0.62 + b * 0.03, GZ: 0.3, GRX: 0.4, ML: 0, ALX: 0.12, ALY: 0.42, ALZ: 0.4 }); aim(p, s); const a = max(-2.4, min(2.4, s.dir)), c = cos(a), q = sin(a), spin = (x: number, z: number) => { const X = p[x], Z = p[z]; p[x] = X * c + Z * q; p[z] = Z * c - X * q; }; p[J.HRY] += a * 0.22; p[J.CRY] += a * 0.78; p[J.GRY] += a; spin(J.GX, J.GZ); spin(J.ALX, J.ALZ); spin(J.ARX, J.ARZ); spin(J.ELX, J.ELZ); spin(J.ERX, J.ERZ);
    },
  },
  // the mortar's crew
  aimer: { label: 'Mirando o morteiro', en: 'Mortar gunner', len: 3, loop: true, f: (p, t, s) => { p.set(KNEEL); const k = s.kick, b = sin(t * 2.3 + s.v); put(p, { ML: 0, MR: 0, ALX: mix(0.1, 0.2, k), ALY: mix(0.98, 1.27, k), ALZ: mix(0.42, 0.06, k), ARX: mix(-0.2, -0.2, k), ARY: mix(0.9 + sin(t * 3) * 0.03, 1.27, k), ARZ: mix(0.42 + cos(t * 3) * 0.03, 0.06, k), GX: 9, ELX: 0.8, ELY: -0.4, ERX: -0.8, ERY: -0.4 }); add(p, { CRX: 0.16 + b * 0.012 + k * 0.3, NRX: 0.05 + k * 0.4, CRY: 0.36, HRY: 0.1, HY: -0.05 * k }); } },
  loader: { label: 'Carregando o morteiro', en: 'Mortar loader', len: 3, loop: true, f: (p, t, s) => { p.set(KNEEL); const k = s.kick, u = fr(t / 3), g = (1 - k) * (ss(u / 0.2) * (1 - ss((u - 0.62) / 0.2))); put(p, { ML: 0, MR: 0, ALX: mix(mix(0.12, 0.05, g), 0.2, k), ALY: mix(mix(0.58, 1.24, g), 1.27, k), ALZ: mix(mix(0.36, 0.46, g), 0.06, k), ARX: mix(mix(-0.12, -0.05, g), -0.2, k), ARY: mix(mix(0.58, 1.18, g), 1.27, k), ARZ: mix(mix(0.36, 0.5, g), 0.06, k), GX: 9, ELX: 0.9, ELY: -0.3, ERX: -0.9, ERY: -0.3 }); add(p, { CRX: 0.22 - 0.24 * g + 0.3 * k, NRX: 0.28 - 0.3 * g + 0.3 * k, CRY: 0.36, HRY: 0.1, HY: 0.1 * g - 0.05 * k }); } },
  haul: { label: 'Levando o morteiro', en: 'Carrying the mortar', len: 1, loop: true, f: (p, t, s) => { p.set(PORT); put(p, { HRY: 0, CRY: 0 }); gait(p, t, { ...s, carry: 1 }, 0.78); put(p, { ML: 0, MR: 0, ALX: 0.2, ALY: 0.66, ALZ: 0.3, ARX: -0.2, ARY: 0.66, ARZ: 0.3, GX: 9 }); add(p, { CRX: 0.16, HRX: 0.05 }); if (s.dir > 0.5) put(p, { ALX: 0.24, ALY: 0.62, ALZ: -0.4, ARX: -0.24, ARY: 0.62, ARZ: -0.4, CRX: 0.02 }); } },
} satisfies Record<string, Move>;
export type Clip = keyof typeof MOVES;
// the gold knife is held low in one fist, blade forward, with the other arm out for balance
for (const n of ['idle', 'fire', 'run', 'sprint', 'crouch', 'sneak', 'jump', 'hit', 'land'] as Clip[]) { const m = MOVES[n] as Move, f = m.f; m.f = (p, t, s) => { f(p, t, s); if (s.w !== 7) return; const q = n === 'run' || n === 'sprint' ? Math.sin(t * Math.PI * 2) * 0.12 : 0; put(p, { GX: -0.34, GY: 1.0 + p[J.HY] - 0.84, GZ: 0.26 + q, GRX: 0.62, GRY: 0.1, GRZ: 0.12, ML: 0, ALX: 0.4, ALY: 1.0, ALZ: 0.16 - q, ELX: 0.8, ELY: -0.9, ELZ: -0.3 }); }; }
var make0 = STAND;
/** How far one full stride carries him, so the feet match the ground. */
export const strideOf = (sp: number, low = 0) => { const run = cl((sp - 3) / 5), A = mix(0.23, 0.4, run) * (1 - low * 0.35), st = mix(0.62, 0.27, run); return (2 * A) / st; };
