/** The garden. Built from one seed on every machine, and the same when turned half way round, so neither army has the better side. */
export const EDGE = 106, BASES = [{ x: -90, z: 0 }, { x: 90, z: 0 }];
export const POINTS = [{ x: -36, z: -46 }, { x: -32, z: 42 }, { x: 0, z: 0 }, { x: 32, z: -42 }, { x: 36, z: 46 }];
export const HILLS = [{ x: -4, z: -84 }, { x: 4, z: 84 }, { x: -78, z: 72 }, { x: 78, z: -72 }];
export const WATER = -0.75;
export type PropKind = 'fern' | 'mushroom' | 'rock' | 'can' | 'block' | 'daisy' | 'pencil' | 'wall';
export interface Prop { k: PropKind; x: number; z: number; r: number; h: number; yaw: number; s: number; v: number }

export function rng(seed: number) { return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const sm = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const n = (x: number, z: number) => Math.sin(x * 0.05 + 1.3) * Math.cos(z * 0.043 + 0.4) + 0.5 * Math.sin(x * 0.11 + z * 0.07 + 2) + 0.25 * Math.sin(x * 0.19 - z * 0.23);
export const creekX = (z: number) => 14 * Math.sin(z * 0.045);
const rolling = (x: number, z: number) => 2.6 + 1.25 * (n(x, z) + n(-x, -z));
function raw(x: number, z: number) {
  let h = rolling(x, z); const dc = Math.abs(x - creekX(z)); h += (-2 - h) * (1 - sm(4, 15, dc));
  for (const p of POINTS) { const t = p.x === 0 ? 0.5 : rolling(p.x, p.z); h += (t - h) * (1 - sm(10, 20, Math.hypot(x - p.x, z - p.z))); }
  for (const b of BASES) h += (3 - h) * (1 - sm(14, 28, Math.hypot(x - b.x, z - b.z)));
  const e = Math.max(Math.abs(x), Math.abs(z)) - EDGE + 1; if (e > 0) h += Math.min(14, e * 0.9); return h;
}
export const CELL = 1.5, GN = 168, HALF = (GN * CELL) / 2; // the drawn ground uses these same vertices, so feet and picture agree
export const GRID = new Float32Array((GN + 1) * (GN + 1));
for (let j = 0; j <= GN; j++) for (let i = 0; i <= GN; i++) GRID[j * (GN + 1) + i] = raw(i * CELL - HALF, j * CELL - HALF);
export function ground(x: number, z: number) {
  const fx = Math.min(GN - 0.001, Math.max(0, (x + HALF) / CELL)), fz = Math.min(GN - 0.001, Math.max(0, (z + HALF) / CELL)), i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, w = GN + 1;
  const a = GRID[j * w + i], b = GRID[j * w + i + 1], c = GRID[(j + 1) * w + i], d = GRID[(j + 1) * w + i + 1];
  return u + v <= 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v);
}
export const wet = (x: number, z: number) => ground(x, z) < WATER - 0.1;

export const PROPS: Prop[] = [];
{
  const r = rng(90210), size: Record<Exclude<PropKind, 'wall'>, [number, number]> = { fern: [0.8, 11], mushroom: [1, 5.2], rock: [2.6, 3], can: [3, 8], block: [2.5, 3.6], daisy: [0.45, 12], pencil: [0.65, 13] };
  const clear = (x: number, z: number, rad: number) => Math.abs(x) < 101 && Math.abs(z) < 101 && BASES.every((b) => Math.hypot(b.x - x, b.z - z) > 19 + rad) && POINTS.every((p) => Math.hypot(p.x - x, p.z - z) > 8.5 + rad) && HILLS.every((p) => Math.hypot(p.x - x, p.z - z) > 13 + rad)
    && PROPS.every((p) => Math.hypot(p.x - x, p.z - z) > 5.4 + rad + p.r); // a tank always fits between two props
  const put = (k: Exclude<PropKind, 'wall'>, x: number, z: number) => { const s = 0.82 + r() * 0.4, [pr, ph] = size[k], rad = pr * s, yaw = r() * 6.28, v = r(); if (!clear(x, z, rad) || !clear(-x, -z, rad) || Math.hypot(x, z) < rad + 5) return; for (const q of [1, -1]) PROPS.push({ k, x: x * q, z: z * q, r: rad, h: ph * s, yaw: q > 0 ? yaw : yaw + Math.PI, s, v }); };
  // cover around every point first, then the jungle
  for (const p of POINTS.slice(0, 3)) for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.28 + r(), dd = 12.5 + r() * 5; put((['rock', 'block', 'mushroom'] as const)[i % 3], p.x + Math.sin(a) * dd, p.z + Math.cos(a) * dd); }
  put('can', -50, 50); put('can', -22, -20); put('can', -60, -24); put('pencil', -62, 20); put('pencil', -14, 30);
  for (let i = 0; i < 620; i++) { const q = r(); put(q < 0.48 ? 'fern' : q < 0.63 ? 'mushroom' : q < 0.76 ? 'rock' : q < 0.83 ? 'block' : q < 0.97 ? 'daisy' : 'pencil', (r() * 2 - 1) * 100, (r() * 2 - 1) * 100); }
}
// the brick walls and bunker of each base: solid like any prop, drawn with the fort
for (const s of [1, -1]) { const B = BASES[s > 0 ? 0 : 1], add = (x: number, z: number, r: number, h: number) => PROPS.push({ k: 'wall', x: B.x + x * s, z: B.z + z * s, r, h, yaw: 0, s: 1, v: 0 }); add(-9, 0, 2.7, 4.8); for (let i = 0; i < 15; i++) { const a = -Math.PI / 2 - 1.35 + (i / 14) * 2.7; add(Math.sin(a) * 12.4, Math.cos(a) * 12.4, 1.3, i % 2 ? 3.9 : 2.7); } }
// props by cell, so movement and shots only look at what is near
const GC = 12, GW = Math.ceil((EDGE * 2 + 40) / GC), cells: Prop[][] = Array.from({ length: GW * GW }, () => []);
const ci = (v: number) => Math.min(GW - 1, Math.max(0, Math.floor((v + EDGE + 20) / GC)));
for (const p of PROPS) for (let j = ci(p.z - p.r - 4); j <= ci(p.z + p.r + 4); j++) for (let i = ci(p.x - p.r - 4); i <= ci(p.x + p.r + 4); i++) cells[j * GW + i].push(p);
export const near = (x: number, z: number) => cells[ci(z) * GW + ci(x)];

/** Pushes a body out of solid props and keeps it inside the garden. */
export function collide(b: { x: number; z: number }, r: number, feet = -99) {
  for (const p of near(b.x, b.z)) { if (feet > ground(p.x, p.z) + p.h) continue; const dx = b.x - p.x, dz = b.z - p.z, m = p.r + r, q = dx * dx + dz * dz; if (q < m * m) { const l = Math.sqrt(q) || 0.01; b.x = p.x + (dx / l) * m; b.z = p.z + (dz / l) * m; } }
  b.x = Math.max(-EDGE, Math.min(EDGE, b.x)); b.z = Math.max(-EDGE, Math.min(EDGE, b.z));
}
/** Distance along a ray to the first prop or the ground, or `max`. */
export function cast(x: number, y: number, z: number, dx: number, dy: number, dz: number, max: number) {
  let best = max; const seen = new Set<Prop>(), hl = Math.hypot(dx, dz);
  for (let t = 0; t <= max + GC; t += GC * 0.7) for (const p of near(x + dx * Math.min(t, max), z + dz * Math.min(t, max))) {
    if (seen.has(p)) continue; seen.add(p); if (hl < 1e-4) continue; const ox = x - p.x, oz = z - p.z, a = hl * hl, b = ox * dx + oz * dz, c = ox * ox + oz * oz - p.r * p.r, q = b * b - a * c; if (q < 0) continue;
    const h = (-b - Math.sqrt(q)) / a; if (h < 0 || h > best) continue; const hy = y + dy * h, g = ground(p.x, p.z); if (hy < g + p.h && hy > g - 2) best = h;
  }
  for (let t = 1.5; t < best; t += 1.5) if (y + dy * t < ground(x + dx * t, z + dz * t)) { let a = t - 1.5, b = t; for (let i = 0; i < 6; i++) { const m = (a + b) / 2; if (y + dy * m < ground(x + dx * m, z + dz * m)) b = m; else a = m; } best = a; break; }
  return best;
}
export function sees(a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }) { const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, l = Math.hypot(dx, dy, dz) || 1; return cast(a.x, a.y, a.z, dx / l, dy / l, dz / l, l) > l - 1; }
