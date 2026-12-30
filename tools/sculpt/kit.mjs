import { packAll, FINE } from '../../src/unpack.js';
import { gzipSync } from 'node:zlib';
// A small clay kit: distance fields blended like clay, meshed, thinned, and shaded into their own creases.
import { MeshoptSimplifier } from 'meshoptimizer';
await MeshoptSimplifier.ready;

export const rng = (s) => () => { s |= 0; s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const { sin, cos, sqrt, abs, max, min, hypot, PI } = Math, cl = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v), mix = (a, b, t) => a + (b - a) * t;
export const hex = (c) => { const n = parseInt(c.slice(1), 16), f = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return [f(n >> 16), f((n >> 8) & 255), f(n & 255)]; };
export const col = (c) => (typeof c === 'number' ? [c, c, c] : typeof c === 'string' ? hex(c) : c);

// value noise, smooth enough for cloth and stone
const hs = (x, y, z) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647 - 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
export function noise(x, y, z) { const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z); let u = x - X, v = y - Y, w = z - Z; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w); return mix(mix(mix(hs(X, Y, Z), hs(X + 1, Y, Z), u), mix(hs(X, Y + 1, Z), hs(X + 1, Y + 1, Z), u), v), mix(mix(hs(X, Y, Z + 1), hs(X + 1, Y, Z + 1), u), mix(hs(X, Y + 1, Z + 1), hs(X + 1, Y + 1, Z + 1), u), v), w); }
export const fbm = (x, y, z, o = 3) => { let s = 0, a = 0.5, n = 0; for (let i = 0; i < o; i++) { s += a * noise(x, y, z); n += a; a *= 0.5; x = x * 2.03 + 7.1; y = y * 2.03 + 3.7; z = z * 2.03 + 1.9; } return s / n; };

// ---- shapes. Each carries a bounding ball so far-off pieces cost nothing
const inv = (r) => { const [a, b, c] = r, ca = cos(a), sa = sin(a), cb = cos(b), sb = sin(b), cc = cos(c), sc = sin(c); return [cb * cc, ca * sc + sa * sb * cc, sa * sc - ca * sb * cc, -cb * sc, ca * cc - sa * sb * sc, sa * cc + ca * sb * sc, sb, -sa * cb, ca * cb]; }; // XYZ euler, transposed
const at = (c, r, R, f) => { if (!r) return { b: [...c, R], f: (x, y, z) => f(x - c[0], y - c[1], z - c[2]) }; const m = inv(r); return { b: [...c, R], f: (x, y, z) => { x -= c[0]; y -= c[1]; z -= c[2]; return f(m[0] * x + m[1] * y + m[2] * z, m[3] * x + m[4] * y + m[5] * z, m[6] * x + m[7] * y + m[8] * z); } }; };
export const ball = (c, r) => at(c, null, r, (x, y, z) => hypot(x, y, z) - r);
export const ell = (c, s, r) => at(c, r, max(...s), (x, y, z) => { const a = x / s[0], b = y / s[1], d = z / s[2], k0 = sqrt(a * a + b * b + d * d), e = a / s[0], f = b / s[1], g = d / s[2], k1 = sqrt(e * e + f * f + g * g); return k1 < 1e-9 ? -min(...s) : (k0 * (k0 - 1)) / k1; });
export const box = (c, h, e = 0.01, r) => at(c, r, hypot(...h), (x, y, z) => { const a = abs(x) - h[0] + e, b = abs(y) - h[1] + e, d = abs(z) - h[2] + e; return hypot(max(a, 0), max(b, 0), max(d, 0)) + min(max(a, b, d), 0) - e; });
/** Upright cylinder with a rounded lip; sx and sz squash it to an oval. */
export const cyl = (c, rad, h, e = 0.01, r, sx = 1, sz = 1) => at(c, r, hypot(rad, h), (x, y, z) => { const a = (hypot(x / sx, z / sz) - rad) * min(sx, sz) + e, b = abs(y) - h + e; return hypot(max(a, 0), max(b, 0)) + min(max(a, b), 0) - e; });
export const torus = (c, R, r, rot, sx = 1, sz = 1) => at(c, rot, R + r, (x, y, z) => hypot((hypot(x / sx, z / sz) - R) * min(sx, sz), y) - r);
/** A limb: two balls and the skin between them. */
export const limb = (a, b, ra, rb = ra) => { const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], l2 = bx * bx + by * by + bz * bz, l = sqrt(l2); return { b: [a[0] + bx / 2, a[1] + by / 2, a[2] + bz / 2, l / 2 + max(ra, rb)], f: (x, y, z) => { const px = x - a[0], py = y - a[1], pz = z - a[2], h = cl((px * bx + py * by + pz * bz) / l2); return hypot(px - bx * h, py - by * h, pz - bz * h) - mix(ra, rb, h); } }; };
export const path = (pts, r, r1 = r) => pts.slice(1).map((p, i) => limb(pts[i], p, mix(r, r1, i / (pts.length - 1)), mix(r, r1, (i + 1) / (pts.length - 1))));

/** The same points, rounded into a smooth curve. */
export const curve = (p, n = 6) => { const out = []; for (let i = 0; i < p.length - 1; i++) { const a = p[max(0, i - 1)], b = p[i], c = p[i + 1], d = p[min(p.length - 1, i + 2)]; for (let j = 0; j < n; j++) { const t = j / n; out.push(b.map((v, k) => 0.5 * (2 * v + (c[k] - a[k]) * t + (2 * a[k] - 5 * v + 4 * c[k] - d[k]) * t * t + (3 * v - a[k] - 3 * c[k] + d[k]) * t * t * t))); } } out.push(p.at(-1)); return out; };

/** A lump of clay. Pieces are added in order; `cut` carves, `skin` lifts a patch of what is already there (belts, pockets, cuffs), `rough` pushes the surface about. */
export class Clay {
  ops = []; grain = 0; // no edge may be sharper than the grain it is meshed at, or it tears
  add(s, k = 0.01, c = 1) { for (const q of [s].flat()) this.ops.push({ t: 0, k: max(k, 1e-4), c: col(c), ...q }); return this; }
  cut(s, k = 0.01, c = null) { for (const q of [s].flat()) this.ops.push({ t: 1, k: max(k, 1e-4), c: c === null ? null : col(c), ...q }); return this; }
  skin(h, region, c = 1, k = 0.004) { this.ops.push({ t: 2, h, k, c: col(c), f: region }); return this; }
  rough(fn) { this.ops.push({ t: 3, f: fn }); return this; }
  tint(fn) { this.ops.push({ t: 4, f: fn }); return this; }
  c = [1, 1, 1];
  at(x, y, z, paint = false) {
    let d = 1e3; const C = this.c; if (paint) C[0] = C[1] = C[2] = 1;
    for (const o of this.ops) {
      if (o.t === 0) { const b = o.b, far = hypot(x - b[0], y - b[1], z - b[2]) - b[3]; if (far > d + o.k) continue; const e = o.f(x, y, z), h = cl(0.5 + (0.5 * (d - e)) / o.k); d = mix(d, e, h) - o.k * h * (1 - h); if (paint) for (let i = 0; i < 3; i++) C[i] = mix(C[i], o.c[i], h); }
      else if (o.t === 1) { const b = o.b, far = hypot(x - b[0], y - b[1], z - b[2]) - b[3]; if (-far < d - o.k) continue; const e = -o.f(x, y, z), h = cl(0.5 - (0.5 * (d - e)) / o.k); d = mix(d, e, h) + o.k * h * (1 - h); if (paint && o.c) for (let i = 0; i < 3; i++) C[i] = mix(C[i], o.c[i], h); }
      else if (o.t === 2) { if (d > 0.3) continue; const K = max(o.k, this.grain), e = max(d - o.h, o.f(x, y, z)), h = cl(0.5 + (0.5 * (d - e)) / K); d = mix(d, e, h) - K * h * (1 - h); if (paint) for (let i = 0; i < 3; i++) C[i] = mix(C[i], o.c[i], h); }
      else if (o.t === 3) { if (abs(d) < 0.6) d += o.f(x, y, z); }
      else if (paint) o.f(x, y, z, C);
    }
    return d;
  }
  /** v: clay grain. tris: how many to keep. ao: how far creases reach. */
  mesh(lo, hi, v, tris, { ao = 0.25, dark = 0.36, edge = 0.1, paint = null, err = 0.02 } = {}) {
    this.grain = v * 0.9;
    const n = [0, 1, 2].map((i) => Math.ceil((hi[i] - lo[i]) / v) + 1), [X, Y, Z] = n, F = new Float32Array(X * Y * Z), id = new Int32Array(X * Y * Z).fill(-1), P = [], I = [];
    // march in coarse steps where nothing is near
    for (let k = 0; k < Z; k++) for (let j = 0; j < Y; j++) for (let i = 0; i < X;) { const d = this.at(lo[0] + i * v, lo[1] + j * v, lo[2] + k * v), o = (k * Y + j) * X; F[o + i] = d; const skip = Math.min(X - i - 1, Math.floor(abs(d) / v / 2.2) - 2); for (let q = 1; q <= skip; q++) F[o + i + q] = d; i += Math.max(1, skip + 1); }
    let open = 0; for (let k = 0; k < Z; k++) for (let j = 0; j < Y; j++) for (let i = 0; i < X; i++) if ((!i || !k || !j || i === X - 1 || j === Y - 1 || k === Z - 1) && F[(k * Y + j) * X + i] < 0) open |= !i ? 1 : i === X - 1 ? 2 : !j ? 4 : j === Y - 1 ? 8 : !k ? 16 : 32; if (open && open !== 4) console.log('   cut open at', ['-x', '+x', '-y', '+y', '-z', '+z'].filter((_, i) => open & (1 << i)).join(' '));
    const E = [[0, 1], [0, 2], [0, 4], [1, 3], [1, 5], [2, 3], [2, 6], [3, 7], [4, 5], [4, 6], [5, 7], [6, 7]];
    for (let k = 0; k < Z - 1; k++) for (let j = 0; j < Y - 1; j++) for (let i = 0; i < X - 1; i++) {
      const o = (k * Y + j) * X + i, g = [F[o], F[o + 1], F[o + X], F[o + X + 1], F[o + X * Y], F[o + X * Y + 1], F[o + X * Y + X], F[o + X * Y + X + 1]]; let m = 0; for (let q = 0; q < 8; q++) if (g[q] < 0) m |= 1 << q; if (!m || m === 255) continue;
      let x = 0, y = 0, z = 0, c = 0; for (const [a, b] of E) if ((g[a] < 0) !== (g[b] < 0)) { const t = g[a] / (g[a] - g[b]); x += mix(a & 1, b & 1, t); y += mix((a >> 1) & 1, (b >> 1) & 1, t); z += mix(a >> 2, b >> 2, t); c++; }
      id[o] = P.length / 3; P.push(lo[0] + (i + x / c) * v, lo[1] + (j + y / c) * v, lo[2] + (k + z / c) * v);
    }
    const quad = (a, b, c, d, f) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (f) I.push(a, b, c, a, c, d); else I.push(a, c, b, a, d, c); }, sX = 1, sY = X, sZ = X * Y;
    for (let k = 1; k < Z - 1; k++) for (let j = 1; j < Y - 1; j++) for (let i = 1; i < X - 1; i++) { const o = (k * Y + j) * X + i, s = F[o] < 0; if (s !== F[o + sX] < 0) quad(id[o - sY - sZ], id[o - sZ], id[o], id[o - sY], s); if (s !== F[o + sY] < 0) quad(id[o - sX - sZ], id[o - sX], id[o], id[o - sZ], s); if (s !== F[o + sZ] < 0) quad(id[o - sX - sY], id[o - sY], id[o], id[o - sX], s); }
    let pos = new Float32Array(P), idx = new Uint32Array(I); const e = v * 0.5, G = (x, y, z) => { const a = this.at(x + e, y, z) - this.at(x - e, y, z), b = this.at(x, y + e, z) - this.at(x, y - e, z), c = this.at(x, y, z + e) - this.at(x, y, z - e), l = hypot(a, b, c) || 1; return [a / l, b / l, c / l]; };
    for (let r = 0; r < 2; r++) for (let i = 0; i < pos.length; i += 3) { const x = pos[i], y = pos[i + 1], z = pos[i + 2], d = cl(this.at(x, y, z), -v * 0.6, v * 0.6), q = G(x, y, z); pos[i] -= q[0] * d; pos[i + 1] -= q[1] * d; pos[i + 2] -= q[2] * d; }
    // thin the skin, keeping creases and paint edges, once per level of detail
    const was = idx.length / 3, all = pos.length / 3, at6 = new Float32Array(all * 6); for (let i = 0; i < all; i++) { const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2], q = G(x, y, z); this.at(x, y, z, true); const c = [...this.c]; if (paint) paint(c, x, y, z, q, 1, 0); at6.set([...q, ...c], i * 6); }
    const wn = 0.35, wc = paint ? 0.9 : 0.25, dirs = []; for (let i = 0; i < 22; i++) { const y = 1 - (i + 0.5) / 11, a = i * 2.399963, r = sqrt(1 - y * y); dirs.push([cos(a) * r, y, sin(a) * r]); }
    const level = (tris) => {
      const ix = was > tris ? MeshoptSimplifier.simplifyWithAttributes(idx, pos, 3, at6, 6, [wn, wn, wn, wc, wc, wc], null, tris * 3, 1, [])[0] : idx.slice(), map = new Map(), keep = []; for (let i = 0; i < ix.length; i++) { let q = map.get(ix[i]); if (q === undefined) { map.set(ix[i], (q = keep.length)); keep.push(ix[i]); } ix[i] = q; }
      const N = keep.length, out = { pos: new Float32Array(N * 3), nor: new Float32Array(N * 3), col: new Float32Array(N * 3), idx: ix, was }, sum = new Float32Array(N * 3); for (let i = 0; i < N; i++) for (let j = 0; j < 3; j++) out.pos[i * 3 + j] = pos[keep[i] * 3 + j];
      for (let i = 0; i < ix.length; i += 3) { const [A, B, D] = [ix[i] * 3, ix[i + 1] * 3, ix[i + 2] * 3], o = out.pos, u = [o[B] - o[A], o[B + 1] - o[A + 1], o[B + 2] - o[A + 2]], w = [o[D] - o[A], o[D + 1] - o[A + 1], o[D + 2] - o[A + 2]], n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; for (const V of [A, B, D]) for (let j = 0; j < 3; j++) sum[V + j] += n[j]; }
      const soft = cl(tris / was * 5, 0.35, 1); // sparse skins lean on their own faces, dense ones on the clay
      for (let i = 0; i < N; i++) {
        const o = keep[i] * 3, x = pos[o], y = pos[o + 1], z = pos[o + 2], g = [at6[keep[i] * 6], at6[keep[i] * 6 + 1], at6[keep[i] * 6 + 2]], l = hypot(sum[i * 3], sum[i * 3 + 1], sum[i * 3 + 2]) || 1; let q = g.map((v, j) => mix(sum[i * 3 + j] / l, v, soft)); const m = hypot(...q) || 1; q = q.map((v) => v / m); let s = 0, w = 0;
        for (const D of dirs) { const u = D[0] * g[0] + D[1] * g[1] + D[2] * g[2]; if (u < 0.12) continue; let open = 1; for (const h of [0.12, 0.3, 0.6, 1]) { const t = h * ao; open = min(open, cl((this.at(x + g[0] * v * 0.7 + D[0] * t, y + g[1] * v * 0.7 + D[1] * t, z + g[2] * v * 0.7 + D[2] * t) / t) * 2.2)); } s += open * u; w += u; }
        const a = mix(dark, 1, s / w), r = v * 2.2, cv = (this.at(x + r, y, z) + this.at(x - r, y, z) + this.at(x, y + r, z) + this.at(x, y - r, z) + this.at(x, y, z + r) + this.at(x, y, z - r)) / 6 / r, li = 1 + cl(cv * 1.6 - 0.12, -1, 1) * edge * 2, c = at6.subarray(keep[i] * 6 + 3, keep[i] * 6 + 6);
        out.nor.set(q, i * 3); for (let j = 0; j < 3; j++) out.col[i * 3 + j] = cl(c[j] * a * li);
      } return out;
    }; return Array.isArray(tris) ? tris.map(level) : level(tris);
  }
}

// ---- thin things (leaves, petals) are drawn as sheets, not clay
export class Sheet {
  pos = []; nor = []; col = []; idx = [];
  /** Rows of points, joined into a skin. Normals come from the skin itself. */
  grid(rows, colour) { const b = this.pos.length / 3, w = rows[0].length, h = rows.length; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const p = rows[j][i], a = rows[j][max(0, i - 1)], c = rows[j][min(w - 1, i + 1)], d = rows[max(0, j - 1)][i], e = rows[min(h - 1, j + 1)][i], u = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], v = [e[0] - d[0], e[1] - d[1], e[2] - d[2]], n = [v[1] * u[2] - v[2] * u[1], v[2] * u[0] - v[0] * u[2], v[0] * u[1] - v[1] * u[0]], l = hypot(...n) || 1; this.pos.push(...p); this.nor.push(n[0] / l, n[1] / l, n[2] / l); this.col.push(...colour(j / (h - 1), w > 1 ? (i / (w - 1)) * 2 - 1 : 0)); }
    for (let j = 0; j < h - 1; j++) for (let i = 0; i < w - 1; i++) { const q = b + j * w + i; this.idx.push(q, q + w, q + 1, q + 1, q + w, q + w + 1); } return this; }
  add(m, f = null) { const b = this.pos.length / 3; for (let i = 0; i < m.pos.length; i += 3) { let p = [m.pos[i], m.pos[i + 1], m.pos[i + 2]], n = [m.nor[i], m.nor[i + 1], m.nor[i + 2]]; if (f) { p = f(p, 1); n = f(n, 0); } this.pos.push(...p); this.nor.push(...n); this.col.push(m.col[i], m.col[i + 1], m.col[i + 2]); } for (const q of m.idx) this.idx.push(q + b); return this; }
}
/** A smooth skin of revolution: [height, radius] rings, bottom up. */
export const lathe = (prof, seg, paint) => new Sheet().grid(prof.map(([y, r]) => Array.from({ length: seg + 1 }, (_, i) => { const a = (i / seg) * 2 * PI; return [sin(a) * r, y, cos(a) * r]; })), (t, u) => paint(prof[Math.round(t * (prof.length - 1))][0], u * PI, Math.round(t * (prof.length - 1))));
/** Prints with clean edges, laid on a face. at(x, y, lift) finds the face; blob is any outline seen whole from its middle, line a stroke. */
export class Print {
  constructor(at) { this.at = at; this.s = new Sheet(); }
  skin(P, idx, c, lift) { const s = this.s, b = s.pos.length / 3; for (const [x, y] of P) { const p = this.at(x, y, lift), u = this.at(x + 0.02, y, lift), v = this.at(x, y + 0.02, lift), a = u.map((q, i) => q - p[i]), d = v.map((q, i) => q - p[i]), n = [a[1] * d[2] - a[2] * d[1], a[2] * d[0] - a[0] * d[2], a[0] * d[1] - a[1] * d[0]], l = hypot(...n) || 1; s.pos.push(...p); s.nor.push(n[0] / l, n[1] / l, n[2] / l); s.col.push(...hex(c)); } for (const i of idx) s.idx.push(b + i); return this; }
  blob([x, y], out, c, lift = 0.02, rings = 3) { const n = out.length, P = [[x, y]], I = []; for (let r = 1; r <= rings; r++) for (const [a, b] of out) P.push([x + (a * r) / rings, y + (b * r) / rings]); for (let i = 0; i < n; i++) { const j = (i + 1) % n; I.push(0, 1 + i, 1 + j); for (let r = 0; r < rings - 1; r++) { const a = 1 + r * n; I.push(a + i, a + n + i, a + n + j, a + i, a + n + j, a + j); } } return this.skin(P, I, c, lift); }
  line(pts, w, c, lift = 0.02) { for (let i = 0; i < pts.length - 1; i++) { const [a, b] = [pts[i], pts[i + 1]], dx = b[0] - a[0], dy = b[1] - a[1], l = hypot(dx, dy) || 1, X = (dx / l) * w, Y = (dy / l) * w, k = max(1, Math.ceil(l / 0.5)), P = [], I = []; for (let j = 0; j <= k; j++) { const t = j / k, e = j === 0 ? -0.7 : j === k ? 0.7 : 0, x = a[0] + dx * t + X * e, y = a[1] + dy * t + Y * e; P.push([x + Y, y - X], [x - Y, y + X]); if (j) { const q = j * 2 - 2; I.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); } } this.skin(P, I, c, lift); } return this; }
}
export const place = (yaw, tilt = 0, off = [0, 0, 0], s = 1) => (p, w) => { const y = p[1] * cos(tilt) - p[2] * sin(tilt), z = p[1] * sin(tilt) + p[2] * cos(tilt), x = p[0], k = w ? s : 1; return [(x * cos(yaw) + z * sin(yaw)) * k + w * off[0], y * k + w * off[1], (-x * sin(yaw) + z * cos(yaw)) * k + w * off[2]]; };

/** One file: a table of contents, then 16-bit positions, 8-bit normals and colours, 16-bit indices. */
/** Triangles in the order a graphics card likes: each point is worked out about once, not twice (Forsyth's linear-speed method). */
function tidy(ix, n) {
  const T = ix.length / 3, LRU = 32, use = Array.from({ length: n }, () => []), left = new Int32Array(n), pos = new Int32Array(n).fill(-1), score = new Float64Array(n), done = new Uint8Array(T), out = []; for (let i = 0; i < ix.length; i++) { use[ix[i]].push((i / 3) | 0); left[ix[i]]++; }
  const rate = (v) => { if (!left[v]) return -1; const p = pos[v]; return (p < 0 ? 0 : p < 3 ? 0.75 : (1 - (p - 3) / (LRU - 3)) ** 1.5) + 2 * left[v] ** -0.5; }; for (let v = 0; v < n; v++) score[v] = rate(v); const worth = (t) => score[ix[t * 3]] + score[ix[t * 3 + 1]] + score[ix[t * 3 + 2]]; let cache = [], scan = 0;
  for (let k = 0; k < T; k++) { let best = -1, top = -1; for (const v of cache) for (const t of use[v]) if (!done[t]) { const w = worth(t); if (w > top) { top = w; best = t; } } if (best < 0) { while (done[scan]) scan++; best = scan; } done[best] = 1; const tri = [ix[best * 3], ix[best * 3 + 1], ix[best * 3 + 2]]; out.push(...tri); for (const v of tri) left[v]--; const next = [...new Set([...tri, ...cache])]; next.forEach((v, i) => { pos[v] = i < LRU ? i : -1; score[v] = rate(v); }); cache = next.slice(0, LRU); }
  return out;
}
/** Pieces laid out for src/unpack.js, squeezed with gzip. */
export function pack(meshes) {
  const pieces = {};
  for (const [name, m] of Object.entries(meshes)) {
    const n = m.pos.length / 3; if (n > 65535) throw new Error(name + ' has too many points'); let s = m.s ?? 0; if (!s) for (const v of m.pos) s = max(s, abs(v)); const ix = tidy(m.idx, n), to = new Int32Array(n).fill(-1), from = []; for (const v of ix) if (to[v] < 0) { to[v] = from.length; from.push(v); }
    const N = from.length, p = new Int32Array(N * 3), q = new Int8Array(N * 3), c = new Uint8Array(N * 3); from.forEach((v, w) => { for (let k = 0; k < 3; k++) { const i = v * 3 + k, o = w * 3 + k; p[o] = Math.round((m.pos[i] / s) * FINE); q[o] = Math.round(cl(m.nor[i], -1, 1) * 127); c[o] = Math.round(sqrt(cl(m.col[i])) * 255); } });
    pieces[name] = { s, p, q, c, ix: Uint16Array.from(ix, (v) => to[v]) };
  }
  return gzipSync(packAll(pieces), { level: 9 });
}
export { cl, mix };
