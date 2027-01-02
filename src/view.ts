import * as T from 'three';
import { K, DEFS, COLORS, BUNKER_ARC, BASE_BUILD_R } from './defs';
import { isMount, seatOf } from './defs'; import { Sim, type Body, type Ev, turn, isBug, isVehicle, flies, isBuilding, low } from './sim';
import { BASES, POINTS, HILLS, PROPS, KITS, EDGE, GRID, GN, CELL, WATER, currentMap, setMap, type MapId, ground, cast, collide, near, rng, wet, furrow } from './map'; import { Sprinklers, hoseRun } from './spray';
import { rigs, PROP_H, tuft, join } from './models'; import { kitchen, den } from './rooms';
import { sculpt } from './sculpt'; import { LOOK, PLASTICS, dress, hat, type Look, HATS } from './look'; import { Post } from './post';
import { Actor, man, BLACK, ARMS } from './rig'; import { MOVES, STAND, J, quiet, strideOf, type Clip } from './moves'; import { bug, paceOf } from './crawl'; import { BIG } from './sim'; import { GUNS } from './rig'; import type { Rules } from './modes';
import { backdrop, clump, fence, wildGrass } from './yard'; import { FINISH, rubberLook, plasticLook, propLook, mouldLook, leafTone, lawnLook, waterLook, windLook, Butterflies, flush, chain } from './toy';
import { Patches } from './patches';

export type Weather = 'sunny' | 'golden' | 'rain';
interface WeatherCfg {
  horizon: string; zenith: string; sun: string; sunOff: [number, number, number];
  fog: string; fogNear: number; fogFar: number;
  hemiSky: string; hemiGnd: string; hemiInt: number;
  sunInt: number; exposure: number; cloudMix: number; pollen: string;
}
const WEATHER_PRESETS: Record<Weather, WeatherCfg> = {
  sunny: { horizon: '#99d4c2', zenith: '#2173cc', sun: '#fff0cf', sunOff: [-50, 75, 42], fog: '#bfe6d6', fogNear: 75, fogFar: 235, hemiSky: '#dcefff', hemiGnd: '#86a04e', hemiInt: 1.3, sunInt: 4.3, exposure: 1.1, cloudMix: 0, pollen: '#ffe990' },
  golden: { horizon: '#ffcb80', zenith: '#3d95b4', sun: '#ffd166', sunOff: [-88, 34, 48], fog: '#f3cb98', fogNear: 68, fogFar: 220, hemiSky: '#ffe0b5', hemiGnd: '#7d6a42', hemiInt: 1.2, sunInt: 4.6, exposure: 1.08, cloudMix: 0.25, pollen: '#ffbb48' },
  rain: { horizon: '#8ea4a8', zenith: '#465a63', sun: '#c8d6dc', sunOff: [-40, 80, 30], fog: '#8ea4a8', fogNear: 48, fogFar: 185, hemiSky: '#b2c4cc', hemiGnd: '#556b52', hemiInt: 1.25, sunInt: 1.7, exposure: 1.02, cloudMix: 0.92, pollen: '#ffe990' },
};

/** Each place has its own hour. The garden keeps the weather; the kitchen gets morning through the window; the desk is lit by a lamp and a screen at night. */
const mood = (w: Weather, map: string): WeatherCfg & { fill: string; fillInt: number; env: number } => {
  const p = WEATHER_PRESETS[w], dim = w === 'rain' ? 0.5 : 1;
  if (map === 'kitchen') return { ...p, sun: w === 'golden' ? '#ffb45e' : w === 'rain' ? '#cfdbe4' : '#ffe0a6', sunOff: w === 'golden' ? [-46, 40, -76] : [-34, 60, -70], fog: w === 'rain' ? '#b9c3c4' : '#f3dfba', hemiSky: w === 'rain' ? '#c3d2da' : '#ffeccb', hemiGnd: '#b98a5e', hemiInt: 1.0, sunInt: 5.2 * dim, exposure: 1.06, pollen: '#fff3cf', fill: '#8fc7ff', fillInt: 0.7, env: 0.46 };
  if (map === 'desk') return { ...p, sun: '#ffc27a', sunOff: [-74, 58, -34], fog: '#232a5c', hemiSky: '#8a9cf0', hemiGnd: '#4a3a5e', hemiInt: 0.95 * (w === 'rain' ? 0.85 : 1), sunInt: 4.4, exposure: 1.14, pollen: '#8fe9ff', fill: '#38d6ff', fillInt: 2.1, env: 0.34 };
  return { ...p, fill: w === 'golden' ? '#7f8cff' : '#8ecbff', fillInt: w === 'rain' ? 0.2 : 0.75, env: 0.5 };
};
/** Light you can see in the dusty air: long panes from a window, or the cone of a lamp. */
const beams = (map: string) => {
  const pos: number[] = [], col: number[] = [], c = new T.Color(map === 'kitchen' ? '#ffdf9e' : '#ffbf73'), quad = (a: number[], b: number[], d: number[], k: number, soft: number) => { const A = a, B = b, C = b.map((v, i) => v + d[i]), D = a.map((v, i) => v + d[i]), z = [soft, soft, 0, 0]; for (const i of [0, 1, 2, 0, 2, 3]) { pos.push(...[A, B, C, D][i]); col.push(c.r * k * z[i], c.g * k * z[i], c.b * k * z[i]); } };
  if (map === 'kitchen') { const d = [34 * 4.6, -60 * 2.0, 70 * 4.4]; for (const [x, w] of [[-50, 26], [-18, 13], [6, 24], [36, 17]]) for (const [y, k] of [[136, 0.085], [104, 0.07], [76, 0.055]]) quad([x, y, -238], [x + w, y, -238], d, k, 1); }
  else { const L = [-140, 121, -62], F = [-62, 10, -28], N = 40; for (let i = 0; i < N; i++) { const a = (i / N) * 6.2832, b = ((i + 1) / N) * 6.2832, P = (q: number, r: number, o: number[]) => [o[0] + Math.cos(q) * r, o[1], o[2] + Math.sin(q) * r], A = P(a, 14, L), B = P(b, 14, L), C = P(b, 66, F), D = P(a, 66, F); for (const [v, k] of [[A, 1], [B, 1], [C, 0], [A, 1], [C, 0], [D, 0]] as [number[], number][]) { pos.push(...v); col.push(c.r * 0.11 * k, c.g * 0.11 * k, c.b * 0.11 * k); } } }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); const m = new T.Mesh(g, new T.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, forceSinglePass: true, fog: false })); m.renderOrder = 4; m.frustumCulled = false; return m;
};

export interface Disp { x: number; y: number; z: number; yaw: number; aim: number; ph: number; mv: number; atk: number; kick: number; pitch: number; seen: number; age?: number; sq?: number; sv?: number; lean?: number; hp?: number; air?: boolean; cheer?: number; jig?: number; big?: number; v?: number; act?: Actor; act2?: Actor; one?: Clip; oneT?: number; hot?: number; carry?: number; sp?: number; dir?: number; st?: number; wasSt?: number; rd?: number; stride?: number; duck?: number; t?: number; /** What he rides: which way it faces and how fast it goes. */ on?: Disp; onK?: K; toss?: number; fly?: number }
interface Corpse { skin?: T.Color; big?: number; w?: number; act?: Actor; fall?: Clip; k: K; team: number; x: number; y: number; z: number; yaw: number; t: number; vx: number; vy: number; vz: number; how: number; spin: number; hero: boolean; v: number; gx?: number; gy?: number; gz?: number }
interface Flying { m: string; x: number; y: number; z: number; vx: number; vy: number; vz: number; g: number; t: number; whistled?: boolean }
interface Puff { x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; life: number; s: number; g: number; c: T.Color; glow: boolean }
interface Scar { x: number; z: number; r: number; t: number; life: number; yaw: number }
interface Wave { x: number; z: number; r: number; maxR: number; t: number; dur?: number; c?: T.Color; y?: number }
interface Casing { x: number; y: number; z: number; vx: number; vy: number; vz: number; rx: number; ry: number; rz: number; spin: number; t: number; bounced: boolean }
interface Drift { x: number; y: number; z: number; sp: number; ph: number; s: number }
interface Part { m: T.InstancedMesh; n: number }
export interface Me { id: number; x: number; y: number; z: number; yaw: number; pitch: number; moving: boolean; ride: number; ads: number; scope?: boolean; st?: number; low?: number; load?: boolean }
const V = T.Vector3, TEAM = COLORS.map((c) => new T.Color(c)), UIC = COLORS.map((c) => new T.Color(c)), WHITE = new T.Color('#ffffff'), WAVE_COL = new T.Color('#fff0c4'), WATER_RING = new T.Color('#d6f4ff'), tmpC = new T.Color(), tmpV = new V(), m4 = new T.Matrix4(), mA = new T.Matrix4(), mB = new T.Matrix4(), q4 = new T.Quaternion(), qRain = new T.Quaternion().setFromEuler(new T.Euler(0.08, 0, -0.11)), eu = new T.Euler(), sc = new T.Vector3(), ps = new T.Vector3();
const mC = new T.Matrix4(), TROOP_HATS = ['helmet', 'net', 'goggles', 'beret', 'campaign', 'cap'];
/** Moulded pieces and how many of each can be on screen. */
const pairs = (n: number, l: string) => Object.fromEntries(l.split(' ').map((k) => [k, n]));
const BUGKIT = { ...pairs(120, 'ant_body ant_head ant_tail ant_jawL ant_jawR ant_feelL ant_feelR'), ...pairs(720, 'ant_femur ant_tibia'), ...pairs(20, 'beetle_body beetle_head beetle_caseL beetle_caseR roach_body roach_head roach_caseL roach_caseR roach_feelL roach_feelR'), ...pairs(120, 'beetle_femur beetle_tibia roach_femur roach_tibia'), ...pairs(50, 'wasp_body wasp_head wasp_tail wasp_jawL wasp_jawR wasp_feelL wasp_feelR fly_body fly_head fly_tail'), ...pairs(300, 'wasp_femur wasp_tibia fly_femur fly_tibia'), waspwing: 100, flywing: 100, ...pairs(8, 'lady_body lady_head lady_caseL lady_caseR lady_feelL lady_feelR'), ...pairs(48, 'lady_femur lady_tibia'), saddle: 12 };
const KIT: Record<string, number> = { ...pairs(190, 'm_hips m_chest m_handL m_handR m_openL m_openR m_plate m_gRifle'), ...pairs(380, 'm_uarm m_farm m_thigh m_shin m_boot'), ...pairs(44, 'm_hipsO m_chestO m_gSmg m_gBazooka m_gFlamer m_tanks m_bomb shotgun sniper pistol knife'), m_tube: 70, mine: 40, barracks: 6, armory: 6, helipad: 6, bunker: 40, bunkergun: 40, ...BUGKIT, hill: 6, nest: 6, hull: 48, turret: 48, heli: 48, ...Object.fromEntries(TROOP_HATS.flatMap((h) => [['head_' + h, 190], ['sarge_' + h, 40]])) };
/** Which moulded plants stand in for each kind of prop. */
const FLORA: Record<string, string[]> = { fern: ['palm', 'banana', 'palm', 'bamboo'], daisy: ['daisy'], mushroom: ['mushroom', 'mushroomB', 'mushroom'], rock: ['rock', 'rockB'], can: ['tin'], block: ['abc'], pencil: ['pencil'], pot: ['pot'], gnome: ['gnome'], beachball: ['beachball'], truck: ['truck'], duck: ['duck'], wcan: ['wcan'], boot: ['boot'], castle: ['castle'], handtool: ['trowel', 'handfork'], glove: ['glove'], hose: ['hosecoil'], pruners: ['pruners'], seedpack: ['seeds', 'seedsB', 'seedsC'], soilbag: ['soilbag'], veg: ['cabbage', 'carrot'], tomato: ['tomato'], tray: ['tray'], label: ['tag', 'tagB'], sprinkler: ['sprinkler'], bucket: ['bucket'], crate: ['crate'], twine: ['twine'], barrow: ['barrow'], mug: ['mug'], cereal: ['cereal'], plate: ['plate'], shaker: ['shaker'], bottle: ['bottle'], crumb: ['crumb'], book: ['book'], keycap: ['keycap'], soda: ['soda'], speaker: ['speaker'], sticky: ['sticky'] };
/** What the third side and the buildings are made of; everything else is army plastic. */
const BUGS = new Set(Object.keys(BUGKIT).filter((k) => k.includes('_'))), WINGS = new Set(['waspwing', 'flywing']), NESTS = new Set(['hill', 'nest']), BUILT = new Set(['barracks', 'armory', 'helipad', 'bunker', 'bunkergun', 'shotgun', 'sniper', 'pistol', 'knife', 'mine']);
/** Plants sway and keep to their own green; moulded toys shine; the rest is stone, clay and sand. */
const LEAFY = new Set(['fern', 'daisy', 'veg', 'tomato', 'tray']), MOULDED = new Set(['mushroom', 'can', 'block', 'pencil', 'gnome', 'beachball', 'truck', 'duck', 'wcan', 'boot', 'handtool', 'glove', 'hose', 'pruners', 'sprinkler', 'bucket', 'barrow', 'soilbag', 'mug', 'plate', 'shaker', 'bottle', 'keycap', 'soda', 'speaker']);
const TOYS = ['marble', 'cap', 'stud'], BRIGHT = ['#e8443a', '#2b74d8', '#ffc62e', '#19b3b0', '#ff8a3a', '#8a5bd0'];
const LEATHER = new T.Color('#e9b23c'), BAR_BG = new T.Color('#16221a'), mBase = new T.Matrix4(), HEART = new T.Color('#ff5a6e'), GOLD = new T.Color('#fff2b0'), tmpCol = new T.Color(), tmpFocus = new V(), tmpQ = new V(), tmpM = new T.Matrix4(), tmpD = new V(), QUIET = quiet();
const wrapOff = (d: number, span: number) => ((((d + span * 0.5) % span) + span) % span) - span * 0.5;

const spX = new T.Vector3(), spY = new T.Vector3(), spZ = new T.Vector3(); // axes of a flying spark
type Yard = { worldGroup: T.Group; marbles: View['marbles']; lawns: View['lawns']; patches: Patches | null; flora: View['flora']; warOnly: View['warOnly']; flags: View['flags']; flutter: Butterflies | null; jets: Sprinklers | null; water: T.MeshStandardMaterial; mapImg: HTMLCanvasElement; warm?: boolean };
export class View {
  scene = new T.Scene(); cam = new T.PerspectiveCamera(62, 1, 0.1, 660); r: T.WebGLRenderer; disp = new Map<number, Disp>(); weather: Weather = 'sunny'; private parts: Record<string, Part[]> = {}; private kits: Record<string, Part[]> = {}; private partsList: Part[] = []; private kitsList: [Part, Part][] = []; private ghostsList: { m: T.InstancedMesh; g: T.InstancedBufferAttribute; n: number }[] = []; private sky!: T.Mesh; private clouds!: T.InstancedMesh; private cloudA!: T.InstancedBufferAttribute; private post!: Post; private far = false; private ghosts: Record<string, { m: T.InstancedMesh; g: T.InstancedBufferAttribute; n: number }> = {}; private gh: { y: number; p: number } | null = null; private aids!: T.InstancedMesh; private aidsFar!: T.InstancedMesh; private myArmy = 0; private flora: { hi: T.InstancedMesh; lo: T.InstancedMesh; sh: T.InstancedMesh; l: { x: number; z: number; m: T.Matrix4; c: T.Color }[] }[] = []; private glass_: T.Material | null = null; private floraAt = new V(1e4, 0, 0); private sun!: T.DirectionalLight; private hemi!: T.HemisphereLight; private sunOff = new V(-50, 75, 42); private skyU!: { uHorizon: { value: T.Color }; uZenith: { value: T.Color }; uSunCol: { value: T.Color }; uSunDir: { value: T.Vector3 }; uCloudMix: { value: number } }; private time = { value: 0 }; private corpses: Corpse[] = []; private flying: Flying[] = []; private puffs: Puff[] = []; private tr: { a: T.Vector3; b: T.Vector3; t: number; c: T.Color }[] = []; private scarList: Scar[] = []; private waves: Wave[] = []; private casingList: Casing[] = []; private pollenData: Drift[] = []; private rainData: Drift[] = [];
  private fill!: T.DirectionalLight; private floraDir = new T.Vector3(); private tracers!: T.InstancedMesh; private glow!: T.InstancedMesh; private smoke!: T.InstancedMesh; private shells!: T.InstancedMesh; private bars!: T.InstancedMesh; private rings!: T.InstancedMesh; private scars!: T.InstancedMesh; private scarAlpha!: T.InstancedBufferAttribute; private casings!: T.InstancedMesh; private pollen!: T.InstancedMesh; private pollenMat!: T.MeshBasicMaterial; private rain!: T.InstancedMesh; private flags: { cloth: T.Mesh; ring: T.Mesh; h: number; own?: number; ringC?: string }[] = []; private flash!: T.PointLight; private water!: T.MeshStandardMaterial; shake = 0; /** Seconds the picture still holds its breath after a hard hit. */ hold = 0; /** Who brought the player down: the camera looks their way. */ foe = 0; private pings: { x: number; z: number; t: number }[] = []; mapImg!: HTMLCanvasElement; cmd = { x: 0, z: 0, h: 62 }; private pr = 1; private ft = 16; private slow = 0; private easy = 0; private tries = 0; private best = 1; calm = false; onFx = (_n: string, _x: number, _y: number, _z: number, _v = 0) => {}; private kickBack = 0; private look = 0; private lastMeId = -1;
  private previewGroup = new T.Group(); private previewBunker = new T.Group(); private previewBarracks!: T.Mesh; private previewArmory!: T.Mesh; private previewHelipad!: T.Mesh; private previewGhostMat!: T.MeshStandardMaterial; private previewArcMat!: T.MeshBasicMaterial; private previewLineMat!: T.LineBasicMaterial; private previewArcGeo!: T.BufferGeometry; private previewLineGeo!: T.BufferGeometry; private previewLast = { x: NaN, z: NaN, yaw: NaN };
  private baseZoneGeo!: T.BufferGeometry; private baseZoneRing!: T.Mesh; private baseZoneLast = { x: NaN, z: NaN };
  private bunkerArcs = new T.Group(); private bunkerArcMat!: T.MeshBasicMaterial; private bunkerArcSlots: { m: T.Mesh; geo: T.BufferGeometry; x: number; z: number; yaw: number }[] = [];
  private worldGroup = new T.Group(); private near = { value: new V(1e4, 0, 1e4) }; private lawns: T.InstancedMesh[] = []; private patches: Patches | null = null; private flutter: Butterflies | null = null; private jets: Sprinklers | null = null; private frustum = new T.Frustum(); private ball = new T.Sphere(); private pv = new T.Matrix4();
  constructor(public canvas: HTMLCanvasElement) {
    const r = this.r = new T.WebGLRenderer({ canvas, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' }); r.debug.checkShaderErrors = import.meta.env.DEV; r.shadowMap.enabled = true; r.shadowMap.type = T.PCFShadowMap; shadeLayer(r); r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 1.12; this.pr = Math.min(devicePixelRatio, 1.5); this.post = new Post(r); this.build(); this.resize(); addEventListener('resize', () => this.resize());
  }
  /** Lighter shadows are smaller and redrawn every third frame. Switching them off would change every shader and freeze the game. */
  private shadeEvery = 1; private shadeN = 0;
  private shade(full: number) { this.shadeEvery = full ? 1 : 3; const L = this.sun.shadow, n = full ? 2048 : 1024; if (L.mapSize.x !== n) { L.mapSize.set(n, n); L.map?.dispose(); L.map = null; } this.r.shadowMap.autoUpdate = !!full; this.r.shadowMap.needsUpdate = true; }
  resize() { const w = innerWidth || 1, h = innerHeight || 1; this.r.setPixelRatio(this.pr); this.r.setSize(w, h, false); this.post.size(); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); }
  quality(q: number) { this.best = this.pr = Math.min(devicePixelRatio, [0.7, 1, 1.5][q]); this.tries = 0; this.shade(q > 0 ? 1 : 0); this.post.on = q > 0; this.resize(); }
  /** Dresses both armies; `team` is the side this player is on. */
  dress(l: Look, team: number) { this.myArmy = team; FINISH.value = l.finish; dress(l, team).forEach((c, t) => { TEAM[t].set(c); UIC[t].set(COLORS[t]); }); }
  setWeather(w: Weather) { this.weather = w; if (this.pollen) this.pollen.visible = w !== 'rain'; if (this.rain) this.rain.visible = w === 'rain'; }
  private sway(m: T.Material, amp: number, push = false) { return windLook(m, amp, this.time, push ? this.near : undefined); }
  private build() {
    const s = this.scene, w0 = WEATHER_PRESETS.sunny; s.fog = new T.Fog(w0.fog, w0.fogNear, w0.fogFar);
    this.sunOff.set(w0.sunOff[0], w0.sunOff[1], w0.sunOff[2]);
    this.skyU = { uHorizon: { value: new T.Color(w0.horizon) }, uZenith: { value: new T.Color(w0.zenith) }, uSunCol: { value: new T.Color(w0.sun) }, uSunDir: { value: this.sunOff.clone().normalize() }, uCloudMix: { value: w0.cloudMix } };
    const sky = new T.Mesh(new T.SphereGeometry(600, 32, 16), new T.ShaderMaterial({ uniforms: this.skyU, side: T.BackSide, depthWrite: false, fog: false, vertexShader: 'varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }', fragmentShader: `uniform vec3 uHorizon; uniform vec3 uZenith; uniform vec3 uSunCol; uniform vec3 uSunDir; uniform float uCloudMix; varying vec3 d; float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5); } float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      void main(){ vec3 v = normalize(d); float y = max(v.y,0.); vec3 c = mix(uHorizon, uZenith, pow(y,.55)); vec2 p = v.xz/(y+.18)*1.6; float f = n(p)*.55+n(p*2.1)*.28+n(p*4.3)*.17; vec3 cc = mix(vec3(.96,.94,.88), uSunCol, .35); float cl = smoothstep(mix(.52,.22,uCloudMix), mix(.74,.56,uCloudMix), f)*smoothstep(.03,.28,y)*mix(.85,.92,uCloudMix); c = mix(c, mix(cc, uHorizon*1.02, uCloudMix*.55), cl); float u = max(dot(v, normalize(uSunDir)),0.); float sv = 1.-uCloudMix*.78; c += uSunCol*(pow(u,900.)*3.5*sv+pow(u,18.)*.24*sv); gl_FragColor = vec4(c,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` })); s.add(sky); this.sky = sky; sky.name = 'sky'; sky.renderOrder = 9; // last of the solid things: only the sky that shows is worked out
    const env = new T.Scene(); env.add(sky.clone()); const gr = new T.Mesh(new T.CircleGeometry(300, 24), new T.MeshBasicMaterial({ color: '#4f7a35' })); gr.rotation.x = -Math.PI / 2; gr.position.y = -8; env.add(gr); for (const [x, y, z, w, h, k] of [[-46, 52, 30, 44, 26, 7], [52, 40, -36, 20, 34, 3.2]]) { const lamp = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(k, k, k * 0.94), side: T.DoubleSide, toneMapped: false })); lamp.position.set(x, y, z); lamp.lookAt(0, 0, 0); env.add(lamp); } const pm = new T.PMREMGenerator(this.r); s.environment = pm.fromScene(env, 0.03).texture; s.environmentIntensity = 0.5;
    this.hemi = new T.HemisphereLight(w0.hemiSky, w0.hemiGnd, w0.hemiInt); s.add(this.hemi); const sun = this.sun = new T.DirectionalLight(w0.sun, w0.sunInt); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); const c = sun.shadow.camera; c.left = c.bottom = -58; c.right = c.top = 58; c.near = 10; c.far = 220; sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.05; this.fill = new T.DirectionalLight('#8ecbff', 0.7); this.fill.position.set(30, 34, -100); s.add(this.fill); s.add(sun, sun.target); this.flash = new T.PointLight('#ffb050', 0, 26, 1.6); s.add(this.flash);
    this.rebuildWorld();
    const soft = (c: string, a: string) => { const k = document.createElement('canvas'); k.width = k.height = 64; const x = k.getContext('2d')!, g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, c); if (a === '#000') { g.addColorStop(0.16, '#a8a8a8'); g.addColorStop(0.4, '#363636'); g.addColorStop(0.7, '#0c0c0c'); } g.addColorStop(1, a); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new T.CanvasTexture(k); };
    const pool = (g: T.BufferGeometry, m: T.Material, n: number) => { const i = new T.InstancedMesh(g, m, n); i.frustumCulled = false; i.count = 0; i.setColorAt(0, WHITE); s.add(i); return i; };
    this.tracers = pool(new T.BoxGeometry(0.07, 0.07, 1), new T.MeshBasicMaterial({ blending: T.AdditiveBlending, depthWrite: false, transparent: true }), 320); this.glow = pool(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map: soft('#fff', '#000'), blending: T.AdditiveBlending, depthWrite: false, transparent: true, fog: false }), 700); this.makeClouds(s); this.smoke = pool(new T.DodecahedronGeometry(0.5, 0), new T.MeshLambertMaterial(), 560); this.shells = pool(new T.CapsuleGeometry(0.12, 0.5, 3, 8).rotateX(Math.PI / 2), new T.MeshStandardMaterial({ roughness: 0.4 }), 100);
    this.bars = pool(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ depthTest: false, transparent: true, fog: false }), 360); this.bars.renderOrder = 5; this.rings = pool(new T.RingGeometry(0.9, 1, 48).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ transparent: true, opacity: 0.72, depthTest: false }), 200); this.rings.renderOrder = 4;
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
    const plastic = plasticLook(trim(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.36, metalness: 0 }))), shell = rubberLook(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.44 })), gloss = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.2, transparent: true, opacity: 0.6, side: T.DoubleSide, forceSinglePass: true }), dirt = propLook(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 }), 1), built = brass(plasticLook(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.36 }), 0.32));
    const moulded = plasticLook(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.36 }), 0.32);
    for (const [k, n] of Object.entries(KIT)) this.kits[k] = [k, k + '~'].map((g) => { const m = new T.InstancedMesh(sculpt(g), BUGS.has(k) ? shell : WINGS.has(k) ? gloss : NESTS.has(k) ? dirt : BUILT.has(k) ? built : moulded, n); m.castShadow = !WINGS.has(k); m.receiveShadow = true; m.frustumCulled = false; m.count = 0; m.setColorAt(0, WHITE); s.add(m); return { m, n: 0 }; });
    for (const [hi, lo] of Object.values(this.kits)) if (hi.m.castShadow) { const d = lo.m.userData; hi.m.castShadow = false; d.near = d.all = 0; lo.m.onBeforeRender = () => { lo.m.count = d.near; }; lo.m.onBeforeShadow = () => { lo.m.count = d.all; }; } // a shadow cannot tell the two apart, and it is drawn every frame
    // silhouettes: the figure as one flat shape in its army's colour, for coming and going
    const shape = new T.ShaderMaterial({ side: T.DoubleSide, vertexShader: 'attribute vec2 aG; varying vec3 vC; varying float vH, vP, vF; void main(){ vC = instanceColor; vec4 w = instanceMatrix * vec4(position + normal*.035, 1.); vH = w.y - aG.x; vP = aG.y; vec4 v = modelViewMatrix * w; vec3 n = normalize(mat3(modelViewMatrix) * mat3(instanceMatrix) * normal); vF = pow(1. - abs(dot(n, normalize(-v.xyz))), 2.); gl_Position = projectionMatrix * v; }', fragmentShader: 'varying vec3 vC; varying float vH, vP, vF; void main(){ float c = vP*2.9 - .35, e = vH - c; if (e < 0.) discard; vec3 q = mix(vC*vC*.6 + vC*.45, vec3(1.), vF*.4); q = mix(vec3(1.9,1.8,1.5), q, smoothstep(0., .16, e + step(vP, .001))); gl_FragColor = vec4(q, 1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' });
    for (const k of Object.keys(KIT)) { const src = sculpt(k + '~'), q = new T.BufferGeometry(); q.setIndex(src.index); q.setAttribute('position', src.attributes.position); q.setAttribute('normal', src.attributes.normal); const n = Math.min(KIT[k], 72), g = new T.InstancedBufferAttribute(new Float32Array(n * 2), 2); g.setUsage(T.DynamicDrawUsage); q.setAttribute('aG', g); const m = new T.InstancedMesh(q, shape, n); m.frustumCulled = false; m.count = 0; m.setColorAt(0, WHITE); s.add(m); this.ghosts[k] = { m, g, n: 0 }; }
    this.aids = new T.InstancedMesh(sculpt('kit'), mouldLook(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, emissive: '#ffffff', emissiveIntensity: 0.06 })), 12); this.aids.castShadow = true; this.aids.frustumCulled = false; this.aids.count = 0; shadeBy(this.aids, sculpt('kit~')); s.add(this.aids); this.aidsFar = new T.InstancedMesh(sculpt('kit~'), this.aids.material, 12); this.aidsFar.castShadow = true; this.aidsFar.frustumCulled = false; this.aidsFar.count = 0; s.add(this.aidsFar);
    for (const [k, gs] of Object.entries({ heli: rigs.heli })) this.parts[k] = gs.map((g) => {
      const m = new T.InstancedMesh(g, plastic, 48);
      m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; m.count = 0; m.setColorAt(0, WHITE); s.add(m); return { m, n: 0 };
    });
    this.previewGhostMat = new T.MeshStandardMaterial({ color: '#58e078', transparent: true, opacity: 0.65, depthWrite: false, roughness: 0.45 });
    const ghostBase = new T.Mesh(sculpt('bunker~'), this.previewGhostMat), ghostGun = new T.Mesh(sculpt('bunkergun~'), this.previewGhostMat);
    const segs = 24, rings = 8, range = DEFS[K.Bunker].range;
    this.previewArcGeo = makeArcGeo();
    this.previewArcMat = new T.MeshBasicMaterial({ color: '#58e078', transparent: true, opacity: 0.24, side: T.DoubleSide, forceSinglePass: true, depthWrite: false });
    const previewCone = new T.Mesh(this.previewArcGeo, this.previewArcMat); previewCone.renderOrder = 3;
    const lp: number[] = []; for (let j = 0; j <= rings; j++) { const rad = (j / rings) * range; lp.push(Math.sin(-BUNKER_ARC) * rad, 0.28, Math.cos(-BUNKER_ARC) * rad); }
    for (let i = 1; i <= segs; i++) { const a = -BUNKER_ARC + (i / segs) * BUNKER_ARC * 2; lp.push(Math.sin(a) * range, 0.28, Math.cos(a) * range); }
    for (let j = rings - 1; j >= 0; j--) { const rad = (j / rings) * range; lp.push(Math.sin(BUNKER_ARC) * rad, 0.28, Math.cos(BUNKER_ARC) * rad); }
    this.previewLineGeo = new T.BufferGeometry(); this.previewLineGeo.setAttribute('position', new T.Float32BufferAttribute(lp, 3));
    this.previewLineMat = new T.LineBasicMaterial({ color: '#58e078', transparent: true, opacity: 0.9, depthWrite: false });
    const previewLine = new T.Line(this.previewLineGeo, this.previewLineMat); previewLine.renderOrder = 4;
    this.previewBunker.add(ghostBase, ghostGun, previewCone, previewLine);
    this.previewBarracks = new T.Mesh(sculpt('barracks~'), this.previewGhostMat);
    this.previewArmory = new T.Mesh(sculpt('armory~'), this.previewGhostMat);
    this.previewHelipad = new T.Mesh(sculpt('helipad~'), this.previewGhostMat);
    this.previewBarracks.visible = this.previewArmory.visible = this.previewHelipad.visible = false;
    this.previewGroup.add(this.previewBunker, this.previewBarracks, this.previewArmory, this.previewHelipad); this.previewGroup.visible = false; s.add(this.previewGroup);
    this.baseZoneGeo = new T.RingGeometry(BASE_BUILD_R - 0.6, BASE_BUILD_R, 72, 1).rotateX(-Math.PI / 2);
    this.baseZoneRing = new T.Mesh(this.baseZoneGeo, new T.MeshBasicMaterial({ color: '#58e078', transparent: true, opacity: 0.45, side: T.DoubleSide, forceSinglePass: true, depthWrite: false }));
    this.baseZoneRing.renderOrder = 3; this.baseZoneRing.visible = false; s.add(this.baseZoneRing);
    this.bunkerArcMat = new T.MeshBasicMaterial({ color: COLORS[0], transparent: true, opacity: 0.14, side: T.DoubleSide, forceSinglePass: true, depthWrite: false });
    for (let i = 0; i < 18; i++) { const geo = makeArcGeo(), m = new T.Mesh(geo, this.bunkerArcMat); m.renderOrder = 2; m.visible = false; this.bunkerArcs.add(m); this.bunkerArcSlots.push({ m, geo, x: NaN, z: NaN, yaw: NaN }); }
    this.bunkerArcs.visible = false; s.add(this.bunkerArcs);
    this.partsList = Object.values(this.parts).flat(); this.kitsList = Object.values(this.kits) as [Part, Part][]; this.ghostsList = Object.values(this.ghosts);
  }
  /** Everything that belongs to one map. Each is built once, a slice at a time while the menus are open, and kept. */
  private yards = new Map<MapId, Yard>(); private making: { id: MapId; y: Yard; run: Generator<void> } | null = null; private shown: MapId | null = null; private busy = false;
  private yard(): Yard { return { worldGroup: this.worldGroup, marbles: this.marbles, lawns: this.lawns, patches: this.patches, flora: this.flora, warOnly: this.warOnly, flags: this.flags, flutter: this.flutter, jets: this.jets, water: this.water, mapImg: this.mapImg }; }
  private *raise(): Generator<void> { yield* this.terrain(); yield; yield* this.plants(rng(11)); yield; this.places(); }
  /** Works on a map for `ms`, with the ground of that map in place, and puts back the one being played. True when it is finished. */
  private grow(id: MapId, ms: number): boolean {
    if (this.yards.has(id)) return true; let w = this.making; if (w?.id !== id) w = this.making = { id, y: { worldGroup: new T.Group(), marbles: [], lawns: [], patches: null, flora: [], warOnly: [], flags: [], flutter: null, jets: null, water: null!, mapImg: null! }, run: this.raise() };
    const back = currentMap.id, live = this.yard(), end = performance.now() + ms; setMap(id); Object.assign(this, w.y); eu.order = 'XYZ'; let r = w.run.next(); while (!r.done && performance.now() < end) r = w.run.next();
    w.y = this.yard(); Object.assign(this, live); if (back !== id) setMap(back); if (!r.done) return false;
    w.y.patches = this.pool(w.y); this.kinds(w.y.worldGroup); still(w.y); this.yards.set(id, w.y); this.making = null; return true;
  }
  /** Marbles roll, so they stay as they are; all else that was sown is drawn kind by kind. */
  private pool(y: Yard) { const loose = new Set(y.marbles.map((q) => q.m)), sown = y.lawns.filter((m) => !loose.has(m)); y.lawns = [...loose]; return new Patches(sown, y.worldGroup, SHADE); }
  /** Called while the menus are open: gets the other maps ready behind the picture, so choosing one is instant. */
  ahead(ids: MapId[]) {
    if (this.busy) return; const id = ids.find((q) => !this.yards.get(q)?.warm); if (!id || !this.grow(id, 5)) return; const y = this.yards.get(id)!; this.busy = true;
    void this.post.ready(y.worldGroup, this.cam, this.scene).then(() => { y.warm = true; this.busy = false; });
  }
  /** Puts the current map on show, finishing it first if it has to. */
  rebuildWorld(): void {
    const id = currentMap.id; if (this.shown) this.yards.set(this.shown, Object.assign(this.yards.get(this.shown)!, this.yard())); while (!this.grow(id, 1e4)); this.scene.remove(this.worldGroup); Object.assign(this, this.yards.get(id)!); this.scene.add(this.worldGroup); this.shown = id; this.floraAt.x = 1e4;
    this.scarList.length = 0; this.corpses.length = 0; this.flying.length = 0; this.tr.length = 0; this.puffs.length = 0; this.waves.length = 0; this.pings.length = 0; this.casingList.length = 0; this.disp.clear();
    for (const sl of this.bunkerArcSlots) { sl.x = sl.z = sl.yaw = NaN; sl.m.visible = false; }
    this.previewLast.x = this.previewLast.z = this.previewLast.yaw = NaN;
    this.baseZoneLast.x = this.baseZoneLast.z = NaN; if (this.baseZoneRing) this.baseZoneRing.visible = false;
    this.kinds(this.scene); this.unlit = 2; this.settle = 4000;
  }
  private *terrain(): Generator<void> {
    const idMap = currentMap.id, wg = this.worldGroup;
    const g = new T.PlaneGeometry(GN * CELL, GN * CELL, GN, GN).rotateX(-Math.PI / 2), p = g.attributes.position, col = new Float32Array(p.count * 3), a = new T.Color();
    const img = this.mapImg ?? (this.mapImg = document.createElement('canvas')); img.width = img.height = 170; const x2 = img.getContext('2d')!, id = x2.createImageData(170, 170);
    const dirt = new T.Color('#b58a56'), mud = new T.Color('#8a7b4c'), g1 = new T.Color('#96a83e'), g2 = new T.Color('#b9bf54'), g3 = new T.Color('#74933a'), sand = new T.Color('#e6c98c'), soil = new T.Color('#6b4a30'), tilled = new T.Color();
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
      const n = Math.sin(x * 0.13 + 2) * Math.cos(z * 0.11) + 0.5 * Math.sin(x * 0.37 + z * 0.29), f = Math.sin(x * 1.3) * Math.sin(z * 1.1) * 0.5 + 0.5; a.copy(g1).lerp(n > 0 ? g2 : g3, Math.min(1, Math.abs(n) * 0.7)); a.multiplyScalar(Math.sin((x * 0.8 + z * 0.6) * 0.21) > 0 ? 1.07 : 0.93); let d = 0; for (const q of POINTS) d = Math.max(d, 1 - Math.max(0, Math.hypot(x - q.x, z - q.z) - 7) / 6); for (const q of BASES) d = Math.max(d, 1 - Math.max(0, Math.hypot(x - q.x, z - q.z) - 13) / 7);
      for (const b of BASES) for (const q of POINTS) if (Math.sign(b.x) === Math.sign(q.x) || q.x === 0) { const dx = q.x - b.x, dz = q.z - b.z, t = Math.max(0, Math.min(1, ((x - b.x) * dx + (z - b.z) * dz) / (dx * dx + dz * dz))), w = Math.sin(t * 9 + q.z) * 4 * Math.sin(t * 3.14); d = Math.max(d, 0.8 - Math.max(0, Math.hypot(x - b.x - dx * t, z - b.z - dz * t + w) - 1.6) / 3); } a.lerp(dirt, Math.max(0, Math.min(1, d * (0.7 + f * 0.35)))); POINTS.forEach((q, i) => { const e = Math.hypot(x - q.x, z - q.z) + Math.sin(Math.atan2(x - q.x, z - q.z) * 5) * 1.3; if (i === 0 || i === 4) a.lerp(sand, Math.max(0, Math.min(1, (17 - e) / 1.6))); else if (i !== 2) a.lerp(soil, Math.max(0, Math.min(1, (e - 9.5) / 1.5)) * Math.max(0, Math.min(1, (17.5 - e) / 1.6)) * 0.9); }); if (idMap === 'garden') { const w = furrow(x, z); if (w.in) { const k = 0.82 + 0.18 * Math.sin(x * 2.1 + Math.sin(z * 1.3) * 2); a.lerp(tilled.set(w.up > 0.4 ? '#7d5434' : '#5a3b25').multiplyScalar(k), w.in * 0.95); } } if (y < 0.3) a.lerp(mud, Math.min(1, (0.3 - y) * 1.1)); return a;
    };
    for (let i = 0; i < p.count; i++) { if (i % 1500 === 1499) yield; p.setY(i, GRID[i]); const x = p.getX(i), z = p.getZ(i); shade(x, z, GRID[i]); for (const q of near(x, z)) { if (q.k === 'wall') continue; const e = Math.hypot(x - q.x, z - q.z) - q.r; if (e < 2.4) a.multiplyScalar(0.55 + 0.45 * Math.max(0, e / 2.4)); } col.set([a.r, a.g, a.b], i * 3); } g.setAttribute('color', new T.BufferAttribute(col, 3)); g.computeVertexNormals();
    const waterCol = new T.Color(currentMap.waterColor);
    yield; for (let j = 0; j < 170; j++) for (let i = 0; i < 170; i++) { if (!i && j % 8 === 7) yield; const x = (i / 170 - 0.5) * EDGE * 2, z = (j / 170 - 0.5) * EDGE * 2, y = ground(x, z); shade(x, z, y); if (y < WATER) a.copy(waterCol); const l = 0.8 + (ground(x - 1.5, z) - ground(x + 1.5, z)) * 0.12; const b = a.clone().multiplyScalar(l).convertLinearToSRGB(); id.data.set([b.r * 255, b.g * 255, b.b * 255, 255], (j * 170 + i) * 4); } x2.putImageData(id, 0, 0);
    yield; let tx: T.CanvasTexture, rough = 1, envInt = 0.5;
    if (idMap === 'kitchen') { tx = makeWoodTex(); rough = 0.62; envInt = 0.65; }
    else if (idMap === 'desk') { tx = makeDeskMatTex(); rough = 0.72; envInt = 0.55; }
    else {
      const k = document.createElement('canvas'); k.width = k.height = 256; const c = k.getContext('2d')!, rr = rng(4); c.fillStyle = '#dedede'; c.fillRect(0, 0, 256, 256); for (let i = 0; i < 2600; i++) { const v = 175 + rr() * 80; c.fillStyle = `rgba(${v},${v},${v * 0.95},.5)`; c.beginPath(); c.ellipse(rr() * 256, rr() * 256, 1 + rr() * 5, 1 + rr() * 2, rr() * 6, 0, 7); c.fill(); }
      tx = new T.CanvasTexture(k); tx.wrapS = tx.wrapT = T.RepeatWrapping; tx.repeat.set(38, 38); tx.colorSpace = T.SRGBColorSpace; tx.anisotropy = 8;
    }
    const gm = new T.MeshStandardMaterial({ vertexColors: true, map: tx, roughness: rough, envMapIntensity: envInt }), look = idMap === 'garden' ? lawnLook(gm, this.time) : gm, Q = 3, side = GN / Q, all = g.index!.array;
    for (let j = 0; j < Q; j++) for (let i = 0; i < Q; i++) { const part = new T.BufferGeometry(), ix: number[] = [], box = new T.Box3(); for (const [k, at] of Object.entries(g.attributes)) part.setAttribute(k, at); for (let v = j * side; v < (j + 1) * side; v++) for (let q = (v * GN + i * side) * 6; q < (v * GN + (i + 1) * side) * 6; q++) { ix.push(all[q]); box.expandByPoint(ps.fromBufferAttribute(p, all[q])); } part.setIndex(ix); part.boundingBox = box; part.boundingSphere = box.getBoundingSphere(new T.Sphere()); const m = new T.Mesh(part, look); m.receiveShadow = true; m.renderOrder = 8; wg.add(m); }
    if (idMap === 'desk') {
      const stitch = makeDeskBorder();
      wg.add(stitch);
    }
    yield; const N = 128, dat = new Uint8Array(N * N * 4); const hh = (i: number, j: number) => { const u = (i / N) * 6.2832, v = (j / N) * 6.2832; return Math.sin(u * 3 + Math.sin(v * 2)) + Math.sin(v * 4 + Math.cos(u * 3)) + 0.6 * Math.sin(u * 7 + v * 5); }; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) dat.set([128 + (hh(i - 1, j) - hh(i + 1, j)) * 60, 128 + (hh(i, j - 1) - hh(i, j + 1)) * 60, 235, 255], (j * N + i) * 4); const nt = new T.DataTexture(dat, N, N); nt.wrapS = nt.wrapT = T.RepeatWrapping;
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
    yield; waterLook(this.water, this.time, idMap === 'kitchen' ? '#c79a6b' : idMap === 'desk' ? '#c8ffe9' : '#f2fffb');
    const wm = new T.Mesh(new T.PlaneGeometry(isGarden ? 60 : 240, isGarden ? 260 : 240).rotateX(-Math.PI / 2), this.water); wm.position.y = WATER; wm.receiveShadow = true; wg.add(wm);
  }
  private *plants(r: () => number): Generator<void> {
    // what has a flat bottom goes as deep as its lowest edge, so nothing hovers over a slope
    const sit = (p: { x: number; z: number; r: number }, k: string) => { let y = ground(p.x, p.z); if (!LEAFY.has(k)) for (let i = 0; i < 8; i++) y = Math.min(y, ground(p.x + Math.sin(i * 0.785) * p.r * 0.9, p.z + Math.cos(i * 0.785) * p.r * 0.9)); return Math.max(y, ground(p.x, p.z) - 1.4); };
    const wg = this.worldGroup, idMap = currentMap.id;
    const sinkY = idMap === 'garden' ? -0.25 : -0.1;
    const leafy = this.sway(propLook(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, side: T.DoubleSide }), 0.7, true), 0.0022), still = propLook(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.68, side: T.DoubleSide }), 0.8), paper = propLook(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, side: T.DoubleSide }), 0.16), clay = leafTone(propLook(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, side: T.DoubleSide }), 0.45)), gloss = mouldLook(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, side: T.DoubleSide })); leafTone(leafy as T.MeshStandardMaterial);
    for (const [k, kinds] of Object.entries(FLORA)) { const byName = new Map<string, typeof PROPS>(); for (let j = 0; j < kinds.length; j++) { const list = PROPS.filter((p) => p.k === k && Math.floor(p.v * 0.9999 * kinds.length) === j); if (!list.length) continue; const prev = byName.get(kinds[j]); if (prev) prev.push(...list); else byName.set(kinds[j], list); } for (const [name, l] of byName) { yield; const [hi, lo] = [name, name + '~'].map((g) => { const m = new T.InstancedMesh(sculpt(g), LEAFY.has(k) ? leafy : MOULDED.has(k) ? gloss : k === 'cereal' || k === 'seedpack' || k === 'book' || k === 'sticky' ? paper : k === 'pot' ? clay : still, l.length); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.setColorAt(0, WHITE); wg.add(m); return m; });
      const sh = new T.InstancedMesh(lo.geometry, SHADE, l.length); sh.castShadow = true; sh.frustumCulled = false; sh.layers.set(1); hi.castShadow = false; lo.castShadow = false; wg.add(sh);
      this.flora.push({ hi, lo, sh, l: l.map((p) => { const u = (p.v * 97) % 1, tilt = k === 'rock' || k === 'pencil' ? 0.12 : k === 'beachball' ? 0.9 : k === 'duck' && ground(p.x, p.z) < WATER ? 0 : 0.05, floor = k === 'duck' ? Math.max(ground(p.x, p.z), WATER - 0.5) : sit(p, k); return { x: p.x, z: p.z, m: new T.Matrix4().compose(new V(p.x, floor + sinkY, p.z), new T.Quaternion().setFromEuler(new T.Euler((u - 0.5) * tilt * 2, p.yaw, tilt * (0.5 - u))), new V(p.s, p.h / PROP_H[k], p.s)), c: k === 'fern' ? new T.Color().setHSL(0.4 + u * 0.12, 0.25, 0.84 + u * 0.1) : k === 'rock' ? new T.Color().setHSL(0.09, 0.12 * u, 0.86 + u * 0.12) : new T.Color('#ffffff') }; }) });
    } }
    const addFrame = (wIn: number, wOut: number, yBot: number, yTop: number, fm: T.Material) => {
      const th = wOut - wIn, h = yTop - yBot, yc = (yBot + yTop) * 0.5, off = wIn + th * 0.5;
      const gNS = new T.BoxGeometry(wOut * 2, h, th), gEW = new T.BoxGeometry(th, h, wIn * 2);
      const m = new T.Mesh(join(...[-1, 1].flatMap((s) => [gNS.clone().translate(0, yc, s * off), gEW.clone().translate(s * off, yc, 0)])), fm); m.castShadow = m.receiveShadow = true; wg.add(m);
    };
    /** No small toy lies inside another: each claims its own spot on the floor. */
    const BULK: Record<string, number> = { marble: 0.5, cap: 0.65, stud: 1.25, oring: 0.7, pin: 0.5, clip: 0.85, bean: 0.45 }, claimed = new Map<number, [number, number, number][]>(), claim = (name: string, x: number, z: number) => { const b = BULK[name]; if (!b) return true; const i = Math.floor((x + 120) / 3), j = Math.floor((z + 120) / 3); for (let u = -1; u < 2; u++) for (let v = -1; v < 2; v++) for (const q of claimed.get((j + v) * 100 + i + u) ?? []) if (Math.hypot(q[0] - x, q[1] - z) < q[2] + b) return false; const at = claimed.get(j * 100 + i); if (at) at.push([x, z, b]); else claimed.set(j * 100 + i, [[x, z, b]]); return true; };
    /** Small things lying about, in patches that are drawn only when near. */
    const glass = (this.glass_ ??= glassLook());
    const litter = function* (this: View, list: [string, number, number, string[]][]): Generator<void> { const CL = 5, matt = propLook(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 })), tint = new T.Color(); for (const [name, n, big, cols] of list) { yield; const at: [number, number, number][][] = Array.from({ length: CL * CL }, () => []); for (let i = 0; i < n; i++) { const g = Math.floor(i / 7) * 3.77, loose = i % 3 === 0, x = loose ? (r() * 2 - 1) * 104 : Math.sin(g * 12.9) * 100 + (r() - 0.5) * 9, z = loose ? (r() * 2 - 1) * 104 : Math.sin(g * 78.2) * 100 + (r() - 0.5) * 9, y = ground(x, z); if (y < 0.1 || PROPS.some((p) => Math.hypot(p.x - x, p.z - z) < p.r + 0.7) || BASES.some((p) => Math.hypot(p.x - x, p.z - z) < 14.5) || !claim(name, x, z)) continue; const c = (v: number) => Math.min(CL - 1, Math.floor(((v + 108) / 216) * CL)); at[c(z) * CL + c(x)].push([x, y, z]); }
      yield; for (const l of at) if (l.length) { const m = new T.InstancedMesh(name === 'marble' ? new T.SphereGeometry(MARBLE, 26, 18) : sculpt(name), name === 'marble' ? glass : name === 'pebble' || name === 'oring' ? matt : gloss, l.length); l.forEach(([x, y, z], i) => { const k = name === 'marble' ? 0.85 + r() * 0.35 : big * (0.65 + r() * 0.7); if (name === 'marble') y += MARBLE * k - 0.02; m.setMatrixAt(i, m4.compose(ps.set(x, y - 0.01, z), q4.setFromEuler(eu.set((r() - 0.5) * 0.16, r() * 6.28, (r() - 0.5) * 0.16)), sc.setScalar(k))); if (name === 'marble') this.marbles.push({ m, i, x, z, k, vx: 0, vz: 0, q: q4.clone() }); m.setColorAt(i, tint.set(cols[Math.floor(r() * cols.length)])); }); m.castShadow = name !== 'pebble' && name !== 'oring' && name !== 'bean' && name !== 'clip'; m.receiveShadow = true; m.computeBoundingSphere(); if (name === 'marble') m.boundingSphere!.radius += 12; m.userData.small = true; if (LIGHT.has(name)) { m.userData.near = m.geometry; m.userData.far = sculpt(name + '~'); if (m.castShadow) shadeBy(m, m.userData.far); } wg.add(m); this.lawns.push(m); } } };
    if (idMap === 'garden') {
      const grass = this.sway(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: T.DoubleSide, envMapIntensity: 0.5 }), 0.06, true), tufts = [tuft(7, 1.15, 0.075, 0.5, 2), tuft(6, 1.55, 0.085, 0.45, 8)], CH = 7, spots: [number, number][][] = Array.from({ length: CH * CH }, () => []);
      for (let i = 0; i < 15000; i++) { if (i % 1500 === 1499) yield; const x = (r() * 2 - 1) * 112, z = (r() * 2 - 1) * 112, y = ground(x, z); if (y < 0.1 || furrow(x, z).in > 0.15 || POINTS.some((p) => Math.hypot(p.x - x, p.z - z) < 8 + r() * 3) || BASES.some((p) => Math.hypot(p.x - x, p.z - z) < 14)) continue; if (Math.sin(x * 0.16) * Math.cos(z * 0.14) + Math.sin(x * 0.05 + z * 0.06) + r() * 1.5 < 0.1) continue; const c = (v: number) => Math.min(CH - 1, Math.floor(((v + 112) / 224) * CH)); spots[c(z) * CH + c(x)].push([x, z]); }
      const col = new T.Color(); for (let ci = 0; ci < spots.length; ci++) { const l = spots[ci]; if (!l.length) continue; if (ci % 6 === 0) yield; const m = new T.InstancedMesh(tufts[ci % 2], grass, l.length); l.forEach(([x, z], i) => { const k = 0.7 + r() * 0.65; m.setMatrixAt(i, m4.compose(ps.set(x, ground(x, z) - 0.05, z), q4.setFromEuler(eu.set(0, r() * 6.28, 0)), sc.set(k, k * (0.8 + r() * 0.5), k))); m.setColorAt(i, col.setHSL(0.185 + r() * 0.06, 0.58, 0.36 + r() * 0.14)); }); m.receiveShadow = true; m.computeBoundingSphere(); wg.add(m); this.lawns.push(m); }
      // what falls between the blades: clover, stones, dry leaves and twigs, in patches that are drawn only when near
      const floorMat = propLook(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: T.DoubleSide })), CL = 5; for (const [name, n, big] of [['clover', 3600, 0.82], ['pebble', 1500, 1], ['dryLeaf', 900, 1.1], ['twig', 420, 0.8], ['marble', 130, 0.9], ['cap', 90, 0.85], ['stud', 110, 0.8]] as const) { yield; const at: [number, number, number][][] = Array.from({ length: CL * CL }, () => []); for (let i = 0; i < n; i++) { if (i % 600 === 599) yield; let x = (r() * 2 - 1) * 104, z = (r() * 2 - 1) * 104; if (name === 'clover') { const g = Math.floor(i / 9) * 7.13; x = Math.sin(g * 12.9) * 104 + (r() - 0.5) * 5; z = Math.sin(g * 78.2) * 104 + (r() - 0.5) * 5; } const y = ground(x, z); if (y < 0.1 || Math.abs(x) > 106 || Math.abs(z) > 106 || PROPS.some((p) => Math.hypot(p.x - x, p.z - z) < p.r + (name === 'twig' ? 1.6 : 0.6)) || BASES.some((p) => Math.hypot(p.x - x, p.z - z) < 14) || !claim(name, x, z)) continue; const c = (v: number) => Math.min(CL - 1, Math.floor(((v + 108) / 216) * CL)); at[c(z) * CL + c(x)].push([x, y, z]); }
        yield; for (const l of at) if (l.length) { const m = new T.InstancedMesh(name === 'marble' ? new T.SphereGeometry(MARBLE, 26, 18) : sculpt(name), name === 'marble' ? glass : TOYS.includes(name) ? gloss : floorMat, l.length); l.forEach(([x, y, z], i) => { const k = name === 'marble' ? 0.85 + r() * 0.35 : big * (0.6 + r() * 0.9); if (name === 'marble') y += MARBLE * k - 0.02; m.setMatrixAt(i, m4.compose(ps.set(x, y - 0.02, z), q4.setFromEuler(eu.set((r() - 0.5) * 0.3, r() * 6.28, (r() - 0.5) * 0.3)), sc.setScalar(k))); if (name === 'marble') this.marbles.push({ m, i, x, z, k, vx: 0, vz: 0, q: q4.clone() }); m.setColorAt(i, TOYS.includes(name) ? col.set(BRIGHT[Math.floor(r() * BRIGHT.length)]) : col.setHSL(0.1 + r() * 0.1, 0.2, 0.7 + r() * 0.25)); }); m.castShadow = TOYS.includes(name); m.receiveShadow = true; m.computeBoundingSphere(); if (name === 'marble') m.boundingSphere!.radius += 12; m.userData.small = true; if (LIGHT.has(name)) { m.userData.near = m.geometry; m.userData.far = sculpt(name + '~'); if (m.castShadow) shadeBy(m, m.userData.far); } wg.add(m); this.lawns.push(m); } }
      yield; this.flutter = new Butterflies(16, r); wg.add(this.flutter.group);
      const single = mouldLook(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, side: T.DoubleSide })), jets = PROPS.filter((q) => q.k === 'sprinkler'); this.jets = new Sprinklers(jets.map((q) => ({ x: q.x, y: ground(q.x, q.z), z: q.z, s: q.s, yaw: q.yaw })), sculpt('sprinkhead'), gloss); wg.add(this.jets.group);
      for (const q of jets) wg.add(hoseRun([q.x + (Math.sin(q.yaw) * 0.8 - Math.cos(q.yaw) * 3.12) * q.s, q.z + (Math.cos(q.yaw) * 0.8 + Math.sin(q.yaw) * 3.12) * q.s], q.yaw - 0.7, 26, single, sit(q, 'sprinkler') + 0.36 * q.s));
      // the lawn that walls the garden in, and the fence beyond it
      yield;
      const wild = this.sway(wildGrass(), 0.0012), kinds = [clump(9, 15, 0.62, 0.75, 0, 21), clump(8, 12.5, 0.85, 1.25, 0, 34), clump(6, 13.5, 0.55, 0.8, 2, 55)], runs = new Map<string, { g: T.BufferGeometry; l: [T.Matrix4, T.Color][] }>();
      for (let i = 0; i < 620; i++) { const side = i % 4, t = (r() * 2 - 1) * 122, o = EDGE + 3 + r() * 15, x = side < 2 ? t : side === 2 ? o : -o, z = side < 2 ? (side ? o : -o) : t, k = 0.7 + r() * 0.7, key = `${side}:${Math.floor((t + 122) / 20.4)}:${i % 3}`; let run = runs.get(key); if (!run) runs.set(key, (run = { g: kinds[i % 3], l: [] })); run.l.push([new T.Matrix4().compose(ps.set(x, ground(x, z) - 0.5, z), q4.setFromEuler(eu.set(0, r() * 6.28, 0)), sc.set(k, k, k)), new T.Color().setHSL(0.235 + r() * 0.055, 0.74, 0.118 + r() * 0.055)]); }
      for (const { g, l } of runs.values()) { const m = new T.InstancedMesh(g, wild, l.length); l.forEach(([q, c], i) => { m.setMatrixAt(i, q); m.setColorAt(i, c); }); m.castShadow = true; m.computeBoundingSphere(); m.boundingSphere!.radius += 2; m.userData.wild = true; wg.add(m); this.lawns.push(m); }
      yield; wg.add(fence()); yield; wg.add(backdrop((m, amp) => this.sway(m, amp))); yield; this.paths(r, wg);
      const lawn = new T.Mesh(squareRim(118, 330), new T.MeshStandardMaterial({ color: '#7f9640', roughness: 1 })); lawn.position.y = 6; wg.add(lawn);
    } else if (idMap === 'kitchen') {
      const oakBevel = new T.MeshStandardMaterial({ color: '#8a5830', roughness: 0.5, envMapIntensity: 0.6 }), oakCap = new T.MeshStandardMaterial({ color: '#a56b3b', roughness: 0.44, envMapIntensity: 0.65 });
      addFrame(114.5, 118, 9.5, 14.4, oakBevel); addFrame(116.5, 131, 14.0, 17.2, oakCap); addFrame(124, 129, -34, 15.6, oakBevel); yield; wg.add(kitchen(makeTileTex()), beams('kitchen'));
      yield* litter.call(this, [['oring', 950, 1, ['#e8a040', '#e2603c', '#f0c04c', '#6fb255']], ['bean', 420, 1, ['#6b3f22', '#7d4a28']], ['pebble', 1500, 0.8, ['#e3b878', '#c98f4e', '#f0d6a4']], ['cap', 70, 0.85, BRIGHT], ['stud', 90, 0.8, BRIGHT], ['marble', 60, 0.9, BRIGHT]]);
    } else {
      const trimMat = new T.MeshStandardMaterial({ color: '#8a5f3e', roughness: 0.46, envMapIntensity: 0.6 }), lipMat = new T.MeshStandardMaterial({ color: '#6f4a30', roughness: 0.5, envMapIntensity: 0.6 }), accentMat = new T.MeshStandardMaterial({ color: '#3f86ff', emissive: '#1e4a96', emissiveIntensity: 0.55, roughness: 0.3 });
      addFrame(114.5, 118, 9.5, 14.4, lipMat); addFrame(116.5, 131, 14.0, 17.2, trimMat); addFrame(124, 129, -34, 15.6, trimMat); addFrame(115.2, 116.2, 14.3, 14.8, accentMat); yield; wg.add(den(makeMonitorTex(), makeMonitorGlowTex()), beams('desk'));
      yield* litter.call(this, [['clip', 420, 0.9, BRIGHT], ['pin', 170, 0.9, BRIGHT], ['pebble', 700, 0.55, ['#e8a0a8', '#f0c8c0', '#d8d0c4']], ['cap', 70, 0.85, BRIGHT], ['stud', 170, 0.85, BRIGHT], ['marble', 70, 0.9, BRIGHT]]);
    }
  }
  /** Stepping stones from each base to its points, laid along the worn paths. */
  private paths(r: () => number, wg: T.Group) {
    const at: T.Matrix4[] = [], up = new V(0, 1, 0), nn = new V(), q = new T.Quaternion(), spots: [number, number][] = [];
    for (const b of BASES) for (const p of POINTS) if (Math.sign(b.x) === Math.sign(p.x) || p.x === 0) { const dx = p.x - b.x, dz = p.z - b.z, L = Math.hypot(dx, dz), n = Math.round(L / 6.4); for (let i = 1; i < n; i++) { const t = i / n, x = b.x + dx * t + (r() - 0.5), z = b.z + dz * t - Math.sin(t * 9 + p.z) * 4 * Math.sin(t * 3.14); if (ground(x, z) < 0.2 || Math.hypot(x - b.x, z - b.z) < 16 || POINTS.some((o) => Math.hypot(o.x - x, o.z - z) < 11.5) || PROPS.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + 2.2) || spots.some(([a, c]) => Math.hypot(a - x, c - z) < 5)) continue; spots.push([x, z]);
      nn.set(ground(x - 1.5, z) - ground(x + 1.5, z), 3, ground(x, z - 1.5) - ground(x, z + 1.5)).normalize(); q.setFromUnitVectors(up, nn).multiply(new T.Quaternion().setFromAxisAngle(up, r() * 6.28)); const k = 0.8 + r() * 0.3; at.push(new T.Matrix4().compose(new V(x, ground(x, z) - 0.02, z), q, new V(k, 1, k))); } }
    const m = new T.InstancedMesh(sculpt('paver'), propLook(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }), 1.1), at.length); at.forEach((a, i) => { m.setMatrixAt(i, a); m.setColorAt(i, tmpC.setHSL(0.1, 0.12, 0.8 + r() * 0.15)); }); m.receiveShadow = true; m.computeBoundingSphere(); wg.add(m);
  }
  private places() {
    const wg = this.worldGroup, flagMat = (c: string | T.Color) => this.sway(new T.MeshStandardMaterial({ color: c, roughness: 0.6, side: T.DoubleSide }), 0.03);
    const cloth = new T.PlaneGeometry(3.4, 2.1, 10, 4).translate(1.75, 0, 0); const cp = cloth.attributes.position; for (let i = 0; i < cp.count; i++) cp.setZ(i, Math.sin(cp.getX(i) * 2.2) * 0.18 * cp.getX(i) * 0.4); cloth.computeVertexNormals(); const pole = new T.CylinderGeometry(0.11, 0.14, 11, 8).translate(0, 5.5, 0), steel = new T.MeshStandardMaterial({ color: '#e8e2cf', roughness: 0.4 });
    const poles = new T.InstancedMesh(pole, steel, POINTS.length); poles.castShadow = true; poles.frustumCulled = false; wg.add(poles); this.warOnly.push(poles);
    for (const p of POINTS) { const y = ground(p.x, p.z), po = poles; po.setMatrixAt(this.flags.length, m4.makeTranslation(p.x, y, p.z)); const c = new T.Mesh(cloth, flagMat('#f1ead6')); c.position.set(p.x, y + 9.6, p.z); c.castShadow = true; const rg = new T.RingGeometry(9.6, 10, 72, 1).rotateX(-Math.PI / 2), rp = rg.attributes.position; for (let i = 0; i < rp.count; i++) rp.setY(i, ground(p.x + rp.getX(i), p.z + rp.getZ(i)) + 0.14); const ring = new T.Mesh(rg, new T.MeshBasicMaterial({ color: '#fff', transparent: true, opacity: 0.85, side: T.DoubleSide, forceSinglePass: true, depthWrite: false })); ring.position.set(p.x, 0, p.z); wg.add(c, ring); this.warOnly.push(c, ring); this.flags.push({ cloth: c, ring, h: 0 }); }
    const floorLook = propLook(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), currentMap.id === 'garden' ? 1 : 0.5, currentMap.id !== 'garden');
    BASES.forEach((b, t) => { const y = ground(b.x, b.z), home = new T.Group(), look = brass(plasticLook(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.36 }), 0.32), TEAM[t]); home.position.set(b.x, y, b.z); home.rotation.y = t ? Math.PI : 0;
      const put = (n: string, x: number, h: number, z: number, yaw = 0, m: T.Material = look) => { const o = new T.Mesh(sculpt(n), m); o.position.set(x, h, z); o.rotation.y = yaw; o.castShadow = o.receiveShadow = true; if (!LIGHTER.has(n)) { home.add(o); return; } home.updateMatrix(); o.updateMatrix(); const c = new T.InstancedMesh(o.geometry, m, 1); c.setMatrixAt(0, m4.multiplyMatrices(home.matrix, o.matrix)); c.setColorAt(0, WHITE); c.castShadow = c.receiveShadow = true; c.computeBoundingSphere(); c.userData.wild = true; c.userData.far = sculpt(n + '~'); this.lawns.push(c); }; const floor = currentMap.id === 'garden' ? 'camp' : 'matting'; put(floor, 0, 0.02, 0, 0, floorLook); home.children[0].castShadow = false; put('tower', -9, 0, 0); for (let i = 0; i < 15; i++) { const a = -Math.PI / 2 - 1.35 + (i / 14) * 2.7; put(i % 2 ? 'wallB' : 'wallA', Math.sin(a) * 12.4, 0.05, Math.cos(a) * 12.4, a); }
      const po = new T.Mesh(pole, steel), c = new T.Mesh(cloth, flagMat('#ffffff')); (c.material as T.MeshStandardMaterial).color = TEAM[t]; const x = b.x + (t ? 8 : -8); po.position.set(x, 4, b.z + 5); c.position.set(x, 13.6, b.z + 5); po.castShadow = true; wg.add(home, po, c); this.warOnly.push(po, c); });
  }

  // ---- drawing bodies
  private put(rig: string, i: number, m: T.Matrix4, c: T.Color) { if (this.gh) return; const p = this.parts[rig][i]; if (p.n >= p.m.instanceMatrix.count) return; p.m.setMatrixAt(p.n, m); p.m.setColorAt(p.n++, c); }
  private kit(name: string, m: T.Matrix4, c: T.Color) { if (this.gh) { const g = this.ghosts[name], n = g.n; if (n >= g.m.instanceMatrix.count) return; g.m.setMatrixAt(n, m); g.m.setColorAt(n, UIC[TEAM.indexOf(c)] ?? c); g.g.setXY(n, this.gh.y, this.gh.p); g.n++; return; } const p = this.kits[name][this.far ? 1 : 0]; if (p.n >= p.m.instanceMatrix.count) return; p.m.setMatrixAt(p.n, m); p.m.setColorAt(p.n++, c); }
  private local(base: T.Matrix4, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) { return mB.multiplyMatrices(base, mA.compose(ps.set(x, y, z), q4.setFromEuler(eu.set(rx, ry, rz, 'YXZ')), sc.set(1, 1, 1))); }
  private figure(k: K, team: number, hero: boolean, w: number, d: Disp, base: T.Matrix4, t: number) {
    const c = this.skin ?? TEAM[team], s = Math.sin(d.ph) * d.mv;
    this.far = tmpV.setFromMatrixPosition(base).distanceTo(this.cam.position) * (this.cam.fov / 64) > (k === K.Tank || k === K.Mortar || k === K.Heli || k === K.Beetle || isMount(k) || k === K.Bunker ? 40 : isBuilding(k) || k === K.Hill ? 64 : 21);
    const put = (n: string, m: T.Matrix4) => { if (this.far && n.includes('_feel')) return; this.kit(n, m, isBug(k) || isMount(k) ? WHITE : ARMS.has(n) && !this.gh ? BLACK : c); };
    if (k === K.Rifle || k === K.Hero) {
      const top = this.skin && hero ? this.capOf(this.skin) : hat(LOOK, team === this.myArmy, hero, d.v ?? 0);
      if (LOOK.style === 0) {
        // one solid piece on its stand: it rocks from edge to edge and hops, the way a hand walks a toy
        const off = (d.v ?? 0) * 1.7, party = d.cheer ? Math.min(1, d.cheer * 3) : 0, roll = Math.sin(d.ph) * 0.2 * d.mv + Math.sin(t * 8 + off) * 0.14 * party, hop = Math.abs(Math.cos(d.ph)) * 0.2 * d.mv + Math.abs(Math.sin(t * 8 + off)) * 0.42 * party + Math.abs(Math.sin(roll)) * 0.4, low = d.st === 2 ? 1.45 : d.st === 1 ? 0.35 : 0;
        MOVES.fire.f(this.pose, 0, Object.assign(this.say, { pitch: d.pitch, kick: d.kick, v: 0, sp: 0, dir: 0, carry: 0, w })); man(this.pose, mC.copy(this.local(base, 0, hop, -d.kick * 0.05, 0.1 * d.mv + low, Math.sin(d.ph) * 0.16 * d.mv + party * Math.sin(t * 4 + off) * 0.5, roll)), { hero, head: top, w, base: true }, put);
      } else { if (d.rd) mC.copy(this.local(base, 0, 0, 0, 0, d.rd, 0)); else mC.copy(base); man(d.act?.P ?? STAND, mC, { hero, head: top, w }, put); }
    }
    else if (k === K.Mortar) {
      const go = d.mv > 0.35, team_ = team === this.myArmy; this.kit('m_tube', this.local(base, 0, go ? 0.42 + Math.abs(s) * 0.03 : 0, -d.kick * 0.1, go ? 0.45 : -d.kick * 0.07), this.gh ? c : BLACK);
      for (const i of [0, 1]) { const m = go ? this.local(base, 0, 0, i ? -0.87 : 1.06) : this.local(base, i ? 0.74 : -0.74, 0, i ? 0.16 : 0.12, 0, (i ? -1 : 1) * Math.PI * 0.42); man((i ? d.act2 : d.act)?.P ?? STAND, mC.copy(m), { hero: false, head: hat(LOOK, team_, false, (d.v ?? 0) + i), w: 0, bare: true }, put); }
    }
    else if (k === K.Tank) { this.kit('hull', this.local(base, 0, Math.abs(s) * 0.03, 0, -d.kick * 0.03), c); this.kit('turret', this.local(base, 0, 0, -d.kick * 0.35, -d.kick * 0.04, d.aim - d.yaw), c); }
    else if (k === K.Heli) { this.kit('heli', this.local(base, 0, 0, 0, d.mv * 0.2, 0, Math.sin(t * 1.7 + d.x) * 0.05), c); this.put('heli', 0, this.local(base, 0, 1.75, 0.1 + d.mv * 0.3, d.mv * 0.2, t * 26), c); this.put('heli', 1, this.local(base, 0.16, 0.95 + d.mv * 0.8, -4.1, t * 30), c); }
    else if (k === K.Bunker) { this.kit('bunker', this.local(base, 0, 0, 0), c); this.kit('bunkergun', this.local(base, 0, 0, -d.kick * 0.14, 0, d.aim - d.yaw), this.gh ? c : BLACK); }
    else if (k === K.Barracks) this.kit('barracks', this.local(base, 0, 0, 0), c);
    else if (k === K.Armory) this.kit('armory', this.local(base, 0, 0, 0), c);
    else if (k === K.Helipad) this.kit('helipad', this.local(base, 0, 0, 0), c);
    else if (isBug(k) && k !== K.Hill) { const inside = currentMap.bugStyle === 'indoor', r = k === K.Ant ? 'ant' : k === K.Beetle ? (inside ? 'roach' : 'beetle') : inside ? 'fly' : 'wasp', v = d.v ?? 0, rest = 1 - Math.min(1, d.mv * 3); bug(r, base, { ph: d.stride ?? 0, mv: Math.min(1, d.mv * 1.3), atk: d.atk, t: t + v * 0.37, v, dead: d.t ?? -1, look: 0, groom: k === K.Ant ? rest * Math.max(0, Math.min(1, Math.sin(t * 0.8 + v) * 4 - 2.4)) : 0 }, put); }
    else if (isMount(k)) { const lady = k === K.Lady, r = lady ? 'lady' : 'beetle', v = d.v ?? 0; bug(r, base, { ph: d.stride ?? 0, mv: Math.min(1, d.mv * 1.3), atk: d.atk, t: t + v * 0.37, v, dead: d.t ?? -1, look: d.on ? 0 : Math.sin(t * 0.5 + v), fly: lady ? d.fly ?? 0 : 0 }, (n, m) => { this.kit(n, m, WHITE); if (n === r + '_body' && (d.t ?? -1) < 0) this.kit('saddle', mC.multiplyMatrices(m, mA.compose(ps.set(0, lady ? 0.62 : 0.97, lady ? 0.66 : -0.12), q4.setFromEuler(eu.set(lady ? 0.2 : 0.04, 0, 0)), sc.setScalar(lady ? 0.62 : 0.95))), team < 2 ? c : LEATHER); }); }
    else if (k === K.Hill) this.kit(currentMap.bugStyle === 'indoor' ? 'nest' : 'hill', this.local(base, 0, currentMap.bugStyle === 'indoor' ? -0.3 : -0.65, 0), WHITE);
  }
  /** Who won: the camera walks round him while he dances. */ star = 0; private starT = 0; starA = 0;
  private warOnly: T.Object3D[] = []; private wall: T.Mesh | null = null; private beams: T.InstancedMesh | null = null; private wallAt = '';
  /** The edge of a quick match: striped tape on posts round an arena, a wall of light where the ring closes. */
  private fence(g: Rules | null, now: number) {
    for (const o of this.warOnly) o.visible = !g; if (this.wall) this.wall.visible = !!g; if (this.beams) this.beams.visible = g?.mode === 'last'; if (!g) return; const N = 160;
    if (!this.wall) {
      const geo = new T.CylinderGeometry(1, 1, 1, N, 1, true), m = new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, forceSinglePass: true, uniforms: { uT: { value: 0 }, uR: { value: 46 }, uTape: { value: 1 } }, vertexShader: 'varying vec2 q; uniform float uTape; void main(){ q = vec2(uv.x, uv.y * (uTape > .5 ? 1.7 : 26.)); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
        fragmentShader: `varying vec2 q; uniform float uT, uR, uTape; void main(){ float len = q.x * 6.28318 * uR; if (uTape > .5) { float n = floor(uR * 6.28318 / 4.), s = abs(fract(q.x * n) - .5), sag = .1 * (1. - pow(abs(fract(q.x * n) - .5) * 2., 2.)); bool post = s > .484 && q.y < 1.45; float y = q.y + sag; bool band = y > .98 && y < 1.3 || y > .42 && y < .6; if (!post && !band) discard; vec3 c = post ? vec3(.93, .9, .8) : fract((len + y) * 1.3) < .5 ? vec3(1., .72, .05) : vec3(.05, .06, .07); gl_FragColor = vec4(c, 1.); }
          else { float h = q.y / 26., st = smoothstep(.42, .5, abs(fract((len * .5 + q.y * .6) * .16 - uT * .35) - .5)), a = min(.92, pow(1. - h, 1.4) * (.42 + .4 * st) + smoothstep(1.4, .0, q.y) * .5); gl_FragColor = vec4(mix(vec3(.95, .1, .04), vec3(1., .5, .06), st), a); }
#include <colorspace_fragment>
}` });
      this.wall = new T.Mesh(geo, m); this.wall.frustumCulled = false; this.wall.renderOrder = 6; this.scene.add(this.wall);
    }
    const u = (this.wall.material as T.ShaderMaterial).uniforms, { x, z, r } = g.zone, key = `${x.toFixed(2)},${z.toFixed(2)},${r.toFixed(2)},${currentMap.id},${g.mode}`; u.uT.value = now; u.uR.value = r; u.uTape.value = g.hard ? 1 : 0;
    if (key !== this.wallAt) { this.wallAt = key; const p = this.wall.geometry.attributes.position as T.BufferAttribute, H = g.hard ? 1.7 : 26; for (let i = 0; i <= N; i++) { const a = (i / N) * Math.PI * 2, X = x + Math.sin(a) * r, Z = z + Math.cos(a) * r, y = Math.max(ground(X, Z), WATER) - (g.hard ? 0 : 0.6); p.setXYZ(i, X, y + H, Z); p.setXYZ(i + N + 1, X, y, Z); } p.needsUpdate = true; }
    if (g.mode !== 'last') return; if (!this.beams) { const geo = new T.CylinderGeometry(0.34, 0.5, 9, 10, 1, true).translate(0, 4.5, 0), c = new Float32Array(geo.attributes.position.count * 3), p = geo.attributes.position; for (let i = 0; i < p.count; i++) c.fill(Math.pow(1 - p.getY(i) / 9, 1.6) * 0.62, i * 3, i * 3 + 3); geo.setAttribute('color', new T.BufferAttribute(c, 3)); this.beams = new T.InstancedMesh(geo, new T.MeshBasicMaterial({ color: '#ffc93d', vertexColors: true, transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, forceSinglePass: true, fog: false }), 60); this.beams.frustumCulled = false; this.scene.add(this.beams); }
    let n = 0; const cp = this.cam.position; for (const l of g.loot) { const far = Math.hypot(l.x - cp.x, l.z - cp.z); if (far > 95 || n >= 60) continue; const y = ground(l.x, l.z); this.beams.setMatrixAt(n++, m4.makeTranslation(l.x, y, l.z)); this.far = far > 30; const name = GUNS[l.w]?.n; if (name) this.kit(name, m4.compose(ps.set(l.x, y + 1.05 + Math.sin(now * 2 + l.id) * 0.12, l.z), q4.setFromEuler(eu.set(-0.25, now * 1.3 + l.id, 0)), sc.setScalar(2)), BLACK); } this.beams.count = n; this.beams.instanceMatrix.needsUpdate = true;
  }
  private arrows: T.InstancedMesh | null = null;
  private pose = STAND.slice(); private say = quiet();
  /** Picks the move a figure should be making and carries it forward one frame. */
  private animate(k: K, d: Disp, w: number, dt: number, now: number, load: boolean) {
    const v = d.v ?? 0, sp = d.sp ?? 0, y = Object.assign(this.say, { pitch: d.pitch, kick: d.kick, v: v % 97, sp, dir: d.dir ?? 0, w }); d.hot = Math.max(0, (d.hot ?? 0) - dt); if (d.kick > 0.5) d.hot = 2.6;
    if (k === K.Mortar) { d.act ??= new Actor(); d.act2 ??= new Actor(); d.duck = Math.max(0, (d.duck ?? 0) - dt * 0.9); if (d.kick > 0.9) d.duck = 1.25; const go = d.mv > 0.35, adv = go ? (sp * dt) / strideOf(sp) : dt; y.carry = 1; y.kick = Math.min(1, d.duck); y.dir = 1; d.act.go(go ? 'haul' : 'aimer'); d.act.step(dt, adv, y); y.v += 1.7; y.dir = 0; d.act2.go(go ? 'haul' : 'loader'); d.act2.step(dt, adv, y); return; }
    if (d.on) { const a = (d.act ??= new Actor()); y.dir = Math.atan2(Math.sin(d.aim - d.on.yaw), Math.cos(d.aim - d.on.yaw)); y.sp = d.on.sp ?? 0; d.one = undefined; d.air = false; a.go('ride', 0, 0.22); a.t = d.on.stride ?? 0; a.step(dt, (d.on.fly ?? 0) * dt * 0.5, y); return; }
    const a = (d.act ??= new Actor()), hero = k === K.Hero, st = d.st ?? 0, was = d.wasSt ?? 0; d.wasSt = st; d.carry = (d.carry ?? 1) + ((hero || d.hot > 0 ? 0 : 1) - (d.carry ?? 1)) * Math.min(1, dt * 7); y.carry = d.carry;
    if (st !== was) { if (st === 2) this.once(d, 'lie'); else if (was === 2 && st !== 3) this.once(d, 'rise'); else if (st === 3) { this.once(d, 'roll'); d.rd = y.dir; } } if (st !== 3 && d.one !== 'roll' && d.rd) { d.rd *= Math.exp(-dt * 14); if (Math.abs(d.rd) < 0.01) d.rd = 0; }
    if (d.one) { d.oneT = (d.oneT ?? 0) + dt; const m = MOVES[d.one]; if (d.oneT > m.len * (d.one === 'lie' || d.one === 'rise' ? 0.86 : d.one === 'hit' ? 0.7 : 0.97) || (d.air && d.one !== 'throw' && d.one !== 'bash' && d.one !== 'slash') || ((d.one === 'land' || d.one === 'hit' || d.one === 'salute') && sp > 1.2)) d.one = undefined; }
    let c: Clip, travel = false; if (d.one) c = d.one; else if (d.air) c = 'jump'; else if (d.jig && sp < 1) c = 'dance'; else if (d.cheer && sp < 1) c = 'cheer'; else if (st === 2) { travel = sp > 0.35; c = travel ? 'crawl' : 'prone'; } else if (load && sp < 2.5 && w !== 2) c = 'reload'; else if (st === 1 || st === 3) { travel = sp > 0.6; c = travel ? 'sneak' : 'crouch'; } else if (sp > 0.6) { travel = true; c = sp > 9.8 && d.hot <= 0 && Math.abs(y.dir) < 0.9 ? 'sprint' : 'run'; } else c = d.hot > 0 ? (!hero && v % 5 > 1 ? 'kneel' : 'fire') : !hero && Math.sin(now * 0.35 + v * 1.3) > 0.985 - (a.clip === 'helmet' ? 0.05 : 0) ? 'helmet' : 'idle';
    if (travel) { d.stride = (d.stride ?? 0) + (sp * dt) / (c === 'crawl' ? 0.8 : strideOf(sp, c === 'sneak' ? 1 : 0)); a.go(c, d.stride, 0.18); a.t = d.stride; a.step(dt, 0, y); } else { a.go(c, c === 'idle' || c === 'crouch' ? now % 100 : 0, d.one === 'hit' ? 0.05 : c === 'roll' ? 0.08 : 0.2); if (d.one) a.t = d.oneT ?? 0; a.step(dt, d.one ? 0 : dt, y); }
  }
  private once(d: Disp, c: Clip) { d.one = c; d.oneT = 0; }
  private slope(x: number, z: number, yaw: number, r: number) { const s = Math.sin(yaw), c = Math.cos(yaw); return [-Math.atan2(ground(x + s * r, z + c * r) - ground(x - s * r, z - c * r), 2 * r), -Math.atan2(ground(x - c * r, z + s * r) - ground(x + c * r, z - s * r), 2 * r)]; }

  // ---- effects
  private marbles: { m: T.InstancedMesh; i: number; x: number; z: number; k: number; vx: number; vz: number; q: T.Quaternion }[] = [];
  /** Marbles roll away from whoever walks into them. Picture only: they stop nobody. */
  private roll(dt: number) {
    for (const q of this.marbles) { const rad = MARBLE * q.k; let hit = false; for (const d of this.disp.values()) { const dx = q.x - d.x, dz = q.z - d.z, need = rad + 0.62; if (Math.abs(dx) > need || Math.abs(dz) > need) continue; const l = Math.hypot(dx, dz) || 0.01; if (l > need || d.y > ground(q.x, q.z) + rad * 2) continue; q.x = d.x + (dx / l) * need; q.z = d.z + (dz / l) * need; const v = 3 + (d.sp ?? 0) * 0.9; q.vx = (dx / l) * v; q.vz = (dz / l) * v; hit = true; }
      if (!hit && Math.abs(q.vx) + Math.abs(q.vz) < 0.05) continue; q.x += q.vx * dt; q.z += q.vz * dt; const f = Math.exp(-dt * 1.7); q.vx *= f; q.vz *= f; const at = { x: q.x, z: q.z }; collide(at, rad); if (at.x !== q.x || at.z !== q.z) { q.vx *= -0.4; q.vz *= -0.4; q.x = at.x; q.z = at.z; }
      const v = Math.hypot(q.vx, q.vz); if (v > 0.01) q.q.premultiply(q4.setFromAxisAngle(ps.set(q.vz / v, 0, -q.vx / v), (v * dt) / rad)).normalize(); q.m.setMatrixAt(q.i, m4.compose(ps.set(q.x, ground(q.x, q.z) + rad - 0.03, q.z), q.q, sc.setScalar(q.k))); q.m.instanceMatrix.needsUpdate = true; }
  }
  /** Dust and smoke: soft tufts of cotton that fade, not marbles. */
  private makeClouds(s: T.Scene) {
    const k = document.createElement('canvas'); k.width = k.height = 128; const x = k.getContext('2d')!, r = rng(9);
    for (let i = 0; i < 15; i++) { const a = r() * 6.28, d = r() * 27, q = 13 + r() * 17, u = 64 + Math.cos(a) * d, w = 64 + Math.sin(a) * d, g = x.createRadialGradient(u, w - q * 0.3, 0, u, w, q), v = 215 + r() * 40 - (w - 64) * 0.9 | 0; g.addColorStop(0, `rgba(${v},${v},${v},.62)`); g.addColorStop(0.55, `rgba(${v},${v},${v},.34)`); g.addColorStop(1, `rgba(${v},${v},${v},0)`); x.fillStyle = g; x.fillRect(0, 0, 128, 128); }
    const t = new T.CanvasTexture(k); t.colorSpace = T.SRGBColorSpace; const m = new T.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false }), g = new T.PlaneGeometry(1, 1); this.cloudA = new T.InstancedBufferAttribute(new Float32Array(560), 1); this.cloudA.setUsage(T.DynamicDrawUsage); g.setAttribute('aAlpha', this.cloudA);
    m.onBeforeCompile = (h) => { h.vertexShader = 'attribute float aAlpha; varying float vA;\n' + h.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vA = aAlpha;'); h.fragmentShader = 'varying float vA;\n' + h.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.a *= vA;'); }; m.customProgramCacheKey = () => 'cloud';
    this.clouds = new T.InstancedMesh(g, m, 560); this.clouds.setColorAt(0, WHITE); this.clouds.frustumCulled = false; this.clouds.count = 0; this.clouds.renderOrder = 2; s.add(this.clouds);
  }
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
  muzzleAt(sim: Sim, id: number) {
    const b = sim.bodies.get(id), mt = b && sim.mountOf(b), d = this.disp.get(mt ? id : b?.hero?.ride || id); if (!b || !d) return null; const u = b.hero?.ride && !mt ? sim.bodies.get(b.hero.ride) : b, k = u?.k, a = d.on ? d.on.yaw : d.aim, s = Math.sin(a), c = Math.cos(a), foot = k === K.Rifle || k === K.Hero;
    if (foot) { const P = LOOK.style === 0 ? STAND : d.act?.P ?? STAND, up = P[J.GRX], q = Math.abs(up) > 0.75 && Math.abs(up + d.pitch) > 0.75, rx = q ? -d.pitch : up, ry = q ? 0 : P[J.GRY], L = b.hero?.w === 5 ? 0.42 : b.hero?.w === 6 ? 0.66 : 0.88, g = k === K.Hero ? 1.1 : 1, x = (P[J.GX] + Math.sin(ry) * Math.cos(rx) * L) * g, y = (P[J.GY] + 0.06 - Math.sin(rx) * L) * g, z = (P[J.GZ] + Math.cos(ry) * Math.cos(rx) * L) * g; return new V(d.x + s * z + c * x, d.y + y, d.z + c * z - s * x); }
    const f = k === K.Tank ? 3.6 : k === K.Heli ? 1.8 : 1.9; return new V(d.x + s * f, d.y + (k === K.Tank ? 1.95 : k === K.Heli ? -0.6 : 1.42), d.z + c * f);
  }
  tracer(a: T.Vector3, b: T.Vector3, team: number) { if (this.tr.length < 300) this.tr.push({ a, b, t: 0, c: new T.Color(COLORS[team] ?? '#ffd27a').lerp(WHITE, 0.45) }); }
  events(sim: Sim, ev: Ev[], mine: number) {
    if (mine > 0) this.lastMeId = mine;
    const myTeam = mine >= 0 ? sim.bodies.get(mine)?.team ?? -1 : -1;
    for (const e of ev as any[]) switch (e[0]) {
      case 's': {
        if (e[1] === mine) { if (e[5]) this.puff(e[2], e[3], e[4], 2, 3, 0.35, 0.22, '#ffd88a', true); if (!e[6]) break; }
        const to = new V(e[2], e[3], e[4]), b = sim.bodies.get(e[1]), m = this.muzzleAt(sim, e[1]);
        if (b && m && myTeam >= 0 && b.team !== myTeam) {
          const sx = to.x - m.x, sy = to.y - m.y, sz = to.z - m.z, l2 = sx * sx + sy * sy + sz * sz;
          if (l2 > 36) {
            const cp = this.cam.position, t = Math.max(0, Math.min(1, ((cp.x - m.x) * sx + (cp.y - m.y) * sy + (cp.z - m.z) * sz) / l2));
            const cx = m.x + sx * t, cy = m.y + sy * t, cz = m.z + sz * t;
            if (Math.hypot(cp.x - cx, cp.y - cy, cp.z - cz) < 5.5) this.onFx('whiz', cx, cy, cz);
          }
        }
        if (e[1] === mine && e[6] >= 3) break; this.shot(sim, e[1], to, !!e[5], e[6] || 0);
        break;
      }
      case 'g': { const B = BASES[e[1]], a = new V(B.x + (e[1] ? 9 : -9), ground(B.x, B.z) + 4.3, B.z); this.tracer(a, new V(e[2], e[3], e[4]), e[1]); this.onFx('gun', a.x, a.y, a.z); break; }
      case 'f': if (e[1] !== mine) this.flame(sim, e[1], e[2], e[3], e[4]); break;
      case 'p': { const o = e[9] === mine ? this.muzzleAt(sim, mine) : null; this.flying.push({ m: e[1], x: o?.x ?? e[2], y: o?.y ?? e[3], z: o?.z ?? e[4], vx: e[5], vy: e[6], vz: e[7], g: e[8], t: 0 }); const d = this.disp.get(this.body_(sim, e[9])); if (d) { if (e[1] === 'n') this.once(d, 'throw'); else d.kick = 1; } if (e[1] !== 'n') this.puff(e[2], e[3], e[4], 5, 2, 0.8, 0.6, '#e8e2d4', false, -1); this.onFx({ t: 'cannon', m: 'mortar', r: 'rocket', n: 'throw' }[e[1] as string]!, e[2], e[3], e[4]); break; }
      case 'b': { const [, x, y, z, r] = e; this.puff(x, y + 0.4, z, 10, r * 1.6, r * 0.75, 0.35, '#ffa63a', true, 0, 2); this.puff(x, y + 0.4, z, 3, r, r * 1.5, 0.16, '#fff0c0', true); this.puff(x, y + 0.5, z, 14, r * 1.5, 1.5, 1.1, '#8d8376', false, -2, 2.5); this.puff(x, y + 0.3, z, 12, r * 2.6, 0.45, 0.9, '#7b5730', false, 16, 7); this.flash.position.set(x, y + 2, z); this.flash.intensity = 260; if (this.scarList.length >= 70) this.scarList.shift(); this.scarList.push({ x, z, r: Math.max(1.7, r * 0.8), t: 0, life: 42, yaw: Math.random() * 6.283 }); this.waves.push({ x, z, r: 0.4, maxR: Math.max(4.5, r * 2.3), t: 0 }); let bi = -1, bd = 7; this.flying.forEach((f, i) => { const d = Math.hypot(f.x - x, f.z - z); if (d < bd) { bd = d; bi = i; } }); if (bi >= 0) this.flying.splice(bi, 1); const dd = this.cam.position.distanceTo(ps.set(x, y, z)); this.shake = Math.max(this.shake, Math.max(0, 1 - dd / 45) * 0.8); this.onFx('boom', x, y, z, r); break; }
      case 'd': { const [, id, k, team, x, y, z, yaw, how] = e, dp = this.disp.get(id); if (k === K.Hill) { this.puff(x, y + 2, z, 40, 8, 1.6, 1.4, currentMap.bugStyle === 'indoor' ? '#c99a5b' : '#9a6238', false, 12, 6); this.onFx('boom', x, y, z, 6); break; } if (k === K.Bunker) { this.puff(x, y + 1.2, z, 24, 7.5, 1.7, 1.4, '#8d8376', false, -2, 3); this.puff(x, y + 1.2, z, 12, 7, 2.8, 0.45, '#ff9a30', true); this.puff(x, y + 0.6, z, 14, 8, 0.55, 1.0, '#c2a268', false, 16, 6); this.onFx('boom', x, y, z, 6); break; } if (isBuilding(k)) { this.puff(x, y + 1.8, z, 30, 9.5, 2.4, 1.7, '#4a4640', false, -2, 4); this.puff(x, y + 1.8, z, 18, 8.5, 3.6, 0.55, '#ff9a30', true, 0, 2.5); this.puff(x, y + 1.5, z, 6, 4.5, 3.2, 0.22, '#fff0c0', true); this.puff(x, y + 1.0, z, 16, 10, 0.7, 1.2, '#8d8376', false, 16, 7.5); this.puff(x, y + 1.2, z, 14, 9.5, 0.65, 1.15, COLORS[team] ?? '#c2a268', false, 16, 7); this.flash.position.set(x, y + 3, z); this.flash.intensity = 320; if (this.scarList.length >= 70) this.scarList.shift(); this.scarList.push({ x, z, r: 5.5, t: 0, life: 48, yaw: Math.random() * 6.283 }); this.waves.push({ x, z, r: 0.6, maxR: 10, t: 0 }); const dd = this.cam.position.distanceTo(ps.set(x, y, z)); this.shake = Math.max(this.shake, Math.max(0, 1 - dd / 55) * 0.9); this.onFx('boom', x, y, z, 7); break; } if (isBug(k) || isMount(k)) { this.puff(x, y + 0.6, z, k === K.Beetle || isMount(k) ? 14 : 5, 4, k === K.Beetle ? 0.7 : 0.35, 0.5, k === K.Wasp ? '#ffd23e' : '#9be05a', false, 10, 3); this.onFx('squish', x, y, z, k === K.Beetle ? 1 : 0); } if (isVehicle(k)) { this.puff(x, y + 1, z, 22, 7, 1.8, 1.5, '#4a4640', false, -2, 3); this.puff(x, y + 1, z, 12, 7, 3, 0.45, '#ff9a30', true); this.onFx('boom', x, y, z, 6); } else if (!isBug(k) && !isMount(k)) { this.puff(x, y + 1, z, 7, 5, 0.26, 0.9, COLORS[team] ?? '#ffffff', false, 17, 4); this.onFx('crack', x, y, z); } const run_ = how === 4, a = run_ ? this.disp.get(sim.bodies.get(e[9])?.hero?.ride ?? 0)?.yaw ?? 0 : Math.random() * 6.28, kf = run_ ? 9 : how === 1 ? 5 : 0; if (this.corpses.length < 60) this.corpses.push({ skin: k === K.Hero ? this.hue(sim, id as number, mine) ?? undefined : undefined, k, team, x: dp?.x ?? x, y: dp?.y ?? y, z: dp?.z ?? z, yaw: dp?.yaw ?? yaw, t: 0, vx: Math.sin(a) * kf, vy: run_ ? 8 : how === 1 && (isBug(k as K) || isVehicle(k as K) || LOOK.style === 0) ? 9 : 0, w: sim.bodies.get(id as number)?.hero?.w ?? 0, act: dp?.act, vz: Math.cos(a) * kf, how: run_ ? 1 : how, big: dp?.big, spin: (Math.random() - 0.5) * 12, hero: k === K.Hero, v: dp?.v ?? 0 }); break; }
      case 'ram': { const u = this.disp.get(e[1]), y = ground(e[3], e[4]); if (u) { u.atk = 0.7; u.sv = (u.sv ?? 0) - 1.4; } this.puff(e[3], y + 1.2, e[4], 14, 7, 0.36, 0.4, '#fff2c8', true); this.puff(e[3], y + 0.4, e[4], 8, 5, 0.9, 0.7, '#c6ae82', false, 6, 2); this.waves.push({ x: e[3], z: e[4], r: 0.5, maxR: 4, t: 0, dur: 0.3 }); this.onFx('ram', e[3], y + 1, e[4]); if (sim.bodies.get(e[1])?.driver === mine) { this.shake = Math.max(this.shake, 0.7); if (!this.calm) this.hold = 0.07; } break; }
      case 'toss': { const d = this.disp.get(e[1]); if (d && e[1] !== mine) d.toss = 0.55; break; }
      case 'mount': { const y = ground(e[3], e[4]); this.puff(e[3], y + 1, e[4], 16, 5, 0.5, 0.8, '#ffd84a', true, 3, 3); this.onFx('take', e[3], y, e[4]); break; }
      case 'kit': { const q = KITS[e[2]]; if (q) { const y = ground(q.x, q.z); this.puff(q.x, y + 1, q.z, 12, 3.2, 0.34, 0.8, '#ff6b7d', false, -2, 2.4); this.puff(q.x, y + 1, q.z, 6, 2, 0.4, 0.5, '#fff6e0', true, 0, 2); this.waves.push({ x: q.x, z: q.z, r: 0.5, maxR: 3.4, t: 0, dur: 0.5, c: HEART }); } break; }
      case 'a': { const d = this.disp.get(e[1]); if (d) { d.atk = 0.85; this.onFx('bite', d.x, d.y, d.z); } break; }
      case 'm': {
        const cheer = (team: number, x: number, z: number, r: number, s: number) => { for (const [id, d] of this.disp) if (sim.bodies.get(id)?.team === team && Math.hypot(d.x - x, d.z - z) < r) d.cheer = s; };
        if (e[1] === 'point' && e[3] >= 0 && POINTS[e[2]]) { const p = POINTS[e[2]], y = ground(p.x, p.z) + 9; cheer(e[3], p.x, p.z, 16, 2.2); for (const c of [COLORS[e[3]], '#fff6dc', '#ffe27a']) this.puff(p.x, y, p.z, 12, 6, 0.32, 1.8, c, false, 7, 4); }
        else if (e[1] === 'win') { const g = sim.rules; if (!g) cheer(e[2], 0, 0, 999, 6); else { this.star = g.champ; for (const [id, d] of this.disp) { const b = sim.bodies.get(id); if (!b?.hero || b.dead || (g.ffa ? id !== g.champ : b.team !== e[2])) continue; if (id === g.champ) d.jig = 30; else if (id % 3) d.cheer = 30; else this.once(d, 'salute'); } } }
        else if (e[1] === 'clear') cheer(0, 0, 0, 999, 2.4); break;
      }
      case 'j': { const d = this.disp.get(e[1]); if (d) { this.once(d, e[2] ? 'slash' : 'bash'); this.onFx('swing', d.x, d.y + 1, d.z); if (e[3]) { const s = Math.sin(d.aim), c = Math.cos(d.aim); this.puff(d.x + s * 1.3, d.y + 1.2, d.z + c * 1.3, 9, 5, 0.3, 0.32, e[2] ? '#ffd84a' : '#fff2c8', true); this.onFx('bash', d.x, d.y + 1, d.z); if (e[1] === mine) { this.shake = Math.max(this.shake, 0.4); if (!this.calm) this.hold = 0.07; } } } break; }
      case 'e': { const d = this.disp.get(e[1]); if (d) { d.cheer = d.jig = 0; if (e[2] === 0) this.once(d, 'salute'); else if (e[2] === 1) d.cheer = 2.6; else d.jig = 5.76; } break; }
      case 'lvl': { const d = this.disp.get(e[1]); if (d && e[3]) { for (const c of ['#ffd84a', '#fff6dc']) this.puff(d.x, d.y + 1.4, d.z, 9, 4, 0.24, 0.8, c, true, 5, 3); this.waves.push({ x: d.x, z: d.z, r: 0.5, maxR: 3, t: 0, dur: 0.45 }); } break; }
      case 'loot': { const y = ground(e[3], e[4]); this.puff(e[3], y + 0.8, e[4], 10, 3.2, 0.26, 0.6, '#ffd84a', true, 3, 2.4); this.onFx('click', e[3], y, e[4]); break; }
      case 'mine': this.puff(e[2], ground(e[2], e[3]) + 0.2, e[3], 6, 2, 0.4, 0.5, '#b09a72', false, 4, 1.4); this.onFx('mine', e[2], ground(e[2], e[3]), e[3]); break;
      case 'new': if (!e[4]) this.onFx('deploy', BASES[e[3]].x, 3, 0, e[3]); break;
    }
  }
  /** The thing that shoots when he does: his tank, or himself. */
  private body_(sim: Sim, id: number) { const b = sim.bodies.get(id); return b?.hero?.ride && !sim.mountOf(b) ? b.hero.ride : id; }
  shot(sim: Sim, id: number, to: T.Vector3, hit: boolean, look = 0) {
    const m = this.muzzleAt(sim, id), b = sim.bodies.get(id); if (!m || !b) return;
    const d = this.disp.get(this.body_(sim, id)); if (d) d.kick = 1;
    this.tracer(m, to, b.team); this.puff(m.x, m.y, m.z, 2, 0.6, 0.75, 0.07, '#ffd070', true); this.puff(to.x, to.y, to.z, hit ? 2 : 3, 3, hit ? 0.35 : 0.22, 0.3, hit ? '#ffe6a8' : '#8a6a3c', hit, hit ? 0 : 9, hit ? 0 : 2);
    if (look === 3) { const n = Math.min(26, Math.ceil(m.distanceTo(to) / 3)); for (let i = 1; i < n; i++) { const p = m.clone().lerp(to, i / n); this.puff(p.x, p.y, p.z, 1, 0.12, 0.34, 0.55, '#f2efe6', false, -0.3); } }
    if (look !== 1 && id === this.lastMeId && b.hero && !sim.tucked(b) && d) {
      const s = Math.sin(d.aim), c = Math.cos(d.aim), rs = 2.6 + Math.random() * 1.1, fb = -0.3 + (Math.random() - 0.5) * 0.8;
      if (this.casingList.length >= 64) this.casingList.shift();
      this.casingList.push({ x: m.x - s * 0.45, y: m.y - 0.05, z: m.z - c * 0.45, vx: -c * rs + s * fb, vy: 3.2 + Math.random() * 1.1, vz: s * rs + c * fb, rx: Math.random() * 6.28, ry: Math.random() * 6.28, rz: Math.random() * 6.28, spin: 12 + Math.random() * 10, t: 0, bounced: false });
    }
    if (look !== 1 && !(look === 2 && id === this.lastMeId)) this.onFx(look === 2 ? 'shotgun' : look === 3 ? 'sniper' : look === 4 ? 'pistol' : look === 5 ? 'smg' : b.k === K.Bunker || b.k === K.Heli || sim.tucked(b) ? 'mg' : 'rifle', m.x, m.y, m.z);
  }
  flame(sim: Sim, id: number, dx: number, dy: number, dz: number) { const m = this.muzzleAt(sim, id); if (!m) return; const c = ['#ffb13a', '#ff7a1c', '#ffe08a']; for (let i = 0; i < 5; i++) { const v = 17 + Math.random() * 6, j = 2.6; this.puffs.push({ x: m.x, y: m.y, z: m.z, vx: dx * v + (Math.random() - 0.5) * j, vy: dy * v + (Math.random() - 0.5) * j + 0.8, vz: dz * v + (Math.random() - 0.5) * j, t: 0, life: 0.45 + Math.random() * 0.22, s: -(0.45 + Math.random() * 0.75), g: -3, c: new T.Color(c[i % 3]), glow: true }); } this.onFx('flame', m.x, m.y, m.z); }

  // ---- the frame
  update(sim: Sim, dt: number, me: Me | null, mode: 'play' | 'command' | 'title', sel: Set<number>) { const began = performance.now();
    this.lastMeId = me ? me.id : -1; if (this.hold > 0) { this.hold -= dt; dt *= 0.08; }
    const now = (this.time.value += dt), k = 1 - Math.exp(-dt * 17);
    const wp = mood(this.weather, currentMap.id), wk = 1 - Math.exp(-dt * 2.4), fog = this.scene.fog as T.Fog;
    this.skyU.uHorizon.value.lerp(tmpC.set(wp.horizon), wk); this.skyU.uZenith.value.lerp(tmpC.set(wp.zenith), wk); this.skyU.uSunCol.value.lerp(tmpC.set(wp.sun), wk);
    this.skyU.uCloudMix.value += (wp.cloudMix - this.skyU.uCloudMix.value) * wk; this.sunOff.lerp(tmpV.set(wp.sunOff[0], wp.sunOff[1], wp.sunOff[2]), wk); this.skyU.uSunDir.value.copy(this.sunOff).normalize();
    const deep = currentMap.id === 'garden' ? 3.6 : 2.4; fog.color.lerp(tmpC.set(wp.fog), wk); fog.near += (wp.fogNear * (deep > 1 ? 1.8 : 1) - fog.near) * wk; fog.far += (wp.fogFar * deep - fog.far) * wk;
    this.hemi.color.lerp(tmpC.set(wp.hemiSky), wk); this.hemi.groundColor.lerp(tmpC.set(wp.hemiGnd), wk); this.hemi.intensity += (wp.hemiInt - this.hemi.intensity) * wk;
    this.sun.color.lerp(tmpC.set(wp.sun), wk); this.sun.intensity += (wp.sunInt - this.sun.intensity) * wk;
    this.fill.color.lerp(tmpC.set(wp.fill), wk); this.fill.intensity += (wp.fillInt - this.fill.intensity) * wk; this.scene.environmentIntensity += (wp.env - this.scene.environmentIntensity) * wk; this.r.toneMappingExposure += (wp.exposure - this.r.toneMappingExposure) * wk; this.pollenMat.color.lerp(tmpC.set(wp.pollen), wk);
    if (me && mode === 'play' && !me.ride) this.near.value.set(me.x, me.y, me.z); else this.near.value.set(1e4, 0, 1e4);
    this.roll(dt);
    for (const l of this.lawns) { const d = l.boundingSphere!.center.distanceTo(this.cam.position), n = l.userData.n ??= l.count, small = l.userData.small; l.visible = d < (small ? 84 : 170); if (l.userData.far) { const g = d > 50 ? l.userData.far : l.userData.near; if (l.geometry !== g) l.geometry = g; } l.count = Math.ceil(n * (small ? (d < 46 ? 1 : 0.5) : d < 60 ? 1 : d < 100 ? 0.6 : 0.35)); } this.flutter?.update(now, this.weather !== 'rain'); this.jets?.update(now, this.cam.position);
    this.frustum.setFromProjectionMatrix(this.pv.multiplyMatrices(this.cam.projectionMatrix, this.cam.matrixWorldInverse));
    for (let i = 0; i < this.partsList.length; i++) this.partsList[i].n = 0;
    for (let i = 0; i < this.kitsList.length; i++) { const k = this.kitsList[i]; k[0].n = 0; k[1].n = 0; }
    for (let i = 0; i < this.ghostsList.length; i++) this.ghostsList[i].n = 0;
    if (this.floraAt.distanceTo(this.cam.position) > 3 || this.cam.getWorldDirection(tmpV).dot(this.floraDir) < 0.985 || this.cam.fov * this.cam.aspect !== this.floraFov) this.sortFlora(); let nb = 0, nr = 0, nArc = 0; const bar = (d: Disp, h: number, f: number, w: number, c: T.Color) => { if (nb > 356) return; const far = Math.hypot(d.x - this.cam.position.x, d.y - this.cam.position.y, d.z - this.cam.position.z), z = mode === 'command' ? 1 : Math.max(0.16, Math.min(1.5, far / 26)); if (far < 2.5) return; w *= z; const y = d.y + h; for (const [ww, off, col] of [[w + 0.12 * z, 0, BAR_BG], [w * f, -(w * (1 - f)) / 2, c]] as [number, number, T.Color][]) { ps.set(off, 0, 0).applyQuaternion(this.cam.quaternion); ps.x += d.x; ps.y += y; ps.z += d.z; this.bars.setMatrixAt(nb, m4.compose(ps, this.cam.quaternion, sc.set(ww, (ww > w ? 0.28 : 0.16) * z, 1))); this.bars.setColorAt(nb++, col); } };
    const ring = (x: number, z: number, r: number, c: T.Color, y = ground(x, z) + 0.25) => { if (nr < 196) { this.rings.setMatrixAt(nr, m4.compose(ps.set(x, y, z), q4.identity(), sc.set(r, 1, r))); this.rings.setColorAt(nr++, c); } }; const myTeam = me ? sim.bodies.get(me.id)?.team ?? 0 : -1;
    const showArcs = mode === 'command' && myTeam >= 0; this.bunkerArcs.visible = showArcs; if (showArcs) this.bunkerArcMat.color.set(COLORS[myTeam]);
    if (!this.arrows) { const m = new T.MeshStandardMaterial({ color: '#ffc93d', emissive: '#ff9d1a', emissiveIntensity: 0.55, roughness: 0.35 }); this.arrows = new T.InstancedMesh(new T.ConeGeometry(0.42, 0.75, 4).rotateX(Math.PI), m, 8); this.arrows.frustumCulled = false; this.scene.add(this.arrows); } this.arrows.count = 0;
    for (const b of sim.bodies.values()) {
      let d = this.disp.get(b.id); const ty = b.hero && (!b.hero.bot || b.hero.ride) ? b.y : ground(b.x, b.z) + b.alt; if (!d) this.disp.set(b.id, (d = { x: b.x, y: ty, z: b.z, yaw: b.yaw, aim: b.aim, ph: Math.random() * 6, mv: 0, atk: 0, kick: 0, pitch: 0, seen: 0, v: b.id })); d.seen = now; const mine = me && (b.id === me.id || b.id === me.ride), ox = d.x, oz = d.z, oyaw = d.yaw;
      if (mine) { d.x = me.x; d.z = me.z; d.y = b.id === me.ride && isMount(b.k) ? me.y - seatOf(b.k) : b.id === me.ride ? ground(me.x, me.z) + (d.y - ground(ox, oz)) + (b.alt - (d.y - ground(ox, oz))) * k : me.y; d.aim = me.yaw; d.pitch = me.pitch; if (b.id === me.id) d.yaw = me.yaw; else { const vx = d.x - ox, vz = d.z - oz; if (Math.hypot(vx, vz) > 0.01) d.yaw = turn(d.yaw, b.k === K.Heli ? me.yaw : Math.atan2(vx, vz), dt * (isMount(b.k) ? 7 : 3)); else if (b.k === K.Heli) d.yaw = turn(d.yaw, me.yaw, dt * 3); } }
      else { if (Math.hypot(b.x - d.x, b.z - d.z) > 12) { d.x = b.x; d.z = b.z; d.y = ty; } d.x += (b.x - d.x) * k; d.z += (b.z - d.z) * k; d.y += (ty - d.y) * k; d.yaw = turn(d.yaw, b.yaw, dt * 9); d.aim = turn(d.aim, b.aim, dt * 12); const tg = b.hero ? b.hero.pitch : 0; d.pitch += (tg - d.pitch) * k; }
      const sp = Math.hypot(d.x - ox, d.z - oz) / Math.max(dt, 0.004), big = b.k === K.Beetle ? 0.45 : b.k === K.Ant ? 1.5 : 1; d.mv += (Math.min(1, sp / 4) - d.mv) * Math.min(1, dt * 10); d.ph += sp * dt * 1.5 * big; d.atk = Math.max(0, d.atk - dt * 1.9); d.sp = (d.sp ?? 0) + (Math.min(sp, 16) - (d.sp ?? 0)) * Math.min(1, dt * 12); if (sp > 0.4) { const w = Math.atan2(d.x - ox, d.z - oz) - d.yaw, o = d.dir ?? 0, df = Math.atan2(Math.sin(w - o), Math.cos(w - o)); d.dir = Math.atan2(Math.sin(o + df * Math.min(1, dt * 12)), Math.cos(o + df * Math.min(1, dt * 12))); } d.st = mine && me && b.id === me.id ? me.st ?? 0 : b.hero?.st ?? 0; if ((isBug(b.k) && b.k !== K.Hill) || isMount(b.k)) d.stride = (d.stride ?? 0) + Math.min(5.5, d.sp / (paceOf(b.k === K.Rhino ? 'beetle' : b.k === K.Lady ? 'lady' : b.k === K.Ant ? 'ant' : currentMap.bugStyle === 'indoor' ? 'roach' : 'beetle') || 1)) * dt; d.kick = Math.max(0, d.kick - dt * (b.k === K.Tank || b.k === K.Mortar ? 3 : 10)); const gy = ground(d.x, d.z); { const mt = sim.mountOf(b); d.on = mt ? this.disp.get(mt.id) : undefined; d.onK = mt?.k; if (isMount(b.k)) { const up = d.y - gy; d.fly = (d.fly ?? 0) + ((b.k === K.Lady && up > 0.35 ? 1 : 0) - (d.fly ?? 0)) * Math.min(1, dt * 7); d.on = b.driver ? d : undefined; } } if (b.dead || sim.tucked(b)) { d.age = 0; d.act = undefined; d.one = undefined; d.wasSt = 0; d.hp = b.hp; continue; }
      // toy physics for the eye only: pop in, squash on landing and on hits, lean into turns
      d.age = (d.age ?? 0) + dt; const fell = (d.hp ?? b.hp) - b.hp, high = !!b.hero && !d.on && d.y > gy + 0.2; d.hp = b.hp; d.sv = (d.sv ?? 0); d.sq = d.sq ?? 0;
      if (fell > 6 && !mine && !d.one && (b.k === K.Rifle || b.k === K.Hero) && d.mv < 0.3) this.once(d, 'hit'); if (d.air && !high && !d.one && !d.st) this.once(d, 'land'); if (fell > 0.5) d.sv -= Math.min(2.6, 0.5 + (fell / DEFS[b.k].hp) * 9); if (d.air && !high) d.sv -= 2.6; if (!d.air && high) d.sv += 3; d.air = high; if (d.cheer) d.cheer = Math.max(0, d.cheer - dt); if (d.jig) d.jig = d.mv > 0.5 && !this.star ? 0 : Math.max(0, d.jig - dt); d.big = b.big;
      { const soft = isBug(b.k) || isMount(b.k); d.sv += (-d.sq * (soft ? 170 : 240) - d.sv * (soft ? 6.5 : 15)) * dt; } d.sq = Math.max(-0.3, Math.min(0.3, d.sq + d.sv * dt)); const tr = Math.atan2(Math.sin(d.yaw - oyaw), Math.cos(d.yaw - oyaw)) / Math.max(dt, 0.004), still = isBuilding(b.k) || b.k === K.Bunker || b.k === K.Hill;
      if (d.st) d.lean = 0; d.lean = (d.lean ?? 0) + (Math.max(-0.2, Math.min(0.2, -tr * 0.05 * d.mv)) * (b.k === K.Tank ? 0.3 : 1) - (d.lean ?? 0)) * Math.min(1, dt * 9);
      const pop = d.age < 0.5 ? 1 - Math.exp(-d.age * 9) * Math.cos(d.age * 15) : 1, size = (b.k === K.Lady ? 1.3 : b.big ? BIG : b.hero ? 1.1 : b.k === K.Ant ? 0.95 : 1) * Math.max(0.05, pop), give = still ? d.sq * 0.25 : d.sq;
      const face = d.on && b.hero ? d.on.yaw : d.yaw, [px, rz] = (b.k === K.Tank || b.k === K.Beetle || isMount(b.k) || d.on) && !(d.on?.fly && d.on.fly > 0.3) ? this.slope(d.x, d.z, face, 2) : [0, 0], fwd = b.hero && d.onK === K.Lady ? 0.78 : 0; if (d.toss) d.toss = Math.max(0, d.toss - dt); m4.compose(ps.set(d.x + Math.sin(face) * fwd, d.y + (d.toss ? Math.sin((1 - d.toss / 0.55) * Math.PI) * 1.9 : 0), d.z + Math.cos(face) * fwd), q4.setFromEuler(eu.set(px, face, rz + d.lean, 'YXZ')), sc.set(size * (1 - give * 0.5), size * (1 + give), size * (1 - give * 0.5)));
      // far outside the picture nothing is drawn; the margin keeps shadows that reach into it
      if (!(b.id !== (this.star || me?.id) && !still && !isMount(b.k) && this.cam.position.distanceTo(ps) < (this.star ? 5 : 2.7)) && !(me && b.id === me.id && me.scope && me.ads > 0.55 && !sim.tucked(b)) && this.frustum.intersectsSphere(this.ball.set(ps, 18))) { if (b.k === K.Rifle || b.k === K.Hero || b.k === K.Mortar) this.animate(b.k, d, b.hero ? b.hero.w : 0, dt, now, !!(mine && me!.load)); this.skin = b.hero ? this.hue(sim, b.id, me?.id ?? -1) : null; this.figure(b.k, b.team, !!b.hero, b.hero ? b.hero.w : 0, d, mBase.copy(m4), now); if (d.age < 1.05 && b.team < 2 && !still) { this.gh = { y: d.y, p: Math.max(0, (d.age - 0.4) / 0.65) }; this.figure(b.k, b.team, !!b.hero, b.hero ? b.hero.w : 0, d, mBase, now); this.gh = null; } this.skin = null; }
      if (showArcs && b.k === K.Bunker && b.team === myTeam && nArc < this.bunkerArcSlots.length) {
        const sl = this.bunkerArcSlots[nArc++];
        sl.m.position.set(d.x, gy, d.z); sl.m.rotation.y = b.yaw; sl.m.visible = true;
        if (!(Math.hypot(d.x - sl.x, d.z - sl.z) < 0.05 && Math.abs(b.yaw - sl.yaw) < 0.005)) { sl.x = d.x; sl.z = d.z; sl.yaw = b.yaw; liftArc(sl.geo.attributes.position as T.BufferAttribute, d.x, d.z, gy, b.yaw, 0.22); }
      }
      if (b.hero && b.hero.safe > 0) ring(d.x, d.z, 0.78 + Math.sin(now * 6) * 0.05, UIC[b.team] ?? WHITE, gy + 0.25); if (sel.has(b.id)) ring(d.x, d.z, DEFS[b.k].r + 0.9, GOLD, gy + 0.25); else if (mode === 'command' && b.team === myTeam && !mine) ring(d.x, d.z, DEFS[b.k].r + 0.5, UIC[b.team], gy + 0.25); if (mode === 'command' && b.id === me?.id) ring(d.x, d.z, 2.4 + Math.sin(now * 5) * 0.3, WHITE, gy + 0.25);
      const full = DEFS[b.k].hp, hurt = b.hp < full * 0.98; if (mode !== 'title' && !(mine && mode === 'play') && (hurt || sel.has(b.id)) && b.k !== K.Ant && b.k !== K.Wasp) bar(d, DEFS[b.k].h * (b.big ? BIG : 1) + 0.9, Math.max(0.02, Math.min(1, b.hp / full)), b.k === K.Hill ? 5 : isBuilding(b.k) ? 3.4 : b.k === K.Bunker ? 2.6 : isVehicle(b.k) || b.k === K.Beetle ? 2.8 : 1.3, UIC[b.team] ?? LEATHER);
      if (b.team === 3) { ring(d.x, d.z, 2 + Math.sin(now * 3 + b.id) * 0.14, GOLD, gy + 0.25); if (this.arrows && this.arrows.count < 8 && (!me || Math.hypot(d.x - me.x, d.z - me.z) > 7)) { this.arrows.setMatrixAt(this.arrows.count++, m4.compose(ps.set(d.x, d.y + (b.k === K.Lady ? 2.9 : 3.9) + Math.abs(Math.sin(now * 3.2 + b.id)) * 0.4, d.z), q4.setFromEuler(eu.set(0, now * 2, 0)), sc.setScalar(1))); this.arrows.instanceMatrix.needsUpdate = true; } }
      if (isMount(b.k) && b.driver && d.sp && d.sp > 9 && (d.fly ?? 0) < 0.3 && Math.random() < dt * 26) this.puff(d.x - Math.sin(d.yaw) * 1.6 + (Math.random() - 0.5) * 1.8, gy + 0.2, d.z - Math.cos(d.yaw) * 1.6 + (Math.random() - 0.5) * 1.8, 1, 1.2, 0.8, 0.6, '#c6ae82', false, -1.2, 1);
      if (sp > 2.5 && !flies(b.k)) {
        if (wet(d.x, d.z)) {
          if (Math.random() < dt * (b.k === K.Tank ? 18 : 11)) this.puff(d.x + (Math.random() - 0.5) * DEFS[b.k].r * 0.9, WATER + 0.12, d.z + (Math.random() - 0.5) * DEFS[b.k].r * 0.9, b.k === K.Tank ? 2 : 1, 2.8, 0.28, 0.42, '#d6f4ff', false, 14, 2.8);
          if (Math.random() < dt * (b.k === K.Tank ? 5.5 : 3.5) && this.waves.length < 48) this.waves.push({ x: d.x, z: d.z, r: DEFS[b.k].r * 0.5, maxR: DEFS[b.k].r + 2.1, t: 0, dur: 0.55, c: WATER_RING, y: WATER + 0.06 });
        } else if (b.k === K.Tank && Math.random() < dt * 16) {
          const sY = Math.sin(d.yaw), cY = Math.cos(d.yaw), side = Math.random() < 0.5 ? 1.05 : -1.05, tx = d.x - sY * 2.1 - cY * side, tz = d.z - cY * 2.1 + sY * side;
          this.puff(tx, ground(tx, tz) + 0.22, tz, 1, 1.1, 0.85, 0.72, '#c6ae82', false, -1.2, 0.9);
        } else if (b.k === K.Hero && sp > 5.5 && Math.random() < dt * 5) this.puff(d.x, gy + 0.14, d.z, 1, 0.7, 0.32, 0.45, '#c6ae82', false, -0.6, 0.5);
      }
      if (isVehicle(b.k) && b.hp < full * 0.45 && Math.random() < dt * 14) this.puff(d.x, d.y + 1.8, d.z, 1, 0.5, 1, 1.2, '#55504a', false, -3, 1.5);
    }
    for (let i = nArc; i < this.bunkerArcSlots.length; i++) this.bunkerArcSlots[i].m.visible = false;
    for (const [id, d] of this.disp) if (d.seen !== now) this.disp.delete(id);
    let na = 0, nf = 0; for (let i = 0; i < KITS.length; i++) { const q = KITS[i]; if (sim.kits[i] > 0) { if (sim.kits[i] < 3) ring(q.x, q.z, 1.1 * (1 - sim.kits[i] / 3), HEART); continue; } const y = ground(q.x, q.z); const away = this.cam.position.distanceTo(ps.set(q.x, y + 1, q.z)), far = away > 24; if (away < 3.6) continue; (far ? this.aidsFar : this.aids).setMatrixAt(far ? nf++ : na++, m4.compose(ps.set(q.x, y + 0.45 + Math.sin(now * 2.2 + i) * 0.14, q.z), q4.setFromEuler(eu.set(0, now * 1.1 + i, 0)), sc.setScalar(1.05))); ring(q.x, q.z, 1.35 + Math.sin(now * 3 + i) * 0.12, HEART, y + 0.25); } flush(this.aids, na); flush(this.aidsFar, nf);
    this.fence(sim.rules, now); if (sim.rules) for (const l of sim.rules.loot) if (Math.hypot(l.x - this.cam.position.x, l.z - this.cam.position.z) < 95) ring(l.x, l.z, 1.3 + Math.sin(now * 3 + l.id) * 0.12, GOLD);
    for (const q of sim.mines) { const y = ground(q.x, q.z); this.far = this.cam.position.distanceTo(ps.set(q.x, y, q.z)) > 20; this.kit('mine', mC.makeTranslation(q.x, y + 0.02, q.z), TEAM[q.team]); if (q.arm <= 0 && Math.sin(now * 5 + q.id) > 0.2) this.puff(q.x, y + 0.5, q.z, 1, 0, 0.42, 0.05, q.team === this.myArmy ? '#8dffa0' : '#ff4a3a', true); if (q.team === this.myArmy) ring(q.x, q.z, 1.5, TEAM[q.team], y + 0.25); }
    // fallen figures tip over like toys; fire melts plastic soldiers, insects roll onto their backs on the ground
    let cw = 0; for (let i = 0; i < this.corpses.length; i++) {
      const c = this.corpses[i]; c.t += dt; if (c.t > 5) continue; this.skin = c.skin ?? null;
      if (c.t < 1.15 && c.team < 2 && !isVehicle(c.k) && !isMount(c.k)) { const f = c.t / 1.15, y = (c.gy ??= c.y) + f * f * 1.5; this.gh = { y, p: Math.max(0, (c.t - 0.45) / 0.7) }; tmpM.compose(ps.set(c.gx ??= c.x, y, c.gz ??= c.z), q4.setFromEuler(eu.set(0, c.yaw + f * 0.6, 0)), sc.setScalar((c.hero ? 1.1 : 1) * (1 + 0.12 * Math.sin(Math.min(1, c.t * 6) * 3.14)))); this.figure(c.k, c.team, c.hero, 0, { x: c.x, y, z: c.z, yaw: c.yaw, aim: c.yaw, ph: 0, mv: 0, atk: 0, kick: 0, pitch: 0.25, seen: 0, v: c.v }, tmpM, 0); this.gh = null; }
      const g = ground(c.x, c.z), bug = isBug(c.k) || isMount(c.k), veh = isVehicle(c.k);
      if (c.vy || c.y > g) { c.vy -= 22 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt; if (c.y < g) { c.y = g; c.vx *= 0.4; c.vz *= 0.4; c.vy = c.vy < -4 ? -c.vy * 0.3 : 0; c.spin *= 0.3; } }
      const sink = Math.max(0, c.t - 3.8) * 1.2, foot = !veh && !bug; if (!veh) { c.vx *= Math.exp(-dt * 2.2); c.vz *= Math.exp(-dt * 2.2); }
      tmpM.compose(ps.set(c.x, c.y - sink, c.z), q4.setFromEuler(eu.set(veh ? 0.14 : 0, c.yaw, 0, 'YXZ')), sc.setScalar(c.k === K.Lady ? 1.3 : c.big ? BIG : c.k === K.Hero ? 1.1 : c.k === K.Ant ? 0.95 : 1));
      const e: Disp = { x: c.x, y: c.y, z: c.z, yaw: c.yaw, aim: c.yaw + (veh ? 0.5 : 0), ph: 1, mv: 0, atk: 0, kick: 0, pitch: 0, seen: 0, v: c.v, t: c.t };
      if (foot && LOOK.style === 0) { const f = Math.min(1, c.t * 2.6), melt = c.how === 2 ? Math.min(0.86, c.t * 0.7) : 0; tmpM.compose(ps.set(c.x, c.y - sink + (melt ? 0 : 0.2 * f), c.z), q4.setFromEuler(eu.set(melt ? 0 : -1.5 * f * f * (1 + 0.12 * Math.sin(c.t * 14) * Math.exp(-c.t * 4)), c.yaw, 0, 'YXZ')), sc.set(1 + melt * 0.9, 1 - melt, 1 + melt * 0.9)); }
      else if (foot) { c.act ??= new Actor(); c.fall ??= c.how === 1 ? 'blown' : c.how === 2 ? 'melt' : c.v % 3 ? 'back' : 'front'; c.act.go(c.fall, 0, 0.12); Object.assign(this.say, QUIET); this.say.v = c.v % 7; c.act.step(dt, dt, this.say); e.act = c.act; e.act2 = c.act; }
      this.figure(c.k, c.team, c.hero, c.w ?? 0, e, tmpM, veh ? c.t * 0.1 : 0);
      if (veh && Math.random() < dt * 16) this.puff(c.x, c.y + 1, c.z, 1, 0.6, 1.3, 1.2, '#4a4640', false, -3, 2);
      else if (bug && c.how === 2 && c.t < 2.8 && Math.random() < dt * 9) this.puff(c.x, c.y + 0.6, c.z, 1, 0.35, 0.55, 0.8, '#4a4640', false, -2.5, 1.2);
      this.corpses[cw++] = c;
    } this.corpses.length = cw; this.skin = null;
    for (let i = 0; i < this.partsList.length; i++) { const p = this.partsList[i]; flush(p.m, p.n); }
    for (let i = 0; i < this.kitsList.length; i++) { const [hi, lo] = this.kitsList[i]; flush(hi.m, hi.n); if (!lo.m.castShadow) { flush(lo.m, lo.n); continue; } const a = lo.m.instanceMatrix, more = Math.min(hi.n, a.count - lo.n); if (more > 0) (a.array as Float32Array).set((hi.m.instanceMatrix.array as Float32Array).subarray(0, more * 16), lo.n * 16); lo.m.userData.near = lo.n; lo.m.layers.set(lo.n ? 0 : 1); flush(lo.m, (lo.m.userData.all = lo.n + Math.max(0, more))); }
    for (let i = 0; i < this.ghostsList.length; i++) { const g = this.ghostsList[i]; flush(g.m, g.n); if (g.n) { g.g.clearUpdateRanges(); g.g.addUpdateRange(0, g.n * 2); g.g.needsUpdate = true; } }
    let n = 0, fw = 0; for (let i = 0; i < this.flying.length; i++) { const f = this.flying[i]; f.t += dt; f.vy -= f.g * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt; if (f.m === 'm' && !f.whistled && f.vy < -2 && Math.hypot(f.x - this.cam.position.x, f.y - this.cam.position.y, f.z - this.cam.position.z) < 16) { f.whistled = true; this.onFx('whistle', f.x, f.y, f.z); } if (f.t > 6 || f.y < ground(f.x, f.z) - 1) continue; if (n < 100) { q4.setFromUnitVectors(ps.set(0, 0, 1), sc.set(f.vx, f.vy, f.vz).normalize()); const s = f.m === 'n' ? 1 : f.m === 'r' ? 1.5 : 1.8; this.shells.setMatrixAt(n, m4.compose(ps.set(f.x, f.y, f.z), q4, sc.set(s, s, f.m === 'n' ? 0.5 : s))); this.shells.setColorAt(n++, GOLD); } if (f.m === 'r') { this.puff(f.x, f.y, f.z, 1, 0.5, 0.8, 0.5, '#f0ebe0', false, -1); this.puff(f.x, f.y, f.z, 1, 0.5, 1, 0.1, '#ffb24a', true); } else if (Math.random() < 0.4) this.puff(f.x, f.y, f.z, 1, 0.2, 0.4, 0.4, '#d8d2c4', false); this.flying[fw++] = f; } this.flying.length = fw; done(this.shells, n);
    let nc = 0; for (let i = 0; i < this.casingList.length; i++) { const cs = this.casingList[i]; cs.t += dt; if (cs.t >= 1.8) continue; cs.vy -= 18 * dt; cs.x += cs.vx * dt; cs.y += cs.vy * dt; cs.z += cs.vz * dt; const gy = ground(cs.x, cs.z) + 0.03; if (cs.y < gy) { cs.y = gy; if (!cs.bounced) { cs.bounced = true; cs.vy = Math.abs(cs.vy) * 0.36; cs.vx *= 0.42; cs.vz *= 0.42; cs.spin *= 0.4; } else { cs.vy = 0; cs.vx *= 0.6; cs.vz *= 0.6; cs.spin *= 0.5; } } cs.rx += cs.spin * dt; cs.rz += cs.spin * 0.7 * dt; const s = cs.t > 1.55 ? Math.max(0.01, (1.8 - cs.t) / 0.25) : 1; this.casings.setMatrixAt(nc, m4.compose(ps.set(cs.x, cs.y, cs.z), q4.setFromEuler(eu.set(cs.rx, cs.ry, cs.rz)), sc.setScalar(s))); this.casingList[nc++] = cs; } this.casingList.length = nc; this.casings.count = nc; this.casings.visible = nc > 0; this.casings.instanceMatrix.needsUpdate = true;
    let ns = 0; for (let i = 0; i < this.scarList.length; i++) { const sc0 = this.scarList[i]; sc0.t += dt; if (sc0.t >= sc0.life) continue; const rem = sc0.life - sc0.t, al = (rem < 10 ? rem / 10 : 1) * 0.5, [px, rz] = this.slope(sc0.x, sc0.z, sc0.yaw, Math.min(2, sc0.r * 0.5)); this.scars.setMatrixAt(ns, m4.compose(ps.set(sc0.x, ground(sc0.x, sc0.z) + 0.06, sc0.z), q4.setFromEuler(eu.set(px, sc0.yaw, rz, 'YXZ')), sc.set(sc0.r * 2, 1, sc0.r * 2))); this.scarAlpha.setX(ns, al); this.scarList[ns++] = sc0; } this.scarList.length = ns; this.scars.count = ns; this.scars.visible = ns > 0; this.scars.instanceMatrix.needsUpdate = true; this.scarAlpha.needsUpdate = true;
    n = 0; let tw = 0; for (let i = 0; i < this.tr.length; i++) { const q = this.tr[i]; q.t += dt; const L = q.a.distanceTo(q.b), life = 0.05 + L / 420; if (q.t > life || L < 0.5) continue; const f = q.t / life, len = Math.min(L, 9), c = Math.min(L - len / 2, f * L + len / 2); const dir = sc.copy(q.b).sub(q.a).divideScalar(L); q4.setFromUnitVectors(ps.set(0, 0, 1), dir); ps.copy(q.a).addScaledVector(dir, c); this.tracers.setMatrixAt(n, m4.compose(ps, q4, sc.set(0.6, 0.6, len))); this.tracers.setColorAt(n++, tmpCol.copy(q.c).multiplyScalar(0.75 * Math.min(1, Math.max(0.12, (this.cam.position.distanceTo(ps) - 1.5) / 7)))); if (n < 318) this.tr[tw++] = q; } this.tr.length = tw; done(this.tracers, n);
    let a = 0, b = 0, cl = 0, pw = 0; for (let i = 0; i < this.puffs.length; i++) { const p = this.puffs[i]; p.t += dt; if (p.t > p.life) continue; p.vy -= p.g * dt; const dr = p.glow ? 1 : 1 - dt * 1.6; p.vx *= dr; p.vz *= dr; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; const g = ground(p.x, p.z); if (p.y < g + 0.05) { p.y = g + 0.05; p.vy = 0; p.vx *= 0.8; p.vz *= 0.8; } const f = p.t / p.life, s = p.s < 0 ? -p.s * (0.35 + f * 2) : p.s * (p.glow ? 1 - f * 0.4 : Math.sin(Math.min(1, f * 1.15 + 0.12) * Math.PI) + 0.02); if (p.glow) { if (a < 698) { ps.set(p.x, p.y, p.z); const v = Math.hypot(p.vx, p.vy, p.vz), near = Math.min(1, Math.max(0, (this.cam.position.distanceTo(ps) - 1) / 5)); if (p.s > 0 && p.s < 0.62 && v > 1.2) { spX.set(p.vx, p.vy, p.vz).divideScalar(v); spZ.copy(this.cam.position).sub(ps); spY.crossVectors(spZ, spX).normalize(); spZ.crossVectors(spX, spY); m4.makeBasis(spX.multiplyScalar(s * 1.1 + Math.min(0.7, v * 0.07)), spY.multiplyScalar(s * 0.55), spZ).setPosition(ps); } else m4.compose(ps, this.cam.quaternion, sc.setScalar(s * 1.7)); this.glow.setMatrixAt(a, m4); this.glow.setColorAt(a++, tmpCol.copy(p.c).multiplyScalar((1 - f) * (p.s < 0 ? 0.6 : 1) * (0.3 + 0.7 * near) * (this.calm ? 0.5 : 1))); } } else if (p.g < 6) { if (cl < 558) { const big = Math.abs(p.s) * (0.8 + f * 1.5) * 1.5; this.clouds.setMatrixAt(cl, m4.compose(ps.set(p.x, p.y + 0.1, p.z), q4.setFromAxisAngle(sc.set(0, 0, 1), p.x * 7 + p.t * 0.5).premultiply(this.cam.quaternion), sc.setScalar(Math.max(0.01, big)))); this.cloudA.setX(cl, 0.62 * Math.min(1, f * 7) * (1 - f) * Math.min(1, Math.max(0, (this.cam.position.distanceTo(ps) - 1.2) / 4))); this.clouds.setColorAt(cl++, p.c); } } else if (b < 558) { const e = Math.max(0.01, s * 0.6); this.smoke.setMatrixAt(b, m4.compose(ps.set(p.x, p.y, p.z), q4.setFromEuler(eu.set(p.x + p.t * 9, p.t * 7, p.z)), sc.set(e, e * 0.6, e * 0.8))); this.smoke.setColorAt(b++, p.c); } this.puffs[pw++] = p; } this.puffs.length = pw; done(this.glow, a); done(this.smoke, b); done(this.clouds, cl); this.cloudA.needsUpdate = true;
    let ww = 0; for (let i = 0; i < this.waves.length; i++) { const w = this.waves[i]; w.t += dt; const dur = w.dur ?? 0.35; if (w.t >= dur) continue; const f = w.t / dur; w.r = 0.35 + (w.maxR - 0.35) * (1 - (1 - f) * (1 - f)); ring(w.x, w.z, w.r, tmpCol.copy(w.c ?? WAVE_COL).multiplyScalar(1 - f * 0.5), w.y); this.waves[ww++] = w; } this.waves.length = ww;
    let pgw = 0; for (let i = 0; i < this.pings.length; i++) { const p = this.pings[i]; p.t += dt; ring(p.x, p.z, 3.4 - p.t * 3, GOLD); if (p.t < 0.8) this.pings[pgw++] = p; } this.pings.length = pgw; done(this.bars, nb); done(this.rings, nr);
    for (let i = 0; i < sim.points.length; i++) { const p = sim.points[i], f = this.flags[i], pt = POINTS[i]; if (!f || !pt) continue; const c = p.owner >= 0 ? COLORS[p.owner] : '#f1ead6', rc = p.hot && Math.sin(now * 9) > 0 ? '#ffffff' : c; if (f.own !== p.owner) { f.own = p.owner; (f.cloth.material as T.MeshStandardMaterial).color.set(c); } if (f.ringC !== rc) { f.ringC = rc; (f.ring.material as T.MeshBasicMaterial).color.set(rc); } f.h += ((p.owner >= 0 ? Math.abs(p.v) : 1 - Math.abs(p.v) * 0.6) - f.h) * Math.min(1, dt * 3); f.cloth.position.y = ground(pt.x, pt.z) + 4 + f.h * 5.7; }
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
    if (this.unlit > 0) this.preheat();
    this.sky.position.copy(this.cam.position); if (this.shadeEvery > 1 && ++this.shadeN % this.shadeEvery === 0) this.r.shadowMap.needsUpdate = true; this.post.render(this.scene, this.cam, mode === 'play' ? 1 : 0.6); this.work += (performance.now() - began - this.work) * 0.04;
  }
  /** Plants near the camera get every leaf, the rest a light copy. */
  private floraFov = 0; private skin: T.Color | null = null; private skins = new Map<number, T.Color>(); private skinned: Sim | null = null;
  /** Where everybody fights alone, every rival is his own plastic. */
  /** In a free for all every rival wears a hat of his own, never yours: a shape is read faster than a colour. */
  private capOf(c: T.Color) { let i = 0; for (const q of this.skins.values()) { if (q === c) break; i++; } const own = HATS.filter((_, n) => n !== LOOK.sarge); return 'sarge_' + own[(i * 2 + 3) % own.length]; }
  private hue(sim: Sim, id: number, mine: number) { if (!sim.rules?.ffa || id === mine) return null; if (this.skinned !== sim) { this.skinned = sim; this.skins.clear(); } let c = this.skins.get(id); if (!c) { const free = PLASTICS.map((_, i) => i).filter((i) => i !== LOOK.mine), order = [4, 5, 3, 6, 8, 7, 1, 9, 10, 2, 11, 0].filter((i) => free.includes(i)); this.skins.set(id, (c = new T.Color(PLASTICS[order[this.skins.size % order.length]].c))); } return c; }
  /** Only what the lens can see, plus a ring close by so its shadows never go missing. */
  private sortFlora() {
    const o = this.floraAt.copy(this.cam.position), v = this.cam.getWorldDirection(this.floraDir), flat = Math.hypot(v.x, v.z), fx = v.x / (flat || 1), fz = v.z / (flat || 1), half = Math.atan(Math.tan((this.cam.fov * Math.PI) / 360) * this.cam.aspect) + 0.26, all = flat < 0.75 || half > 1.5, cut = Math.cos(half); this.floraFov = this.cam.fov * this.cam.aspect;
    // the sun's picture: a square R wide, seen along the light
    const R = this.sun.shadow.camera.right + 16, t = this.sun.target.position, s = tmpS.copy(this.sunOff).normalize(), rl = Math.hypot(s.x, s.z) || 1, rx = s.z / rl, rz = -s.x / rl, ux = -s.x * s.y / rl, uz = -s.z * s.y / rl;
    const under = (x: number, z: number, r: number) => Math.abs((x - t.x) * rx + (z - t.z) * rz) < R + r && Math.abs((x - t.x) * ux + (z - t.z) * uz) < R + r, lit = (p: { x: number; z: number }) => under(p.x, p.z, 0);
    this.patches?.sort(o, (x, z, r) => { const dx = x - o.x, dz = z - o.z, d = Math.hypot(dx, dz); return all || d < r + 6 || Math.acos(Math.max(-1, Math.min(1, (dx * fx + dz * fz) / d))) < half + Math.asin(Math.min(1, r / d)); }, under);
    for (const f of this.flora) {
      let a = 0, b = 0, c = 0; const L = f.l;
      for (let i = 0; i < L.length; i++) { const p = L[i], dx = p.x - o.x, dz = p.z - o.z, d = Math.hypot(dx, dz), real = Math.hypot(d, o.y * 0.6); if (lit(p)) f.sh.setMatrixAt(c++, p.m); if (!all && d > 30 && (dx * fx + dz * fz + 9) / (d + 9) < cut) continue; const near_ = real < 36, m = near_ ? f.hi : f.lo, k = near_ ? a++ : b++; m.setMatrixAt(k, p.m); m.setColorAt(k, p.c); }
      flush(f.hi, a); flush(f.lo, b); flush(f.sh, c);
    }
  }
  private camera(sim: Sim, dt: number, me: Me | null, mode: string, now: number) {
    const cam = this.cam, focus = tmpFocus; let fov = 62;
    if (mode === 'command') { cam.position.set(this.cmd.x, this.cmd.h, this.cmd.z + this.cmd.h * 0.62); cam.lookAt(this.cmd.x, 0, this.cmd.z); focus.set(this.cmd.x, 0, this.cmd.z); fov = 50; }
    else if (me && mode === 'play') {
      const ru = sim.bodies.get(me.ride), mt = ru && isMount(ru.k), u = mt ? undefined : ru, d = this.disp.get(mt ? me.id : me.ride || me.id), back = u ? (u.k === K.Heli ? 15 : 13) : (mt ? 10 : 5) - me.ads * (mt ? 5 : 2.4), sunk = me.low ?? 0, up = u ? (u.k === K.Heli ? 4 : 6) : (mt ? 3.7 : 2.35) - me.ads * 0.35 - sunk * 1.15, side = u ? 0 : 1.15 - me.ads * 0.25, x = me.x, z = me.z, y = d ? d.y : me.y, s = Math.sin(me.yaw), c = Math.cos(me.yaw), cp = Math.cos(me.pitch), sp = Math.sin(me.pitch);
      const roomy = side ? Math.min(side, Math.max(0, cast(x, y + Math.min(up, 1.6), z, -c, 0, s, side + 0.5) - 0.5)) : 0, px = x - c * roomy, pz = z + s * roomy, py = y + up, dx = -s * cp, dy = -sp, dz = -c * cp, free = caps(px, py, pz, dx, dy, dz, cast(px, py, pz, dx, dy, dz, back + 0.6)); let dist = Math.max(0.6, free - 0.6); if (u) { const ey = y + 1.8, ax = px + dx * dist - x, ay = py + dy * dist - ey, az = pz + dz * dist - z, L = Math.hypot(ax, ay, az), hit = caps(x, ey, z, ax / L, ay / L, az / L, cast(x, ey, z, ax / L, ay / L, az / L, L)); if (hit < L) dist = Math.max(2.5, dist * (hit / L) - 0.8); } this.kickBack += (Math.min(back, dist) - this.kickBack) * (dist < this.kickBack ? 1 : Math.min(1, dt * 6)); const q = this.kickBack; cam.position.set(px + dx * q, Math.max(ground(px + dx * q, pz + dz * q) + 0.5, py + dy * q), pz + dz * q); cam.lookAt(cam.position.x + s * cp, cam.position.y + sp, cam.position.z + c * cp); focus.set(x + s * 24, y, z + c * 24); fov = u ? 64 : 64 + (mt ? Math.max(0, Math.min(1, ((this.disp.get(me.ride)?.sp ?? 0) - 9) / 6)) * 12 : 0) - me.ads * (me.scope ? 50 : 24); if (me.scope && !u && me.ads > 0.55) { cam.position.set(x - c * 0.1, y + 1.72 - sunk * 1.2, z + s * 0.1); cam.lookAt(cam.position.x + s * cp, cam.position.y + sp, cam.position.z + c * cp); }
      const down = !!sim.bodies.get(me.id)?.dead; this.look += ((down && this.foe && sim.bodies.has(this.foe) ? 1 : 0) - this.look) * Math.min(1, dt * (down ? 5 : 30)); if (down) { const f = this.disp.get(this.foe); cam.position.y += this.look * 2.2; if (f && this.look > 0.01) { q4.copy(cam.quaternion); cam.lookAt(f.x, f.y + 1.2, f.z); cam.quaternion.slerp(q4, 1 - this.look); fov = 64 - this.look * 20; } }
    } else { const a = now * 0.045, f = sim.heroes()[0]; const tx = f ? f.x * 0.5 : 0, tz = f ? f.z * 0.5 : 0; cam.position.set(tx + Math.sin(a) * 50, 27 + Math.sin(a * 2.3) * 4, tz + Math.cos(a) * 50); cam.lookAt(tx, 3, tz); focus.set(tx, 0, tz); fov = 48; }
    if (this.shake > 0.01 && !this.calm) { cam.rotateX((Math.random() - 0.5) * 0.03 * this.shake); cam.rotateZ((Math.random() - 0.5) * 0.04 * this.shake); } this.shake *= Math.exp(-dt * 7); if (Math.abs(cam.fov - fov) > 0.05) { cam.fov += (fov - cam.fov) * Math.min(1, dt * 14); cam.updateProjectionMatrix(); } cam.updateMatrixWorld();
    const st = this.star && mode === 'play' ? this.disp.get(this.star) : undefined; this.starT = st ? this.starT + dt : 0; if (st) { if (this.starT <= dt) { let far = -1; for (const o of [0, 0.7, -0.7, 1.4, -1.4, 2.2, -2.2, 3.1]) { const w = st.yaw + o, f = Math.min(4.4, cast(st.x, st.y + 1.2, st.z, Math.sin(w), 0.1, Math.cos(w), 5), cast(st.x, st.y + 2.4, st.z, Math.sin(w), 0.1, Math.cos(w), 5)); if (f > far + 0.3) { far = f; this.starA = o; } } } const a = st.yaw + this.starA + 0.18 * Math.sin(this.starT * 0.8), u = Math.min(1, this.starT * 1.8), y = st.y + 2.1, back = Math.max(1.8, Math.min(3.7, cast(st.x, y, st.z, Math.sin(a), 0.1, Math.cos(a), 5) - 0.4)), q = tmpQ.set(st.x + Math.sin(a) * back, y + 0.55, st.z + Math.cos(a) * back); q.y = Math.max(q.y, ground(q.x, q.z) + 0.6); cam.position.lerp(q, u * u * (3 - 2 * u)); { const o = 0.85 * u; cam.lookAt(st.x + Math.cos(a) * o, st.y + 1.2, st.z - Math.sin(a) * o); } focus.set(st.x, 0, st.z); fov = 46; }
    const R = mode === 'command' ? 80 : 58, sh = this.sun.shadow.camera; if (sh.right !== R) { sh.left = sh.bottom = -R; sh.right = sh.top = R; sh.updateProjectionMatrix(); } const tx = (R * 2) / 2048 * 8; focus.x = Math.round(focus.x / tx) * tx; focus.z = Math.round(focus.z / tx) * tx; this.sun.target.position.set(focus.x, 0, focus.z); this.sun.position.set(focus.x + this.sunOff.x, this.sunOff.y, focus.z + this.sunOff.z); this.sun.target.updateMatrixWorld();
  }
  /** What the crosshair rests on: a body if there is one, or the world behind it. */
  pick(sim: Sim, me: Me, team: number) {
    const o = this.cam.position, d = this.cam.getWorldDirection(tmpD); const skip = Math.max(0, (me.x - o.x) * d.x + (me.z - o.z) * d.z), wall = cast(o.x, o.y, o.z, d.x, d.y, d.z, 130); let best = wall, id = 0, t2 = -1;
    for (const b of sim.bodies.values()) { if (b.dead || sim.tucked(b) || b.team === 3 || b.id === me.id || b.id === me.ride) continue; const q = this.disp.get(b.id); if (!q) continue; const G = b.big ? BIG : 1, D = { r: DEFS[b.k].r * G }, tall = DEFS[b.k].h * low(b) * G, cy = q.y + tall * (b.k === K.Hill ? 0.35 : 0.55), vx = q.x - o.x, vy = cy - o.y, vz = q.z - o.z, t = vx * d.x + vy * d.y + vz * d.z; if (t < skip || t > best + D.r) continue; const ex = Math.hypot(o.x + d.x * t - q.x, o.z + d.z * t - q.z), ey = Math.abs(o.y + d.y * t - cy), a = 0.12 + t * 0.005; if (ex < D.r + a && ey < tall * 0.55 + a) { best = Math.min(best, t); id = b.id; t2 = b.team; } }
    return { p: new V(o.x + d.x * best, o.y + d.y * best, o.z + d.z * best), id: t2 >= 0 && t2 !== team ? id : 0, friend: t2 === team && id > 0, dist: best };
  }
  groundAt(mx: number, my: number) { const d = new V((mx / innerWidth) * 2 - 1, 1 - (my / innerHeight) * 2, 0.5).unproject(this.cam).sub(this.cam.position).normalize(), o = this.cam.position; for (let t = 5; t < 300; t += 0.7) { const x = o.x + d.x * t, z = o.z + d.z * t; if (o.y + d.y * t < ground(x, z)) return { x, z }; } return null; }
  screen(x: number, y: number, z: number) { const v = ps.set(x, y, z).project(this.cam); return { x: (v.x * 0.5 + 0.5) * innerWidth, y: (0.5 - v.y * 0.5) * innerHeight, on: v.z < 1 && v.z > -1 }; }
  /** The first seconds of a map are for loading, and say nothing about the machine. */
  private settle = 4000;
  adapt(ms: number) {
    if (ms > 1500) return; ms = Math.min(ms, 250); if (this.settle > 0) { this.settle -= ms; this.ft = 16; this.slow = 0; return; } this.ft += (ms - this.ft) * 0.04;
    const next = () => { this.slow = 0; this.ft = 16; };
    if (this.ft > 21) { // give up first what is seen least
      this.easy = 0; this.slow += ms;
      if (this.slow > 1000 && this.shadeEvery === 1) { this.shadeEvery = 2; this.r.shadowMap.autoUpdate = false; next(); }
      else if (this.slow > 1500 && this.work > 11 && this.shadeEvery < 3) { this.shade(0); next(); } // the processor is what holds it back: a smaller picture would not help
      else if (this.slow > 1500 && this.pr > 0.86) { this.pr = Math.max(0.86, this.pr * 0.86); next(); this.resize(); }
      else if (this.slow > 2500 && this.post.on) { this.post.on = false; next(); }
      else if (this.slow > 2500 && this.pr <= 0.65 && this.shadeEvery < 3) { this.shade(0); next(); }
      else if (this.slow > 2500 && this.pr > 0.65) { this.pr = Math.max(0.65, this.pr * 0.82); next(); this.resize(); }
    } else { this.slow = 0; if (this.ft < 18.2 && this.post.on && this.tries < 3 && (this.pr < this.best || this.shadeEvery === 2) && (this.easy += ms) > 7000) { this.easy = 0; this.tries++; if (this.pr < this.best) { this.pr = Math.min(this.best, this.pr * 1.14); this.resize(); } else this.shade(1); } }
  }
  /** Graphics cards prepare a model the first time it is drawn. Draw one of everything, too small to see, before the war starts, so the first charge does not freeze the picture. */
  /** Three keeps one shadow material for everything and rebuilds its settings each time a crowd follows a single piece. One per kind stops that, dozens of times a frame. */
  private depths = new Map<string, T.MeshDepthMaterial>();
  private kinds(root: T.Object3D) { root.traverse((o) => { if (!(o instanceof T.Mesh) || !o.castShadow) return; const m = o as T.Mesh, key = (m instanceof T.InstancedMesh ? (m.instanceColor ? 'c' : 'i') : 's') + ((m.material as T.MeshStandardMaterial).map ? 'm' : ''); let d = this.depths.get(key); if (!d) this.depths.set(key, (d = new T.MeshDepthMaterial())); m.customDepthMaterial = d; }); }
  private unlit = 2;
  private preheat() { if (this.unlit-- > 1) return; const nil = new T.Matrix4().makeScale(0, 0, 0), cold: [T.InstancedMesh, boolean][] = []; this.scene.traverse((o) => { if (o instanceof T.InstancedMesh && o.count === 0) { cold.push([o, o.visible]); o.setMatrixAt(0, nil); o.instanceMatrix.needsUpdate = true; o.count = 1; o.visible = true; } }); this.post.render(this.scene, this.cam, 1); for (const [o, v] of cold) { o.count = 0; o.visible = v; } }
  /** Milliseconds the processor spends on a picture, smoothed. */
  private work = 4;
  get frameMs() { return this.ft; }
  /** Materials for all that is in the scene, prepared side by side instead of one by one as they are first drawn. */
  warm() { return this.post.ready(this.scene, this.cam, this.scene); }
}
/** Gold trim, painted eyes and bare ground keep their own colour; everything else takes the army's. */
export function trim(m: T.MeshStandardMaterial, flat?: T.Color) { if (flat) m.color.set('#ffffff'); m.onBeforeCompile = (s) => { if (flat) s.uniforms.uA = { value: flat }; s.vertexShader = (flat ? 'uniform vec3 uA;\n' : '') + s.vertexShader.replace('#include <color_vertex>', `#include <color_vertex>\n if (color.g - color.r > .15) vColor.xyz = vec3(.96); else if (color.r - color.b > .6) { ${flat ? 'vColor.xyz = uA * .82;' : 'vColor.xyz = vColor.xyz / max(color.xyz, vec3(.02)) * .82;'} } else if (color.r - color.b > .25) vColor.xyz = color.xyz;${flat ? ' else vColor.xyz = color.xyz * uA;' : ''}`); }; m.customProgramCacheKey = () => 'trim' + (flat ? 1 : 0); return m; }
/** Flat ground outside a square garden. A round hole left it slicing through the corners. */
function squareRim(hole: number, out: number) { const s = new T.Shape([[-out, -out], [out, -out], [out, out], [-out, out]].map(([x, y]) => new T.Vector2(x, y))); s.holes.push(new T.Path([[-hole, -hole], [-hole, hole], [hole, hole], [hole, -hole]].map(([x, y]) => new T.Vector2(x, y)))); return new T.ShapeGeometry(s).rotateX(-Math.PI / 2); }
/** A real marble next to a toy soldier: it reaches his knee. */
const MARBLE = 0.42;
/** Clear glass with a twisted ribbon inside, found by following the eye into the ball. */
function glassLook() {
  return chain(new T.MeshStandardMaterial({ roughness: 0.05, envMapIntensity: 1.35 }), 'marble', (s) => {
    s.vertexShader = 'varying vec3 vIn; varying vec3 vEye;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
 mat4 mw = modelMatrix;\n #ifdef USE_INSTANCING\n mw = mw * instanceMatrix;\n #endif\n vIn = position / ${MARBLE.toFixed(2)}; vEye = (inverse(mw) * vec4(cameraPosition, 1.)).xyz / ${MARBLE.toFixed(2)};`);
    s.fragmentShader = 'varying vec3 vIn; varying vec3 vEye;\n' + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
 { vec3 hue = diffuseColor.rgb, p = normalize(vIn), d = refract(normalize(vIn - vEye), p, .68); float len = -2. * dot(p, d), hit = 0., tone = 0.;
   for (int i = 1; i < 30; i++) { vec3 q = p + d * len * (float(i) / 30.); float r = length(q.xz), a = atan(q.z, q.x) + q.y * 2.3, w = abs(sin(a * 1.5)) * r; float on = (1. - smoothstep(.02, .16, w)) * (1. - smoothstep(.52, .72, r)) * (1. - smoothstep(.6, .86, abs(q.y))) * .42; tone += on * (1. - hit) * smoothstep(.42, .56, r); hit += on * (1. - hit); }
   vec3 glass = mix(vec3(.5,.66,.62), hue, .38) * (.34 + .5 * pow(1. - abs(dot(p, d)), 1.5)), rib = mix(hue * 1.12, mix(hue, vec3(1.,.95,.82), .72), smoothstep(.2, .6, tone));
   diffuseColor.rgb = mix(glass, rib, clamp(hit, 0., 1.)); }`);
  });
}
/** Mushroom caps are wider than the stalk that stops shots, so the camera checks them by itself. */
function caps(x: number, y: number, z: number, dx: number, dy: number, dz: number, max: number) { for (let t = 0.5; t < max; t += 0.4) { const cx = x + dx * t, cy = y + dy * t, cz = z + dz * t; for (const p of near(cx, cz)) if (p.k === 'mushroom') { const h = cy - ground(p.x, p.z); if (h > p.h * 0.5 && h < p.h * 1.1 && Math.hypot(cx - p.x, cz - p.z) < p.r * 2.9) return t; } } return max; }
/** Small toys with a light copy for patches further off. */
const LIGHT = new Set(['stud', 'cap', 'oring', 'clip', 'pin']);
const done = flush, tmpS = new T.Vector3();
/** Draws nothing itself: it only stands in the sun. Plants cast the shade of their light copy, but for the few beside you. */
/** A finished map stands still, so only what does move is walked through again every frame. */
function still(y: Yard) { const g = y.worldGroup, live = [...y.flags.flatMap((f) => [f.cloth, f.ring]), y.flutter?.group, y.jets?.group].filter((o) => !!o) as T.Object3D[]; g.updateMatrixWorld(true); g.updateMatrixWorld = () => { for (const o of live) o.updateMatrixWorld(); }; }
/** Layer 1 is for shadows only: such a piece never reaches the picture, where even drawing none of it costs a full setup. */
function shadeLayer(r: T.WebGLRenderer) { const m = r.shadowMap as unknown as { render: (l: unknown, s: T.Scene, c: T.Camera) => void }, was = m.render; m.render = (l, s, c) => { c.layers.enable(1); was.call(m, l, s, c); c.layers.disable(1); }; }
/** Lets a light copy cast the shadow of a detailed piece. */
const LIGHTER = new Set(['wallA', 'wallB', 'tower']);
function shadeBy(m: T.Mesh, light: T.BufferGeometry) { const many = m instanceof T.InstancedMesh, sh = new T.InstancedMesh(light, SHADE, many ? m.instanceMatrix.count : 1); if (many) { sh.instanceMatrix = m.instanceMatrix; sh.boundingSphere = m.boundingSphere; } else { sh.setMatrixAt(0, new T.Matrix4()); sh.computeBoundingSphere(); } sh.castShadow = true; sh.layers.set(1); sh.onBeforeShadow = () => { sh.count = many ? m.count : 1; }; m.castShadow = false; m.add(sh); }
const SHADE = new T.MeshBasicMaterial({ side: T.DoubleSide, colorWrite: false, depthWrite: false });
/** Army plastic whose gold parts stay gold, whatever the army. */
export function brass<M extends T.MeshStandardMaterial>(m: M, flat?: T.Color): M { return chain(m, 'brass' + (flat ? 1 : 0), (s) => { if (flat) s.uniforms.uArmy = { value: flat }; s.vertexShader = (flat ? 'uniform vec3 uArmy;\n' : '') + s.vertexShader.replace('#include <color_vertex>', `#include <color_vertex>\n ${flat ? 'vColor.xyz *= uArmy;' : ''} vColor.xyz = mix(vColor.xyz * 1.28, color.xyz, smoothstep(.3, .75, (color.r - color.b) / max(color.r, .02)));`); }); }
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
  g.addColorStop(0, 'rgba(40,28,18,0.92)'); g.addColorStop(0.28, 'rgba(48,34,22,0.78)'); g.addColorStop(0.55, 'rgba(46,33,22,0.44)'); g.addColorStop(0.8, 'rgba(60,44,28,0.14)'); g.addColorStop(1, 'rgba(60,44,28,0)');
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
  const mesh = new T.Mesh(geo, new T.MeshBasicMaterial({ map: stx, transparent: true, opacity: 0.92, side: T.DoubleSide, forceSinglePass: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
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
