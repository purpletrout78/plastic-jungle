import * as T from 'three';
import { GRID, GN, CELL, WATER, EDGE, ground } from './map';

/** Surface work shared by every material: grain, soft contact shade, rim light, cloud shadows and water edges. No image files. */
type Shader = Parameters<T.Material['onBeforeCompile']>[0];
const NOISE = `
#ifndef TOY_NOISE
#define TOY_NOISE
float tHash(vec3 p){ p = fract(p*.3183099+vec3(.1,.2,.3)); p *= 17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float tNoise(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.-2.*f);
  return mix(mix(mix(tHash(i),tHash(i+vec3(1,0,0)),f.x),mix(tHash(i+vec3(0,1,0)),tHash(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(tHash(i+vec3(0,0,1)),tHash(i+vec3(1,0,1)),f.x),mix(tHash(i+vec3(0,1,1)),tHash(i+vec3(1,1,1)),f.x),f.y),f.z); }
#endif
`;
/** Adds a step to a material's shader, keeping the steps it already has. The key matters: three shares programs between materials with equal keys. */
export function chain<M extends T.Material>(m: M, key: string, fn: (s: Shader) => void): M {
  const had = Object.prototype.hasOwnProperty.call(m, 'onBeforeCompile') ? m.onBeforeCompile : null, prev = had ? m.customProgramCacheKey() : '';
  m.onBeforeCompile = (s, r) => { had?.call(m, s, r); fn(s); };
  m.customProgramCacheKey = () => prev + '|' + key; return m;
}
const vary = (s: Shader, name: string, expr: string) => {
  s.vertexShader = `varying vec3 ${name};\n` + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n ${name} = ${expr};`);
  s.fragmentShader = `varying vec3 ${name};\n` + s.fragmentShader;
};
/** 0 fresh from the bag, 1 matte, 2 played with. Shared by every army material. */
export const FINISH = { value: 0 };
/** Slope of the noise, worked out exactly, so relief stays smooth at any distance. `soften` leans a normal by it. */
const BUMP = NOISE + `
#ifndef TOY_BUMP
#define TOY_BUMP
vec3 tSlope(vec3 x){ vec3 i=floor(x), f=fract(x), u=f*f*(3.-2.*f), du=6.*f*(1.-f); float a=tHash(i), b=tHash(i+vec3(1,0,0)), c=tHash(i+vec3(0,1,0)), d=tHash(i+vec3(1,1,0)), e=tHash(i+vec3(0,0,1)), g=tHash(i+vec3(1,0,1)), h=tHash(i+vec3(0,1,1)), k=tHash(i+vec3(1,1,1));
  return du*vec3(mix(mix(b-a,d-c,u.y),mix(g-e,k-h,u.y),u.z), mix(mix(c-a,d-b,u.x),mix(h-e,k-g,u.x),u.z), mix(mix(e-a,g-b,u.x),mix(h-c,k-d,u.x),u.y)); }
vec3 soften(vec3 n, vec3 g){ return normalize(n - (g - n*dot(g,n))); }
#endif
`;
/** Carries how a piece is turned, so relief worked out on the model leans the right way in the picture. */
const turned = (s: Shader) => { s.vertexShader = 'varying mat3 vTurn;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n vTurn = mat3(modelViewMatrix);\n #ifdef USE_INSTANCING\n vTurn = vTurn * mat3(instanceMatrix);\n #endif`); s.fragmentShader = 'varying mat3 vTurn;\n' + s.fragmentShader; };
/** The skin of moulded plastic up close: fine pores over a faint orange peel. Gone before it could shimmer. */
const pores = (fine: number, deep: number) => `#include <normal_fragment_maps>\n { float nr = smoothstep(${(700 / fine).toFixed(1)}, ${(170 / fine).toFixed(1)}, vViewPosition.z); if (nr > .01) normal = soften(normal, vTurn * (tSlope(vObj*${fine.toFixed(1)})*${deep.toFixed(3)} + tSlope(vObj*${(fine * 0.27).toFixed(1)})*${(deep * 0.28).toFixed(3)}) * nr); }`;
const WORLD = `(modelMatrix * vec4(position, 1.)).xyz`;

/** Moulded plastic: uneven polish and a lit edge, so a figure reads against the grass. */
export const plasticLook = <M extends T.MeshStandardMaterial>(m: M, rim = 0.55, army = true) => chain(m, 'plastic' + rim + army, (s) => {
  if (army) s.uniforms.uFin = FINISH; vary(s, 'vObj', 'position'); s.fragmentShader = (army ? 'uniform float uFin;\n' : '') + BUMP + s.fragmentShader
    .replace('#include <color_fragment>', '#include <color_fragment>' + (army ? `\n float worn = 0.; if (uFin > 1.5) { worn = smoothstep(.56,.74, tNoise(vObj*vec3(7.,26.,7.))*.55 + tNoise(vObj*31.)*.45); float gr = tNoise(vObj*4.+9.); diffuseColor.rgb = mix(diffuseColor.rgb*mix(.72,1.04,gr), diffuseColor.rgb*.55+.2, worn*.55); }` : ''))
    .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = clamp(roughnessFactor * (.72 + .6*tNoise(vObj*5.)), .08, 1.);' + (army ? '\n roughnessFactor = min(1., roughnessFactor + (uFin > .5 ? .3 : 0.) + worn*.2);' : ''))
    .replace('#include <opaque_fragment>', `float rimF = pow(1. - clamp(dot(normalize(vViewPosition), normal), 0., 1.), 3.);\n outgoingLight += (diffuseColor.rgb*.75 + .08) * rimF * ${rim.toFixed(2)};\n#include <opaque_fragment>`);
  if (army) { turned(s); s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', pores(38, 0.15)); }
});
/** Soft rubber out of a two-part mould: colour through and through, a satin skin with fine grain, a raised seam where the halves met, light glowing in the thin parts. */
export const rubberLook = <M extends T.MeshStandardMaterial>(m: M) => chain(m, 'rubber', (s) => {
  vary(s, 'vObj', 'position'); turned(s); s.fragmentShader = BUMP + s.fragmentShader
    .replace('#include <color_fragment>', `#include <color_fragment>
 float lum = dot(diffuseColor.rgb, vec3(.3, .55, .15)), swirl = tNoise(vObj*vec3(2.1,3.4,2.1) + 1.7*tNoise(vObj*1.3+4.)), seamW = max(.009, fwidth(vObj.x)*1.1), seam = 1. - smoothstep(seamW*.35, seamW, abs(vObj.x));
 diffuseColor.rgb = max(vec3(0.), mix(vec3(lum), diffuseColor.rgb, 1.32)) * 1.16 + .012; diffuseColor.rgb *= .9 + .2*swirl; // pigment that never quite mixed
 diffuseColor.rgb *= 1. + .28*seam; float grainN = smoothstep(26., 5., vViewPosition.z); diffuseColor.rgb *= 1. + (tNoise(vObj*95.) - .5)*.17*grainN;`)
    .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = clamp(roughnessFactor + .16*(tNoise(vObj*7.) - .5) + .1*(tNoise(vObj*70.) - .5)*grainN, .2, 1.);')
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
 { float nr = smoothstep(17., 3.5, vViewPosition.z); vec3 g = tSlope(vObj*4.3)*.035; if (nr > .01) g += (tSlope(vObj*46.)*.13 + tSlope(vObj*17.)*.05) * nr; g.x -= sign(vObj.x) * seam * (1. - seam) * 1.6; normal = soften(normal, vTurn * g); }`)
    .replace('#include <opaque_fragment>', `float nv = clamp(dot(normalize(vViewPosition), normal), 0., 1.), thin = pow(1. - nv, 2.2);
 outgoingLight += diffuseColor.rgb * (.07 + .5*thin) + vec3(.05,.055,.06) * thin;\n#include <opaque_fragment>`);
});
/** Toys left on the lawn: glossy, porous, with a soft shade where they touch the ground. */
export const mouldLook = <M extends T.MeshStandardMaterial>(m: M, rim = 0.3) => chain(plasticLook(m, rim, false), 'mould', (s) => {
  turned(s); s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', pores(24, 0.07)).replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb *= (.93 + .1*tNoise(vObj*2.1)) * mix(.62, 1., smoothstep(-.3, 1.3, vObj.y));');
});
/** Leaves lean to a cool blue-green, away from army green, so a green soldier never melts into a plant. Bark, dry leaves and flowers keep their colour. */
export const leafTone = <M extends T.MeshStandardMaterial>(m: M) => chain(m, 'leaf', (s) => { s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
 { vec3 q = diffuseColor.rgb; float lf = smoothstep(.02, .3, (q.g - max(q.r, q.b)) / max(q.g, .02)), li = dot(q, vec3(.25,.65,.1)); if (lf > 0.) { float vein = (.74 + .3*tNoise(vObj*vec3(16.,1.4,16.)) + .22*tNoise(vObj*vec3(5.,.8,5.)+7.)) * 1.18; q *= mix(1., vein, lf); diffuseColor.rgb = mix(q, vein * mix(vec3(.016,.125,.055), vec3(.2,.43,.13), smoothstep(.01, .5, li)) * (.6 + li*.8), lf*.9); } }`); });
/** Scenery: painted grain, plus shade where it meets the ground. */
export const propLook = <M extends T.MeshStandardMaterial>(m: M, relief = 1, fibre = false) => chain(plasticLook(m, 0.16, false), 'prop' + relief + fibre, (s) => {
  const k = fibre ? 'vec3(7.,2.2,7.)' : 'vec3(4.5)', k2 = fibre ? 'vec3(19.,6.,19.)' : 'vec3(13.)';
  turned(s);
  s.fragmentShader = BUMP + s.fragmentShader.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n if (vViewPosition.z < 45.) normal = soften(normal, vTurn * (tSlope(vObj*' + k + ')*.34 + tSlope(vObj*' + k2 + ')*.2) * ' + relief.toFixed(2) + ' * smoothstep(45., 8., vViewPosition.z));').replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb *= (.8 + .24*tNoise(vObj*vec3(1.7,.6,1.7)) + .16*tNoise(vObj*vec3(9.,3.,9.))) * mix(.5, 1., smoothstep(-.3, 2.2, vObj.y));');
});
/** Lawn: hand painted patches, fine grit, and the shadows of passing clouds. */
export const lawnLook = <M extends T.MeshStandardMaterial>(m: M, time: { value: number }) => chain(m, 'lawn', (s) => {
  s.uniforms.uT = time; vary(s, 'vWp', WORLD);
  s.fragmentShader = 'uniform float uT;\n' + NOISE + BUMP + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
   vec3 lw = vec3(vWp.x, 0., vWp.z); float pa = tNoise(lw*.42)*.6 + tNoise(lw*1.3)*.4, gr = tNoise(lw*5.), fi = tNoise(lw*17.), green = smoothstep(.0, .1, diffuseColor.g - diffuseColor.r);
   diffuseColor.rgb *= mix(.66, 1.2, pa) * (.82 + .26*gr) * (.86 + .24*fi);
   diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb*vec3(1.05,.7,.55), green * smoothstep(.6,.8, tNoise(lw*.8+31.)) * .75); // bare earth showing through
   diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb*1.5 + .03, (1.-green) * smoothstep(.72,.8, tNoise(lw*3.3+7.)) * .5); // grit on the paths
   float cl = tNoise(vec3(vWp.x*.02 + uT*.035, 3., vWp.z*.02 + uT*.02)); diffuseColor.rgb *= 1. - .3*smoothstep(.5,.72,cl);`)
   .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n if (vViewPosition.z < 60.) normal = soften(normal, mat3(viewMatrix) * ((tSlope(vec3(vWp.x*2.6, 0., vWp.z*2.6))*.34 + tSlope(vec3(vWp.x*8., 3., vWp.z*8.))*.24) * vec3(1.,0.,1.)) * smoothstep(60., 6., vViewPosition.z));');
});

/** Water that knows how deep it is: pale at the shore, foam where it touches land. */
export function waterLook<M extends T.MeshStandardMaterial>(m: M, time: { value: number }, foam: string): M {
  const n = GN + 1, d = new Uint16Array(n * n); for (let i = 0; i < d.length; i++) d[i] = T.DataUtils.toHalfFloat(GRID[i]);
  const tx = new T.DataTexture(d, n, n, T.RedFormat, T.HalfFloatType); tx.minFilter = tx.magFilter = T.LinearFilter; tx.needsUpdate = true;
  const half = (GN * CELL) / 2;
  return chain(m, 'water', (s) => {
    s.uniforms.uT = time; s.uniforms.uH = { value: tx }; s.uniforms.uFoam = { value: new T.Color(foam) }; vary(s, 'vWp', WORLD);
    s.fragmentShader = 'uniform float uT; uniform sampler2D uH; uniform vec3 uFoam;\n' + NOISE + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
     vec2 hu = ((vWp.xz + ${half.toFixed(2)}) / ${CELL.toFixed(2)} + .5) / ${n.toFixed(1)};
     float dep = ${WATER.toFixed(2)} - texture2D(uH, hu).r, wob = tNoise(vec3(vWp.x*.9, uT*.5, vWp.z*.9));
     diffuseColor.rgb = mix(mix(diffuseColor.rgb*1.25, uFoam, .1), diffuseColor.rgb*.72, smoothstep(.05, 1.15, dep));
     float px = 1./${n.toFixed(1)}; vec2 gr = vec2(texture2D(uH, hu+vec2(px,0.)).r - texture2D(uH, hu-vec2(px,0.)).r, texture2D(uH, hu+vec2(0.,px)).r - texture2D(uH, hu-vec2(0.,px)).r) / ${(2 * CELL).toFixed(3)};
     float shore = dep / max(length(gr), .06); // metres from the waterline, so foam keeps one width on any slope
     float edge = 1. - smoothstep(.1, .2, shore + (wob-.5)*.22), line = smoothstep(.07,.0,abs(shore - .75 - .2*sin(uT*.9) + (wob-.5)*.5)) * .45;
     float fm = clamp(edge + line, 0., 1.); diffuseColor.rgb = mix(diffuseColor.rgb, uFoam, fm); diffuseColor.a = mix(mix(max(diffuseColor.a, .97), diffuseColor.a, smoothstep(.1,.9,dep)), .97, fm) * smoothstep(-.12, -.02, shore);`);
  });
}

/** Wind for leaves and grass. `push` bends blades away from the player. */
export const windLook = <M extends T.Material>(m: M, amp: number, time: { value: number }, push?: { value: T.Vector3 }) => chain(m, 'wind' + amp + (push ? 'p' : ''), (s) => {
  s.uniforms.uT = time; if (push) s.uniforms.uMe = push;
  s.vertexShader = 'uniform float uT;\n' + (push ? 'uniform vec3 uMe;\n' : '') + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
   vec4 wp0 = vec4(0.,0.,0.,1.);
   #ifdef USE_INSTANCING
   wp0 = instanceMatrix * wp0;
   #endif
   float gust = .6 + .7*sin(uT*.45 + wp0.x*.05 + wp0.z*.03);
   float sw = (sin(uT*1.5 + wp0.x*.22 + wp0.z*.17) + .4*sin(uT*3.7 + wp0.x*.9)) * gust;
   transformed.x += sw * ${amp.toFixed(4)} * position.y * position.y; transformed.z += sw * ${(amp * 0.6).toFixed(4)} * position.y * position.y;
   ${push ? `#ifdef USE_INSTANCING
   vec3 aw = vec3(wp0.x - uMe.x, 0., wp0.z - uMe.z); float ad = length(aw);
   if (ad < 1.9 && abs(wp0.y - uMe.y) < 1.6) { vec3 lp = normalize((aw/max(ad,.05)) * mat3(instanceMatrix)); float pk = 1. - ad/1.9; transformed.xz += lp.xz * pk * position.y * .85; transformed.y *= 1. - pk*.55; }
   #endif` : ''}`);
  // blades are lit from above on both faces, so the lawn reads as one soft surface
  if (push) s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal = normalize(vNormal);').replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb *= vec3(.74, .78, .3);');
});

/** Butterflies over the lawn. They are only for show and never touch the rules. */
export class Butterflies {
  group = new T.Group(); private wings: T.InstancedMesh[] = []; private at: { x: number; z: number; p: number; r: number; s: number }[] = [];
  constructor(n: number, r: () => number) {
    const sh = new T.Shape(); sh.moveTo(0, -0.25); sh.bezierCurveTo(0.25, -0.75, 0.85, -0.6, 0.6, -0.1); sh.bezierCurveTo(1.15, 0.1, 1, 0.85, 0.5, 0.75); sh.bezierCurveTo(0.2, 0.7, 0.05, 0.35, 0, 0.2);
    const g = new T.ShapeGeometry(sh, 5).rotateX(-Math.PI / 2), g2 = g.clone().scale(-1, 1, 1), m = new T.MeshLambertMaterial({ side: T.DoubleSide }), c = ['#ffd84a', '#ff8f6b', '#8fd3ff', '#f6a6e6', '#fff6dc'];
    for (const q of [g, g2]) { const i = new T.InstancedMesh(q, m, n); i.frustumCulled = false; for (let k = 0; k < n; k++) i.setColorAt(k, new T.Color(c[k % c.length])); this.wings.push(i); this.group.add(i); }
    for (let i = 0; i < n; i++) this.at.push({ x: (r() * 2 - 1) * (EDGE - 20), z: (r() * 2 - 1) * (EDGE - 20), p: r() * 6.28, r: 4 + r() * 7, s: 0.55 + r() * 0.4 });
  }
  private m = new T.Matrix4(); private q = new T.Quaternion(); private e = new T.Euler(0, 0, 0, 'YXZ'); private v = new T.Vector3(); private s = new T.Vector3();
  update(t: number, on: boolean) {
    this.group.visible = on; if (!on) return;
    const at = this.at, w0 = this.wings[0], w1 = this.wings[1];
    for (let i = 0; i < at.length; i++) {
      const b = at[i], a = t * 0.35 + b.p, x = b.x + Math.sin(a) * b.r + Math.sin(a * 2.7) * 2, z = b.z + Math.cos(a * 0.8) * b.r, y = ground(x, z) + 3.4 + Math.sin(t * 1.9 + b.p) * 0.9 + Math.sin(a * 1.3) * 1.2;
      const flap = Math.sin(t * (13 + b.s * 5) + b.p) * 1.05 + 0.25, yaw = Math.atan2(Math.cos(a) * b.r + Math.cos(a * 2.7) * 5.4, -Math.sin(a * 0.8) * b.r * 0.8);
      this.v.set(x, y, z); this.s.setScalar(b.s);
      this.e.set(-0.25, yaw, flap); w0.setMatrixAt(i, this.m.compose(this.v, this.q.setFromEuler(this.e), this.s));
      this.e.set(-0.25, yaw, -flap); w1.setMatrixAt(i, this.m.compose(this.v, this.q.setFromEuler(this.e), this.s));
    }
    w0.instanceMatrix.needsUpdate = true; w1.instanceMatrix.needsUpdate = true;
  }
}

/** Uploads only the part of a pool in use, not the whole buffer. */
export function flush(m: T.InstancedMesh, n: number) {
  m.count = n; m.visible = n > 0; if (!n) return; // an empty pool would still be walked through twice a frame
  const mx = m.instanceMatrix; mx.clearUpdateRanges(); mx.addUpdateRange(0, n * mx.itemSize); mx.needsUpdate = true;
  const cl = m.instanceColor; if (cl) { cl.clearUpdateRanges(); cl.addUpdateRange(0, n * cl.itemSize); cl.needsUpdate = true; }
}
