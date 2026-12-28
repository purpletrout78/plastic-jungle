/** Battlefields. Built from one seed on every machine, and the same when turned half way round, so neither army has the better side. */
export const EDGE = 106;
export const BASES: { x: number; z: number }[] = [];
export const POINTS: MapPoint[] = [];
export const HILLS: { x: number; z: number }[] = [];
export const WATER = -0.75;
export type PropKind =
  | 'fern' | 'mushroom' | 'rock' | 'can' | 'block' | 'daisy' | 'pencil' | 'wall'
  | 'mug' | 'cereal' | 'plate' | 'shaker' | 'bottle' | 'crumb'
  | 'book' | 'keycap' | 'soda' | 'speaker' | 'sticky';
export interface Prop { k: PropKind; x: number; z: number; r: number; h: number; yaw: number; s: number; v: number }

export type MapId = 'garden' | 'kitchen' | 'desk';
export interface MapPoint { x: number; z: number; name: string }
export interface MapDef {
  id: MapId;
  name: string;
  tagline: string;
  points: MapPoint[];
  hills: { x: number; z: number }[];
  bases: { x: number; z: number }[];
  waterColor: string;
  nestName: string;
  bugStyle: 'garden' | 'indoor';
}

export const MAPS: MapDef[] = [
  {
    id: 'garden',
    name: 'Garden',
    tagline: 'Rolling lawn, winding creek, and backyard anthills.',
    points: [
      { x: -36, z: -46, name: 'Fern Gully' },
      { x: -32, z: 42, name: 'Toadstool' },
      { x: 0, z: 0, name: 'Puddle Rock' },
      { x: 32, z: -42, name: 'Daisy Ridge' },
      { x: 36, z: 46, name: 'Tin Can' },
    ],
    hills: [{ x: -4, z: -84 }, { x: 4, z: 84 }, { x: -78, z: 72 }, { x: 78, z: -72 }],
    bases: [{ x: -90, z: 0 }, { x: 90, z: 0 }],
    waterColor: '#2fb3bd',
    nestName: 'Anthill',
    bugStyle: 'garden',
  },
  {
    id: 'kitchen',
    name: 'Kitchen Table',
    tagline: 'Flat tabletop, spilled coffee, and crumb nests.',
    points: [
      { x: -50, z: -50, name: 'Breadboard' },
      { x: -46, z: 48, name: 'Salt Cellar' },
      { x: -16, z: -18, name: 'Butter Dish' },
      { x: 16, z: 18, name: 'Spill Zone' },
      { x: 46, z: -48, name: 'Spice Rack' },
      { x: 50, z: 50, name: 'Sugar Bowl' },
    ],
    hills: [{ x: 0, z: -84 }, { x: 0, z: 84 }, { x: -74, z: -72 }, { x: 74, z: 72 }],
    bases: [{ x: -90, z: 0 }, { x: 90, z: 0 }],
    waterColor: '#6b3e24',
    nestName: 'Crumb nest',
    bugStyle: 'indoor',
  },
  {
    id: 'desk',
    name: 'Computer Desk',
    tagline: 'Stitched mousepad arena, keycap cover, and energy spills.',
    points: [
      { x: -44, z: 0, name: 'Mousepad' },
      { x: 0, z: -52, name: 'Sticky Notes' },
      { x: 0, z: 52, name: 'USB Hub' },
      { x: 44, z: 0, name: 'Coaster' },
    ],
    hills: [{ x: -48, z: -74 }, { x: 48, z: 74 }, { x: -48, z: 74 }, { x: 48, z: -74 }],
    bases: [{ x: -90, z: 0 }, { x: 90, z: 0 }],
    waterColor: '#2bd69c',
    nestName: 'Crumb nest',
    bugStyle: 'indoor',
  },
];

export let currentMap: MapDef = MAPS[0];
export function hasCreek(): boolean { return currentMap.id === 'garden'; }

export function rng(seed: number) { return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const sm = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const n = (x: number, z: number) => Math.sin(x * 0.05 + 1.3) * Math.cos(z * 0.043 + 0.4) + 0.5 * Math.sin(x * 0.11 + z * 0.07 + 2) + 0.25 * Math.sin(x * 0.19 - z * 0.23);
const micro = (x: number, z: number) => 0.1 * Math.sin(x * 0.06) * Math.sin(z * 0.06) + 0.05 * Math.cos(x * 0.13 + z * 0.11);
export const creekX = (z: number) => 14 * Math.sin(z * 0.045);
const rolling = (x: number, z: number) => 2.6 + 1.25 * (n(x, z) + n(-x, -z));
const rim = (x: number, z: number) => { const e = Math.max(Math.abs(x), Math.abs(z)) - EDGE + 1; return e > 0 ? Math.min(14, e * 0.9) : 0; };

function rawGarden(x: number, z: number) {
  let h = rolling(x, z); const dc = Math.abs(x - creekX(z)); h += (-2 - h) * (1 - sm(4, 15, dc));
  for (const p of POINTS) { const t = p.x === 0 ? 0.5 : rolling(p.x, p.z); h += (t - h) * (1 - sm(10, 20, Math.hypot(x - p.x, z - p.z))); }
  for (const b of BASES) h += (3 - h) * (1 - sm(14, 28, Math.hypot(x - b.x, z - b.z)));
  return h + rim(x, z);
}
function rawKitchen(x: number, z: number) {
  let h = 2.2 + micro(x, z);
  const dp = Math.hypot(x * 0.7 - z * 0.3, z * 0.6 + x * 0.3);
  h += (-1.5 - h) * (1 - sm(5, 11, dp));
  for (const p of POINTS) h += (2.2 - h) * (1 - sm(8, 12, Math.hypot(x - p.x, z - p.z)));
  for (const b of BASES) h += (2.25 - h) * (1 - sm(14, 24, Math.hypot(x - b.x, z - b.z)));
  return h + rim(x, z);
}
function rawDesk(x: number, z: number) {
  let h = 2.2;
  const padX = 1 - sm(49.5, 52.5, Math.abs(x)), padZ = 1 - sm(31.5, 34.5, Math.abs(z));
  h += 0.18 * padX * padZ;
  const dp = Math.min(Math.hypot(x + 24, z + 36), Math.hypot(x - 24, z - 36));
  h += (-1.5 - h) * (1 - sm(5, 11, dp));
  for (const b of BASES) h += (2.2 - h) * (1 - sm(14, 24, Math.hypot(x - b.x, z - b.z)));
  return h + rim(x, z);
}

export const CELL = 1.5, GN = 168, HALF = (GN * CELL) / 2; // the drawn ground uses these same vertices, so feet and picture agree
export const GRID = new Float32Array((GN + 1) * (GN + 1));
export function ground(x: number, z: number) {
  const fx = Math.min(GN - 0.001, Math.max(0, (x + HALF) / CELL)), fz = Math.min(GN - 0.001, Math.max(0, (z + HALF) / CELL)), i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, w = GN + 1;
  const a = GRID[j * w + i], b = GRID[j * w + i + 1], c = GRID[(j + 1) * w + i], d = GRID[(j + 1) * w + i + 1];
  return u + v <= 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v);
}
export const wet = (x: number, z: number) => ground(x, z) < WATER - 0.1;

const PROP_SIZES: Record<Exclude<PropKind, 'wall'>, [number, number]> = {
  fern: [0.8, 11], mushroom: [1, 5.2], rock: [2.6, 3], can: [3, 8], block: [2.5, 3.6], daisy: [0.45, 12], pencil: [0.65, 13],
  mug: [3.0, 6.8], cereal: [4.0, 11.0], plate: [3.8, 1.8], shaker: [1.9, 5.6], bottle: [2.4, 10.5], crumb: [1.6, 1.8],
  book: [4.2, 4.4], keycap: [2.2, 2.2], soda: [2.8, 7.8], speaker: [3.6, 10.8], sticky: [2.5, 1.4],
};

export const PROPS: Prop[] = [];
// props by cell, so movement and shots only look at what is near
const GC = 12, GW = Math.ceil((EDGE * 2 + 40) / GC), cells: Prop[][] = Array.from({ length: GW * GW }, () => []);
const ci = (v: number) => Math.min(GW - 1, Math.max(0, Math.floor((v + EDGE + 20) / GC)));
export const near = (x: number, z: number) => cells[ci(z) * GW + ci(x)];

function populateProps(id: MapId) {
  PROPS.length = 0;
  const avoidWater = id !== 'garden';
  const clear = (x: number, z: number, rad: number) => Math.abs(x) < 101 && Math.abs(z) < 101
    && BASES.every((b) => Math.hypot(b.x - x, b.z - z) > 19 + rad)
    && POINTS.every((p) => Math.hypot(p.x - x, p.z - z) > 8.5 + rad)
    && HILLS.every((p) => Math.hypot(p.x - x, p.z - z) > 13 + rad)
    && (!avoidWater || ground(x, z) > WATER + 0.5)
    && PROPS.every((p) => Math.hypot(p.x - x, p.z - z) > 5.4 + rad + p.r); // a tank always fits between two props

  if (id === 'garden') {
    const r = rng(90210);
    const put = (k: Exclude<PropKind, 'wall'>, x: number, z: number) => {
      const s = 0.82 + r() * 0.4, [pr, ph] = PROP_SIZES[k], rad = pr * s, yaw = r() * 6.28, v = r();
      if (!clear(x, z, rad) || !clear(-x, -z, rad) || Math.hypot(x, z) < rad + 5) return;
      for (const q of [1, -1]) PROPS.push({ k, x: x * q, z: z * q, r: rad, h: ph * s, yaw: q > 0 ? yaw : yaw + Math.PI, s, v });
    };
    // cover around every point first, then the jungle
    for (const p of POINTS.slice(0, 3)) for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.28 + r(), dd = 12.5 + r() * 5; put((['rock', 'block', 'mushroom'] as const)[i % 3], p.x + Math.sin(a) * dd, p.z + Math.cos(a) * dd); }
    put('can', -50, 50); put('can', -22, -20); put('can', -60, -24); put('pencil', -62, 20); put('pencil', -14, 30);
    for (let i = 0; i < 620; i++) { const q = r(); put(q < 0.48 ? 'fern' : q < 0.63 ? 'mushroom' : q < 0.76 ? 'rock' : q < 0.83 ? 'block' : q < 0.97 ? 'daisy' : 'pencil', (r() * 2 - 1) * 100, (r() * 2 - 1) * 100); }
  } else if (id === 'kitchen') {
    const r = rng(31415);
    const put = (k: Exclude<PropKind, 'wall'>, x: number, z: number) => {
      const s = 0.82 + r() * 0.4, [pr, ph] = PROP_SIZES[k], rad = pr * s, yaw = r() * 6.28, v = r();
      if (!clear(x, z, rad) || !clear(-x, -z, rad) || Math.hypot(x, z) < rad + 5) return;
      for (const q of [1, -1]) PROPS.push({ k, x: x * q, z: z * q, r: rad, h: ph * s, yaw: q > 0 ? yaw : yaw + Math.PI, s, v });
    };
    for (const p of POINTS.slice(0, 3)) for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.28 + r(), dd = 13 + r() * 5; put((['mug', 'plate', 'shaker', 'crumb'] as const)[i % 4], p.x + Math.sin(a) * dd, p.z + Math.cos(a) * dd); }
    put('cereal', -58, -18); put('cereal', -26, 66); put('bottle', -32, -64); put('bottle', -66, 28); put('mug', -38, 12); put('mug', -14, -44);
    for (let i = 0; i < 420; i++) { const q = r(); put(q < 0.22 ? 'crumb' : q < 0.4 ? 'shaker' : q < 0.56 ? 'plate' : q < 0.72 ? 'mug' : q < 0.88 ? 'bottle' : 'cereal', (r() * 2 - 1) * 100, (r() * 2 - 1) * 100); }
  } else {
    const r = rng(27182);
    const put = (k: Exclude<PropKind, 'wall'>, x: number, z: number) => {
      const s = 0.82 + r() * 0.4, [pr, ph] = PROP_SIZES[k], rad = pr * s, yaw = r() * 6.28, v = r();
      if (!clear(x, z, rad) || !clear(-x, -z, rad) || Math.hypot(x, z) < rad + 5) return;
      for (const q of [1, -1]) PROPS.push({ k, x: x * q, z: z * q, r: rad, h: ph * s, yaw: q > 0 ? yaw : yaw + Math.PI, s, v });
    };
    for (const p of POINTS.slice(0, 2)) for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.28 + r(), dd = 13 + r() * 5; put((['book', 'keycap', 'sticky', 'soda'] as const)[i % 4], p.x + Math.sin(a) * dd, p.z + Math.cos(a) * dd); }
    put('speaker', -68, -42); put('speaker', -28, -68); put('mug', -58, 26); put('book', -24, 18); put('book', -56, -24); put('pencil', -30, 56); put('pencil', -18, -22);
    for (let i = 0; i < 420; i++) { const q = r(); put(q < 0.24 ? 'keycap' : q < 0.44 ? 'sticky' : q < 0.62 ? 'book' : q < 0.76 ? 'soda' : q < 0.86 ? 'mug' : q < 0.94 ? 'pencil' : 'speaker', (r() * 2 - 1) * 100, (r() * 2 - 1) * 100); }
  }

  // the brick walls and bunker of each base: solid like any prop, drawn with the fort
  for (const s of [1, -1]) { const B = BASES[s > 0 ? 0 : 1], add = (x: number, z: number, r: number, h: number) => PROPS.push({ k: 'wall', x: B.x + x * s, z: B.z + z * s, r, h, yaw: 0, s: 1, v: 0 }); add(-9, 0, 2.7, 4.8); for (let i = 0; i < 15; i++) { const a = -Math.PI / 2 - 1.35 + (i / 14) * 2.7; add(Math.sin(a) * 12.4, Math.cos(a) * 12.4, 1.3, i % 2 ? 3.9 : 2.7); } }

  for (const c of cells) c.length = 0;
  for (const p of PROPS) for (let j = ci(p.z - p.r - 4); j <= ci(p.z + p.r + 4); j++) for (let i = ci(p.x - p.r - 4); i <= ci(p.x + p.r + 4); i++) cells[j * GW + i].push(p);
}

export function setMap(id: MapId): MapDef {
  currentMap = MAPS.find((m) => m.id === id) ?? MAPS[0];
  BASES.splice(0, BASES.length, ...currentMap.bases.map((b) => ({ x: b.x, z: b.z })));
  POINTS.splice(0, POINTS.length, ...currentMap.points.map((p) => ({ x: p.x, z: p.z, name: p.name })));
  HILLS.splice(0, HILLS.length, ...currentMap.hills.map((h) => ({ x: h.x, z: h.z })));
  const rawFn = currentMap.id === 'garden' ? rawGarden : currentMap.id === 'kitchen' ? rawKitchen : rawDesk;
  for (let j = 0; j <= GN; j++) for (let i = 0; i <= GN; i++) GRID[j * (GN + 1) + i] = rawFn(i * CELL - HALF, j * CELL - HALF);
  populateProps(currentMap.id);
  return currentMap;
}

setMap('garden');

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
