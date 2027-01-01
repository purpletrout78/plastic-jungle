import * as T from 'three';
import url from './sculpt.bin?url'; import { unpack } from './unpack.js';

/** Moulded models, made by tools/sculpt/build.mjs. Colour already holds the shade of every crease. */
const load = async () => { const r = await fetch(url); if (!r.ok) throw new Error('models did not load'); const all = Number(r.headers.get('content-length')), bar = typeof document === 'undefined' ? null : document.querySelector<HTMLElement>('#boot i'); if (!all || !r.body || !bar) return r.arrayBuffer();
  const out: Uint8Array[] = [], from = r.body.getReader(); let n = 0; for (;;) { const { done, value } = await from.read(); if (done) break; out.push(value); n += value.length; bar.style.width = `${Math.round(Math.min(1, n / all) * 70)}%`; } const b = new Uint8Array(n); n = 0; for (const c of out) { b.set(c, n); n += c.length; } return b.buffer; };
/** The file travels squeezed; some servers unpack it on the way, so look before unpacking. */
const open_ = async (b: ArrayBuffer) => { const h = new Uint8Array(b, 0, 2); return new Uint8Array(h[0] === 31 && h[1] === 139 ? await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : b); };
const file = unpack(await open_(await load().catch(load)));
const made = new Map<string, T.BufferGeometry>();
/** Shared by everyone who asks, so nobody may dispose it. Names ending in ~ are the light version for far away. */
export function sculpt(name: string): T.BufferGeometry { let g = made.get(name); if (!g) { made.set(name, (g = open(name))); g.userData.keep = true; } return g; }
const SQ = new Uint16Array(256); for (let i = 0; i < 256; i++) SQ[i] = Math.round((i / 255) ** 2 * 65535);
/** Slopes take one byte and colours two, padded to four and eight, so a point weighs 24 bytes instead of 36. */
function open(name: string) {
  const e = file.read(name), n = e.p.length / 3, g = new T.BufferGeometry(), pos = new Float32Array(n * 3), nor = new Int8Array(n * 4), col = new Uint16Array(n * 4);
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { const o = i * 3 + k, w = i * 4 + k; pos[o] = (e.p[o] / 32767) * e.s; nor[w] = e.q[o]; col[w] = SQ[e.c[o]]; }
  g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('normal', new T.InterleavedBufferAttribute(new T.InterleavedBuffer(nor, 4), 3, 0, true)); g.setAttribute('color', new T.InterleavedBufferAttribute(new T.InterleavedBuffer(col, 4), 3, 0, true)); g.setIndex(new T.BufferAttribute(e.ix, 1)); return g;
}
