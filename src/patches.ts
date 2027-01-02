import * as T from 'three';
import { flush } from './toy';

type Cell = { m: T.InstancedMesh; x: number; y: number; z: number; r: number };
type Pool = { cells: Cell[]; near: T.InstancedMesh; far: T.InstancedMesh | null; shade: T.InstancedMesh | null; small: boolean; wild: boolean };
/** Grass and small things are sown in patches, so that what is off the picture is skipped. Drawing patch by patch costs the
 * processor a full setup each time, so the patches in view are copied together and every kind is drawn once. */
export class Patches {
  private pools: Pool[] = [];
  constructor(readonly cells: T.InstancedMesh[], group: T.Group, shade: T.Material) {
    const kinds = new Map<string, T.InstancedMesh[]>(); for (const m of cells) { const k = m.geometry.uuid + (m.material as T.Material).uuid; const l = kinds.get(k); if (l) l.push(m); else kinds.set(k, [m]); group.remove(m); }
    for (const l of kinds.values()) {
      const f = l[0], n = l.reduce((a, m) => a + m.count, 0), u = f.userData, cast = f.castShadow || f.children.length > 0;
      const make = (g: T.BufferGeometry, mat: T.Material, own?: boolean) => { const m = new T.InstancedMesh(g, mat, n); m.frustumCulled = false; m.count = 0; if (own) { m.castShadow = true; m.layers.set(1); } else { m.receiveShadow = f.receiveShadow; m.setColorAt(0, new T.Color('#ffffff')); } group.add(m); return m; };
      this.pools.push({ small: !!u.small, wild: !!u.wild, cells: l.map((m) => { const s = m.boundingSphere!; return { m, x: s.center.x, y: s.center.y, z: s.center.z, r: s.radius }; }), near: make(f.geometry, f.material as T.Material), far: u.far ? make(u.far, f.material as T.Material) : null, shade: cast ? make(u.far ?? f.geometry, shade, true) : null });
    }
  }
  /** Copies in what the lens may see from here and what the sun may show. */
  sort(eye: T.Vector3, seen: (x: number, z: number, r: number) => boolean, lit: (x: number, z: number, r: number) => boolean) {
    for (const p of this.pools) {
      let a = 0, b = 0, c = 0;
      for (const q of p.cells) {
        const d = Math.hypot(q.x - eye.x, q.y - eye.y, q.z - eye.z); if (!p.wild && d >= (p.small ? 84 : 170)) continue;
        const n = Math.ceil(q.m.count * (p.wild ? 1 : p.small ? (d < 46 ? 1 : 0.5) : d < 60 ? 1 : d < 100 ? 0.6 : 0.35)), mx = q.m.instanceMatrix.array as Float32Array, put = (to: T.InstancedMesh, at: number) => (to.instanceMatrix.array as Float32Array).set(mx.subarray(0, n * 16), at * 16);
        if (p.shade && lit(q.x, q.z, q.r)) { put(p.shade, c); c += n; }
        if (!seen(q.x, q.z, q.r)) continue; const away = p.far && d > 50, to = away ? p.far! : p.near, at = away ? b : a; put(to, at); (to.instanceColor!.array as Float32Array).set((q.m.instanceColor!.array as Float32Array).subarray(0, n * 3), at * 3); if (away) b += n; else a += n;
      }
      flush(p.near, a); if (p.far) flush(p.far, b); if (p.shade) flush(p.shade, c);
    }
  }
}
