// The mould file, shared by the game and by tools/sculpt. A piece is told by its triangles; points, slopes and colours are kept only as the
// difference from what the triangles around them already suggest, which packs to well under half. Whole numbers all the way, so nothing drifts.
export const FINE = 4095, STEP = 32767 / FINE; // places a point can take from the middle of a piece to its rim
const zig = (d) => (d << 1) ^ (d >> 31), zag = (z) => (z >>> 1) ^ -(z & 1);
/** Order of the streams in the file, with bytes per point. Triangles come last. */
const PLANES = [['xl', 3], ['xh', 3], ['n0', 1], ['n1', 1], ['n2', 1], ['c0', 1], ['c1', 1], ['c2', 1]];

/** The triangles as steps: which edge drawn lately each one hangs on (0 to 30, or 31 for none), then its corners: 0 for a new point, 1 to 62 for one used lately, 63 with the distance back. */
export function packFaces(ix) {
  const E = [], V = [], W = [], out = new Uint16Array(ix.length), edges = [], late = []; let top = 0;
  const point = (v) => { if (v === top) { V.push(0); top++; } else { const k = late.lastIndexOf(v), b = late.length - k; if (k >= 0 && b <= 62) V.push(b); else { V.push(63); W.push((top - v) & 255, (top - v) >> 8); } } late.push(v); if (late.length > 62) late.shift(); };
  for (let i = 0; i < ix.length; i += 3) {
    let t = [ix[i], ix[i + 1], ix[i + 2]], hit = -1; for (let e = 0; e < Math.min(31, edges.length) && hit < 0; e++) { const [a, b] = edges[edges.length - 1 - e]; for (let r = 0; r < 3; r++) if (t[r] === a && t[(r + 1) % 3] === b) { hit = e; t = [a, b, t[(r + 2) % 3]]; break; } }
    E.push(hit < 0 ? 31 : hit); if (hit < 0) { const r = t.indexOf(top); if (r > 0) t = [t[r], t[(r + 1) % 3], t[(r + 2) % 3]]; point(t[0]); point(t[1]); } point(t[2]); edges.push([t[2], t[1]], [t[0], t[2]]); if (hit < 0) edges.push([t[1], t[0]]); while (edges.length > 40) edges.shift(); out.set(t, i);
  }
  return { E, V, W, ix: out };
}
function openFaces(E, V, W, count) {
  const ix = new Uint16Array(count), edge = new Uint16Array(count * 2 + 6), late = new Uint16Array(count + 1); let top = 0, ne = 0, nl = 0, v = 0, w = 0;
  const point = () => { const k = V[v++]; let p; if (!k) p = top++; else if (k < 63) p = late[nl - k]; else { p = top - (W[w] | (W[w + 1] << 8)); w += 2; } late[nl++] = p; return p; };
  for (let i = 0, f = 0; i < count; i += 3, f++) { const e = E[f]; let a, b; if (e < 31) { a = edge[(ne - 1 - e) * 2]; b = edge[(ne - 1 - e) * 2 + 1]; } else { a = point(); b = point(); } const c = point(); ix[i] = a; ix[i + 1] = b; ix[i + 2] = c; edge[ne * 2] = c; edge[ne++ * 2 + 1] = b; edge[ne * 2] = a; edge[ne++ * 2 + 1] = c; if (e === 31) { edge[ne * 2] = b; edge[ne++ * 2 + 1] = a; } }
  return ix;
}
/** Goes through the points in the order the triangles bring them up, with the neighbours known by then: `see(point, a, b, across)`, -1 for none. */
function walk(ix, n, see) {
  let bits = 6; while (1 << bits < ix.length * 1.5) bits++; const mask = (1 << bits) - 1, shift = 32 - bits, done = new Uint8Array(n), keys = new Uint32Array(mask + 1), over = new Int32Array(mask + 1).fill(-1); let last = -1; // edge to the corner across it, as a flat table
  const slot = (a, b) => { const key = (a < b ? (a << 16) | b : (b << 16) | a) >>> 0; let h = Math.imul(key, 0x9e3779b1) >>> shift; while (over[h] >= 0 && keys[h] !== key) h = (h + 1) & mask; keys[h] = key; return h; };
  for (let i = 0; i < ix.length; i += 3) {
    const x = ix[i], y = ix[i + 1], z = ix[i + 2];
    for (let c = 0; c < 3; c++) { const w = c ? (c === 1 ? y : z) : x; if (done[w]) continue; let a = c ? (c === 1 ? z : x) : y, b = c ? (c === 1 ? x : y) : z, o = -1; if (!done[a]) a = -1; if (!done[b]) b = -1; if (a < 0) { a = b; b = -1; } if (a < 0) a = last; if (b >= 0) o = over[slot(a, b)]; see(w, a, b, o); done[w] = 1; last = w; }
    over[slot(y, z)] = x; over[slot(z, x)] = y; over[slot(x, y)] = z;
  }
}
const guess = (v, j, a, b, o) => (a < 0 ? 0 : b < 0 ? v[a * 3 + j] : o < 0 ? (v[a * 3 + j] + v[b * 3 + j]) >> 1 : v[a * 3 + j] + v[b * 3 + j] - v[o * 3 + j]), even = (v, j, a, b) => (a < 0 ? 0 : b < 0 ? v[a * 3 + j] : (v[a * 3 + j] + v[b * 3 + j]) >> 1);
/** The slope at every point as its triangles have it, in 127ths. Only sums, products and square roots, which every machine rounds alike. */
function slopes(p, ix, n) {
  const N = new Float64Array(n * 3), out = new Int8Array(n * 3);
  for (let i = 0; i < ix.length; i += 3) { const A = ix[i] * 3, B = ix[i + 1] * 3, D = ix[i + 2] * 3, ux = p[B] - p[A], uy = p[B + 1] - p[A + 1], uz = p[B + 2] - p[A + 2], wx = p[D] - p[A], wy = p[D + 1] - p[A + 1], wz = p[D + 2] - p[A + 2], x = uy * wz - uz * wy, y = uz * wx - ux * wz, z = ux * wy - uy * wx, k = 1 / Math.sqrt(Math.sqrt(x * x + y * y + z * z) || 1); N[A] += x * k; N[A + 1] += y * k; N[A + 2] += z * k; N[B] += x * k; N[B + 1] += y * k; N[B + 2] += z * k; N[D] += x * k; N[D + 1] += y * k; N[D + 2] += z * k; }
  for (let i = 0; i < n * 3; i += 3) { const l = 127 / (Math.sqrt(N[i] * N[i] + N[i + 1] * N[i + 1] + N[i + 2] * N[i + 2]) || 1); for (let j = 0; j < 3; j++) out[i + j] = Math.round(N[i + j] * l); } return out;
}
const whole = (v) => { const p = new Int16Array(v.length); for (let i = 0; i < p.length; i++) p[i] = Math.round(v[i] * STEP); return p; };
/** Table of contents, plus a reader that opens one piece as raw whole numbers. */
export function unpack(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset), head = view.getUint32(0, true), { toc, n: all, t: tris, v: corners } = JSON.parse(new TextDecoder().decode(bytes.subarray(4, 4 + head))), base = {}; let at = 4 + head; for (const [k, w] of PLANES) { base[k] = at; at += all * w; } const eAt = at, vAt = eAt + tris, wAt = vAt + corners;
  return { toc, read(name) {
    const e = toc[name], n = e.n, P = (k, w = 1) => bytes.subarray(base[k] + e.at * w, base[k] + (e.at + n) * w), ix = openFaces(bytes.subarray(eAt + e.e), bytes.subarray(vAt + e.v), bytes.subarray(wAt + e.w), e.t);
    const v = new Int32Array(n * 3), xl = P('xl', 3), xh = P('xh', 3), c = new Uint8Array(n * 3), c0 = P('c0'), c1 = P('c1'), c2 = P('c2'); let k = 0;
    walk(ix, n, (w, a, b, o) => { for (let j = 0; j < 3; j++) v[w * 3 + j] = guess(v, j, a, b, o) + zag(xl[k * 3 + j] | (xh[k * 3 + j] << 8)); const g = zag(c0[k]); c[w * 3] = even(c, 0, a, b) + g + zag(c1[k]); c[w * 3 + 1] = even(c, 1, a, b) + g; c[w * 3 + 2] = even(c, 2, a, b) + g + zag(c2[k]); k++; });
    const q = slopes(v, ix, n), N = [P('n0'), P('n1'), P('n2')]; for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) q[i * 3 + j] += zag(N[j][i]);
    return { s: e.s, p: whole(v), q, c, ix };
  } };
}
/** The other way: pieces of whole numbers (p in FINE steps) to one file, still to be squeezed. */
export function packAll(pieces) {
  const S = Object.fromEntries(PLANES.map(([k]) => [k, []])), E = [], V = [], W = [], toc = {}; let at = 0; const wrap = (d) => zig((d << 24) >> 24) & 255, add = (to, l) => { for (const x of l) to.push(x); };
  for (const [name, { s, p, q, c, ix: raw }] of Object.entries(pieces)) {
    const f = packFaces(raw), ix = f.ix, n = p.length / 3; toc[name] = { n, t: ix.length, s, at, e: E.length, v: V.length, w: W.length }; add(E, f.E); add(V, f.V); add(W, f.W); at += n;
    walk(ix, n, (w, a, b, o) => { for (let j = 0; j < 3; j++) { const d = zig(p[w * 3 + j] - guess(p, j, a, b, o)); S.xl.push(d & 255); S.xh.push(d >> 8); } const g = c[w * 3 + 1] - even(c, 1, a, b); S.c0.push(wrap(g)); S.c1.push(wrap(c[w * 3] - even(c, 0, a, b) - g)); S.c2.push(wrap(c[w * 3 + 2] - even(c, 2, a, b) - g)); });
    const N = slopes(p, ix, n); for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) S['n' + j].push(wrap(q[i * 3 + j] - N[i * 3 + j]));
  }
  const head = new TextEncoder().encode(JSON.stringify({ toc, n: at, t: E.length, v: V.length })), body = [...PLANES.map(([k]) => S[k]), E, V, W], out = new Uint8Array(4 + head.length + body.reduce((a, b) => a + b.length, 0)); new DataView(out.buffer).setUint32(0, head.length, true); out.set(head, 4); let o = 4 + head.length; for (const b of body) { out.set(b, o); o += b.length; } return out;
}
