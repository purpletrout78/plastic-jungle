/** Battlefields. Built from one seed on every machine, and the same when turned half way round, so neither army has the better side. */
export const EDGE = 106;
export const BASES: { x: number; z: number }[] = [];
export const POINTS: MapPoint[] = [];
export const HILLS: { x: number; z: number }[] = [];
export const WATER = -0.75;
/** Where health kits lie. */
export const KITS: { x: number; z: number }[] = [];
export type PropKind =
  | 'fern' | 'mushroom' | 'rock' | 'can' | 'block' | 'daisy' | 'pencil' | 'wall'
  | 'pot' | 'gnome' | 'beachball' | 'truck' | 'duck' | 'wcan' | 'boot' | 'castle'
  | 'handtool' | 'glove' | 'hose' | 'pruners' | 'seedpack' | 'soilbag' | 'veg' | 'tomato' | 'tray' | 'label' | 'sprinkler' | 'bucket' | 'crate' | 'twine' | 'barrow'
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
    tagline: 'Somebody’s back yard: toys on the lawn, a creek and anthills.',
    points: [
      { x: -36, z: -46, name: 'Toy Pile' },
      { x: -32, z: 42, name: 'Flower Bed' },
      { x: 0, z: 0, name: 'Duck Pond' },
      { x: 32, z: -42, name: 'Daisy Ridge' },
      { x: 36, z: 46, name: 'Sandpit' },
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

/** Beds of dug earth: centre, half width, half length. The second of each pair is the same bed turned round. */
export const BEDS = [[-62, 66, 13, 17], [62, -66, 13, 17]] as const;
/** How deep in a bed a spot is (in: 0 to 1), and how high on one of its ridges (up: 0 to 1). */
export function furrow(x: number, z: number) { for (const [bx, bz, w, l] of BEDS) { const dx = Math.abs(x - bx), dz = Math.abs(z - bz); if (dx > w + 2 || dz > l + 2) continue; const e = (1 - sm(w - 1.5, w + 1, dx)) * (1 - sm(l - 1.5, l + 1, dz)), u = Math.min(dx, Math.abs(dx - 9.5)); return { in: e, up: e * (1 - sm(1, 3.2, u)) }; } return { in: 0, up: 0 }; }

function rawGarden(x: number, z: number) {
  let h = rolling(x, z); const dc = Math.abs(x - creekX(z)); h += (-2 - h) * (1 - sm(4, 15, dc));
  for (const p of POINTS) { const t = p.x === 0 ? 0.5 : rolling(p.x, p.z); h += (t - h) * (1 - sm(10, 20, Math.hypot(x - p.x, z - p.z))); }
  for (const b of BASES) h += (3 - h) * (1 - sm(14, 28, Math.hypot(x - b.x, z - b.z)));
  return h + furrow(x, z).up * 0.55 + rim(x, z);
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
  pot: [4.0, 7.6], gnome: [2.3, 8.8], beachball: [3.2, 7], truck: [3.1, 4.6], duck: [2.5, 5.4], wcan: [2.8, 6], boot: [2.0, 7.4], castle: [3.5, 4.4],
  handtool: [0.9, 9.2], glove: [2.6, 2.3], hose: [4.2, 2.4], pruners: [1.6, 1.3], seedpack: [1.8, 6.6], soilbag: [4.2, 3.4], veg: [1.7, 3.4], tomato: [2.0, 12.8], tray: [3.2, 3.2], label: [0.9, 6.0], sprinkler: [1.4, 4.2], bucket: [3.0, 6.2], crate: [3.4, 4.8], twine: [1.5, 3], barrow: [4.7, 7.6],
  mug: [3.0, 6.8], cereal: [4.0, 11.0], plate: [3.8, 1.8], shaker: [1.9, 5.6], bottle: [2.4, 10.5], crumb: [1.6, 1.8],
  book: [4.2, 4.4], keycap: [2.2, 2.2], soda: [2.8, 7.8], speaker: [3.6, 10.8], sticky: [2.5, 1.4],
};

const GARDENING: [Exclude<PropKind, 'wall'>, number, number][] = [
  ...[-71.5, -62, -52.5].flatMap((x, i): [Exclude<PropKind, 'wall'>, number, number][] => [['label', x, 47.5], ...[56, 65, 74, 82].map((z): [Exclude<PropKind, 'wall'>, number, number] => [i === 1 ? 'tomato' : 'veg', x, z])]),
  ['gnome', -46, 48], ['gnome', -16, 52], ['gnome', -50, -28], ['wcan', -80, 86], ['wcan', -20, 28], ['crate', -90, 72], ['crate', -72, -16],
  ['barrow', -44, 76], ['sprinkler', -45, 60], ['bucket', -80, 58], ['handtool', -79, 72],
  // the potting corner by the fence, and a job half done near the pond
  ['soilbag', -84, -36], ['tray', -76, -44], ['seedpack', -84, -48], ['pot', -92, -56], ['handtool', -70, -36], ['hose', -30, -8], ['pruners', -20, 14], ['tray', -46, 14], ['twine', -36, 22],
];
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
    // the vegetable patch: rows of plants with a label at the head of each, tools stuck where the work stopped
    for (const [k, x, z] of GARDENING) put(k, x, z);
    // cover around every point first, then the jungle
    const YARD = [['truck', 'block', 'beachball', 'castle', 'block', 'can'], ['pot', 'handtool', 'seedpack', 'wcan', 'tomato', 'crate'], ['duck', 'rock', 'mushroom', 'duck', 'rock', 'boot']] as const;
    POINTS.slice(0, 3).forEach((p, j) => { for (let i = 0; i < 6; i++) for (let t = 0, had = PROPS.length; t < 5 && PROPS.length === had; t++) { const a = (i / 6) * 6.28 + r() * 0.9, dd = 13 + r() * 6; put(YARD[j][i], p.x + Math.sin(a) * dd, p.z + Math.cos(a) * dd); } });
    // things left about, so every stretch of lawn has something to know it by
    for (const [k, x, z] of [['pot', -64, -30], ['bucket', -60, 14], ['beachball', -66, 58], ['truck', -14, -62], ['boot', -52, -78], ['castle', -20, 74], ['hose', -70, -58], ['can', -60, -10], ['pot', -14, 40], ['duck', -9, -36], ['sprinkler', -66, 26], ['pencil', -14, 26], ['glove', -46, -12], ['barrow', -50, 88]] as const) put(k, x, z);
    for (let i = 0; i < 560; i++) { const q = r(); put(q < 0.4 ? 'fern' : q < 0.52 ? 'mushroom' : q < 0.64 ? 'rock' : q < 0.72 ? 'block' : q < 0.86 ? 'daisy' : q < 0.89 ? 'pencil' : (['pot', 'gnome', 'beachball', 'truck', 'wcan', 'boot', 'castle', 'can', 'bucket', 'seedpack', 'glove', 'hose', 'handtool', 'pruners', 'twine', 'soilbag', 'crate', 'veg'] as const)[Math.floor(((q - 0.89) / 0.11) * 17.999)], (r() * 2 - 1) * 100, (r() * 2 - 1) * 100); }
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

  for (let i = 0; i < cells.length; i++) cells[i] = [];
  for (const p of PROPS) for (let j = ci(p.z - p.r - 4); j <= ci(p.z + p.r + 4); j++) for (let i = ci(p.x - p.r - 4); i <= ci(p.x + p.r + 4); i++) cells[j * GW + i].push(p);
}

/** A map is worked out once; after that, going back to it is a copy. */
const known = new Map<MapId, { grid: Float32Array; props: Prop[]; cells: Prop[][]; kits: { x: number; z: number }[] }>();
export function setMap(id: MapId): MapDef {
  currentMap = MAPS.find((m) => m.id === id) ?? MAPS[0];
  BASES.splice(0, BASES.length, ...currentMap.bases.map((b) => ({ x: b.x, z: b.z })));
  POINTS.splice(0, POINTS.length, ...currentMap.points.map((p) => ({ x: p.x, z: p.z, name: p.name })));
  HILLS.splice(0, HILLS.length, ...currentMap.hills.map((h) => ({ x: h.x, z: h.z })));
  const old = known.get(currentMap.id);
  if (old) { GRID.set(old.grid); PROPS.splice(0, PROPS.length, ...old.props); old.cells.forEach((c, i) => (cells[i] = c)); KITS.splice(0, KITS.length, ...old.kits.map((k) => ({ ...k }))); return currentMap; }
  const rawFn = currentMap.id === 'garden' ? rawGarden : currentMap.id === 'kitchen' ? rawKitchen : rawDesk;
  for (let j = 0; j <= GN; j++) for (let i = 0; i <= GN; i++) GRID[j * (GN + 1) + i] = rawFn(i * CELL - HALF, j * CELL - HALF);
  populateProps(currentMap.id);
  // health kits: half way between places, and by the water. The nearest clear spot to each mark, mirrored for the other side
  KITS.length = 0; const marks: [number, number][] = currentMap.id === 'garden' ? [[-20, -26], [creekX(34) - 9, 34], [-62, 28], [-60, -70]] : currentMap.id === 'kitchen' ? [[-30, 12], [-66, 2], [-14, -66]] : [[-20, -24], [-62, 28], [-22, 60]];
  for (const [mx, mz] of marks) for (let i = 0; i < 400; i++) { const a = i * 2.4, d = Math.sqrt(i) * 0.9, x = mx + Math.sin(a) * d, z = mz + Math.cos(a) * d, free = (x: number, z: number) => ground(x, z) > WATER + 0.35 && PROPS.every((p) => Math.hypot(p.x - x, p.z - z) > p.r + 1.9) && POINTS.every((p) => Math.hypot(p.x - x, p.z - z) > 11) && HILLS.every((p) => Math.hypot(p.x - x, p.z - z) > 12); if (free(x, z) && free(-x, -z)) { KITS.push({ x, z }, { x: -x, z: -z }); break; } }
  known.set(currentMap.id, { grid: GRID.slice(), props: [...PROPS], cells: [...cells], kits: KITS.map((k) => ({ ...k })) });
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
