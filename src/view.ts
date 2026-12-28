import * as T from 'three';
import { K, DEFS, COLORS, BUNKER_ARC, BASE_BUILD_R } from './defs';
import { Sim, type Body, type Ev, turn, isBug, isVehicle, flies, isBuilding } from './sim';
import { BASES, POINTS, HILLS, PROPS, EDGE, GRID, GN, CELL, WATER, currentMap, ground, cast, near, rng, wet } from './map';
import { rigs, props, PROP_H, tuft, fort } from './models';

export type Weather = 'sunny' | 'golden' | 'rain';
interface WeatherCfg {
  horizon: string; zenith: string; sun: string; sunOff: [number, number, number];
  fog: string; fogNear: number; fogFar: number;
  hemiSky: string; hemiGnd: string; hemiInt: number;
  sunInt: number; exposure: number; cloudMix: number; pollen: string;
}
const WEATHER_PRESETS: Record<Weather, WeatherCfg> = {
  sunny: { horizon: '#99d4c2', zenith: '#2173cc', sun: '#fff0cf', sunOff: [-50, 75, 42], fog: '#bfe6d6', fogNear: 75, fogFar: 235, hemiSky: '#dcefff', hemiGnd: '#86a04e', hemiInt: 1.75, sunInt: 3.1, exposure: 1.12, cloudMix: 0, pollen: '#ffe990' },
  golden: { horizon: '#f4a261', zenith: '#3d5a80', sun: '#ffd166', sunOff: [-88, 34, 48], fog: '#e5b892', fogNear: 68, fogFar: 220, hemiSky: '#ffe0b5', hemiGnd: '#7d6a42', hemiInt: 1.55, sunInt: 3.3, exposure: 1.16, cloudMix: 0.25, pollen: '#ffbb48' },
  rain: { horizon: '#8ea4a8', zenith: '#465a63', sun: '#c8d6dc', sunOff: [-40, 80, 30], fog: '#8ea4a8', fogNear: 48, fogFar: 185, hemiSky: '#b2c4cc', hemiGnd: '#556b52', hemiInt: 1.45, sunInt: 1.45, exposure: 1.02, cloudMix: 0.92, pollen: '#ffe990' },
};

export interface Disp { x: number; y: number; z: number; yaw: number; aim: number; ph: number; mv: number; atk: number; kick: number; pitch: number; seen: number }
interface Corpse { k: K; team: number; x: number; y: number; z: number; yaw: number; t: number; vx: number; vy: number; vz: number; how: number; spin: number; hero: boolean }
interface Flying { m: string; x: number; y: number; z: number; vx: number; vy: number; vz: number; g: number; t: number; whistled?: boolean }
interface Puff { x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; life: number; s: number; g: number; c: T.Color; glow: boolean }
interface Scar { x: number; z: number; r: number; t: number; life: number; yaw: number }
interface Wave { x: number; z: number; r: number; maxR: number; t: number; dur?: number; c?: T.Color; y?: number }
interface Casing { x: number; y: number; z: number; vx: number; vy: number; vz: number; rx: number; ry: number; rz: number; spin: number; t: number; bounced: boolean }
interface Drift { x: number; y: number; z: number; sp: number; ph: number; s: number }
interface Part { m: T.InstancedMesh; n: number }
export interface Me { id: number; x: number; y: number; z: number; yaw: number; pitch: number; moving: boolean; ride: number; ads: number }
const V = T.Vector3, TEAM = COLORS.map((c) => new T.Color(c)), WHITE = new T.Color('#ffffff'), WAVE_COL = new T.Color('#fff0c4'), WATER_RING = new T.Color('#d6f4ff'), tmpC = new T.Color(), tmpV = new V(), m4 = new T.Matrix4(), mA = new T.Matrix4(), mB = new T.Matrix4(), q4 = new T.Quaternion(), qRain = new T.Quaternion().setFromEuler(new T.Euler(0.08, 0, -0.11)), eu = new T.Euler(), sc = new T.Vector3(), ps = new T.Vector3();
const wrapOff = (d: number, span: number) => ((((d + span * 0.5) % span) + span) % span) - span * 0.5;

export class View {
  scene = new T.Scene(); cam = new T.PerspectiveCamera(62, 1, 0.1, 420); r: T.WebGLRenderer; disp = new Map<number, Disp>(); weather: Weather = 'sunny'; private parts: Record<string, Part[]> = {}; private sun!: T.DirectionalLight; private hemi!: T.HemisphereLight; private sunOff = new V(-50, 75, 42); private skyU!: { uHorizon: { value: T.Color }; uZenith: { value: T.Color }; uSunCol: { value: T.Color }; uSunDir: { value: T.Vector3 }; uCloudMix: { value: number } }; private time = { value: 0 }; private corpses: Corpse[] = []; private flying: Flying[] = []; private puffs: Puff[] = []; private tr: { a: T.Vector3; b: T.Vector3; t: number; c: T.Color }[] = []; private scarList: Scar[] = []; private waves: Wave[] = []; private casingList: Casing[] = []; private pollenData: Drift[] = []; private rainData: Drift[] = [];
  private tracers!: T.InstancedMesh; private glow!: T.InstancedMesh; private smoke!: T.InstancedMesh; private shells!: T.InstancedMesh; private bars!: T.InstancedMesh; private rings!: T.InstancedMesh; private scars!: T.InstancedMesh; private scarAlpha!: T.InstancedBufferAttribute; private casings!: T.InstancedMesh; private pollen!: T.InstancedMesh; private pollenMat!: T.MeshBasicMaterial; private rain!: T.InstancedMesh; private flags: { cloth: T.Mesh; ring: T.Mesh; h: number }[] = []; private flash!: T.PointLight; private water!: T.MeshStandardMaterial; shake = 0; private pings: { x: number; z: number; t: number }[] = []; mapImg!: HTMLCanvasElement; cmd = { x: 0, z: 0, h: 62 }; private pr = 1; private ft = 16; private slow = 0; calm = false; onFx = (_n: string, _x: number, _y: number, _z: number, _v = 0) => {}; private kickBack = 0; private lastMeId = -1;
  private previewGroup = new T.Group(); private previewBunker = new T.Group(); private previewBarracks!: T.Mesh; private previewArmory!: T.Mesh; private previewHelipad!: T.Mesh; private previewGhostMat!: T.MeshStandardMaterial; private previewArcMat!: T.MeshBasicMaterial; private previewLineMat!: T.LineBasicMaterial; private previewArcGeo!: T.BufferGeometry; private previewLineGeo!: T.BufferGeometry; private previewLast = { x: NaN, z: NaN, yaw: NaN };
  private baseZoneGeo!: T.BufferGeometry; private baseZoneRing!: T.Mesh; private baseZoneLast = { x: NaN, z: NaN };
  private bunkerArcs = new T.Group(); private bunkerArcMat!: T.MeshBasicMaterial; private bunkerArcSlots: { m: T.Mesh; geo: T.BufferGeometry; x: number; z: number; yaw: number }[] = [];
  private worldGroup = new T.Group();
  constructor(public canvas: HTMLCanvasElement) {
    const r = this.r = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); r.shadowMap.enabled = true; r.shadowMap.type = T.PCFShadowMap; r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 1.12; this.pr = Math.min(devicePixelRatio, 1.5); this.build(); this.resize(); addEventListener('resize', () => this.resize());
  }
  resize() { const w = innerWidth || 1, h = innerHeight || 1; this.r.setPixelRatio(this.pr); this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); }
  quality(q: number) { this.pr = Math.min(devicePixelRatio, [0.7, 1, 1.5][q]); this.sun.castShadow = q > 0; this.resize(); }
  setWeather(w: Weather) { this.weather = w; if (this.pollen) this.pollen.visible = w !== 'rain'; if (this.rain) this.rain.visible = w === 'rain'; }
  private sway(m: T.Material, amp: number) { m.onBeforeCompile = (s) => { s.uniforms.uT = this.time; s.vertexShader = 'uniform float uT;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n vec4 wp0 = vec4(0.,0.,0.,1.);\n#ifdef USE_INSTANCING\n wp0 = instanceMatrix * wp0;\n#endif\n float sw = sin(uT*1.5 + wp0.x*.22 + wp0.z*.17) + .4*sin(uT*3.7 + wp0.x*.9); transformed.x += sw * ${amp.toFixed(4)} * position.y * position.y; transformed.z += sw * ${(amp * 0.6).toFixed(4)} * position.y * position.y;`); }; return m; }
  private build() {
    const s = this.scene, w0 = WEATHER_PRESETS.sunny; s.fog = new T.Fog(w0.fog, w0.fogNear, w0.fogFar);
    this.sunOff.set(w0.sunOff[0], w0.sunOff[1], w0.sunOff[2]);
    this.skyU = { uHorizon: { value: new T.Color(w0.horizon) }, uZenith: { value: new T.Color(w0.zenith) }, uSunCol: { value: new T.Color(w0.sun) }, uSunDir: { value: this.sunOff.clone().normalize() }, uCloudMix: { value: w0.cloudMix } };
    const sky = new T.Mesh(new T.SphereGeometry(380, 32, 16), new T.ShaderMaterial({ uniforms: this.skyU, side: T.BackSide, depthWrite: false, fog: false, vertexShader: 'varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }', fragmentShader: `uniform vec3 uHorizon; uniform vec3 uZenith; uniform vec3 uSunCol; uniform vec3 uSunDir; uniform float uCloudMix; varying vec3 d; float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5); } float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      void main(){ vec3 v = normalize(d); float y = max(v.y,0.); vec3 c = mix(uHorizon, uZenith, pow(y,.55)); vec2 p = v.xz/(y+.18)*1.6; float f = n(p)*.55+n(p*2.1)*.28+n(p*4.3)*.17; vec3 cc = mix(vec3(.96,.94,.88), uSunCol, .35); float cl = smoothstep(mix(.52,.22,uCloudMix), mix(.74,.56,uCloudMix), f)*smoothstep(.03,.28,y)*mix(.85,.92,uCloudMix); c = mix(c, mix(cc, uHorizon*1.02, uCloudMix*.55), cl); float u = max(dot(v, normalize(uSunDir)),0.); float sv = 1.-uCloudMix*.78; c += uSunCol*(pow(u,900.)*3.5*sv+pow(u,18.)*.24*sv); gl_FragColor = vec4(c,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` })); s.add(sky); sky.name = 'sky';
    const env = new T.Scene(); env.add(sky.clone()); const gr = new T.Mesh(new T.CircleGeometry(300, 24), new T.MeshBasicMaterial({ color: '#4f7a35' })); gr.rotation.x = -Math.PI / 2; gr.position.y = -8; env.add(gr); const pm = new T.PMREMGenerator(this.r); s.environment = pm.fromScene(env, 0.03).texture; s.environmentIntensity = 0.5;
    this.hemi = new T.HemisphereLight(w0.hemiSky, w0.hemiGnd, w0.hemiInt); s.add(this.hemi); const sun = this.sun = new T.DirectionalLight(w0.sun, w0.sunInt); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); const c = sun.shadow.camera; c.left = c.bottom = -58; c.right = c.top = 58; c.near = 10; c.far = 220; sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.05; s.add(sun, sun.target); this.flash = new T.PointLight('#ffb050', 0, 26, 1.6); s.add(this.flash);
    s.add(this.worldGroup);
    this.rebuildWorld();
    const soft = (c: string, a: string) => { const k = document.createElement('canvas'); k.width = k.height = 64; const x = k.getContext('2d')!, g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, c); g.addColorStop(1, a); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new T.CanvasTexture(k); };
    const pool = (g: T.BufferGeometry, m: T.Material, n: number) => { const i = new T.InstancedMesh(g, m, n); i.frustumCulled = false; i.count = 0; i.setColorAt(0, WHITE); s.add(i); return i; };
    this.tracers = pool(new T.BoxGeometry(0.07, 0.07, 1), new T.MeshBasicMaterial({ blending: T.AdditiveBlending, depthWrite: false, transparent: true }), 320); this.glow = pool(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map: soft('#fff', '#000'), blending: T.AdditiveBlending, depthWrite: false, transparent: true, fog: false }), 700); this.smoke = pool(new T.IcosahedronGeometry(0.5, 1), new T.MeshLambertMaterial(), 560); this.shells = pool(new T.CapsuleGeometry(0.12, 0.5, 3, 8).rotateX(Math.PI / 2), new T.MeshStandardMaterial({ roughness: 0.4 }), 100);
    this.bars = pool(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ depthTest: false, transparent: true, fog: false }), 360); this.bars.renderOrder = 5; this.rings = pool(new T.RingGeometry(0.82, 1, 28).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ transparent: true, opacity: 0.9, depthTest: false }), 200); this.rings.renderOrder = 4;
    this.casings = new T.InstancedMesh(new T.CylinderGeometry(0.022, 0.022, 0.08, 6), new T.MeshStandardMaterial({ color: '#ffd466', metalness: 0.55, roughness: 0.25 }), 64); this.casings.frustumCulled = false; this.casings.count = 0; s.add(this.casings);
    const scarGeo = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2); this.scarAlpha = new T.InstancedBufferAttribute(new Float32Array(70), 1); this.scarAlpha.setUsage(T.DynamicDrawUsage); scarGeo.setAttribute('aAlpha', this.scarAlpha);
    const scarMat = new T.MeshBasicMaterial({ map: makeScarTex(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    scarMat.onBeforeCompile = (sh) => { sh.vertexShader = 'attribute float aAlpha; varying float vScarA;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vScarA = aAlpha;'); sh.fragmentShader = 'varying float vScarA;\n' + sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.a *= vScarA;'); }; scarMat.customProgramCacheKey = () => 'scar-alpha';
    this.scars = new T.InstancedMesh(scarGeo, scarMat, 70); this.scars.frustumCulled = false; this.scars.count = 0; this.scars.renderOrder = 1; s.add(this.scars);
    const rp = rng(404); this.pollenMat = new T.MeshBasicMaterial({ color: w0.pollen, map: soft('#fff8d6', '#000'), blending: T.AdditiveBlending, depthWrite: false, transparent: true, fog: false });
    this.pollen = new T.InstancedMesh(new T.PlaneGeometry(0.11, 0.11), this.pollenMat, 220); this.pollen.frustumCulled = false; this.pollen.count = 0; s.add(this.pollen);
    for (let i = 0; i < 220; i++) this.pollenData.push({ x: (rp() - 0.5) * 64, y: rp() * 18, z: (rp() - 0.5) * 64, sp: 0.65 + rp() * 0.75, ph: rp() * 6.283, s: 0.8 + rp() * 1.15 });
    this.rain = new T.InstancedMesh(new T.BoxGeometry(0.025, 1.35, 0.025), new T.MeshBasicMaterial({ color: '#cfe4ee', transparent: true, opacity: 0.42, depthWrite: false }), 360); this.rain.frustumCulled = false; this.rain.count = 0; this.rain.visible = false; s.add(this.rain);
    for (let i = 0; i < 360; i++) this.rainData.push({ x: (rp() - 0.5) * 56, y: (rp() - 0.5) * 34, z: (rp() - 0.5) * 56, sp: 1, ph: 0, s: 0.85 + rp() * 0.45 });
    const plastic = trim(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.36, metalness: 0 })), shell = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.28, metalness: 0.08 }), gloss = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.2, transparent: true, opacity: 0.6, side: T.DoubleSide }), dirt = new T.MeshStandardMaterial({ vertexColors: true, roughness: 1 });
    const caps: Record<string, number> = { soldier: 180, hero: 8, bazooka: 8, flamer: 8, mortar: 70, tank: 48, heli: 48, bunker: 40, barracks: 6, armory: 6, helipad: 6, ant: 120, beetle: 20, wasp: 50, hill: 6, cockroach: 20, fly: 50, crumbNest: 6 };
    for (const [k, gs] of Object.entries(rigs)) this.parts[k] = gs.map((g, i) => {
      const m = new T.InstancedMesh(g, k === 'hill' || k === 'crumbNest' ? dirt : (k === 'wasp' || k === 'fly') && i ? gloss : ['ant', 'beetle', 'wasp', 'cockroach', 'fly'].includes(k) ? shell : plastic, caps[k]);
      m.castShadow = !((k === 'wasp' || k === 'fly') && i); m.receiveShadow = true; m.frustumCulled = false; m.count = 0; m.setColorAt(0, WHITE); s.add(m); return { m, n: 0 };
    });
    this.previewGhostMat = new T.MeshStandardMaterial({ color: '#58e078', transparent: true, opacity: 0.65, depthWrite: false, roughness: 0.45 });
    const ghostBase = new T.Mesh(rigs.bunker[0], this.previewGhostMat), ghostGun = new T.Mesh(rigs.bunker[1], this.previewGhostMat);
    const segs = 24, rings = 8, range = DEFS[K.Bunker].range;
    this.previewArcGeo = makeArcGeo();
    this.previewArcMat = new T.MeshBasicMaterial({ color: '#58e078', transparent: true, opacity: 0.24, side: T.DoubleSide, depthWrite: false });
    const previewCone = new T.Mesh(this.previewArcGeo, this.previewArcMat); previewCone.renderOrder = 3;
    const lp: number[] = []; for (let j = 0; j <= rings; j++) { const rad = (j / rings) * range; lp.push(Math.sin(-BUNKER_ARC) * rad, 0.28, Math.cos(-BUNKER_ARC) * rad); }
    for (let i = 1; i <= segs; i++) { const a = -BUNKER_ARC + (i / segs) * BUNKER_ARC * 2; lp.push(Math.sin(a) * range, 0.28, Math.cos(a) * range); }
    for (let j = rings - 1; j >= 0; j--) { const rad = (j / rings) * range; lp.push(Math.sin(BUNKER_ARC) * rad, 0.28, Math.cos(BUNKER_ARC) * rad); }
    this.previewLineGeo = new T.BufferGeometry(); this.previewLineGeo.setAttribute('position', new T.Float32BufferAttribute(lp, 3));
    this.previewLineMat = new T.LineBasicMaterial({ color: '#58e078', transparent: true, opacity: 0.9, depthWrite: false });
    const previewLine = new T.Line(this.previewLineGeo, this.previewLineMat); previewLine.renderOrder = 4;
    this.previewBunker.add(ghostBase, ghostGun, previewCone, previewLine);
    this.previewBarracks = new T.Mesh(rigs.barracks[0], this.previewGhostMat);
    this.previewArmory = new T.Mesh(rigs.armory[0], this.previewGhostMat);
    this.previewHelipad = new T.Mesh(rigs.helipad[0], this.previewGhostMat);
    this.previewBarracks.visible = this.previewArmory.visible = this.previewHelipad.visible = false;
    this.previewGroup.add(this.previewBunker, this.previewBarracks, this.previewArmory, this.previewHelipad); this.previewGroup.visible = false; s.add(this.previewGroup);
    this.baseZoneGeo = new T.RingGeometry(BASE_BUILD_R - 0.6, BASE_BUILD_R, 72, 1).rotateX(-Math.PI / 2);
    this.baseZoneRing = new T.Mesh(this.baseZoneGeo, new T.MeshBasicMaterial({ color: '#58e078', transparent: true, opacity: 0.45, side: T.DoubleSide, depthWrite: false }));
    this.baseZoneRing.renderOrder = 3; this.baseZoneRing.visible = false; s.add(this.baseZoneRing);
    this.bunkerArcMat = new T.MeshBasicMaterial({ color: COLORS[0], transparent: true, opacity: 0.14, side: T.DoubleSide, depthWrite: false });
    for (let i = 0; i < 18; i++) { const geo = makeArcGeo(), m = new T.Mesh(geo, this.bunkerArcMat); m.renderOrder = 2; m.visible = false; this.bunkerArcs.add(m); this.bunkerArcSlots.push({ m, geo, x: NaN, z: NaN, yaw: NaN }); }
    this.bunkerArcs.visible = false; s.add(this.bunkerArcs);
  }
  rebuildWorld(): void {
    const sharedGeos = new Set<T.BufferGeometry>([...Object.values(props), ...Object.values(rigs).flat()]);
    const disposedGeos = new Set<T.BufferGeometry>(), disposedMats = new Set<T.Material>(), disposedTexs = new Set<T.Texture>();
    this.worldGroup.traverse((obj) => {
      const geo = (obj as { geometry?: T.BufferGeometry }).geometry;
      if (geo && !sharedGeos.has(geo) && !disposedGeos.has(geo)) { disposedGeos.add(geo); geo.dispose(); }
      const mat = (obj as { material?: T.Material | T.Material[] }).material;
      const mats = Array.isArray(mat) ? mat : mat ? [mat] : [];
      for (const m of mats) {
        if (disposedMats.has(m)) continue;
        for (const key of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'alphaMap', 'bumpMap', 'aoMap'] as const) {
          const tex = (m as unknown as Record<string, unknown>)[key];
          if (tex instanceof T.Texture && !disposedTexs.has(tex)) { disposedTexs.add(tex); tex.dispose(); }
        }
        disposedMats.add(m); m.dispose();
      }
      if (obj instanceof T.InstancedMesh) obj.dispose();
    });
    this.worldGroup.clear();
    this.flags.length = 0; this.scarList.length = 0; this.corpses.length = 0; this.flying.length = 0; this.tr.length = 0; this.puffs.length = 0; this.waves.length = 0; this.pings.length = 0; this.casingList.length = 0; this.disp.clear();
    for (const sl of this.bunkerArcSlots) { sl.x = sl.z = sl.yaw = NaN; sl.m.visible = false; }
    this.previewLast.x = this.previewLast.z = this.previewLast.yaw = NaN;
    this.baseZoneLast.x = this.baseZoneLast.z = NaN; if (this.baseZoneRing) this.baseZoneRing.visible = false;
    this.terrain(); this.plants(rng(11)); this.places();
  }
  private terrain() {
    const idMap = currentMap.id, wg = this.worldGroup;
    const g = new T.PlaneGeometry(GN * CELL, GN * CELL, GN, GN).rotateX(-Math.PI / 2), p = g.attributes.position, col = new Float32Array(p.count * 3), a = new T.Color();
    const img = this.mapImg ?? (this.mapImg = document.createElement('canvas')); img.width = img.height = 170; const x2 = img.getContext('2d')!, id = x2.createImageData(170, 170);
    const dirt = new T.Color('#b58a56'), mud = new T.Color('#8a7b4c'), g1 = new T.Color('#6ea63a'), g2 = new T.Color('#95c04a'), g3 = new T.Color('#3f8340');
    const oakA = new T.Color('#c9965c'), oakB = new T.Color('#b88248'), oakC = new T.Color('#d4a36a'), oakSeam = new T.Color('#7a4f28'), linen = new T.Color('#efe4cc'), wetWood = new T.Color('#52321c'), oakRim = new T.Color('#5c391e'), crumbPad = new T.Color('#c4935a');
    const deskA = new T.Color('#4a3e36'), deskB = new T.Color('#3d332c'), matCol = new T.Color('#242a34'), stBlue = new T.Color('#3f86ff'), stTeal = new T.Color('#2bd69c'), coaster = new T.Color('#d8c7a7'), coasterRim = new T.Color('#7aa3c4'), deskWet = new T.Color('#1f3b35'), deskRim = new T.Color('#262a31');
    const shade = (x: number, z: number, y: number) => {
      if (idMap === 'kitchen') {
        const pIdx = Math.floor(z / 16);
        a.copy(pIdx & 1 ? oakB : oakA);
        if (((pIdx * 7) & 3) === 0) a.lerp(oakC, 0.7);
        a.lerp(oakC, 0.14 * (0.5 + 0.5 * Math.sin(x * 0.08 + pIdx * 1.7)));
        const seamZ = Math.abs(z - Math.round(z / 16) * 16);
        if (seamZ < 0.95) a.lerp(oakSeam, (1 - seamZ / 0.95) * 0.58);
        let pm = 0; for (const q of POINTS) pm = Math.max(pm, 1 - Math.max(0, Math.hypot(x - q.x, z - q.z) - 9.2) / 3.8);
        if (pm > 0) a.lerp(linen, Math.min(1, pm) * 0.8);
        let bd = 0; for (const q of BASES) bd = Math.max(bd, 1 - Math.max(0, Math.hypot(x - q.x, z - q.z) - 13) / 7);
        if (bd > 0) a.lerp(dirt, Math.min(1, bd) * 0.55);
        let hd = 0; for (const q of HILLS) hd = Math.max(hd, 1 - Math.max(0, Math.hypot(x - q.x, z - q.z) - 5.5) / 5.5);
        if (hd > 0) a.lerp(crumbPad, Math.min(1, hd) * 0.5);
        if (y < 0.3) a.lerp(wetWood, Math.min(1, (0.3 - y) * 0.95));
        const edge = Math.max(Math.abs(x), Math.abs(z)) - (EDGE - 1);
        if (edge > 0) a.lerp(oakRim, Math.min(1, edge / 9) * 0.82);
        return a;
      }
      if (idMap === 'desk') {
        const grain = 0.5 + 0.5 * Math.sin(z * 0.22 + Math.sin(x * 0.06) * 1.5);
        a.copy(deskA).lerp(deskB, grain * 0.72);
        const ax = Math.abs(x), az = Math.abs(z);
        if (ax < 52 && az < 34) {
          a.copy(matCol);
          const ex = 52 - ax, ez = 34 - az, edgeD = Math.min(ex, ez);
          if (edgeD < 2.2) {
            const per = ex < ez ? z : x;
            a.lerp(Math.floor(per / 4) & 1 ? stTeal : stBlue, (1 - edgeD / 2.2) * 0.72);
          }
        }
        let cp = 0; for (const q of POINTS) { const dist = Math.hypot(x - q.x, z - q.z); cp = Math.max(cp, 1 - Math.max(0, dist - 8.6) / 2.6); }
        if (cp > 0) a.lerp(coaster, Math.min(1, cp) * 0.72);
        for (const q of POINTS) { const ringD = Math.abs(Math.hypot(x - q.x, z - q.z) - 9.8); if (ringD < 1.1) a.lerp(coasterRim, (1 - ringD / 1.1) * 0.55); }
        let bd = 0; for (const q of BASES) bd = Math.max(bd, 1 - Math.max(0, Math.hypot(x - q.x, z - q.z) - 13) / 7);
        if (bd > 0) a.lerp(dirt, Math.min(1, bd) * 0.32);
        let hd = 0; for (const q of HILLS) hd = Math.max(hd, 1 - Math.max(0, Math.hypot(x - q.x, z - q.z) - 5.5) / 5.5);
        if (hd > 0) a.lerp(crumbPad, Math.min(1, hd) * 0.4);
        if (y < 0.3) a.lerp(deskWet, Math.min(1, (0.3 - y) * 0.9));
        const edge = Math.max(ax, az) - (EDGE - 1);
        if (edge > 0) a.lerp(deskRim, Math.min(1, edge / 9) * 0.85);
        return a;
      }
      const n = Math.sin(x * 0.13 + 2) * Math.cos(z * 0.11) + 0.5 * Math.sin(x * 0.37 + z * 0.29), f = Math.sin(x * 1.3) * Math.sin(z * 1.1) * 0.5 + 0.5; a.copy(g1).lerp(n > 0 ? g2 : g3, Math.min(1, Math.abs(n) * 0.7)); let d = 0; for (const q of POINTS) d = Math.max(d, 1 - Math.max(0, Math.hypot(x - q.x, z - q.z) - 7) / 6); for (const q of BASES) d = Math.max(d, 1 - Math.max(0, Math.hypot(x - q.x, z - q.z) - 13) / 7);
      for (const b of BASES) for (const q of POINTS) if (Math.sign(b.x) === Math.sign(q.x) || q.x === 0) { const dx = q.x - b.x, dz = q.z - b.z, t = Math.max(0, Math.min(1, ((x - b.x) * dx + (z - b.z) * dz) / (dx * dx + dz * dz))), w = Math.sin(t * 9 + q.z) * 4 * Math.sin(t * 3.14); d = Math.max(d, 0.8 - Math.max(0, Math.hypot(x - b.x - dx * t, z - b.z - dz * t + w) - 1.6) / 3); } a.lerp(dirt, Math.max(0, Math.min(1, d * (0.7 + f * 0.35)))); if (y < 0.3) a.lerp(mud, Math.min(1, (0.3 - y) * 1.1)); return a;
    };
    for (let i = 0; i < p.count; i++) { p.setY(i, GRID[i]); const x = p.getX(i), z = p.getZ(i); shade(x, z, GRID[i]); col.set([a.r, a.g, a.b], i * 3); } g.setAttribute('color', new T.BufferAttribute(col, 3)); g.computeVertexNormals();
    const waterCol = new T.Color(currentMap.waterColor);
    for (let j = 0; j < 170; j++) for (let i = 0; i < 170; i++) { const x = (i / 170 - 0.5) * EDGE * 2, z = (j / 170 - 0.5) * EDGE * 2, y = ground(x, z); shade(x, z, y); if (y < WATER) a.copy(waterCol); const l = 0.8 + (ground(x - 1.5, z) - ground(x + 1.5, z)) * 0.12; const b = a.clone().multiplyScalar(l).convertLinearToSRGB(); id.data.set([b.r * 255, b.g * 255, b.b * 255, 255], (j * 170 + i) * 4); } x2.putImageData(id, 0, 0);
    let tx: T.CanvasTexture, rough = 1, envInt = 0.5;
    if (idMap === 'kitchen') { tx = makeWoodTex(); rough = 0.62; envInt = 0.65; }
    else if (idMap === 'desk') { tx = makeDeskMatTex(); rough = 0.72; envInt = 0.55; }
    else {
      const k = document.createElement('canvas'); k.width = k.height = 256; const c = k.getContext('2d')!, rr = rng(4); c.fillStyle = '#dedede'; c.fillRect(0, 0, 256, 256); for (let i = 0; i < 2600; i++) { const v = 175 + rr() * 80; c.fillStyle = `rgba(${v},${v},${v * 0.95},.5)`; c.beginPath(); c.ellipse(rr() * 256, rr() * 256, 1 + rr() * 5, 1 + rr() * 2, rr() * 6, 0, 7); c.fill(); }
      tx = new T.CanvasTexture(k); tx.wrapS = tx.wrapT = T.RepeatWrapping; tx.repeat.set(38, 38); tx.colorSpace = T.SRGBColorSpace; tx.anisotropy = 8;
    }
    const m = new T.Mesh(g, new T.MeshStandardMaterial({ vertexColors: true, map: tx, roughness: rough, envMapIntensity: envInt })); m.receiveShadow = true; wg.add(m);
    if (idMap === 'desk') {
      const stitch = makeDeskBorder();
      wg.add(stitch);
    }
    const N = 128, dat = new Uint8Array(N * N * 4); const hh = (i: number, j: number) => { const u = (i / N) * 6.2832, v = (j / N) * 6.2832; return Math.sin(u * 3 + Math.sin(v * 2)) + Math.sin(v * 4 + Math.cos(u * 3)) + 0.6 * Math.sin(u * 7 + v * 5); }; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) dat.set([128 + (hh(i - 1, j) - hh(i + 1, j)) * 60, 128 + (hh(i, j - 1) - hh(i, j + 1)) * 60, 235, 255], (j * N + i) * 4); const nt = new T.DataTexture(dat, N, N); nt.wrapS = nt.wrapT = T.RepeatWrapping;
    const isGarden = idMap === 'garden';
    nt.repeat.set(isGarden ? 5 : 16, isGarden ? 26 : 16); nt.magFilter = T.LinearFilter; nt.minFilter = T.LinearMipmapLinearFilter; nt.generateMipmaps = true; nt.needsUpdate = true;
    this.water = new T.MeshStandardMaterial({
      color: currentMap.waterColor, roughness: isGarden ? 0.07 : 0.05, transparent: true,
      opacity: idMap === 'kitchen' ? 0.88 : idMap === 'desk' ? 0.84 : 0.78,
      normalMap: nt, normalScale: new T.Vector2(isGarden ? 0.35 : 0.17, isGarden ? 0.35 : 0.17),
      envMapIntensity: isGarden ? 2.2 : 2.35,
      emissive: idMap === 'desk' ? new T.Color('#134c3a') : new T.Color('#000000'),
      emissiveIntensity: idMap === 'desk' ? 0.18 : 0,
    });
    const wm = new T.Mesh(new T.PlaneGeometry(isGarden ? 60 : 240, isGarden ? 260 : 240).rotateX(-Math.PI / 2), this.water); wm.position.y = WATER; wm.receiveShadow = true; wg.add(wm);
  }
  private plants(r: () => number) {
    const wg = this.worldGroup, idMap = currentMap.id, mat = this.sway(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, side: T.DoubleSide }), 0.0022), hard = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.42 });
    const sinkY = idMap === 'garden' ? -0.25 : -0.1;
    for (const k of Object.keys(props)) { const l = PROPS.filter((p) => p.k === k); if (!l.length) continue; const m = new T.InstancedMesh(props[k], k === 'fern' || k === 'daisy' ? mat : hard, l.length); l.forEach((p, i) => { const tilt = k === 'pencil' ? 0.12 : k === 'rock' ? 0.1 : 0.03; m.setMatrixAt(i, m4.compose(ps.set(p.x, ground(p.x, p.z) + sinkY, p.z), q4.setFromEuler(eu.set((p.v - 0.5) * tilt * 2, p.yaw, tilt * (0.5 - p.v))), sc.set(p.s, p.h / PROP_H[k], p.s))); m.setColorAt(i, k === 'fern' ? new T.Color().setHSL(0.2 + p.v * 0.1, 0.35, 0.82) : k === 'mushroom' && p.v > 0.6 ? new T.Color('#ffc890') : WHITE); }); m.castShadow = m.receiveShadow = true; m.computeBoundingSphere(); wg.add(m); }
    const addFrame = (wIn: number, wOut: number, yBot: number, yTop: number, fm: T.Material) => {
      const th = wOut - wIn, h = yTop - yBot, yc = (yBot + yTop) * 0.5, off = wIn + th * 0.5;
      const gNS = new T.BoxGeometry(wOut * 2, h, th), gEW = new T.BoxGeometry(th, h, wIn * 2);
      for (const s of [-1, 1]) {
        const ns = new T.Mesh(gNS, fm); ns.position.set(0, yc, s * off); ns.receiveShadow = true; ns.castShadow = true;
        const ew = new T.Mesh(gEW, fm); ew.position.set(s * off, yc, 0); ew.receiveShadow = true; ew.castShadow = true;
        wg.add(ns, ew);
      }
    };
    if (idMap === 'garden') {
      const grass = this.sway(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: T.DoubleSide, envMapIntensity: 0.5 }), 0.06), tufts = [tuft(6, 1.15, 0.09, 0.55, 2), tuft(5, 1.6, 0.11, 0.5, 8)], CH = 7, spots: [number, number][][] = Array.from({ length: CH * CH }, () => []);
      for (let i = 0; i < 17000; i++) { const x = (r() * 2 - 1) * 112, z = (r() * 2 - 1) * 112, y = ground(x, z); if (y < 0.1 || POINTS.some((p) => Math.hypot(p.x - x, p.z - z) < 8 + r() * 3) || BASES.some((p) => Math.hypot(p.x - x, p.z - z) < 14)) continue; if (Math.sin(x * 0.16) * Math.cos(z * 0.14) + Math.sin(x * 0.05 + z * 0.06) + r() * 1.5 < 0.1) continue; const c = (v: number) => Math.min(CH - 1, Math.floor(((v + 112) / 224) * CH)); spots[c(z) * CH + c(x)].push([x, z]); }
      const col = new T.Color(); spots.forEach((l, ci) => { if (!l.length) return; const m = new T.InstancedMesh(tufts[ci % 2], grass, l.length); l.forEach(([x, z], i) => { const k = 0.7 + r() * 0.65; m.setMatrixAt(i, m4.compose(ps.set(x, ground(x, z) - 0.05, z), q4.setFromEuler(eu.set(0, r() * 6.28, 0)), sc.set(k, k * (0.8 + r() * 0.5), k))); m.setColorAt(i, col.setHSL(0.22 + r() * 0.07, 0.55, 0.36 + r() * 0.14)); }); m.receiveShadow = true; m.computeBoundingSphere(); wg.add(m); });
      // the lawn that walls the garden in, and the fence beyond it
      const rim = new T.InstancedMesh(tuft(5, 15, 0.75, 2.4, 21), this.sway(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, side: T.DoubleSide }), 0.0012), 620); for (let i = 0; i < 620; i++) { const side = i % 4, t = (r() * 2 - 1) * 122, o = EDGE + 3 + r() * 15, x = side < 2 ? t : side === 2 ? o : -o, z = side < 2 ? (side ? o : -o) : t, k = 0.7 + r() * 0.7; rim.setMatrixAt(i, m4.compose(ps.set(x, ground(x, z) - 0.5, z), q4.setFromEuler(eu.set(0, r() * 6.28, 0)), sc.set(k, k, k))); rim.setColorAt(i, col.setHSL(0.24 + r() * 0.08, 0.55, 0.3 + r() * 0.14)); } rim.castShadow = true; rim.frustumCulled = false; wg.add(rim);
      const sh = new T.Shape(); sh.moveTo(-4.6, 0); sh.lineTo(4.6, 0); sh.lineTo(4.6, 66); sh.lineTo(0, 73); sh.lineTo(-4.6, 66); const plank = new T.ExtrudeGeometry(sh, { depth: 1.5, bevelSize: 0.3, bevelThickness: 0.3, bevelSegments: 1 }), fence = new T.InstancedMesh(plank, new T.MeshStandardMaterial({ roughness: 0.9 }), 120); let n = 0; for (let side = 0; side < 4; side++) for (let i = 0; i < 30; i++) { const t = (i - 14.5) * 10.3, a = (side * Math.PI) / 2; fence.setMatrixAt(n, m4.compose(ps.set(Math.cos(a) * t + Math.sin(a) * 152, -4 + r() * 2, -Math.sin(a) * t + Math.cos(a) * 152), q4.setFromEuler(eu.set(0, a + Math.PI, (r() - 0.5) * 0.015)), sc.set(1, 1, 1))); fence.setColorAt(n++, col.setHSL(0.075 + r() * 0.015, 0.42, 0.42 + r() * 0.1)); } fence.frustumCulled = false; wg.add(fence);
      const lawn = new T.Mesh(new T.RingGeometry(118, 330, 40).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ color: '#4f8a38', roughness: 1 })); lawn.position.y = 6; wg.add(lawn);
    } else if (idMap === 'kitchen') {
      // chunky dark-oak table edge bevel, apron, and legs
      const oakBevel = new T.MeshStandardMaterial({ color: '#5c391e', roughness: 0.54, envMapIntensity: 0.6 });
      const oakCap = new T.MeshStandardMaterial({ color: '#472a15', roughness: 0.48, envMapIntensity: 0.65 });
      const oakApron = new T.MeshStandardMaterial({ color: '#382010', roughness: 0.68, envMapIntensity: 0.45 });
      addFrame(114.5, 118, 9.5, 14.4, oakBevel);
      addFrame(116.5, 131, 14.0, 17.2, oakCap);
      addFrame(124, 129, -8, 15.6, oakApron);
      const legGeo = new T.BoxGeometry(12, 24, 12);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        const leg = new T.Mesh(legGeo, oakApron); leg.position.set(sx * 116, 4, sz * 116); leg.receiveShadow = true; wg.add(leg);
      }
      // warm tiled kitchen floor below
      const floor = new T.Mesh(new T.PlaneGeometry(560, 560).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ map: makeTileTex(), roughness: 0.72, envMapIntensity: 0.45 }));
      floor.position.y = -8; floor.receiveShadow = true; wg.add(floor);
      // sunlit distant kitchen walls with wood wainscoting
      const wallMat = new T.MeshStandardMaterial({ color: '#eadfce', roughness: 0.92, envMapIntensity: 0.25 });
      const wainMat = new T.MeshStandardMaterial({ color: '#c4ab8a', roughness: 0.78, envMapIntensity: 0.35 });
      const wGeo = new T.BoxGeometry(472, 96, 6), wBand = new T.BoxGeometry(466, 26, 4);
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2, w = new T.Mesh(wGeo, wallMat), b = new T.Mesh(wBand, wainMat);
        w.position.set(Math.sin(a) * 234, 40, Math.cos(a) * 234); w.rotation.y = a;
        b.position.set(Math.sin(a) * 230, 5, Math.cos(a) * 230); b.rotation.y = a;
        wg.add(w, b);
      }
      // stylized giant wooden chair backs beyond each edge
      const chairMat = new T.MeshStandardMaterial({ color: '#6b4426', roughness: 0.62, envMapIntensity: 0.5 });
      const stileGeo = new T.BoxGeometry(7, 74, 6), crestGeo = new T.BoxGeometry(68, 11, 6.5), railGeo = new T.BoxGeometry(62, 5, 5), slatGeo = new T.BoxGeometry(6, 42, 3.5), seatGeo = new T.BoxGeometry(70, 6, 42);
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2, ch = new T.Group();
        ch.position.set(Math.sin(a) * 168, -8, Math.cos(a) * 168); ch.rotation.y = a + Math.PI;
        const lSt = new T.Mesh(stileGeo, chairMat); lSt.position.set(-29, 37, 0);
        const rSt = new T.Mesh(stileGeo, chairMat); rSt.position.set(29, 37, 0);
        const crest = new T.Mesh(crestGeo, chairMat); crest.position.set(0, 71, 0);
        const rail = new T.Mesh(railGeo, chairMat); rail.position.set(0, 26, 0);
        const seat = new T.Mesh(seatGeo, chairMat); seat.position.set(0, 12, 18);
        ch.add(lSt, rSt, crest, rail, seat);
        for (const sx of [-14, 0, 14]) { const sl = new T.Mesh(slatGeo, chairMat); sl.position.set(sx, 48, 0); ch.add(sl); }
        wg.add(ch);
      }
    } else {
      // sleek dark desk edge trim with subtle glowing accent strip
      const trimMat = new T.MeshStandardMaterial({ color: '#1e232b', roughness: 0.44, metalness: 0.35, envMapIntensity: 0.7 });
      const lipMat = new T.MeshStandardMaterial({ color: '#272e38', roughness: 0.36, metalness: 0.42, envMapIntensity: 0.8 });
      const accentMat = new T.MeshStandardMaterial({ color: '#3f86ff', emissive: '#1e4a96', emissiveIntensity: 0.55, roughness: 0.3 });
      addFrame(114.5, 118, 9.5, 14.4, lipMat);
      addFrame(116.5, 131, 14.0, 17.2, trimMat);
      addFrame(124, 129, -12, 15.6, trimMat);
      addFrame(115.2, 116.2, 14.3, 14.8, accentMat);
      // giant widescreen monitor silhouette rising beyond the -Z edge
      const bezelMat = new T.MeshStandardMaterial({ color: '#141820', roughness: 0.34, metalness: 0.42, envMapIntensity: 0.8 });
      const standMat = new T.MeshStandardMaterial({ color: '#202630', roughness: 0.4, metalness: 0.5 });
      const base = new T.Mesh(new T.BoxGeometry(76, 4.5, 30), standMat); base.position.set(0, -9.75, -156);
      const neck = new T.Mesh(new T.BoxGeometry(18, 52, 8), standMat); neck.position.set(0, 17, -156);
      const bezel = new T.Mesh(new T.BoxGeometry(206, 90, 5.5), bezelMat); bezel.position.set(0, 57, -148);
      const screen = new T.Mesh(new T.PlaneGeometry(194, 78), new T.MeshBasicMaterial({ map: makeMonitorTex(), fog: false })); screen.position.set(0, 57.5, -145.1);
      const led = new T.Mesh(new T.BoxGeometry(3.2, 1.0, 0.8), new T.MeshBasicMaterial({ color: '#2bd69c', fog: false })); led.position.set(88, 14.4, -145.1);
      const halo = new T.Mesh(new T.PlaneGeometry(250, 128), new T.MeshBasicMaterial({ map: makeMonitorGlowTex(), transparent: true, blending: T.AdditiveBlending, depthWrite: false, fog: false })); halo.position.set(0, 57, -151.6);
      wg.add(base, neck, bezel, screen, led, halo);
      // dark room floor & subtle backdrop walls
      const floor = new T.Mesh(new T.PlaneGeometry(600, 600).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ color: '#151820', roughness: 0.94, envMapIntensity: 0.2 }));
      floor.position.y = -12; wg.add(floor);
      const wallMat = new T.MeshStandardMaterial({ color: '#1b202b', roughness: 0.95, envMapIntensity: 0.15 });
      const baseBoard = new T.MeshStandardMaterial({ color: '#12151c', roughness: 0.85, envMapIntensity: 0.2 });
      const wGeo = new T.BoxGeometry(478, 150, 6), bbGeo = new T.BoxGeometry(472, 12, 4);
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2, w = new T.Mesh(wGeo, wallMat), b = new T.Mesh(bbGeo, baseBoard);
        w.position.set(Math.sin(a) * 238, 63, Math.cos(a) * 238); w.rotation.y = a;
        b.position.set(Math.sin(a) * 234, -6, Math.cos(a) * 234); b.rotation.y = a;
        wg.add(w, b);
      }
    }
  }
  private places() {
    const wg = this.worldGroup, flagMat = (c: string) => this.sway(new T.MeshStandardMaterial({ color: c, roughness: 0.6, side: T.DoubleSide }), 0.03);
    const cloth = new T.PlaneGeometry(3.4, 2.1, 10, 4).translate(1.75, 0, 0); const cp = cloth.attributes.position; for (let i = 0; i < cp.count; i++) cp.setZ(i, Math.sin(cp.getX(i) * 2.2) * 0.18 * cp.getX(i) * 0.4); cloth.computeVertexNormals(); const pole = new T.CylinderGeometry(0.11, 0.14, 11, 8).translate(0, 5.5, 0), steel = new T.MeshStandardMaterial({ color: '#e8e2cf', roughness: 0.4 });
    for (const p of POINTS) { const y = ground(p.x, p.z), po = new T.Mesh(pole, steel); po.position.set(p.x, y, p.z); po.castShadow = true; const c = new T.Mesh(cloth, flagMat('#f1ead6')); c.position.set(p.x, y + 9.6, p.z); c.castShadow = true; const rg = new T.RingGeometry(9.6, 10, 72, 1).rotateX(-Math.PI / 2), rp = rg.attributes.position; for (let i = 0; i < rp.count; i++) rp.setY(i, ground(p.x + rp.getX(i), p.z + rp.getZ(i)) + 0.14); const ring = new T.Mesh(rg, new T.MeshBasicMaterial({ color: '#fff', transparent: true, opacity: 0.85, side: T.DoubleSide, depthWrite: false })); ring.position.set(p.x, 0, p.z); wg.add(po, c, ring); this.flags.push({ cloth: c, ring, h: 0 }); }
    BASES.forEach((b, t) => { const m = new T.Mesh(fort(), trim(new T.MeshStandardMaterial({ vertexColors: true, color: COLORS[t], roughness: 0.38 }), COLORS[t])); m.position.set(b.x, ground(b.x, b.z), b.z); m.rotation.y = t ? Math.PI : 0; m.castShadow = m.receiveShadow = true; const po = new T.Mesh(pole, steel), c = new T.Mesh(cloth, flagMat(COLORS[t])), x = b.x + (t ? 8 : -8); po.position.set(x, 4, b.z + 5); c.position.set(x, 13.6, b.z + 5); po.castShadow = true; wg.add(m, po, c); });
  }

  // ---- drawing bodies
  private put(rig: string, i: number, m: T.Matrix4, c: T.Color) { const p = this.parts[rig][i]; if (p.n >= p.m.instanceMatrix.count) return; p.m.setMatrixAt(p.n, m); p.m.setColorAt(p.n++, c); }
  private local(base: T.Matrix4, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) { return mB.multiplyMatrices(base, mA.compose(ps.set(x, y, z), q4.setFromEuler(eu.set(rx, ry, rz, 'YXZ')), sc.set(1, 1, 1))); }
  private figure(k: K, team: number, hero: boolean, w: number, d: Disp, base: T.Matrix4, t: number) {
    const c = TEAM[team], s = Math.sin(d.ph) * d.mv;
    if (k === K.Rifle || k === K.Hero) { this.put(hero ? 'hero' : 'soldier', 0, this.local(base, 0, Math.abs(Math.cos(d.ph)) * 0.08 * d.mv, 0, 0.1 * d.mv), c); const g: [string, number] = w === 1 ? ['bazooka', 0] : w === 2 ? ['flamer', 0] : [hero ? 'hero' : 'soldier', 1]; this.put(g[0], g[1], this.local(base, 0, 1.38 + Math.abs(Math.cos(d.ph)) * 0.08 * d.mv, -d.kick * 0.12, -d.pitch + (d.mv > 0.5 && !hero && d.kick <= 0 ? 0.25 : 0)), c); this.put(hero ? 'hero' : 'soldier', 2, this.local(base, 0.15, 0.88, 0, s * 0.85), c); this.put(hero ? 'hero' : 'soldier', 3, this.local(base, -0.15, 0.88, 0, -s * 0.85), c); }
    else if (k === K.Mortar) this.put('mortar', 0, this.local(base, 0, Math.abs(s) * 0.12 - d.kick * 0.1, 0), c);
    else if (k === K.Tank) { this.put('tank', 0, this.local(base, 0, Math.abs(s) * 0.03, 0, -d.kick * 0.03), c); this.put('tank', 1, this.local(base, 0, 0, -d.kick * 0.25, 0, d.aim - d.yaw), c); }
    else if (k === K.Heli) { this.put('heli', 0, this.local(base, 0, 0, 0, d.mv * 0.2, 0, Math.sin(t * 1.7 + d.x) * 0.05), c); this.put('heli', 1, this.local(base, 0, 1.75, 0.1 + d.mv * 0.3, d.mv * 0.2, t * 26), c); this.put('heli', 2, this.local(base, 0.16, 0.95 + d.mv * 0.8, -4.1, t * 30), c); }
    else if (k === K.Bunker) { this.put('bunker', 0, this.local(base, 0, 0, 0), c); this.put('bunker', 1, this.local(base, 0, 0, -d.kick * 0.14, 0, d.aim - d.yaw), c); }
    else if (k === K.Barracks) this.put('barracks', 0, this.local(base, 0, 0, 0), c);
    else if (k === K.Armory) this.put('armory', 0, this.local(base, 0, 0, 0), c);
    else if (k === K.Helipad) this.put('helipad', 0, this.local(base, 0, 0, 0), c);
    else if (k === K.Ant || k === K.Beetle) { const r = k === K.Ant ? 'ant' : currentMap.bugStyle === 'indoor' ? 'cockroach' : 'beetle'; this.put(r, 0, this.local(base, 0, Math.abs(s) * 0.06, d.atk * 0.5, -d.atk * 0.35), WHITE); this.put(r, 1, this.local(base, 0, 0, 0, 0, s * 0.3, 0.04), WHITE); this.put(r, 2, this.local(base, 0, 0, 0, 0, -s * 0.3, -0.04), WHITE); }
    else if (k === K.Wasp) { const r = currentMap.bugStyle === 'indoor' ? 'fly' : 'wasp', f = Math.sin(t * 70 + d.x) * 0.9; this.put(r, 0, this.local(base, 0, Math.sin(t * 4 + d.z) * 0.2, d.atk * 0.6, 0.25 - d.atk), WHITE); this.put(r, 1, this.local(base, 0, 0.3, 0, 0, 0, f), WHITE); this.put(r, 2, this.local(base, 0, 0.3, 0, 0, Math.PI, f), WHITE); }
    else if (k === K.Hill) this.put(currentMap.bugStyle === 'indoor' ? 'crumbNest' : 'hill', 0, this.local(base, 0, -0.3, 0), WHITE);
  }
  private slope(x: number, z: number, yaw: number, r: number) { const s = Math.sin(yaw), c = Math.cos(yaw); return [-Math.atan2(ground(x + s * r, z + c * r) - ground(x - s * r, z - c * r), 2 * r), -Math.atan2(ground(x - c * r, z + s * r) - ground(x + c * r, z - s * r), 2 * r)]; }

  // ---- effects
  puff(x: number, y: number, z: number, n: number, sp: number, s: number, life: number, c: string, glow: boolean, g = 0, up = 0) { const col = new T.Color(c); for (let i = 0; i < n && this.puffs.length < 1100; i++) { const a = Math.random() * 6.28, e = Math.random() * 2 - 1, v = sp * (0.3 + Math.random() * 0.7), q = Math.sqrt(1 - e * e); this.puffs.push({ x, y, z, vx: Math.sin(a) * q * v, vy: e * v + up, vz: Math.cos(a) * q * v, t: 0, life: life * (0.6 + Math.random() * 0.6), s: s * (0.6 + Math.random() * 0.7), g, c: col, glow }); } }
  ping(x: number, z: number) { this.pings.push({ x, z, t: 0 }); }
  setBuildPreview(p: { k: K; x: number; z: number; yaw: number; valid: boolean; base?: { x: number; z: number } } | null): void {
    if (!p) { this.previewGroup.visible = false; this.baseZoneRing.visible = false; return; }
    const gy = ground(p.x, p.z), col = p.valid ? '#58e078' : '#ff4e42', isBunk = p.k === K.Bunker;
    this.previewGroup.position.set(p.x, gy, p.z); this.previewGroup.rotation.y = p.yaw;
    this.previewGhostMat.color.set(col);
    this.previewBunker.visible = isBunk;
    this.previewBarracks.visible = p.k === K.Barracks;
    this.previewArmory.visible = p.k === K.Armory;
    this.previewHelipad.visible = p.k === K.Helipad;
    if (isBunk) {
      this.previewArcMat.color.set(col); this.previewLineMat.color.set(col);
      if (!(Math.hypot(p.x - this.previewLast.x, p.z - this.previewLast.z) < 0.05 && Math.abs(p.yaw - this.previewLast.yaw) < 0.005)) {
        this.previewLast = { x: p.x, z: p.z, yaw: p.yaw };
        liftArc(this.previewArcGeo.attributes.position as T.BufferAttribute, p.x, p.z, gy, p.yaw, 0.24);
        liftArc(this.previewLineGeo.attributes.position as T.BufferAttribute, p.x, p.z, gy, p.yaw, 0.28);
      }
    }
    if (isBuilding(p.k) && p.base) {
      this.baseZoneRing.position.set(p.base.x, 0, p.base.z);
      if (!(Math.hypot(p.base.x - this.baseZoneLast.x, p.base.z - this.baseZoneLast.z) < 0.05)) {
        this.baseZoneLast.x = p.base.x; this.baseZoneLast.z = p.base.z;
        const rp = this.baseZoneGeo.attributes.position as T.BufferAttribute;
        for (let i = 0; i < rp.count; i++) rp.setY(i, ground(p.base.x + rp.getX(i), p.base.z + rp.getZ(i)) + 0.22);
        rp.needsUpdate = true;
      }
      this.baseZoneRing.visible = true;
    } else this.baseZoneRing.visible = false;
    this.previewGroup.visible = true;
  }
  setBunkerPreview(p: { x: number; z: number; yaw: number; valid: boolean } | null) { this.setBuildPreview(p ? { k: K.Bunker, ...p } : null); }
  muzzleAt(sim: Sim, id: number) { const b = sim.bodies.get(id), d = this.disp.get(b?.hero?.ride || id); if (!b || !d) return null; const u = b.hero?.ride ? sim.bodies.get(b.hero.ride) : b, k = u?.k, a = d.aim, s = Math.sin(a), c = Math.cos(a), f = k === K.Tank ? 3.6 : k === K.Heli ? 1.8 : k === K.Bunker ? 1.9 : 1.15; return new V(d.x + s * f - (k === K.Rifle || k === K.Hero ? c * 0.07 : 0), d.y + (k === K.Tank ? 1.95 : k === K.Heli ? -0.6 : k === K.Bunker ? 1.42 : 1.38 + d.pitch * 0.6), d.z + c * f + (k === K.Rifle || k === K.Hero ? s * 0.07 : 0)); }
  tracer(a: T.Vector3, b: T.Vector3, team: number) { if (this.tr.length < 300) this.tr.push({ a, b, t: 0, c: new T.Color(team === 0 ? '#9fd4ff' : '#ffd27a') }); }
  events(sim: Sim, ev: Ev[], mine: number) {
    if (mine > 0) this.lastMeId = mine;
    const myTeam = mine >= 0 ? sim.bodies.get(mine)?.team ?? -1 : -1;
    for (const e of ev as any[]) switch (e[0]) {
      case 's': {
        if (e[1] === mine) { if (e[5]) this.puff(e[2], e[3], e[4], 2, 3, 0.35, 0.22, '#ffd88a', true); break; }
        const to = new V(e[2], e[3], e[4]), b = sim.bodies.get(e[1]), m = this.muzzleAt(sim, e[1]);
        if (b && m && myTeam >= 0 && b.team !== myTeam) {
          const sx = to.x - m.x, sy = to.y - m.y, sz = to.z - m.z, l2 = sx * sx + sy * sy + sz * sz;
          if (l2 > 36) {
            const cp = this.cam.position, t = Math.max(0, Math.min(1, ((cp.x - m.x) * sx + (cp.y - m.y) * sy + (cp.z - m.z) * sz) / l2));
            const cx = m.x + sx * t, cy = m.y + sy * t, cz = m.z + sz * t;
            if (Math.hypot(cp.x - cx, cp.y - cy, cp.z - cz) < 5.5) this.onFx('whiz', cx, cy, cz);
          }
        }
        this.shot(sim, e[1], to, !!e[5]);
        break;
      }
      case 'g': { const B = BASES[e[1]], a = new V(B.x + (e[1] ? 9 : -9), ground(B.x, B.z) + 4.3, B.z); this.tracer(a, new V(e[2], e[3], e[4]), e[1]); this.onFx('gun', a.x, a.y, a.z); break; }
      case 'f': if (e[1] !== mine) this.flame(sim, e[1], e[2], e[3], e[4]); break;
      case 'p': { const o = e[9] === mine ? this.muzzleAt(sim, mine) : null; this.flying.push({ m: e[1], x: o?.x ?? e[2], y: o?.y ?? e[3], z: o?.z ?? e[4], vx: e[5], vy: e[6], vz: e[7], g: e[8], t: 0 }); const d = this.disp.get(sim.bodies.get(e[9])?.hero?.ride || e[9]); if (d) d.kick = 1; if (e[1] !== 'n') this.puff(e[2], e[3], e[4], 5, 2, 0.8, 0.6, '#e8e2d4', false, -1); this.onFx({ t: 'cannon', m: 'mortar', r: 'rocket', n: 'throw' }[e[1] as string]!, e[2], e[3], e[4]); break; }
      case 'b': { const [, x, y, z, r] = e; this.puff(x, y + 0.4, z, 10, r * 1.6, r * 0.75, 0.35, '#ffa63a', true, 0, 2); this.puff(x, y + 0.4, z, 3, r, r * 1.5, 0.16, '#fff0c0', true); this.puff(x, y + 0.5, z, 14, r * 1.5, 1.5, 1.1, '#8d8376', false, -2, 2.5); this.puff(x, y + 0.3, z, 12, r * 2.6, 0.45, 0.9, '#7b5730', false, 16, 7); this.flash.position.set(x, y + 2, z); this.flash.intensity = 260; if (this.scarList.length >= 70) this.scarList.shift(); this.scarList.push({ x, z, r: Math.max(2.2, r * 1.15), t: 0, life: 42, yaw: Math.random() * 6.283 }); this.waves.push({ x, z, r: 0.4, maxR: Math.max(4.5, r * 2.3), t: 0 }); let bi = -1, bd = 7; this.flying.forEach((f, i) => { const d = Math.hypot(f.x - x, f.z - z); if (d < bd) { bd = d; bi = i; } }); if (bi >= 0) this.flying.splice(bi, 1); const dd = this.cam.position.distanceTo(ps.set(x, y, z)); this.shake = Math.max(this.shake, Math.max(0, 1 - dd / 45) * 0.8); this.onFx('boom', x, y, z, r); break; }
      case 'd': { const [, id, k, team, x, y, z, yaw, how] = e, dp = this.disp.get(id); if (k === K.Hill) { this.puff(x, y + 2, z, 40, 8, 1.6, 1.4, currentMap.bugStyle === 'indoor' ? '#c99a5b' : '#9a6238', false, 12, 6); this.onFx('boom', x, y, z, 6); break; } if (k === K.Bunker) { this.puff(x, y + 1.2, z, 24, 7.5, 1.7, 1.4, '#8d8376', false, -2, 3); this.puff(x, y + 1.2, z, 12, 7, 2.8, 0.45, '#ff9a30', true); this.puff(x, y + 0.6, z, 14, 8, 0.55, 1.0, '#c2a268', false, 16, 6); this.onFx('boom', x, y, z, 6); break; } if (isBuilding(k)) { this.puff(x, y + 1.8, z, 30, 9.5, 2.4, 1.7, '#4a4640', false, -2, 4); this.puff(x, y + 1.8, z, 18, 8.5, 3.6, 0.55, '#ff9a30', true, 0, 2.5); this.puff(x, y + 1.5, z, 6, 4.5, 3.2, 0.22, '#fff0c0', true); this.puff(x, y + 1.0, z, 16, 10, 0.7, 1.2, '#8d8376', false, 16, 7.5); this.puff(x, y + 1.2, z, 14, 9.5, 0.65, 1.15, COLORS[team] ?? '#c2a268', false, 16, 7); this.flash.position.set(x, y + 3, z); this.flash.intensity = 320; if (this.scarList.length >= 70) this.scarList.shift(); this.scarList.push({ x, z, r: 5.5, t: 0, life: 48, yaw: Math.random() * 6.283 }); this.waves.push({ x, z, r: 0.6, maxR: 10, t: 0 }); const dd = this.cam.position.distanceTo(ps.set(x, y, z)); this.shake = Math.max(this.shake, Math.max(0, 1 - dd / 55) * 0.9); this.onFx('boom', x, y, z, 7); break; } if (isBug(k)) { this.puff(x, y + 0.6, z, k === K.Beetle ? 14 : 5, 4, k === K.Beetle ? 0.7 : 0.35, 0.5, k === K.Wasp ? '#ffd23e' : '#9be05a', false, 10, 3); this.onFx('squish', x, y, z, k === K.Beetle ? 1 : 0); } if (isVehicle(k)) { this.puff(x, y + 1, z, 22, 7, 1.8, 1.5, '#4a4640', false, -2, 3); this.puff(x, y + 1, z, 12, 7, 3, 0.45, '#ff9a30', true); this.onFx('boom', x, y, z, 6); } else if (!isBug(k)) this.onFx('crack', x, y, z); const a = Math.random() * 6.28; if (this.corpses.length < 60) this.corpses.push({ k, team, x: dp?.x ?? x, y: dp?.y ?? y, z: dp?.z ?? z, yaw: dp?.yaw ?? yaw, t: 0, vx: how === 1 ? Math.sin(a) * 5 : 0, vy: how === 1 ? 9 : 0, vz: how === 1 ? Math.cos(a) * 5 : 0, how, spin: (Math.random() - 0.5) * 12, hero: k === K.Hero }); break; }
      case 'a': { const d = this.disp.get(e[1]); if (d) { d.atk = 1; this.onFx('bite', d.x, d.y, d.z); } break; }
      case 'new': if (!e[4]) this.onFx('deploy', BASES[e[3]].x, 3, 0, e[3]); break;
    }
  }
  shot(sim: Sim, id: number, to: T.Vector3, hit: boolean) {
    const m = this.muzzleAt(sim, id), b = sim.bodies.get(id); if (!m || !b) return;
    const d = this.disp.get(b.hero?.ride || id); if (d) d.kick = 1;
    this.tracer(m, to, b.team); this.puff(m.x, m.y, m.z, 2, 0.6, 0.75, 0.07, '#ffd070', true); this.puff(to.x, to.y, to.z, hit ? 2 : 3, 3, hit ? 0.35 : 0.22, 0.3, hit ? '#ffe6a8' : '#8a6a3c', hit, hit ? 0 : 9, hit ? 0 : 2);
    if (id === this.lastMeId && b.hero && !b.hero.ride && d) {
      const s = Math.sin(d.aim), c = Math.cos(d.aim), rs = 2.6 + Math.random() * 1.1, fb = -0.3 + (Math.random() - 0.5) * 0.8;
      if (this.casingList.length >= 64) this.casingList.shift();
      this.casingList.push({ x: m.x - s * 0.45, y: m.y - 0.05, z: m.z - c * 0.45, vx: -c * rs + s * fb, vy: 3.2 + Math.random() * 1.1, vz: s * rs + c * fb, rx: Math.random() * 6.28, ry: Math.random() * 6.28, rz: Math.random() * 6.28, spin: 12 + Math.random() * 10, t: 0, bounced: false });
    }
    this.onFx(b.k === K.Bunker || b.k === K.Heli || b.hero?.ride ? 'mg' : 'rifle', m.x, m.y, m.z);
  }
  flame(sim: Sim, id: number, dx: number, dy: number, dz: number) { const m = this.muzzleAt(sim, id); if (!m) return; const c = ['#ffb13a', '#ff7a1c', '#ffe08a']; for (let i = 0; i < 5; i++) { const v = 17 + Math.random() * 6, j = 2.6; this.puffs.push({ x: m.x, y: m.y, z: m.z, vx: dx * v + (Math.random() - 0.5) * j, vy: dy * v + (Math.random() - 0.5) * j + 0.8, vz: dz * v + (Math.random() - 0.5) * j, t: 0, life: 0.45 + Math.random() * 0.22, s: -(0.45 + Math.random() * 0.75), g: -3, c: new T.Color(c[i % 3]), glow: true }); } this.onFx('flame', m.x, m.y, m.z); }

  // ---- the frame
  update(sim: Sim, dt: number, me: Me | null, mode: 'play' | 'command' | 'title', sel: Set<number>) {
    this.lastMeId = me ? me.id : -1;
    const now = (this.time.value += dt), k = 1 - Math.exp(-dt * 17);
    const wp = WEATHER_PRESETS[this.weather], wk = 1 - Math.exp(-dt * 2.4), fog = this.scene.fog as T.Fog;
    this.skyU.uHorizon.value.lerp(tmpC.set(wp.horizon), wk); this.skyU.uZenith.value.lerp(tmpC.set(wp.zenith), wk); this.skyU.uSunCol.value.lerp(tmpC.set(wp.sun), wk);
    this.skyU.uCloudMix.value += (wp.cloudMix - this.skyU.uCloudMix.value) * wk; this.sunOff.lerp(tmpV.set(wp.sunOff[0], wp.sunOff[1], wp.sunOff[2]), wk); this.skyU.uSunDir.value.copy(this.sunOff).normalize();
    fog.color.lerp(tmpC.set(wp.fog), wk); fog.near += (wp.fogNear - fog.near) * wk; fog.far += (wp.fogFar - fog.far) * wk;
    this.hemi.color.lerp(tmpC.set(wp.hemiSky), wk); this.hemi.groundColor.lerp(tmpC.set(wp.hemiGnd), wk); this.hemi.intensity += (wp.hemiInt - this.hemi.intensity) * wk;
    this.sun.color.lerp(tmpC.set(wp.sun), wk); this.sun.intensity += (wp.sunInt - this.sun.intensity) * wk;
    this.r.toneMappingExposure += (wp.exposure - this.r.toneMappingExposure) * wk; this.pollenMat.color.lerp(tmpC.set(wp.pollen), wk);
    for (const r of Object.values(this.parts)) for (const p of r) p.n = 0; let nb = 0, nr = 0, nArc = 0; const bar = (d: Disp, h: number, f: number, w: number, c: T.Color) => { if (nb > 356) return; const y = d.y + h; for (const [ww, off, col] of [[w + 0.14, 0, new T.Color('#16221a')], [w * f, -(w * (1 - f)) / 2, c]] as [number, number, T.Color][]) { ps.set(off, 0, 0).applyQuaternion(this.cam.quaternion); ps.x += d.x; ps.y += y; ps.z += d.z; this.bars.setMatrixAt(nb, m4.compose(ps, this.cam.quaternion, sc.set(ww, ww > w ? 0.4 : 0.24, 1))); this.bars.setColorAt(nb++, col); } };
    const ring = (x: number, z: number, r: number, c: T.Color, y = ground(x, z) + 0.25) => { if (nr < 196) { this.rings.setMatrixAt(nr, m4.compose(ps.set(x, y, z), q4.identity(), sc.set(r, 1, r))); this.rings.setColorAt(nr++, c); } }; const myTeam = me ? sim.bodies.get(me.id)?.team ?? 0 : -1, gold = new T.Color('#fff2b0');
    const showArcs = mode === 'command' && myTeam >= 0; this.bunkerArcs.visible = showArcs; if (showArcs) this.bunkerArcMat.color.set(COLORS[myTeam]);
    for (const b of sim.bodies.values()) {
      let d = this.disp.get(b.id); const ty = b.hero && !b.hero.bot ? b.y : ground(b.x, b.z) + b.alt; if (!d) this.disp.set(b.id, (d = { x: b.x, y: ty, z: b.z, yaw: b.yaw, aim: b.aim, ph: Math.random() * 6, mv: 0, atk: 0, kick: 0, pitch: 0, seen: 0 })); d.seen = now; const mine = me && (b.id === me.id || b.id === me.ride), ox = d.x, oz = d.z;
      if (mine) { d.x = me.x; d.z = me.z; d.y = b.id === me.ride ? ground(me.x, me.z) + (d.y - ground(ox, oz)) + (b.alt - (d.y - ground(ox, oz))) * k : me.y; d.aim = me.yaw; d.pitch = me.pitch; if (b.id === me.id) d.yaw = me.yaw; else { const vx = d.x - ox, vz = d.z - oz; if (Math.hypot(vx, vz) > 0.01) d.yaw = turn(d.yaw, b.k === K.Heli ? me.yaw : Math.atan2(vx, vz), dt * 3); else if (b.k === K.Heli) d.yaw = turn(d.yaw, me.yaw, dt * 3); } }
      else { if (Math.hypot(b.x - d.x, b.z - d.z) > 12) { d.x = b.x; d.z = b.z; d.y = ty; } d.x += (b.x - d.x) * k; d.z += (b.z - d.z) * k; d.y += (ty - d.y) * k; d.yaw = turn(d.yaw, b.yaw, dt * 9); d.aim = turn(d.aim, b.aim, dt * 12); const tg = b.hero ? b.hero.pitch : 0; d.pitch += (tg - d.pitch) * k; }
      const sp = Math.hypot(d.x - ox, d.z - oz) / Math.max(dt, 0.004), big = b.k === K.Beetle ? 0.45 : b.k === K.Ant ? 1.5 : 1; d.mv += (Math.min(1, sp / 4) - d.mv) * Math.min(1, dt * 10); d.ph += sp * dt * 1.5 * big; d.atk = Math.max(0, d.atk - dt * 5); d.kick = Math.max(0, d.kick - dt * (b.k === K.Tank || b.k === K.Mortar ? 3 : 10)); if (b.dead || b.hero?.ride) continue;
      const [px, rz] = b.k === K.Tank || b.k === K.Beetle ? this.slope(d.x, d.z, d.yaw, 2) : [0, 0]; m4.compose(ps.set(d.x, d.y, d.z), q4.setFromEuler(eu.set(px, d.yaw, rz, 'YXZ')), sc.setScalar(b.hero ? 1.1 : b.k === K.Ant ? 0.95 : 1)); const base = m4.clone(); this.figure(b.k, b.team, !!b.hero, b.hero ? b.hero.w : 0, d, base, now);
      if (showArcs && b.k === K.Bunker && b.team === myTeam && nArc < this.bunkerArcSlots.length) {
        const sl = this.bunkerArcSlots[nArc++], gy = ground(d.x, d.z);
        sl.m.position.set(d.x, gy, d.z); sl.m.rotation.y = b.yaw; sl.m.visible = true;
        if (!(Math.hypot(d.x - sl.x, d.z - sl.z) < 0.05 && Math.abs(b.yaw - sl.yaw) < 0.005)) { sl.x = d.x; sl.z = d.z; sl.yaw = b.yaw; liftArc(sl.geo.attributes.position as T.BufferAttribute, d.x, d.z, gy, b.yaw, 0.22); }
      }
      if (b.hero && b.hero.safe > 0) ring(d.x, d.z, 1.4, WHITE); if (sel.has(b.id)) ring(d.x, d.z, DEFS[b.k].r + 0.9, gold); else if (mode === 'command' && b.team === myTeam && !mine) ring(d.x, d.z, DEFS[b.k].r + 0.5, TEAM[b.team]); if (mode === 'command' && b.id === me?.id) ring(d.x, d.z, 2.4 + Math.sin(now * 5) * 0.3, WHITE);
      const full = DEFS[b.k].hp, hurt = b.hp < full * 0.98; if (mode !== 'title' && !(mine && mode === 'play') && (hurt || sel.has(b.id)) && b.k !== K.Ant && b.k !== K.Wasp) bar(d, DEFS[b.k].h + 0.9, Math.max(0.02, Math.min(1, b.hp / full)), b.k === K.Hill ? 5 : isBuilding(b.k) ? 3.4 : b.k === K.Bunker ? 2.6 : isVehicle(b.k) || b.k === K.Beetle ? 2.8 : 1.3, b.team === 2 ? TEAM[2] : TEAM[b.team]);
      if (sp > 2.5 && !flies(b.k)) {
        if (wet(d.x, d.z)) {
          if (Math.random() < dt * (b.k === K.Tank ? 18 : 11)) this.puff(d.x + (Math.random() - 0.5) * DEFS[b.k].r * 0.9, WATER + 0.12, d.z + (Math.random() - 0.5) * DEFS[b.k].r * 0.9, b.k === K.Tank ? 2 : 1, 2.8, 0.28, 0.42, '#d6f4ff', false, 14, 2.8);
          if (Math.random() < dt * (b.k === K.Tank ? 5.5 : 3.5) && this.waves.length < 48) this.waves.push({ x: d.x, z: d.z, r: DEFS[b.k].r * 0.5, maxR: DEFS[b.k].r + 2.1, t: 0, dur: 0.55, c: WATER_RING, y: WATER + 0.06 });
        } else if (b.k === K.Tank && Math.random() < dt * 16) {
          const sY = Math.sin(d.yaw), cY = Math.cos(d.yaw), side = Math.random() < 0.5 ? 1.05 : -1.05, tx = d.x - sY * 2.1 - cY * side, tz = d.z - cY * 2.1 + sY * side;
          this.puff(tx, ground(tx, tz) + 0.22, tz, 1, 1.1, 0.85, 0.72, '#c6ae82', false, -1.2, 0.9);
        } else if (b.k === K.Hero && sp > 5.5 && Math.random() < dt * 5) this.puff(d.x, ground(d.x, d.z) + 0.14, d.z, 1, 0.7, 0.32, 0.45, '#c6ae82', false, -0.6, 0.5);
      }
      if (isVehicle(b.k) && b.hp < full * 0.45 && Math.random() < dt * 14) this.puff(d.x, d.y + 1.8, d.z, 1, 0.5, 1, 1.2, '#55504a', false, -3, 1.5);
    }
    for (let i = nArc; i < this.bunkerArcSlots.length; i++) this.bunkerArcSlots[i].m.visible = false;
    for (const [id, d] of this.disp) if (d.seen !== now) this.disp.delete(id);
    // fallen figures tip over like toys; fire melts plastic soldiers, insects roll onto their backs on the ground
    this.corpses = this.corpses.filter((c) => {
      c.t += dt; if (c.t > 5) return false;
      const g = ground(c.x, c.z), bug = isBug(c.k), veh = isVehicle(c.k);
      if (c.vy || c.y > g) { c.vy -= 22 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt; if (c.y < g) { c.y = g; c.vx *= 0.4; c.vz *= 0.4; c.vy = c.vy < -4 ? -c.vy * 0.3 : 0; c.spin *= 0.3; } }
      const fall = Math.min(1, c.t * (bug ? 2.1 : 2.6)), ease = 1 - (1 - fall) * (1 - fall), bounce = fall * fall * (1 + 0.12 * Math.sin(c.t * 14) * Math.exp(-c.t * 4)), sink = Math.max(0, c.t - 3.8) * 1.2;
      const melt = c.how === 2 && !veh && !bug ? Math.min(0.86, c.t * 0.7) : 0;
      const flat = melt ? 0 : veh ? 0.14 : c.k === K.Hero || c.k === K.Rifle ? -1.5 * bounce : 0;
      const roll = bug ? (c.k === K.Wasp ? Math.PI * 0.65 : Math.PI) * ease : c.how === 1 && !veh ? c.spin * Math.min(c.t, 0.7) * 0.4 : 0;
      const topH = c.k === K.Beetle ? 1.85 : c.k === K.Ant ? 0.82 : 0.28;
      const yOff = bug ? (c.k === K.Wasp ? 0.28 : topH * (1 - Math.cos(roll)) * 0.5) : flat < -1 ? 0.2 : 0;
      m4.compose(ps.set(c.x, c.y - sink + yOff, c.z), q4.setFromEuler(eu.set(flat, c.yaw, roll, 'YXZ')), sc.set(1 + melt * 0.9, 1 - melt, 1 + melt * 0.9));
      const twitch = bug && c.t < 1.6 ? (1 - c.t / 1.6) * 0.7 : 0;
      this.figure(c.k, c.team, c.hero, 0, { x: c.x, y: c.y, z: c.z, yaw: c.yaw, aim: c.yaw + 0.5, ph: bug ? c.t * 14 : 1, mv: twitch, atk: 0, kick: 0, pitch: -0.2, seen: 0 }, m4.clone(), veh ? c.t * 0.1 : 0);
      if (veh && Math.random() < dt * 16) this.puff(c.x, c.y + 1, c.z, 1, 0.6, 1.3, 1.2, '#4a4640', false, -3, 2);
      else if (bug && c.how === 2 && c.t < 2.8 && Math.random() < dt * 9) this.puff(c.x, c.y + 0.6, c.z, 1, 0.35, 0.55, 0.8, '#4a4640', false, -2.5, 1.2);
      return true;
    });
    for (const r of Object.values(this.parts)) for (const p of r) { p.m.count = p.n; p.m.instanceMatrix.needsUpdate = true; if (p.m.instanceColor) p.m.instanceColor.needsUpdate = true; }
    let n = 0; this.flying = this.flying.filter((f) => { f.t += dt; f.vy -= f.g * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt; if (f.m === 'm' && !f.whistled && f.vy < -2 && Math.hypot(f.x - this.cam.position.x, f.y - this.cam.position.y, f.z - this.cam.position.z) < 16) { f.whistled = true; this.onFx('whistle', f.x, f.y, f.z); } if (f.t > 6 || f.y < ground(f.x, f.z) - 1) return false; if (n < 100) { q4.setFromUnitVectors(ps.set(0, 0, 1), sc.set(f.vx, f.vy, f.vz).normalize()); const s = f.m === 'n' ? 1 : f.m === 'r' ? 1.5 : 1.8; this.shells.setMatrixAt(n, m4.compose(ps.set(f.x, f.y, f.z), q4, sc.set(s, s, f.m === 'n' ? 0.5 : s))); this.shells.setColorAt(n++, gold); } if (f.m === 'r') { this.puff(f.x, f.y, f.z, 1, 0.5, 0.8, 0.5, '#f0ebe0', false, -1); this.puff(f.x, f.y, f.z, 1, 0.5, 1, 0.1, '#ffb24a', true); } else if (Math.random() < 0.4) this.puff(f.x, f.y, f.z, 1, 0.2, 0.4, 0.4, '#d8d2c4', false); return true; }); done(this.shells, n);
    let nc = 0; this.casingList = this.casingList.filter((cs) => { cs.t += dt; if (cs.t >= 1.8) return false; cs.vy -= 18 * dt; cs.x += cs.vx * dt; cs.y += cs.vy * dt; cs.z += cs.vz * dt; const gy = ground(cs.x, cs.z) + 0.03; if (cs.y < gy) { cs.y = gy; if (!cs.bounced) { cs.bounced = true; cs.vy = Math.abs(cs.vy) * 0.36; cs.vx *= 0.42; cs.vz *= 0.42; cs.spin *= 0.4; } else { cs.vy = 0; cs.vx *= 0.6; cs.vz *= 0.6; cs.spin *= 0.5; } } cs.rx += cs.spin * dt; cs.rz += cs.spin * 0.7 * dt; const s = cs.t > 1.55 ? Math.max(0.01, (1.8 - cs.t) / 0.25) : 1; this.casings.setMatrixAt(nc++, m4.compose(ps.set(cs.x, cs.y, cs.z), q4.setFromEuler(eu.set(cs.rx, cs.ry, cs.rz)), sc.setScalar(s))); return true; }); this.casings.count = nc; this.casings.instanceMatrix.needsUpdate = true;
    let ns = 0; this.scarList = this.scarList.filter((sc0) => { sc0.t += dt; if (sc0.t >= sc0.life) return false; const rem = sc0.life - sc0.t, al = rem < 10 ? rem / 10 : 1, [px, rz] = this.slope(sc0.x, sc0.z, sc0.yaw, Math.min(2, sc0.r * 0.5)); this.scars.setMatrixAt(ns, m4.compose(ps.set(sc0.x, ground(sc0.x, sc0.z) + 0.06, sc0.z), q4.setFromEuler(eu.set(px, sc0.yaw, rz, 'YXZ')), sc.set(sc0.r * 2, 1, sc0.r * 2))); this.scarAlpha.setX(ns++, al); return true; }); this.scars.count = ns; this.scars.instanceMatrix.needsUpdate = true; this.scarAlpha.needsUpdate = true;
    n = 0; this.tr = this.tr.filter((q) => { q.t += dt; const L = q.a.distanceTo(q.b), life = 0.05 + L / 420; if (q.t > life || L < 0.5) return false; const f = q.t / life, len = Math.min(L, 9), c = Math.min(L - len / 2, f * L + len / 2); const dir = sc.copy(q.b).sub(q.a).divideScalar(L); q4.setFromUnitVectors(ps.set(0, 0, 1), dir); ps.copy(q.a).addScaledVector(dir, c); this.tracers.setMatrixAt(n, m4.compose(ps, q4, sc.set(1, 1, len))); this.tracers.setColorAt(n++, q.c); return n < 318; }); done(this.tracers, n);
    let a = 0, b = 0; const col = new T.Color(); this.puffs = this.puffs.filter((p) => { p.t += dt; if (p.t > p.life) return false; p.vy -= p.g * dt; const dr = p.glow ? 1 : 1 - dt * 1.6; p.vx *= dr; p.vz *= dr; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; const g = ground(p.x, p.z); if (p.y < g + 0.05) { p.y = g + 0.05; p.vy = 0; p.vx *= 0.8; p.vz *= 0.8; } const f = p.t / p.life, s = p.s < 0 ? -p.s * (0.35 + f * 2) : p.s * (p.glow ? 1 - f * 0.4 : Math.sin(Math.min(1, f * 1.15 + 0.12) * Math.PI) + 0.02); if (p.glow) { if (a < 698) { this.glow.setMatrixAt(a, m4.compose(ps.set(p.x, p.y, p.z), this.cam.quaternion, sc.setScalar(s * 1.5))); this.glow.setColorAt(a++, col.copy(p.c).multiplyScalar((1 - f) * (p.s < 0 ? 0.42 : 1) * (this.calm ? 0.5 : 1))); } } else if (b < 558) { this.smoke.setMatrixAt(b, m4.compose(ps.set(p.x, p.y, p.z), q4.setFromEuler(eu.set(p.x, p.t, p.z)), sc.setScalar(Math.max(0.01, s)))); this.smoke.setColorAt(b++, p.c); } return true; }); done(this.glow, a); done(this.smoke, b);
    this.waves = this.waves.filter((w) => { w.t += dt; const dur = w.dur ?? 0.35; if (w.t >= dur) return false; const f = w.t / dur; w.r = 0.35 + (w.maxR - 0.35) * (1 - (1 - f) * (1 - f)); ring(w.x, w.z, w.r, col.copy(w.c ?? WAVE_COL).multiplyScalar(1 - f * 0.5), w.y); return true; });
    this.pings = this.pings.filter((p) => { p.t += dt; ring(p.x, p.z, 3.4 - p.t * 3, gold); return p.t < 0.8; }); done(this.bars, nb); done(this.rings, nr);
    sim.points.forEach((p, i) => { const f = this.flags[i], pt = POINTS[i]; if (!f || !pt) return; const c = p.owner >= 0 ? COLORS[p.owner] : '#f1ead6'; (f.cloth.material as T.MeshStandardMaterial).color.set(c); (f.ring.material as T.MeshBasicMaterial).color.set(p.hot && Math.sin(now * 9) > 0 ? '#ffffff' : c); f.h += ((p.owner >= 0 ? Math.abs(p.v) : 1 - Math.abs(p.v) * 0.6) - f.h) * Math.min(1, dt * 3); f.cloth.position.y = ground(pt.x, pt.z) + 4 + f.h * 5.7; });
    this.flash.intensity *= Math.exp(-dt * 16); this.water.normalMap!.offset.y += dt * 0.05; this.water.normalMap!.offset.x += dt * 0.01; this.camera(sim, dt, me, mode, now);
    if (this.pollen.visible) {
      const cx = this.cam.position.x, cy = this.cam.position.y + 1, cz = this.cam.position.z, calmK = this.calm ? 0.55 : 1; let np = 0;
      for (const p of this.pollenData) { p.x += (0.45 + Math.sin(now * 0.42 + p.ph) * 0.35) * dt * p.sp; p.y += (0.14 + Math.sin(now * 0.68 + p.ph * 1.7) * 0.22) * dt; p.z += Math.cos(now * 0.36 + p.ph * 0.9) * 0.32 * dt * p.sp; const ox = wrapOff(p.x - cx, 64), oy = wrapOff(p.y - cy, 18), oz = wrapOff(p.z - cz, 64), wx = cx + ox, wy = cy + oy, wz = cz + oz, gy = ground(wx, wz); if (wy < gy + 0.15) continue; const fade = Math.min(1, Math.min(1 - Math.abs(ox) / 32, 1 - Math.abs(oy) / 9, 1 - Math.abs(oz) / 32) * 4.5, wy - gy - 0.15), sz = p.s * calmK * (0.65 + 0.35 * Math.sin(now * 2.1 + p.ph * 3.1)) * fade; if (sz < 0.05) continue; this.pollen.setMatrixAt(np++, m4.compose(ps.set(wx, wy, wz), this.cam.quaternion, sc.setScalar(sz))); }
      this.pollen.count = np; this.pollen.instanceMatrix.needsUpdate = true;
    }
    if (this.rain.visible) {
      const cx = this.cam.position.x, cy = this.cam.position.y, cz = this.cam.position.z; let nrn = 0;
      for (const p of this.rainData) { p.x -= 4 * dt; p.y -= 36 * dt; p.z -= 2.8 * dt; const wx = cx + wrapOff(p.x - cx, 56), wy = cy + wrapOff(p.y - cy, 34), wz = cz + wrapOff(p.z - cz, 56); if (wy < ground(wx, wz) + 0.4) continue; this.rain.setMatrixAt(nrn++, m4.compose(ps.set(wx, wy, wz), qRain, sc.set(1, p.s, 1))); }
      this.rain.count = nrn; this.rain.instanceMatrix.needsUpdate = true;
    }
    const sky = this.scene.getObjectByName('sky')!; sky.position.copy(this.cam.position); this.r.render(this.scene, this.cam);
  }
  private camera(sim: Sim, dt: number, me: Me | null, mode: string, now: number) {
    const cam = this.cam, focus = new V(); let fov = 62;
    if (mode === 'command') { cam.position.set(this.cmd.x, this.cmd.h, this.cmd.z + this.cmd.h * 0.62); cam.lookAt(this.cmd.x, 0, this.cmd.z); focus.set(this.cmd.x, 0, this.cmd.z); fov = 50; }
    else if (me && mode === 'play') {
      const u = sim.bodies.get(me.ride), d = this.disp.get(me.ride || me.id), back = u ? (u.k === K.Heli ? 15 : 13) : 5 - me.ads * 2.4, up = u ? (u.k === K.Heli ? 4 : 6) : 2.35 - me.ads * 0.35, side = u ? 0 : 1.15 - me.ads * 0.25, x = me.x, z = me.z, y = d ? d.y : me.y, s = Math.sin(me.yaw), c = Math.cos(me.yaw), cp = Math.cos(me.pitch), sp = Math.sin(me.pitch);
      const px = x - c * side, pz = z + s * side, py = y + up, dx = -s * cp, dy = -sp, dz = -c * cp, free = caps(px, py, pz, dx, dy, dz, cast(px, py, pz, dx, dy, dz, back + 0.6)); let dist = Math.max(0.6, free - 0.6); if (u) { const ey = y + 1.8, ax = px + dx * dist - x, ay = py + dy * dist - ey, az = pz + dz * dist - z, L = Math.hypot(ax, ay, az), hit = caps(x, ey, z, ax / L, ay / L, az / L, cast(x, ey, z, ax / L, ay / L, az / L, L)); if (hit < L) dist = Math.max(2.5, dist * (hit / L) - 0.8); } this.kickBack += (Math.min(back, dist) - this.kickBack) * (dist < this.kickBack ? 1 : Math.min(1, dt * 6)); const q = this.kickBack; cam.position.set(px + dx * q, Math.max(ground(px + dx * q, pz + dz * q) + 0.5, py + dy * q), pz + dz * q); cam.lookAt(cam.position.x + s * cp, cam.position.y + sp, cam.position.z + c * cp); focus.set(x + s * 24, y, z + c * 24); fov = u ? 64 : 64 - me.ads * 24;
    } else { const a = now * 0.045, f = sim.heroes()[0]; const tx = f ? f.x * 0.5 : 0, tz = f ? f.z * 0.5 : 0; cam.position.set(tx + Math.sin(a) * 50, 27 + Math.sin(a * 2.3) * 4, tz + Math.cos(a) * 50); cam.lookAt(tx, 3, tz); focus.set(tx, 0, tz); fov = 48; }
    if (this.shake > 0.01 && !this.calm) { cam.rotateX((Math.random() - 0.5) * 0.03 * this.shake); cam.rotateZ((Math.random() - 0.5) * 0.04 * this.shake); } this.shake *= Math.exp(-dt * 7); if (Math.abs(cam.fov - fov) > 0.05) { cam.fov += (fov - cam.fov) * Math.min(1, dt * 14); cam.updateProjectionMatrix(); } cam.updateMatrixWorld();
    const R = mode === 'command' ? 80 : 58, sh = this.sun.shadow.camera; if (sh.right !== R) { sh.left = sh.bottom = -R; sh.right = sh.top = R; sh.updateProjectionMatrix(); } const tx = (R * 2) / 2048 * 8; focus.x = Math.round(focus.x / tx) * tx; focus.z = Math.round(focus.z / tx) * tx; this.sun.target.position.set(focus.x, 0, focus.z); this.sun.position.set(focus.x + this.sunOff.x, this.sunOff.y, focus.z + this.sunOff.z); this.sun.target.updateMatrixWorld();
  }
  /** What the crosshair rests on: a body if there is one, or the world behind it. */
  pick(sim: Sim, me: Me, team: number) {
    const o = this.cam.position, d = new V(); this.cam.getWorldDirection(d); const skip = Math.max(0, (me.x - o.x) * d.x + (me.z - o.z) * d.z), wall = cast(o.x, o.y, o.z, d.x, d.y, d.z, 130); let best = wall, id = 0, t2 = -1;
    for (const b of sim.bodies.values()) { if (b.dead || b.hero?.ride || b.id === me.id || b.id === me.ride) continue; const q = this.disp.get(b.id); if (!q) continue; const D = DEFS[b.k], cy = q.y + D.h * (b.k === K.Hill ? 0.35 : 0.55), vx = q.x - o.x, vy = cy - o.y, vz = q.z - o.z, t = vx * d.x + vy * d.y + vz * d.z; if (t < skip || t > best + D.r) continue; const ex = Math.hypot(o.x + d.x * t - q.x, o.z + d.z * t - q.z), ey = Math.abs(o.y + d.y * t - cy), a = 0.12 + t * 0.005; if (ex < D.r + a && ey < D.h * 0.55 + a) { best = Math.min(best, t); id = b.id; t2 = b.team; } }
    return { p: new V(o.x + d.x * best, o.y + d.y * best, o.z + d.z * best), id: t2 >= 0 && t2 !== team ? id : 0, friend: t2 === team && id > 0, dist: best };
  }
  groundAt(mx: number, my: number) { const d = new V((mx / innerWidth) * 2 - 1, 1 - (my / innerHeight) * 2, 0.5).unproject(this.cam).sub(this.cam.position).normalize(), o = this.cam.position; for (let t = 5; t < 300; t += 0.7) { const x = o.x + d.x * t, z = o.z + d.z * t; if (o.y + d.y * t < ground(x, z)) return { x, z }; } return null; }
  screen(x: number, y: number, z: number) { const v = ps.set(x, y, z).project(this.cam); return { x: (v.x * 0.5 + 0.5) * innerWidth, y: (0.5 - v.y * 0.5) * innerHeight, on: v.z < 1 && v.z > -1 }; }
  /** Drops resolution a step when frames keep arriving late. */
  adapt(ms: number) { if (ms > 250) return; this.ft += (ms - this.ft) * 0.04; if (this.ft > 23) { if ((this.slow += ms) > 2500 && this.pr <= 0.65 && this.sun.castShadow) { this.sun.castShadow = false; this.slow = 0; } else if (this.slow > 2500 && this.pr > 0.65) { this.pr = Math.max(0.65, this.pr * 0.82); this.slow = 0; this.ft = 16; this.resize(); } } else this.slow = 0; }
  get frameMs() { return this.ft; }
  warm() { this.r.compile(this.scene, this.cam); }
}
/** Gold trim and bare ground keep their own colour; everything else takes the army's. */
function trim(m: T.MeshStandardMaterial, flat?: string) { if (flat) m.color.set('#ffffff'); m.onBeforeCompile = (s) => { if (flat) s.uniforms.uA = { value: new T.Color(flat) }; s.vertexShader = (flat ? 'uniform vec3 uA;\n' : '') + s.vertexShader.replace('#include <color_vertex>', `#include <color_vertex>\n if (color.r - color.b > .25) vColor.xyz = color.xyz;${flat ? ' else vColor.xyz = color.xyz * uA;' : ''}`); }; m.customProgramCacheKey = () => 'trim' + (flat ? 1 : 0); return m; }
/** Mushroom caps are wider than the stalk that stops shots, so the camera checks them by itself. */
function caps(x: number, y: number, z: number, dx: number, dy: number, dz: number, max: number) { for (let t = 0.5; t < max; t += 0.4) { const cx = x + dx * t, cy = y + dy * t, cz = z + dz * t; for (const p of near(cx, cz)) if (p.k === 'mushroom') { const h = cy - ground(p.x, p.z); if (h > p.h * 0.5 && h < p.h * 1.1 && Math.hypot(cx - p.x, cz - p.z) < p.r * 2.9) return t; } } return max; }
function done(m: T.InstancedMesh, n: number) { m.count = n; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
function makeArcGeo() {
  const segs = 24, rings = 8, range = DEFS[K.Bunker].range, ap: number[] = [], ai: number[] = [];
  for (let j = 0; j <= rings; j++) { const rad = (j / rings) * range; for (let i = 0; i <= segs; i++) { const a = -BUNKER_ARC + (i / segs) * BUNKER_ARC * 2; ap.push(Math.sin(a) * rad, 0.24, Math.cos(a) * rad); } }
  const row = segs + 1; for (let j = 0; j < rings; j++) for (let i = 0; i < segs; i++) { const a = j * row + i, b = a + 1, c = a + row, d = c + 1; ai.push(a, c, b, b, c, d); }
  const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(ap, 3)); geo.setIndex(ai); return geo;
}
function liftArc(attr: T.BufferAttribute, px: number, pz: number, gy: number, yaw: number, off: number) {
  const sy = Math.sin(yaw), cy = Math.cos(yaw);
  for (let i = 0; i < attr.count; i++) { const lx = attr.getX(i), lz = attr.getZ(i); attr.setY(i, ground(px + lx * cy + lz * sy, pz - lx * sy + lz * cy) - gy + off); }
  attr.needsUpdate = true;
}
function makeScarTex() {
  const k = document.createElement('canvas'); k.width = k.height = 128; const x = k.getContext('2d')!, rr = rng(77);
  const g = x.createRadialGradient(64, 64, 4, 64, 64, 62);
  g.addColorStop(0, 'rgba(18,13,9,0.92)'); g.addColorStop(0.28, 'rgba(28,20,13,0.78)'); g.addColorStop(0.55, 'rgba(46,33,22,0.44)'); g.addColorStop(0.8, 'rgba(60,44,28,0.14)'); g.addColorStop(1, 'rgba(60,44,28,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI * 2 + (rr() - 0.5) * 0.25, len = 28 + rr() * 32, w = 2 + rr() * 4.5;
    x.save(); x.translate(64, 64); x.rotate(a);
    const sg = x.createLinearGradient(8, 0, len, 0); sg.addColorStop(0, 'rgba(14,10,7,0.55)'); sg.addColorStop(1, 'rgba(28,20,13,0)');
    x.fillStyle = sg; x.beginPath(); x.moveTo(6, -w * 0.5); x.lineTo(len, -w * 0.08); x.lineTo(len, w * 0.08); x.lineTo(6, w * 0.5); x.closePath(); x.fill(); x.restore();
  }
  const rg = x.createRadialGradient(64, 64, 16, 64, 64, 26); rg.addColorStop(0, 'rgba(12,9,6,0)'); rg.addColorStop(0.5, 'rgba(84,64,42,0.22)'); rg.addColorStop(1, 'rgba(12,9,6,0)');
  x.fillStyle = rg; x.fillRect(0, 0, 128, 128);
  const tx = new T.CanvasTexture(k); tx.colorSpace = T.SRGBColorSpace; return tx;
}
function makeWoodTex() {
  const k = document.createElement('canvas'); k.width = k.height = 256; const c = k.getContext('2d')!, rr = rng(23);
  c.fillStyle = '#ebe5dc'; c.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 180; i++) {
    const y0 = rr() * 256, amp = 1.2 + rr() * 4.5, freq = 0.02 + rr() * 0.035, ph = rr() * 6.28;
    const v = 165 + Math.floor(rr() * 72);
    c.strokeStyle = `rgba(${v},${v - 6},${v - 16},${0.22 + rr() * 0.3})`;
    c.lineWidth = 0.8 + rr() * 2.2;
    c.beginPath();
    for (let x = 0; x <= 256; x += 8) {
      const y = y0 + Math.sin(x * freq + ph) * amp;
      if (x === 0) c.moveTo(x, y); else c.lineTo(x, y);
    }
    c.stroke();
  }
  for (let i = 0; i < 6; i++) {
    const kx = rr() * 256, ky = rr() * 256, rx = 8 + rr() * 14, ry = 3 + rr() * 4;
    c.strokeStyle = 'rgba(130,108,86,0.28)'; c.lineWidth = 1.4;
    c.beginPath(); c.ellipse(kx, ky, rx, ry, (rr() - 0.5) * 0.15, 0, Math.PI * 2); c.stroke();
  }
  const tx = new T.CanvasTexture(k); tx.wrapS = tx.wrapT = T.RepeatWrapping; tx.repeat.set(10, 16); tx.colorSpace = T.SRGBColorSpace; tx.anisotropy = 8; return tx;
}
function makeDeskMatTex() {
  const k = document.createElement('canvas'); k.width = k.height = 256; const c = k.getContext('2d')!, rr = rng(51);
  c.fillStyle = '#e0dcd8'; c.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 3200; i++) {
    const v = 192 + Math.floor(rr() * 52);
    c.fillStyle = `rgba(${v},${v},${v},0.35)`;
    c.fillRect(rr() * 256, rr() * 256, 1 + rr() * 8, 1 + rr() * 1.4);
  }
  for (let i = 0; i < 90; i++) {
    const y = rr() * 256, v = 165 + Math.floor(rr() * 45);
    c.strokeStyle = `rgba(${v},${v - 4},${v - 8},0.16)`; c.lineWidth = 1;
    c.beginPath(); c.moveTo(0, y); c.lineTo(256, y + (rr() - 0.5) * 6); c.stroke();
  }
  const tx = new T.CanvasTexture(k); tx.wrapS = tx.wrapT = T.RepeatWrapping; tx.repeat.set(16, 16); tx.colorSpace = T.SRGBColorSpace; tx.anisotropy = 8; return tx;
}
function makeTileTex() {
  const k = document.createElement('canvas'); k.width = k.height = 256; const c = k.getContext('2d')!, rr = rng(88);
  const sz = 64;
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
    c.fillStyle = (x + y) & 1 ? '#d9bc99' : '#f1e4ce';
    c.fillRect(x * sz, y * sz, sz, sz);
    for (let i = 0; i < 32; i++) {
      c.fillStyle = (x + y) & 1 ? 'rgba(182,146,108,0.16)' : 'rgba(220,204,178,0.22)';
      c.fillRect(x * sz + rr() * sz, y * sz + rr() * sz, 2 + rr() * 8, 2 + rr() * 4);
    }
    c.strokeStyle = '#b49b7f'; c.lineWidth = 2.5;
    c.strokeRect(x * sz + 1, y * sz + 1, sz - 2, sz - 2);
  }
  const tx = new T.CanvasTexture(k); tx.wrapS = tx.wrapT = T.RepeatWrapping; tx.repeat.set(14, 14); tx.colorSpace = T.SRGBColorSpace; tx.anisotropy = 8; return tx;
}
function makeDeskBorder() {
  const rx = 49.4, rz = 31.4, hw = 0.44, segsX = 36, segsZ = 24;
  const pts: [number, number, number][] = [];
  const pushSide = (x0: number, z0: number, x1: number, z1: number, segs: number, acc: number) => {
    const len = Math.hypot(x1 - x0, z1 - z0);
    for (let i = 0; i < segs; i++) { const t = i / segs; pts.push([x0 + (x1 - x0) * t, z0 + (z1 - z0) * t, acc + len * t]); }
    return acc + len;
  };
  let perim = 0;
  perim = pushSide(-rx, -rz, rx, -rz, segsX, perim);
  perim = pushSide(rx, -rz, rx, rz, segsZ, perim);
  perim = pushSide(rx, rz, -rx, rz, segsX, perim);
  perim = pushSide(-rx, rz, -rx, -rz, segsZ, perim);
  const n = pts.length, pos = new Float32Array((n + 1) * 2 * 3), uv = new Float32Array((n + 1) * 2 * 2), idx: number[] = [];
  for (let i = 0; i <= n; i++) {
    const [x, z, d] = i === n ? [pts[0][0], pts[0][1], perim] : pts[i];
    const [px, pz] = i === 0 ? pts[n - 1] : pts[(i - 1) % n], [nx, nz] = pts[(i + 1) % n];
    const l0 = Math.hypot(x - px, z - pz) || 1, l1 = Math.hypot(nx - x, nz - z) || 1;
    const n0x = -(z - pz) / l0, n0z = (x - px) / l0, n1x = -(nz - z) / l1, n1z = (nx - x) / l1;
    let bx = n0x + n1x, bz = n0z + n1z; const bl = Math.hypot(bx, bz) || 1; bx /= bl; bz /= bl;
    const scale = hw / Math.max(0.5, bx * n0x + bz * n0z), ox = bx * scale, oz = bz * scale;
    const i0 = i * 2, i1 = i0 + 1;
    pos.set([x - ox, ground(x - ox, z - oz) + 0.08, z - oz], i0 * 3);
    pos.set([x + ox, ground(x + ox, z + oz) + 0.08, z + oz], i1 * 3);
    uv.set([d / 7.5, 0], i0 * 2);
    uv.set([d / 7.5, 1], i1 * 2);
    if (i < n) idx.push(i0, i1, i0 + 2, i1, i1 + 2, i0 + 2);
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new T.BufferAttribute(uv, 2));
  geo.setIndex(idx);
  const ck = document.createElement('canvas'); ck.width = 128; ck.height = 16;
  const cx = ck.getContext('2d')!;
  cx.fillStyle = '#3f86ff'; cx.fillRect(6, 3, 46, 10);
  cx.fillStyle = '#2bd69c'; cx.fillRect(70, 3, 46, 10);
  const stx = new T.CanvasTexture(ck); stx.wrapS = T.RepeatWrapping; stx.wrapT = T.ClampToEdgeWrapping; stx.colorSpace = T.SRGBColorSpace;
  const mesh = new T.Mesh(geo, new T.MeshBasicMaterial({ map: stx, transparent: true, opacity: 0.92, side: T.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  mesh.renderOrder = 1;
  return mesh;
}
function makeMonitorTex() {
  const k = document.createElement('canvas'); k.width = 512; k.height = 256; const c = k.getContext('2d')!, rr = rng(64);
  const bg = c.createLinearGradient(0, 0, 512, 256);
  bg.addColorStop(0, '#09111f'); bg.addColorStop(0.55, '#0f2036'); bg.addColorStop(1, '#102832');
  c.fillStyle = bg; c.fillRect(0, 0, 512, 256);
  const glow = c.createRadialGradient(340, 118, 12, 340, 118, 220);
  glow.addColorStop(0, 'rgba(63,134,255,0.28)'); glow.addColorStop(0.6, 'rgba(43,214,156,0.12)'); glow.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = glow; c.fillRect(0, 0, 512, 256);
  // top bar & sidebar
  c.fillStyle = 'rgba(20,30,48,0.92)'; c.fillRect(0, 0, 512, 18); c.fillRect(0, 18, 86, 222);
  c.fillStyle = '#3f86ff'; c.fillRect(88, 0, 68, 18);
  c.fillStyle = '#182438'; c.fillRect(158, 0, 62, 18);
  for (let i = 0; i < 12; i++) {
    c.fillStyle = i === 3 ? 'rgba(43,214,156,0.72)' : 'rgba(140,168,205,0.34)';
    c.fillRect(12 + (i % 3 ? 10 : 0), 30 + i * 16, 24 + rr() * 34, 5);
  }
  // abstract glowing code panes
  const syn = ['#6eb2ff', '#45e0b0', '#e8b96a', '#c49aff', '#98b4d8'];
  for (let pane = 0; pane < 2; pane++) {
    const px = pane ? 304 : 102;
    c.fillStyle = 'rgba(11,19,33,0.62)'; c.fillRect(px - 6, 26, 188, 152);
    for (let row = 0; row < 16; row++) {
      let x = px + (row % 4 === 1 || row % 4 === 2 ? 14 : row % 5 === 3 ? 28 : 0);
      const tokens = 1 + Math.floor(rr() * 4);
      for (let t = 0; t < tokens && x < px + 164; t++) {
        const w = 12 + rr() * 36;
        c.fillStyle = syn[Math.floor(rr() * syn.length)];
        c.globalAlpha = 0.72 + rr() * 0.25;
        c.fillRect(x, 34 + row * 9, Math.min(w, px + 170 - x), 4);
        x += w + 6;
      }
    }
    c.globalAlpha = 1;
  }
  // bottom terminal & status bar
  c.fillStyle = 'rgba(8,14,24,0.78)'; c.fillRect(96, 186, 404, 48);
  for (let i = 0; i < 4; i++) {
    c.fillStyle = i === 0 ? '#2bd69c' : 'rgba(160,190,224,0.5)';
    c.fillRect(106, 194 + i * 10, 48 + rr() * 140, 3.5);
  }
  c.fillStyle = '#1b3d6d'; c.fillRect(0, 240, 512, 16);
  const tx = new T.CanvasTexture(k); tx.colorSpace = T.SRGBColorSpace; return tx;
}
function makeMonitorGlowTex() {
  const k = document.createElement('canvas'); k.width = 256; k.height = 128; const c = k.getContext('2d')!;
  const g = c.createRadialGradient(128, 64, 18, 128, 64, 126);
  g.addColorStop(0, 'rgba(63,134,255,0.42)'); g.addColorStop(0.55, 'rgba(43,214,156,0.18)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = g; c.fillRect(0, 0, 256, 128);
  const tx = new T.CanvasTexture(k); tx.colorSpace = T.SRGBColorSpace; return tx;
}
