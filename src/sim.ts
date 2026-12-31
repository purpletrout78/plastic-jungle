import { MINE_COST, MINE_MAX, MINE_ARM, MINE_R, HEADSHOT, K, DEFS, RECRUITS, SUPPLY, SUPPLY_CAP, START_CASH, INCOME, INCOME_POINT, TICKETS, CONTROL_TIME, RESPAWN, CAP_R, WEAPONS, NADE_CD, LEVELS, BUNKER_COST, BUNKER_SUPPLY, BUNKER_ARC, BUNKER_CONTROL_R, BUNKER_MAX_SECTION, BUILDINGS, BASE_BUILD_R, WEAPON_COSTS, KIT_HP, KIT_TIME, KIT_R, isMount, seatOf, CEILING, NESTS, WAR_TIME } from './defs';
import { Rules, KNIFE, BASH, type Mode } from './modes';
import { BASES, POINTS, HILLS, KITS, currentMap, setMap, ground, collide, sees, cast, near, wet, EDGE, type MapId } from './map';

export interface Order { t: 'go' | 'follow'; x: number; z: number; h: number }
export interface Body {
  id: number; k: K; team: number; x: number; y: number; z: number; yaw: number; aim: number; hp: number; moving: boolean; alt: number;
  cd: number; think: number; tgt: number; ord: Order; driver: number; home: number; dead: boolean; slot: number; hero?: HeroX; wander: number; /** A giant: the boss of a wave. */ big?: number;
}
export interface HeroX { pid: string; name: string; bot: boolean; pitch: number; w: number; owns: number; down: number; safe: number; sinceHurt: number; nade: number; ride: number; sp: number; kills: number; deaths: number; bugs: number; caps: number; mag: number; strafe: number; st?: number; rolled?: number; blow?: number; lv?: number; n?: number; place?: number; rt?: number; ra?: number; flee?: boolean; emo?: number; gloat?: number; /** A bot in the saddle: seconds left of this charge, and which way. */ cg?: number; ca?: number }
export interface Point { v: number; owner: number; hot: number }
export interface Army { cash: number; tickets: number; queue: { i: number; t: number; h: number }[]; hold: number }
export type Ev = (string | number)[];
interface Shell { x: number; y: number; z: number; vx: number; vy: number; vz: number; g: number; r: number; dmg: number; team: number; by: number; t: number; arm: number }
const hyp = Math.hypot, rnd = Math.random;
export const isBug = (k: K) => k === K.Ant || k === K.Beetle || k === K.Wasp || k === K.Hill;
export const isVehicle = (k: K) => k === K.Tank || k === K.Heli;
export const flies = (k: K) => k === K.Heli || k === K.Wasp;
export const isBuilding = (k: K) => k === K.Barracks || k === K.Armory || k === K.Helipad;

/** Every rule of the war, with no graphics. One browser runs it; the others are told the result. */
export class Sim {
  t = 0; mapId: MapId; bodies = new Map<number, Body>(); points: Point[]; armies: Army[] = [0, 1].map(() => ({ cash: START_CASH, tickets: TICKETS, queue: [], hold: 0 }));
  ev: Ev[] = []; shells: Shell[] = []; winner = -1; total = false; /** Seconds until each health kit is back; 0 when it is there. */ kits: number[] = []; mines: { id: number; x: number; z: number; team: number; by: number; arm: number }[] = []; private ids = 1; private slots = [0, 0, 0, 0]; private hillT: number[]; private swarmT = 55; private swarms = 0; private bot = [0, 1].map(() => ({ buy: 0, ord: 2, n: 0, bunker: 16 })); private snapN = 0;
  /** Set for the quick matches; a war has none. */ rules: Rules | null = null;
  get mode(): Mode { return this.rules?.mode ?? 'war'; }
  /** Inside a tank or a helicopter, where nothing can reach him. On an animal he sits in plain sight. */
  tucked(b: Body) { const r = b.hero?.ride; if (!r) return false; const u = this.bodies.get(r); return !u || !isMount(u.k); }
  mountOf(b: Body) { const u = b.hero?.ride ? this.bodies.get(b.hero.ride) : undefined; return u && isMount(u.k) ? u : undefined; }
  foe(a: Body, b: Body): boolean { if (isMount(b.k)) { const d = b.driver ? this.bodies.get(b.driver) : undefined; return !!d && d.id !== a.id && this.foe(a, d); } return a.team !== b.team || (!!this.rules?.ffa && a.id !== b.id); }
  constructor(public level = 1, mapId?: MapId, mode: Mode = 'war') {
    if (mapId && mapId !== currentMap.id) setMap(mapId);
    this.mapId = currentMap.id;
    this.points = POINTS.map(() => ({ v: 0, owner: -1, hot: 0 }));
    this.hillT = HILLS.map(() => 0);
    this.kits = KITS.map(() => 0); if (mode !== 'war') { this.rules = new Rules(this, mode); return; } if (NESTS) HILLS.forEach((_, i) => this.addHill(i));
    for (const t of [0, 1]) for (let i = 0; i < 4; i++) this.spawn(K.Rifle, t, BASES[t].x + (t ? -8 : 8), (i - 1.5) * 3);
  }
  get list() { return [...this.bodies.values()]; }
  heroes(team = -1) { const o: Body[] = []; for (const b of this.bodies.values()) if (b.hero && (team < 0 || b.team === team)) o.push(b); return o; }
  byPid(pid: string) { for (const b of this.bodies.values()) if (b.hero?.pid === pid) return b; return undefined; }
  human(team: number) { return this.heroes(team).some((h) => !h.hero!.bot); }
  supply(team: number) { let s = 0; for (const b of this.bodies.values()) if (b.team === team) s += SUPPLY[b.k] || 0; for (const q of this.armies[team].queue) s += RECRUITS[q.i].supply * RECRUITS[q.i].n; return s; }
  owned(team: number) { return this.points.filter((p) => p.owner === team).length; }
  hasBuilding(team: number, k: K): boolean { for (const b of this.bodies.values()) if (b.team === team && b.k === k && !b.dead) return true; return false; }

  make(k: K, team: number, x: number, z: number): Body { const b: Body = { id: this.ids++, k, team, x, y: ground(x, z), z, yaw: team === 0 ? Math.PI / 2 : -Math.PI / 2, aim: 0, hp: DEFS[k].hp, moving: false, alt: k === K.Heli ? 0.5 : k === K.Wasp ? 3 : 0, cd: rnd(), think: rnd() * 0.3, tgt: 0, ord: { t: 'go', x, z, h: 0 }, driver: 0, home: -1, dead: false, slot: this.slots[team]++ % 64, wander: 0 }; b.aim = b.yaw; this.bodies.set(b.id, b); return b; }
  spawn(k: K, team: number, x: number, z: number, h = 0) {
    const b = this.make(k, team, x, z); if (team < 2) { const lead = this.bodies.get(h) || this.heroes(team).find((q) => !q.hero!.bot); if (lead) b.ord = { t: 'follow', x, z, h: lead.id }; } return b;
  }
  private addHill(i: number) { const b = this.make(K.Hill, 2, HILLS[i].x, HILLS[i].z); b.home = i; b.cd = 3 + i; }
  addHero(pid: string, name: string, team: number, bot: boolean) {
    if (this.rules) team = this.rules.side(pid, team); const b = this.make(K.Hero, team, 0, 0); b.hero = { pid, name, bot, pitch: 0, w: 0, owns: 1, down: 0, safe: 2, sinceHurt: 9, nade: 0, ride: 0, sp: 0, kills: 0, deaths: 0, bugs: 0, caps: 0, mag: 30, strafe: 0 }; this.place(b);
    if (!bot) for (const u of this.bodies.values()) if (u.team === team && !u.hero && u.ord.t !== 'follow') u.ord = { t: 'follow', x: 0, z: 0, h: b.id }; return b;
  }
  removeHero(pid: string) { const b = this.byPid(pid); if (b) { this.leaveRide(b); this.bodies.delete(b.id); } }
  /** An army with nobody at the controls gets a bot sergeant, and loses it as soon as a person joins. */
  staff() { if (this.rules) return this.rules.staff(); for (const t of [0, 1]) { const hs = this.heroes(t), man = hs.some((h) => !h.hero!.bot); if (!hs.length) this.addHero('bot' + t, t ? 'Sgt. Marmalade' : 'Sgt. Bluebell', t, true); else if (man) for (const h of hs) if (h.hero!.bot) this.removeHero(h.hero!.pid); } }
  private place(b: Body) {
    if (this.rules) return this.rules.place(b);
    const h = b.hero!, s = { ...BASES[b.team] }; let best = h.sp ? hyp(b.x - s.x, b.z - s.z) : 0; // come back at the closest quiet point we hold
    if (h.sp) this.points.forEach((p, i) => { const d = hyp(b.x - POINTS[i].x, b.z - POINTS[i].z); if (p.owner === b.team && p.hot <= 0 && d < best && !this.list.some((q) => q.team !== b.team && !q.dead && hyp(q.x - POINTS[i].x, q.z - POINTS[i].z) < 24)) { best = d; s.x = POINTS[i].x; s.z = POINTS[i].z; } });
    if (s.x === BASES[b.team].x) { b.x = s.x + (b.team ? -1 : 1) * (3 + rnd() * 3); b.z = s.z + (rnd() - 0.5) * 12; } else { const a = rnd() * 6.28; b.x = s.x + Math.sin(a) * 4; b.z = s.z + Math.cos(a) * 4; } collide(b, 0.6); b.y = ground(b.x, b.z); b.hp = DEFS[K.Hero].hp; b.dead = false; h.safe = 2.5; h.sp++; b.yaw = b.aim = b.team ? -Math.PI / 2 : Math.PI / 2;
  }

  // ---- what a commander can do
  buy(team: number, i: number, by = 0) { const r = RECRUITS[i], a = this.armies[team]; if (!r || this.winner >= 0) return 'no'; if (!this.hasBuilding(team, r.req)) return 'Build ' + DEFS[r.req].name + ' first'; if (a.cash < r.cost) return 'Not enough plastic'; if (this.supply(team) + r.supply * r.n > SUPPLY_CAP) return 'Army is full'; if (a.queue.length >= 10) return 'Recruiting queue is full'; a.cash -= r.cost; a.queue.push({ i, t: r.time, h: by }); return ''; }
  buyWeapon(b: Body, w: number): string {
    const h = b.hero; if (!h || this.winner >= 0 || !Number.isInteger(w) || w < 0 || w >= WEAPON_COSTS.length) return 'no';
    if (h.owns & (1 << w)) return '';
    if (!this.hasBuilding(b.team, K.Barracks)) return 'Build a Barracks first';
    if (hyp(b.x - BASES[b.team].x, b.z - BASES[b.team].z) > BASE_BUILD_R) return 'Return to your base to upgrade weapons';
    const cost = WEAPON_COSTS[w];
    if (this.armies[b.team].cash < cost) return 'Not enough plastic';
    this.armies[b.team].cash -= cost;
    h.owns |= (1 << w);
    return '';
  }
  order(team: number, ids: number[] | null, t: 'go' | 'follow', x: number, z: number, h = 0) { let c = 0; for (const b of this.bodies.values()) if (b.team === team && !b.hero && !b.driver && b.k !== K.Bunker && !isBuilding(b.k) && (!ids || ids.includes(b.id))) { b.ord = { t, x: Math.max(-EDGE, Math.min(EDGE, x)), z: Math.max(-EDGE, Math.min(EDGE, z)), h }; b.tgt = 0; c++; } return c; }
  bunkerSection(team: number, x: number, z: number): number {
    let best = -1, bd = BUNKER_CONTROL_R + 1e-6;
    const db = hyp(x - BASES[team].x, z - BASES[team].z);
    if (db <= bd) { bd = db; best = POINTS.length; }
    for (let i = 0; i < POINTS.length; i++) if (this.points[i].owner === team) {
      const dp = hyp(x - POINTS[i].x, z - POINTS[i].z);
      if (dp <= bd) { bd = dp; best = i; }
    }
    return best;
  }
  sectionBunkers(team: number, sec: number): number {
    const c = sec === POINTS.length ? BASES[team] : POINTS[sec];
    let count = 0;
    for (const b of this.bodies.values()) if (b.team === team && b.k === K.Bunker && !b.dead && hyp(b.x - c.x, b.z - c.z) <= BUNKER_CONTROL_R) count++;
    return count;
  }
  isControlled(team: number, x: number, z: number): boolean { return this.bunkerSection(team, x, z) >= 0; }
  canPlaceBunker(team: number, x: number, z: number): string {
    if (this.winner >= 0) return 'no';
    if (!Number.isFinite(x) || !Number.isFinite(z) || Math.abs(x) > EDGE - 4 || Math.abs(z) > EDGE - 4) return 'Out of bounds';
    if (wet(x, z)) return 'Cannot build in water';
    const sec = this.bunkerSection(team, x, z);
    if (sec < 0) return 'Must be near a point or base you control';
    if (this.sectionBunkers(team, sec) >= BUNKER_MAX_SECTION) return `Max ${BUNKER_MAX_SECTION} bunkers in this section`;
    for (const p of near(x, z)) if (hyp(x - p.x, z - p.z) < p.r + DEFS[K.Bunker].r + 0.6) return 'Blocked by obstacle';
    for (const b of this.bodies.values()) {
      if ((b.k === K.Bunker || b.k === K.Hill || isBuilding(b.k)) && !b.dead && hyp(x - b.x, z - b.z) < DEFS[b.k].r + DEFS[K.Bunker].r + 1.0) return 'Too close to another structure';
    }
    if (this.armies[team].cash < BUNKER_COST) return 'Not enough plastic';
    if (this.supply(team) + BUNKER_SUPPLY > SUPPLY_CAP) return 'Army is full';
    return '';
  }
  placeBunker(team: number, x: number, z: number, yaw: number): string {
    const err = this.canPlaceBunker(team, x, z);
    if (err) return err;
    this.armies[team].cash -= BUNKER_COST;
    const b = this.make(K.Bunker, team, x, z);
    b.yaw = Number.isFinite(yaw) ? angle(yaw) : 0;
    b.aim = b.yaw;
    b.cd = 0.25;
    this.ev.push(['new', b.id, K.Bunker, team, 0]);
    return '';
  }
  canPlaceBuilding(team: number, k: K, x: number, z: number): string {
    if (this.winner >= 0) return 'no';
    const def = BUILDINGS.find((d) => d.k === k); if (!def) return 'Invalid building';
    if (this.hasBuilding(team, k)) return `${def.name} already built`;
    if (!Number.isFinite(x) || !Number.isFinite(z) || Math.abs(x) > EDGE - 5 || Math.abs(z) > EDGE - 5) return 'Out of bounds';
    if (wet(x, z)) return 'Cannot build in water';
    const bd = hyp(x - BASES[team].x, z - BASES[team].z);
    if (bd > BASE_BUILD_R) return 'Must be placed near your base';
    if (bd < 7) return 'Too close to base center';
    for (const p of near(x, z)) if (hyp(x - p.x, z - p.z) < p.r + DEFS[k].r + 0.6) return 'Blocked by obstacle';
    for (const b of this.bodies.values()) {
      if ((b.k === K.Bunker || b.k === K.Hill || isBuilding(b.k)) && !b.dead && hyp(x - b.x, z - b.z) < DEFS[b.k].r + DEFS[k].r + 1.0) return 'Too close to another structure';
    }
    if (this.armies[team].cash < def.cost) return 'Not enough plastic';
    return '';
  }
  placeBuilding(team: number, k: K, x: number, z: number, yaw: number): string {
    const err = this.canPlaceBuilding(team, k, x, z);
    if (err) return err;
    const def = BUILDINGS.find((d) => d.k === k)!;
    this.armies[team].cash -= def.cost;
    const b = this.make(k, team, x, z);
    b.yaw = Number.isFinite(yaw) ? angle(yaw) : 0;
    b.aim = b.yaw;
    this.ev.push(['new', b.id, k, team, 0]);
    return '';
  }
  ride(b: Body) {
    const h = b.hero!; if (b.dead) return; if (h.ride) { this.leaveRide(b); return; } let best: Body | null = null, bd = 9;
    for (const u of this.bodies.values()) if (u.team === b.team && isVehicle(u.k) && !u.driver) { const d = hyp(u.x - b.x, u.z - b.z); if (d < bd) { bd = d; best = u; } } else if (isMount(u.k) && !u.driver && !u.dead) { const d = hyp(u.x - b.x, u.z - b.z); if (d < 4.2 && d < bd) { bd = d; best = u; } }
    if (best) { h.ride = best.id; best.driver = b.id; if (isMount(best.k)) { best.team = b.team; best.wander = 0; h.st = 0; b.y = ground(best.x, best.z) + seatOf(best.k); } b.x = best.x; b.z = best.z; h.sp++; this.ev.push(['ride', b.id, best.k]); }
  }
  leaveRide(b: Body) { const h = b.hero!, u = this.bodies.get(h.ride); if (u && isMount(u.k)) { h.ride = 0; h.cg = 0; u.driver = 0; u.team = 3; u.ord = { t: 'go', x: u.x, z: u.z, h: 0 }; const y = b.y; b.x = u.x + Math.cos(u.yaw) * 1.9; b.z = u.z - Math.sin(u.yaw) * 1.9; collide(b, 0.6); b.y = h.bot ? ground(b.x, b.z) : Math.max(ground(b.x, b.z), y - 0.6); h.sp++; return; } h.ride = 0; if (u) { u.driver = 0; u.ord = { t: 'follow', x: u.x, z: u.z, h: b.id }; b.x = u.x + Math.cos(u.yaw) * 3.2; b.z = u.z - Math.sin(u.yaw) * 3.2; collide(b, 0.6); } b.y = ground(b.x, b.z); h.sp++; }
  /** A player's own page moves their body. The host only refuses the impossible. */
  pose(b: Body, x: number, y: number, z: number, yaw: number, pitch: number, w: number, moving: boolean, sp: number, dt: number, st = 0) {
    const h = b.hero!; if (b.dead || sp !== h.sp || ![x, y, z, yaw, pitch].every(Number.isFinite)) return; const u = this.bodies.get(h.ride), max = (u ? (u.k === K.Heli ? 17 : isMount(u.k) ? 18 : 8) : 14) * Math.min(dt, 0.5) + 1.2, d = hyp(x - b.x, z - b.z), q = d > max ? max / d : 1;
    b.x += (x - b.x) * q; b.z += (z - b.z) * q; this.rules?.pen(b); if (!u || u.k !== K.Heli) collide(b, u ? (isMount(u.k) ? 1.1 : DEFS[u.k].r) : 0.6, y); else { b.x = Math.max(-EDGE, Math.min(EDGE, b.x)); b.z = Math.max(-EDGE, Math.min(EDGE, b.z)); }
    const g = ground(b.x, b.z); b.y = Math.max(g, Math.min(y, g + (u?.k === K.Lady ? CEILING + 2 : 6))); b.aim = yaw; h.pitch = Math.max(-1.4, Math.min(1.4, pitch)); h.w = WEAPONS[w] ? w : 0; b.moving = moving; if (u) st = 0; if (st === 3 && h.st !== 3) { if (this.t - (h.rolled ?? -9) < 0.95) st = 1; else h.rolled = this.t; } h.st = st > 0 && st < 4 ? st | 0 : 0; if (!u) b.yaw = yaw; else if (u) { const vx = x - u.x, vz = z - u.z; if (hyp(vx, vz) > 0.03) u.yaw = turn(u.yaw, Math.atan2(vx, vz), dt * (isMount(u.k) ? 7 : 3)); }
  }
  /** Leaves a mine at the player's feet. */
  layMine(b: Body): string {
    const h = b.hero; if (!h || b.dead || h.ride || this.winner >= 0) return 'no'; if (!this.hasBuilding(b.team, K.Barracks)) return 'Build a Barracks first'; if (this.mines.filter((m) => m.by === b.id).length >= MINE_MAX) return `You have ${MINE_MAX} mines out already`;
    if (hyp(b.x - BASES[b.team].x, b.z - BASES[b.team].z) < 14 || wet(b.x, b.z)) return 'Not here'; if (this.mines.some((m) => hyp(m.x - b.x, m.z - b.z) < 3)) return 'Too close to another mine'; if (this.armies[b.team].cash < MINE_COST) return 'Not enough plastic';
    this.armies[b.team].cash -= MINE_COST; this.mines.push({ id: this.ids++, x: b.x, z: b.z, team: b.team, by: b.id, arm: MINE_ARM }); this.ev.push(['mine', b.id, b.x, b.z]); return '';
  }
  private trip(dt: number) {
    if (!this.mines.length) return; this.mines = this.mines.filter((m) => { if ((m.arm -= dt) > 0) return true; for (const q of this.list) if (q.team !== m.team && !q.dead && !this.tucked(q) && !flies(q.k) && q.k !== K.Hill && q.k !== K.Bunker && !isBuilding(q.k) && hyp(q.x - m.x, q.z - m.z) < MINE_R + DEFS[q.k].r * 0.6 && q.y - ground(q.x, q.z) < 0.8) { this.boom(m.x, ground(m.x, m.z) + 0.3, m.z, 5, 135, m.team, m.by); return false; } return true; });
  }
  /** The shooter says which body was under the crosshair; the claim has to be close to the line fired. */
  fire(b: Body, w: number, dx: number, dy: number, dz: number, claim: number) {
    const h = b.hero!; if (b.dead || this.winner >= 0 || ![dx, dy, dz].every(Number.isFinite)) return; const l = hyp(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l; const u = this.mountOf(b) ? undefined : this.bodies.get(h.ride), o = this.muzzle(b);
    if (w !== 9 && w !== BASH && !u && !h.bot && !(h.owns & (1 << w))) return; if (w === 9 && this.mode === 'race') return;
    h.safe = 0;
    if (w === 9) { if (h.nade > 0 || u) return; h.nade = NADE_CD - 0.1; this.throwShell(b, o, dx * 19, dy * 19 + 6.5, dz * 19, 20, 5.8, 85, 0, 'n'); return; }
    if (w === BASH || w === KNIFE) { if (!u) this.strike(b, w, dx, dz); return; }
    if (b.cd > 0.045) return;
    if (u) {
      if (u.k === K.Tank) { b.cd = 1.5; this.throwShell(b, o, dx * 62, dy * 62, dz * 62, 5, 4.6, 95, 0, 't'); return; }
      if (w === 1) { if (h.nade > 0) return; h.nade = 2.4; this.throwShell(b, o, dx * 55, dy * 55, dz * 55, 3, 4.4, 85, 0, 'r'); return; }
      b.cd = 0.09; this.ray(b, o, dx, dy, dz, claim, 70, 9); return;
    }
    if (w === 1) { b.cd = WEAPONS[1].reload - 0.2; this.throwShell(b, o, dx * 58, dy * 58, dz * 58, 2.5, 4.8, 125, 0, 'r'); }
    else if (w === 2) { b.cd = 0.09; this.ev.push(['f', b.id, dx, dy, dz]); for (const q of this.bodies.values()) { if (!this.foe(b, q) || q.dead || this.tucked(q)) continue; const c = this.mid(q), vx = c.x - o.x, vy = c.y - o.y, vz = c.z - o.z, dd = hyp(vx, vy, vz); if (dd < 12.5 + DEFS[q.k].r && (dd < 2.6 || (vx * dx + vy * dy + vz * dz) / dd > 0.86)) this.hurt(q, 6, 'fire', b); } }
    else if (w === 3) {
      // nine pellets in a cone: what they do together is dealt as one blow
      b.cd = WEAPONS[3].rate - 0.05; const got = new Map<Body, number>(), rx = dz, rz = -dx, rl = hyp(rx, rz) || 1;
      for (let i = 0; i < 9; i++) { const a = i * 2.4, q = i ? 0.028 + (i % 3) * 0.022 : 0, ux = (Math.cos(a) * q * rx) / rl, uz = (Math.cos(a) * q * rz) / rl, uy = Math.sin(a) * q, [hit, hd] = this.aim(b, o, dx + ux, dy + uy, dz + uz, i < 4 ? claim : 0, 34); this.ev.push(['s', b.id, o.x + (dx + ux) * hd, o.y + (dy + uy) * hd, o.z + (dz + uz) * hd, hit ? 1 : 0, i ? 1 : 2]); if (hit) got.set(hit, (got.get(hit) || 0) + 13 * Math.max(0.25, 1 - Math.max(0, hd - 7) / 24)); }
      for (const [q, dmg] of got) this.hurt(q, dmg, 'shot', b);
    }
    else if (w === 4) { b.cd = WEAPONS[4].rate - 0.05; this.ray(b, o, dx, dy, dz, claim, 165, 72, 3); }
    else if (w === 5) { b.cd = WEAPONS[5].rate - 0.03; this.ray(b, o, dx, dy, dz, claim, 60, 19, 4); }
    else if (w === 6) { b.cd = WEAPONS[6].rate - 0.02; this.ray(b, o, dx, dy, dz, claim, 48, 8.5, 5); }
    else { b.cd = WEAPONS[0].rate - 0.02; this.ray(b, o, dx, dy, dz, claim, 75, DEFS[K.Hero].dmg); }
  }
  /** The gun butt, or the gold knife. */
  private strike(b: Body, w: number, dx: number, dz: number) {
    const h = b.hero!; if (this.t < (h.blow ?? 0)) return; h.blow = this.t + (w === KNIFE ? 0.42 : 0.7); const l = hyp(dx, dz) || 1; let best: Body | null = null, bd = 1e9; for (const q of this.bodies.values()) { if (q.dead || !this.foe(b, q) || this.tucked(q) || (q.alt > 3)) continue; const x = q.x - b.x, z = q.z - b.z, d = hyp(x, z) - DEFS[q.k].r; if (d < 2.5 && d < bd && (d < 0.7 || (x * dx + z * dz) / (hyp(x, z) * l) > 0.45)) { bd = d; best = q; } }
    this.ev.push(['j', b.id, w === KNIFE ? 1 : 0, best ? 1 : 0]); if (best) this.hurt(best, w === KNIFE ? 130 : 58, 'blow', b);
  }
  /** A salute, a cheer or a dance, for everyone to see. */
  emote(b: Body, i: number) { const h = b.hero!; if (b.dead || h.ride || this.t < (h.emo ?? 0) || !(i >= 0 && i < 3)) return; h.emo = this.t + 0.6; this.ev.push(['e', b.id, i | 0]); }
  muzzle(b: Body) { const u = b.hero && !this.mountOf(b) ? this.bodies.get(b.hero.ride) : undefined, q = u || b, up = u ? (u.k === K.Tank ? 2.6 : 0.6) : b.k === K.Tank ? 2.2 : b.k === K.Heli ? 0.4 : b.k === K.Bunker ? 1.45 : 1.4 * low(b); return { x: q.x, y: (u ? ground(u.x, u.z) + u.alt : b.y + b.alt) + up, z: q.z }; }
  mid(b: Body) { return { x: b.x, y: b.y + b.alt + DEFS[b.k].h * low(b) * (b.big ? BIG : 1) * (b.k === K.Hill ? 0.35 : 0.55), z: b.z }; }
  private aim(b: Body, o: { x: number; y: number; z: number }, dx: number, dy: number, dz: number, claim: number, max: number): [Body | null, number] {
    const wall = cast(o.x, o.y, o.z, dx, dy, dz, max); let hit: Body | null = null, hd = wall;
    const test = (q: Body, slack: number) => { if (!this.foe(b, q) || q.dead || this.tucked(q)) return 1e9; const c = this.mid(q), t = (c.x - o.x) * dx + (c.y - o.y) * dy + (c.z - o.z) * dz; if (t < 0 || t > max) return 1e9; return hyp(o.x + dx * t - c.x, o.y + dy * t - c.y, o.z + dz * t - c.z) < Math.max(DEFS[q.k].r * 1.1, DEFS[q.k].h * low(q) * 0.5) * (q.big ? BIG : 1) * slack + (slack > 1 ? 1.4 : 0) ? t : 1e9; };
    const q = this.bodies.get(claim); if (q && test(q, 1.3) < wall + 4) { hit = q; hd = test(q, 1.3); } else for (const c of this.bodies.values()) { const t = test(c, 1); if (t < hd) { hd = t; hit = c; } }
    return [hit, hd];
  }
  private ray(b: Body, o: { x: number; y: number; z: number }, dx: number, dy: number, dz: number, claim: number, max: number, dmg: number, look = 0) {
    const [hit, hd] = this.aim(b, o, dx, dy, dz, claim, max); this.ev.push(['s', b.id, o.x + dx * hd, o.y + dy * hd, o.z + dz * hd, hit ? 1 : 0, look]); if (!hit) return;
    const head = !b.hero!.bot && !this.tucked(b) && (hit.k === K.Rifle || hit.k === K.Hero) && o.y + dy * hd > hit.y + DEFS[hit.k].h * low(hit) * 0.8; this.hurt(hit, dmg * (head ? HEADSHOT : 1), 'shot', b, b.x, b.z, head);
  }
  private throwShell(b: Body, o: { x: number; y: number; z: number }, vx: number, vy: number, vz: number, g: number, r: number, dmg: number, arm: number, look: string) {
    this.shells.push({ ...o, vx, vy, vz, g, r, dmg, team: b.team, by: b.id, t: 6, arm }); this.ev.push(['p', look, o.x, o.y, o.z, vx, vy, vz, g, b.id]);
  }
  private boom(x: number, y: number, z: number, r: number, dmg: number, team: number, by: number) {
    this.ev.push(['b', x, y, z, r]); const src = this.bodies.get(by);
    for (const q of this.list) if ((q.team !== team || (!!this.rules?.ffa && q.id !== by)) && q.team !== 3 && !(q.driver && q.driver === by) && !q.dead && !this.tucked(q)) { const c = this.mid(q), d = Math.max(0, hyp(c.x - x, c.y - y, c.z - z) - DEFS[q.k].r); if (d < r) this.hurt(q, dmg * (1 - (d / r) * 0.65), 'blast', src, x, z); }
  }
  hurt(b: Body, dmg: number, how: 'shot' | 'blast' | 'bite' | 'fire' | 'blow' | 'ring' | 'ram', by?: Body, fx = by?.x ?? b.x, fz = by?.z ?? b.z, head = false) {
    if (b.dead || this.winner >= 0) return; const h = b.hero; if ((h && (h.safe > 0 || this.tucked(b))) || b.team === 3) return;
    let m = 1; if (b.k === K.Tank) m = how === 'shot' ? 0.16 : how === 'fire' ? 0.3 : how === 'bite' ? 0.45 : 1; else if (b.k === K.Bunker) m = how === 'shot' ? 0.45 : how === 'fire' ? 0.35 : how === 'bite' ? 0.5 : 1; else if (isBuilding(b.k)) m = how === 'shot' ? 0.45 : how === 'fire' ? 0.4 : how === 'bite' ? 0.55 : 1; else if (b.k === K.Beetle) m = how === 'shot' ? 0.5 : how === 'fire' ? 1.8 : 1.1; else if (b.k === K.Rhino) m = how === 'shot' ? 0.7 : how === 'blast' ? 1.3 : 1; else if (b.k === K.Heli) m = how === 'shot' ? 0.6 : 1.1; else if (isBug(b.k)) m = how === 'fire' ? 2.2 : 1; if (this.mode === 'last' && h && !h.bot && by?.hero?.bot) m *= (LEVELS[this.level] ?? LEVELS[1]).ring * (this.t < 35 ? 0.5 : 1); if (!this.rules && h && !h.bot) m *= (LEVELS[this.level] ?? LEVELS[1]).war; if (this.rules && h?.bot && by?.hero?.bot) m *= this.mode === 'last' ? 0.13 : (LEVELS[this.level] ?? LEVELS[1]).hurt; if (h && h.st === 3 && this.t - (h.rolled ?? -9) < 0.7) m *= 0.35; if (how === 'blow' && !h && !isBug(b.k)) m = 0.2; if (how === 'ring') m = 1; else if (h && !h.bot) m *= by?.hero ? (by.hero.bot ? 0.7 : 1) : 0.5;
    b.hp -= dmg * m; if (h) { h.sinceHurt = 0; if (how !== 'ring') this.ev.push(['o', b.id, fx, fz]); } if (b.driver) this.ev.push(['o', b.driver, fx, fz]);
    if (by?.hero) this.ev.push(['h', by.id, b.hp <= 0 && !isMount(b.k) ? 1 : 0, b.k, head ? 1 : 0]); if (b.k !== K.Hill && !isBuilding(b.k) && !b.tgt && by && by.team !== b.team && this.can(b, by) && (b.k !== K.Bunker || Math.abs(angle(Math.atan2(by.x - b.x, by.z - b.z) - b.yaw)) <= BUNKER_ARC)) b.tgt = by.id; if (b.hp <= 0) this.die(b, by, how);
  }
  private die(b: Body, by: Body | undefined, how: string) {
    const D = DEFS[b.k], h0 = b.hero; this.ev.push(['d', b.id, b.k, b.team, b.x, b.y + b.alt, b.z, b.yaw, how === 'blast' ? 1 : how === 'fire' ? 2 : how === 'blow' ? 3 : how === 'ram' ? 4 : 0, by?.id ?? 0]); if (h0?.ride) this.leaveRide(b);
    if (b.team < 2) this.armies[b.team].tickets = Math.max(0, this.armies[b.team].tickets - D.tickets); if (by && by.team < 2) this.armies[by.team].cash += D.bounty; if (by?.hero) { if (isBug(b.k)) by.hero.bugs++; else if (!isMount(b.k)) by.hero.kills++; }
    if (b.driver) { const d = this.bodies.get(b.driver); if (d && isMount(b.k)) { this.leaveRide(d); this.ev.push(['toss', d.id, 0, 0]); } else if (d) { this.leaveRide(d); d.hp = Math.max(15, d.hp - 45); d.hero!.safe = 1; } }
    if (b.hero) { b.dead = true; b.hp = 0; b.hero.down = this.rules ? this.rules.wait(b) : RESPAWN; b.hero.deaths++; } else { b.dead = true; this.bodies.delete(b.id); if (b.k === K.Hill) { this.hillT[b.home] = 80; this.ev.push(['m', 'hill', by?.team ?? 2]); } else if (isBuilding(b.k)) this.ev.push(['m', 'bldg', b.k, b.team, by?.team ?? 2]); }
    this.rules?.killed(b, by, how);
  }

  /** Health kits: walk over one while hurt and it mends you. It comes back after a while. */
  private mend(dt: number) {
    KITS.forEach((k, i) => { if (this.kits[i] > 0) { this.kits[i] = Math.max(0, this.kits[i] - dt); return; } for (const b of this.bodies.values()) if (b.hero && !b.dead && !this.tucked(b) && b.hp < DEFS[K.Hero].hp - 1 && hyp(b.x - k.x, b.z - k.z) < KIT_R) { b.hp = Math.min(DEFS[K.Hero].hp, b.hp + KIT_HP); this.kits[i] = KIT_TIME; this.ev.push(['kit', b.id, i]); return; } });
  }

  // ---- the clock
  step(dt: number) {
    if (this.winner >= 0) return; this.t += dt; const L = LEVELS[this.level];
    if (this.rules) {
      this.rules.step(dt); this.mend(dt); const all = this.list; if ((this.beat = !this.beat)) all.reverse();
      for (const b of all) { if (b.dead && !b.hero) continue; b.cd -= dt; if (b.hero) this.heroStep(b, b.hero, dt, L.aim); else if (isMount(b.k)) this.mount(b, dt); else this.think(b, all, dt); b.y = b.hero && !b.hero.bot ? b.y : ground(b.x, b.z) + (b.hero?.ride ? seatOf(this.mountOf(b)?.k ?? K.Rhino) : 0); }
      this.spread(all); this.fly(dt); if (this.ev.length > 500) this.ev.splice(0, this.ev.length - 500); return;
    }
    this.armies.forEach((a, t) => {
      const bot = !this.human(t), n = this.owned(t); a.cash += (INCOME + INCOME_POINT * n) * dt * (bot ? L.income : 1); const q = a.queue[0];
      if (q && (q.t -= dt) <= 0) {
        a.queue.shift(); const r = RECRUITS[q.i];
        let bldg: Body | undefined;
        for (const b of this.bodies.values()) if (b.team === t && b.k === r.req && !b.dead) { bldg = b; break; }
        const s = bldg || BASES[t], dirX = -s.x, dirZ = -s.z, dl = hyp(dirX, dirZ) || 1;
        const off = DEFS[r.req].r + DEFS[r.k].r + 1.5;
        const ox = bldg ? (dirX / dl) * off : (t ? -7 : 7), oz = bldg ? (dirZ / dl) * off : 0;
        for (let i = 0; i < r.n; i++) {
          const lat = (i - (r.n - 1) / 2) * (bldg ? 2.2 : 2.4);
          const px = bldg ? s.x + ox + (-dirZ / dl) * lat + (rnd() - 0.5) * 0.8 : s.x + ox + rnd();
          const pz = bldg ? s.z + oz + (dirX / dl) * lat + (rnd() - 0.5) * 0.8 : s.z + oz + lat + (rnd() - 0.5) * 8;
          const u = this.spawn(r.k, t, px, pz, q.h);
          if (!flies(r.k)) collide(u, DEFS[r.k].r);
          u.y = ground(u.x, u.z);
          this.ev.push(['new', u.id, r.k, t, i]);
        }
      }
      const foe = this.owned(1 - t); if (foe > n) a.tickets = Math.max(0, a.tickets - (foe - n) * 0.2 * dt); if (n === POINTS.length) { a.hold += dt; if (a.hold >= CONTROL_TIME) { this.total = true; this.win(t); } } else a.hold = 0; if (bot) this.command(t, dt, L.aim);
    });
    for (const t of [0, 1]) if (this.winner < 0 && this.armies[t].tickets <= 0) this.win(1 - t);
    if (this.winner < 0 && this.t >= WAR_TIME && this.armies[0].tickets !== this.armies[1].tickets) this.win(this.armies[0].tickets > this.armies[1].tickets ? 0 : 1); // time: the bigger army has it
    this.points.forEach((p, i) => this.capture(p, i, dt)); this.insects(dt); this.mend(dt); this.trip(dt); const all = this.list; if ((this.beat = !this.beat)) all.reverse(); // whoever moves first shoots first, so the two armies take turns at it
    for (const b of all) { if (b.dead && !b.hero) continue; b.cd -= dt; if (b.hero) this.heroStep(b, b.hero, dt, L.aim); else if (b.k === K.Hill || isBuilding(b.k)) continue; else if (isMount(b.k)) this.mount(b, dt); else if (b.driver) { const d = this.bodies.get(b.driver); if (d) { b.x = d.x; b.z = d.z; b.aim = d.aim; b.moving = d.moving; b.alt += ((b.k === K.Heli ? 13 : 0) - b.alt) * dt * 2; } else b.driver = 0; } else this.think(b, all, dt); b.y = b.hero && !b.hero.bot ? b.y : ground(b.x, b.z) + (b.hero?.ride ? seatOf(this.mountOf(b)?.k ?? K.Rhino) : 0); }
    this.spread(all); this.guns(all, dt); this.fly(dt); if (this.ev.length > 500) this.ev.splice(0, this.ev.length - 500);
  }
  /** An animal: grazes until somebody climbs on, then goes where he goes. At a gallop it throws whoever is in the way. */
  private mount(u: Body, dt: number) {
    const D = DEFS[u.k], d = u.driver ? this.bodies.get(u.driver) : undefined;
    if (!d || d.dead || d.hero?.ride !== u.id) { u.driver = 0; u.team = 3; u.alt = Math.max(0, u.alt - dt * 7); u.hp = Math.min(D.hp, u.hp + 9 * dt); if ((u.think -= dt) <= 0) { u.think = 3 + rnd() * 5; const a = rnd() * 6.283, r = 2 + rnd() * 5; u.ord.x = u.x + Math.sin(a) * r; u.ord.z = u.z + Math.cos(a) * r; } this.walk(u, u.ord.x, u.ord.z, 1.7, dt, 0.8); return; }
    const vx = (d.x - u.x) / dt, vz = (d.z - u.z) / dt, sp = Math.min(18, hyp(vx, vz)); u.x = d.x; u.z = d.z; u.aim = d.aim; u.moving = d.moving; u.team = d.team; u.wander += (sp - u.wander) * Math.min(1, dt * 9); if (d.hero!.bot && sp > 0.5) u.yaw = turn(u.yaw, Math.atan2(vx, vz), dt * 6);
    if (u.k === K.Lady) { u.alt = Math.max(0, d.y - ground(u.x, u.z) - seatOf(u.k)); if (u.alt > 1.5) return; }
    if (u.wander < 7.5) return; const s = Math.sin(u.yaw), c = Math.cos(u.yaw);
    for (const q of this.bodies.values()) { if (q.id === u.id || q.dead || !this.foe(d, q) || q.hero?.ride || flies(q.k) || q.y - ground(q.x, q.z) > 2 || this.t < (this.rammed.get(q.id) ?? 0)) continue; const x = q.x - u.x, z = q.z - u.z, l = hyp(x, z); if (l > 2.3 + D.r * 0.4 + DEFS[q.k].r * 0.6 || (l > 1.2 && (x * s + z * c) / l < 0.1)) continue;
      this.rammed.set(q.id, this.t + 0.7); const side = x * c - z * s > 0 ? 1 : -1, px = s * 0.8 + c * side * 0.6, pz = c * 0.8 - s * side * 0.6; this.ev.push(['ram', u.id, q.id, q.x, q.z]); this.hurt(q, (56 + (u.wander - 7.5) * 11) * (u.k === K.Lady ? 0.5 : 1), 'ram', d); if (q.dead) continue; if (q.hero) { if (q.hero.bot) { q.hero.rt = 0.34; q.hero.ra = Math.atan2(px, pz); } this.ev.push(['toss', q.id, Math.round(px * 100), Math.round(pz * 100)]); } }
  }
  private rammed = new Map<number, number>();
  win(t: number) { this.winner = t; this.ev.push(['m', 'win', t]); }
  private capture(p: Point, i: number, dt: number) {
    const P = POINTS[i], c = [0, 0, 0], men: Body[][] = [[], []]; for (const b of this.bodies.values()) if (!b.dead && !flies(b.k) && b.k !== K.Hill && b.k !== K.Bunker && !isBuilding(b.k) && !b.hero?.ride && hyp(b.x - P.x, b.z - P.z) < CAP_R) { c[b.team] += b.hero ? 2 : 1; if (b.hero && b.team < 2) men[b.team].push(b); }
    p.hot -= dt; if (c[0] && c[1]) p.hot = 1; const was = p.owner; let v = 0; if (c[0] || c[1]) v = Math.max(-5, Math.min(5, c[0] - c[1])) * 0.032; else if (c[2] >= 2 && p.v) v = -Math.sign(p.v) * Math.min(0.07, 0.016 * c[2]);
    if (!v) return; p.hot = Math.max(p.hot, 0.5); const b4 = p.v; p.v = Math.max(-1, Math.min(1, p.v + v * dt)); if (!c[0] && !c[1] && b4 * p.v < 0) p.v = 0;
    if (p.v >= 1) p.owner = 0; else if (p.v <= -1) p.owner = 1; else if ((p.owner === 0 && p.v <= 0) || (p.owner === 1 && p.v >= 0)) p.owner = -1;
    if (p.owner !== was) { this.ev.push(['m', 'point', i, p.owner, was]); if (p.owner >= 0) for (const h of men[p.owner]) h.hero!.caps++; }
  }
  private insects(dt: number) {
    let ants = 0, hard = 0; for (const b of this.bodies.values()) { if (b.k === K.Ant || b.k === K.Wasp) ants++; if (b.k === K.Beetle) hard++; } const cap = Math.min(55, 22 + this.t / 15);
    HILLS.forEach((h, i) => { if (this.hillT[i] > 0 && (this.hillT[i] -= dt) <= 0) this.addHill(i); });
    for (const b of this.list) if (b.k === K.Hill && b.cd < 0) { b.cd = 3.6; if (ants >= cap) continue; let mine = 0; for (const q of this.bodies.values()) if (q.home === b.home && q.k !== K.Hill && q.ord.h === 0) mine++; if (mine < 6) { this.bug(rnd() < 0.2 ? K.Wasp : K.Ant, b.home); ants++; } else if (hard < 2 && this.t > 40 && rnd() < 0.25) { this.bug(K.Beetle, b.home); hard++; } }
    if ((this.swarmT -= dt) > 0) return; this.swarmT = 62; this.swarms++; const alive = this.list.filter((b) => b.k === K.Hill); if (!alive.length) return;
    // the colony marches on whoever holds the most ground, so a losing army gets room to breathe
    const lead = this.owned(0) === this.owned(1) ? (rnd() < 0.5 ? 0 : 1) : this.owned(0) > this.owned(1) ? 0 : 1, opts = POINTS.map((_, i) => i).filter((i) => this.points[i].owner === lead), i = opts.length ? opts[(rnd() * opts.length) | 0] : Math.min(2, POINTS.length - 1), P = POINTS[i], hill = alive.sort((a, b) => hyp(a.x - P.x, a.z - P.z) - hyp(b.x - P.x, b.z - P.z))[0];
    const n = Math.min(16, 7 + this.swarms * 2); for (let j = 0; j < n + 2; j++) { const u = this.bug(j < n ? K.Ant : K.Wasp, hill.home); u.ord = { t: 'go', x: P.x, z: P.z, h: 1 }; } for (let j = 0; j < Math.min(3, 1 + (this.swarms >> 1)); j++) this.bug(K.Beetle, hill.home).ord = { t: 'go', x: P.x, z: P.z, h: 1 }; this.ev.push(['m', 'swarm', i, lead]);
  }
  private bug(k: K, home: number) { const a = rnd() * 6.28, h = HILLS[home], b = this.make(k, 2, h.x + Math.sin(a) * 5, h.z + Math.cos(a) * 5); b.home = home; return b; }
  private can(b: Body, q: Body) { if (q.hero?.ride && (b.k === K.Ant || b.k === K.Beetle) && q.y - ground(q.x, q.z) > 3.4) return false; return !(b.k === K.Tank || b.k === K.Mortar || b.k === K.Ant || b.k === K.Beetle) || !(q.k === K.Heli || (q.k === K.Wasp && b.k === K.Mortar)); }
  find(b: Body, all: Body[], range: number) {
    const D = DEFS[b.k]; let best = 0, bs = 1e9, eye: ReturnType<Sim['mid']> | null = null;
    for (const q of all) { if (isMount(q.k) || !this.foe(b, q) || q.dead || q.id === b.id || this.tucked(q) || (q.hero && q.hero.safe > 0) || !this.can(b, q)) continue; const d = hyp(q.x - b.x, q.z - b.z); if (d > range + DEFS[q.k].r || d < D.min) continue;
      if (b.k === K.Bunker && Math.abs(angle(Math.atan2(q.x - b.x, q.z - b.z) - b.yaw)) > BUNKER_ARC) continue;
      let s = d; if (q.k === K.Hill) s += 60; else if (isBuilding(q.k)) s += 12; if (b.k === K.Heli) s *= q.k === K.Tank || q.k === K.Mortar ? 0.5 : 1; else if (b.k === K.Tank) s *= q.k === K.Tank || q.k === K.Beetle ? 0.6 : 1; else if (b.k === K.Wasp) s *= q.k === K.Heli ? 0.4 : 1; else if (b.k === K.Rifle) s *= q.k === K.Tank ? 2.4 : 1; if (b.k === K.Mortar && q.k === K.Ant) s += 25; if (q.id === b.tgt) s *= 0.75;
      if (s >= bs) continue; if (b.k !== K.Mortar && b.team < 2 && b.k !== K.Heli) { eye ||= { x: b.x, y: b.y + b.alt + DEFS[b.k].h * 0.8, z: b.z }; if (!sees(eye, this.mid(q))) continue; } bs = s; best = q.id; } return best;
  }
  /** Walks toward a place, sliding round whatever stands in the way. */
  walk(b: Body, x: number, z: number, speed: number, dt: number, stop = 0.8) {
    let dx = x - b.x, dz = z - b.z; const d = hyp(dx, dz); if (d < stop) { b.moving = false; return true; } dx /= d; dz /= d; const D = DEFS[b.k], air = flies(b.k);
    if (!air) for (const p of near(b.x, b.z)) { const px = p.x - b.x, pz = p.z - b.z, f = px * dx + pz * dz, side = px * -dz + pz * dx, gap = p.r + D.r + 0.5; if (f > 0 && f < gap + 4 && f < d && Math.abs(side) < gap) { const s = (Math.abs(side) < 0.15 ? (b.id & 1 ? 1 : -1) : Math.sign(side)) * (1.5 - Math.abs(side) / gap); dx += dz * s; dz += -dx * s * 0.9; } }
    const l = hyp(dx, dz) || 1; dx /= l; dz /= l; if (!air && wet(b.x, b.z)) speed *= 0.65; const to = Math.atan2(dx, dz);
    if (b.k === K.Tank) { b.yaw = turn(b.yaw, to, dt * 2); const c = Math.cos(to - b.yaw); speed *= Math.max(0, c); dx = Math.sin(b.yaw); dz = Math.cos(b.yaw); } else b.yaw = turn(b.yaw, to, dt * 8);
    b.x += dx * speed * dt; b.z += dz * speed * dt; if (!air) collide(b, D.r); b.moving = true; return false;
  }
  private think(b: Body, all: Body[], dt: number) {
    const D = DEFS[b.k], bug = b.team === 2; if ((b.think -= dt) <= 0) { b.think = 0.3 + rnd() * 0.15; b.tgt = this.find(b, all, bug ? (this.rules ? 60 : b.ord.h ? 17 : D.sight) : D.range + (b.ord.t === 'go' && b.k !== K.Bunker ? 3 : 0)); }
    const q = this.bodies.get(b.tgt), live = q && !q.dead && !this.tucked(q) && q.team !== b.team ? q : undefined, d = live ? hyp(live.x - b.x, live.z - b.z) - DEFS[live.k].r : 1e9;
    if (b.k === K.Bunker) {
      b.moving = false;
      const inArc = !!(live && d <= D.range && Math.abs(angle(Math.atan2(live.x - b.x, live.z - b.z) - b.yaw)) <= BUNKER_ARC);
      const want = inArc ? Math.atan2(live!.x - b.x, live!.z - b.z) : b.yaw;
      b.aim = turn(b.aim, want, dt * 8);
      if (inArc && b.cd <= 0 && Math.abs(angle(want - b.aim)) <= 0.22) {
        b.cd = D.rate * (0.85 + rnd() * 0.3);
        const c = this.mid(live!), hit = rnd() < (live!.hero ? 0.38 : 0.78) * (live!.moving ? 0.78 : 1) * (1.15 - (d / D.range) * 0.45), off = hit ? 0.2 : 1.6;
        this.ev.push(['s', b.id, c.x + (rnd() - 0.5) * off, c.y + (rnd() - 0.5) * off, c.z + (rnd() - 0.5) * off, hit ? 1 : 0]);
        if (hit) this.hurt(live!, D.dmg, 'shot', b);
      }
      return;
    }
    if (b.k === K.Heli) b.alt += (13 - b.alt) * Math.min(1, dt * 1.2); if (b.k === K.Wasp) b.alt += ((live ? (live.k === K.Heli ? live.alt : Math.max(1, live.y - ground(live.x, live.z))) : 3.2) - b.alt) * Math.min(1, dt * 2);
    if (bug) {
      if (live) { const leash = HILLS[b.home]; if (!b.ord.h && hyp(b.x - leash.x, b.z - leash.z) > 42) { b.tgt = 0; b.think = 2; b.ord.x = leash.x; b.ord.z = leash.z; b.wander = 4; } else if (d > D.range * (b.big ? 1.7 : 1)) this.walk(b, live.x, live.z, D.speed * (b.big ? 1.15 : 1), dt, 0.2); else { b.moving = false; b.yaw = turn(b.yaw, Math.atan2(live.x - b.x, live.z - b.z), dt * 10); if (b.cd <= 0) { b.cd = D.rate * (0.85 + rnd() * 0.3); this.ev.push(['a', b.id]); this.hurt(live, D.dmg * (b.big ? 1.6 : 1), 'bite', b); } } }
      else { if ((b.wander -= dt) < 0) { b.wander = 2 + rnd() * 4; const c = b.ord.h ? b.ord : HILLS[b.home], r = b.ord.h ? 7 : 20, a = rnd() * 6.28; if (!b.ord.h) { b.ord.x = c.x + Math.sin(a) * r * rnd(); b.ord.z = c.z + Math.cos(a) * r * rnd(); } } this.walk(b, b.ord.x, b.ord.z, D.speed * (b.ord.h ? 0.85 : 0.45), dt, b.ord.h ? 5 : 1.5); } return;
    }
    const lead = b.ord.t === 'follow' ? this.bodies.get(b.ord.h) : undefined; if (b.ord.t === 'follow' && !lead) { const other = this.heroes(b.team)[0]; b.ord = other && !other.hero!.bot ? { ...b.ord, h: other.id } : { t: 'go', x: b.x, z: b.z, h: 0 }; }
    const a = b.slot * 2.4, rad = (lead ? 3.2 : 1.5) + Math.sqrt(b.slot) * (isVehicle(b.k) ? 2.4 : 1.35), anchor = lead && !lead.dead ? lead : b.ord, gx = anchor.x + Math.sin(a) * rad, gz = anchor.z + Math.cos(a) * rad, far = hyp(gx - b.x, gz - b.z);
    const inRange = live && d <= D.range, holdFire = lead ? far > 16 : false; let go = far > (lead ? 2.5 : 1.4) && !(inRange && !holdFire);
    if (b.k === K.Mortar && live && d < D.min + 4) { this.walk(b, b.x * 2 - live.x, b.z * 2 - live.z, D.speed, dt); go = false; } else if (b.k === K.Heli && live) { const w = this.t * 0.35 + b.slot; this.walk(b, live.x + Math.sin(w) * 15, live.z + Math.cos(w) * 15, D.speed * 0.7, dt); go = false; } else if (b.k === K.Rifle && live && live.k !== K.Hill && d < 8 && isBug(live.k)) { this.walk(b, b.x * 2 - live.x, b.z * 2 - live.z, D.speed * 0.55, dt); go = false; }
    if (go) this.walk(b, gx, gz, D.speed * (lead && far > 10 ? 1.35 : 1), dt, 1); else if (!(b.k === K.Heli && live)) b.moving = b.k === K.Mortar || b.k === K.Rifle ? b.moving && !!live && d < D.min + 4 : false;
    const want = live ? Math.atan2(live.x - b.x, live.z - b.z) : b.yaw; b.aim = turn(b.aim, want, dt * (b.k === K.Tank ? 2.6 : 9)); if (live && b.k !== K.Tank) b.yaw = b.moving && b.k !== K.Heli ? b.yaw : b.aim;
    if (!live || !inRange || b.cd > 0 || Math.abs(angle(want - b.aim)) > 0.25) return; b.cd = D.rate * (0.85 + rnd() * 0.3); const o = this.muzzle(b), c = this.mid(live);
    if (b.k === K.Mortar) { const er = 2 + d * 0.035, tx = c.x + (rnd() - 0.5) * er * 2, tz = c.z + (rnd() - 0.5) * er * 2, T = 1.3 + d / 34, g = 22; this.throwShell(b, o, (tx - o.x) / T, (ground(tx, tz) - o.y + 0.5 * g * T * T) / T, (tz - o.z) / T, g, 5.6, D.dmg, 0.5, 'm'); return; }
    if (b.k === K.Tank) { const T = d / 58 + 0.02, e = 0.6; this.throwShell(b, o, (c.x - o.x + (rnd() - 0.5) * e) / T, (c.y - o.y) / T + 2.5 * T, (c.z - o.z + (rnd() - 0.5) * e) / T, 5, 4.2, D.dmg, 0, 't'); return; }
    const hit = rnd() < (live.hero ? 0.34 : 0.72) * (live.moving ? 0.75 : 1) * (1.15 - (d / D.range) * 0.5), off = hit ? 0.2 : 1.6; this.ev.push(['s', b.id, c.x + (rnd() - 0.5) * off, c.y + (rnd() - 0.5) * off, c.z + (rnd() - 0.5) * off, hit ? 1 : 0]); if (hit) this.hurt(live, D.dmg, 'shot', b);
  }
  private heroStep(b: Body, h: HeroX, dt: number, aim: number) {
    h.safe -= dt; h.nade -= dt; h.sinceHurt += dt; if (b.dead) { if ((h.down -= dt) <= 0) this.place(b); return; } if (h.ride && !this.bodies.has(h.ride)) h.ride = 0; if (h.sinceHurt > 3 && this.mode !== 'last') b.hp = Math.min(DEFS[K.Hero].hp, b.hp + 14 * dt); if (!h.bot) return; if (this.rules) return this.rules.bot(b, h, dt, aim);
    if ((b.think -= dt) <= 0) { b.think = 0.4; b.tgt = this.find(b, this.list, 34); if (rnd() < 0.3) h.strafe = rnd() * 2 - 1; } const q = this.bodies.get(b.tgt), live = q && !q.dead && q.team !== b.team && !this.tucked(q) ? q : undefined, a = b.ord, far = hyp(a.x - b.x, a.z - b.z);
    if (live) {
      const c = this.mid(live), o = this.muzzle(b), d = hyp(c.x - o.x, c.y - o.y, c.z - o.z); b.aim = turn(b.aim, Math.atan2(c.x - b.x, c.z - b.z), dt * 5); const close = d < 9 ? -1 : d > 24 ? 1 : 0, sx = Math.sin(b.aim), sz = Math.cos(b.aim); this.walk(b, b.x + sx * close * 4 - sz * h.strafe * 4, b.z + sz * close * 4 + sx * h.strafe * 4, 6, dt, 0.5); b.yaw = b.aim; h.pitch = Math.atan2(c.y - o.y, hyp(c.x - o.x, c.z - o.z)); if (b.cd > 0) return;
      const hasBarracks = this.hasBuilding(b.team, K.Barracks);
      if (hasBarracks && isBug(live.k) && d < 11) { h.w = 2; this.fire(b, 2, c.x - o.x, c.y - o.y, c.z - o.z, 0); return; } if (hasBarracks && (live.k === K.Tank || live.k === K.Heli || live.k === K.Beetle) && d < 45) { h.w = 1; this.fire(b, 1, c.x - o.x, c.y - o.y + d * 0.02, c.z - o.z, 0); b.cd = 3.2; return; }
      h.w = 0; if (--h.mag < 0) { h.mag = 24; b.cd = 1.8; return; } const e = rnd() < aim ? 0 : 0.09 * d; this.fire(b, 0, c.x - o.x + (rnd() - 0.5) * e, c.y - o.y + (rnd() - 0.5) * e, c.z - o.z + (rnd() - 0.5) * e, 0); b.cd = 0.16;
    } else { b.moving = false; if (far > 4) this.walk(b, a.x, a.z, 7.6, dt, 3); b.aim = turn(b.aim, b.yaw, dt * 6); h.pitch = 0; }
  }
  private spread(all: Body[]) {
    for (let i = 0; i < all.length; i++) { const a = all[i]; if (a.dead || a.hero || a.k === K.Hill || a.k === K.Bunker || isBuilding(a.k) || a.driver) continue; const A = DEFS[a.k], fa = flies(a.k); for (let j = 0; j < all.length; j++) { const b = all[j]; if (i === j || b.dead || b.hero?.ride || flies(b.k) !== fa) continue; const dx = a.x - b.x, dz = a.z - b.z, m = A.r + DEFS[b.k].r + 0.15; if (Math.abs(dx) > m || Math.abs(dz) > m) continue; const d = hyp(dx, dz) || 0.1; if (d < m) { const heavy = DEFS[b.k].r > A.r * 1.5 ? 0.9 : DEFS[b.k].r * 1.5 < A.r ? 0.08 : 0.45, f = ((m - d) / d) * heavy, e = a.id < b.id ? 0.01 : -0.01; a.x += (dx + e) * f; a.z += (dz + e) * f; } } if (!fa) collide(a, A.r); }
  }
  private gunT = [0, 0]; private beat = false;
  /** Each base has a bunker gun, so nobody is shot the moment they return. */
  private guns(all: Body[], dt: number) { for (const t of [0, 1]) { if ((this.gunT[t] -= dt) > 0) continue; this.gunT[t] = 0.16; const B = BASES[t]; let best: Body | null = null, bd = 31; for (const q of all) { if (q.team === t || q.dead || this.tucked(q)) continue; const d = hyp(q.x - B.x, q.z - B.z); if (d < bd) { bd = d; best = q; } } if (best) { const c = this.mid(best); this.ev.push(['g', t, c.x, c.y, c.z]); this.hurt(best, best.k === K.Tank ? 45 : 12, 'shot'); } } for (const q of all) if (q.team < 2 && !q.dead && !q.hero && !isBuilding(q.k) && hyp(q.x - BASES[q.team].x, q.z - BASES[q.team].z) < 16) q.hp = Math.min(DEFS[q.k].hp, q.hp + DEFS[q.k].hp * 0.06 * dt); }
  private fly(dt: number) {
    this.shells = this.shells.filter((s) => {
      s.t -= dt; s.arm -= dt; const n = Math.max(1, Math.ceil((hyp(s.vx, s.vy, s.vz) * dt) / 0.9)), h = dt / n;
      for (let i = 0; i < n; i++) { s.vy -= s.g * h; s.x += s.vx * h; s.y += s.vy * h; s.z += s.vz * h; let hit = s.y <= ground(s.x, s.z); if (s.arm <= 0) { if (!hit) for (const p of near(s.x, s.z)) if (hyp(s.x - p.x, s.z - p.z) < p.r && s.y < ground(p.x, p.z) + p.h) { hit = true; break; } if (!hit) for (const q of this.bodies.values()) { if ((q.team === s.team && !(this.rules?.ffa && q.id !== s.by)) || q.team === 3 || q.driver === s.by || q.dead || this.tucked(q)) continue; const c = this.mid(q); if (hyp(c.x - s.x, c.y - s.y, c.z - s.z) < DEFS[q.k].r + 0.5) { hit = true; break; } } } if (hit) { this.boom(s.x, s.y, s.z, s.r, s.dmg, s.team, s.by); return false; } } return s.t > 0;
    });
  }
  // ---- the bot commander: buys a mixed army, splits it between the best two targets
  private command(t: number, dt: number, aim: number) {
    const B = this.bot[t], a = this.armies[t];
    const mobile = this.list.filter((b) => b.team === t && !b.hero && b.k !== K.Bunker && !isBuilding(b.k)).length;
    const foeBase = BASES[1 - t];
    const needK: K | null = !this.hasBuilding(t, K.Barracks) ? K.Barracks : !this.hasBuilding(t, K.Armory) && mobile >= 5 ? K.Armory : !this.hasBuilding(t, K.Helipad) && mobile >= 8 ? K.Helipad : null;
    let savingForBuild = false;
    if (needK !== null) {
      const def = BUILDINGS.find((d) => d.k === needK)!;
      if (a.cash >= def.cost) {
        const C = BASES[t], baseYaw = Math.atan2(foeBase.x - C.x, foeBase.z - C.z);
        placedBuild: for (const dist of [16, 21, 26, 12]) for (const da of [0, 0.45, -0.45, 0.9, -0.9, 1.35, -1.35, 1.8, -1.8, 2.3, -2.3]) {
          const ang = baseYaw + da, px = C.x + Math.sin(ang) * dist, pz = C.z + Math.cos(ang) * dist;
          if (!this.placeBuilding(t, needK, px, pz, baseYaw)) break placedBuild;
        }
      } else if (needK === K.Barracks || (needK === K.Armory && mobile >= 7) || (needK === K.Helipad && mobile >= 11)) {
        savingForBuild = true;
      }
    }
    const wantBunker = !savingForBuild && (B.bunker -= dt) <= 0 && mobile >= 5 && this.supply(t) + BUNKER_SUPPLY <= SUPPLY_CAP;
    let savingForBunker = false;
    if (wantBunker) {
      const secs = POINTS.map((_, i) => i).filter((i) => this.points[i].owner === t && this.sectionBunkers(t, i) < BUNKER_MAX_SECTION).sort((x, y) => hyp(POINTS[x].x - foeBase.x, POINTS[x].z - foeBase.z) - hyp(POINTS[y].x - foeBase.x, POINTS[y].z - foeBase.z));
      if (this.sectionBunkers(t, POINTS.length) < Math.min(2, BUNKER_MAX_SECTION)) secs.push(POINTS.length);
      if (secs.length) {
        if (a.cash >= BUNKER_COST) {
          let built = false;
          placed: for (const sec of secs) {
            const C = sec === POINTS.length ? BASES[t] : POINTS[sec], cnt = this.sectionBunkers(t, sec);
            const baseYaw = Math.atan2(foeBase.x - C.x, foeBase.z - C.z), fan = [0, 0.55, -0.55][cnt % 3];
            for (const dist of [12, 16, 20, 9]) for (const da of [0, 0.35, -0.35, 0.7, -0.7]) {
              const ang = baseYaw + fan + da, px = C.x + Math.sin(ang) * dist, pz = C.z + Math.cos(ang) * dist;
              if (!this.placeBunker(t, px, pz, baseYaw + fan * 0.5)) { built = true; break placed; }
            }
          }
          B.bunker = built ? 24 - aim * 8 : 10;
        } else savingForBunker = true;
      } else B.bunker = 12;
    }
    if (!savingForBuild && !savingForBunker && (B.buy -= dt) <= 0) {
      B.buy = 0.8; const mineAll = this.list.filter((b) => b.team === t), foe = this.list.filter((b) => b.team === 1 - t), n = (l: Body[], k: K) => l.filter((b) => b.k === k).length;
      const plan = [0, 0, 1, 0, 2, 0, 3, 2, 1];
      for (let tries = 0; tries < plan.length; tries++) {
        let i = plan[B.n % plan.length];
        if (n(mineAll, K.Rifle) < 3 && B.n % 2) i = 0;
        else if (n(foe, K.Heli) > 1 && n(mineAll, K.Rifle) < 11) i = 0;
        if (!this.hasBuilding(t, RECRUITS[i].req)) { B.n++; continue; }
        if (!this.buy(t, i)) B.n++;
        else if (this.supply(t) + RECRUITS[i].supply * RECRUITS[i].n > SUPPLY_CAP) B.n++;
        break;
      }
    }
    if ((B.ord -= dt) > 0) return; B.ord = 6 - aim * 5; const mine = this.list.filter((b) => b.team === t && !b.hero && b.k !== K.Bunker && !isBuilding(b.k)); const hero = this.heroes(t)[0], c = { x: 0, z: 0 }; for (const m of mine.length ? mine : hero ? [hero] : []) { c.x += m.x / Math.max(1, mine.length); c.z += m.z / Math.max(1, mine.length); }
    const score = (i: number) => { const P = POINTS[i], foes = this.list.filter((b) => b.team === 1 - t && !b.dead && hyp(b.x - P.x, b.z - P.z) < 22).length; return hyp(P.x - c.x, P.z - c.z) * 0.5 + hyp(P.x - BASES[t].x, P.z - BASES[t].z) * 0.35 + foes * 1.5 - (this.points[i].owner === t ? -30 : 0) - (this.points[i].owner === t && foes ? 35 : 0); };
    const order = POINTS.map((_, i) => i).sort((x, y) => score(x) - score(y)), [p, q] = order; mine.forEach((m, i) => { const P = POINTS[mine.length > 7 && i % 5 < 2 ? q : p]; if (hyp(m.ord.x - P.x, m.ord.z - P.z) > 1) m.ord = { t: 'go', x: P.x, z: P.z, h: 0 }; }); if (hero?.hero!.bot) { const P = POINTS[p]; hero.ord = { t: 'go', x: P.x + (t ? 3 : -3), z: P.z, h: 0 }; }
  }

  // ---- sending the war to other browsers
  snapshot(ev: Ev[]) {
    const r = Math.round, b: number[] = [], h: unknown[] = []; for (const q of this.bodies.values()) { b.push(q.id, q.k, q.team, r(q.x * 10), r(q.z * 10), r(q.alt * 10), r(q.yaw * 50), r(q.aim * 50), r(q.hp), (q.moving ? 1 : 0) | (q.dead ? 2 : 0) | (q.ord.t === 'follow' ? 4 : 0) | (q.driver ? 8 : 0) | (q.big ? 16 : 0)); if (q.hero) { const x = q.hero; h.push([q.id, x.pid, x.name, x.bot ? 1 : 0, r(q.y * 10), r(x.pitch * 50), x.w, r(Math.max(0, x.down) * 10), x.safe > 0 ? 1 : 0, r(Math.max(0, x.nade) * 10), x.ride, x.sp, x.kills, x.deaths, x.bugs, x.caps, x.owns, x.st ?? 0, x.lv ?? 0, x.n ?? 0, x.place ?? 0]); } }
    return { t: 's', n: ++this.snapN, c: r(this.t * 10), m: this.mapId, b, h, p: this.points.flatMap((p) => [r(p.v * 100), p.owner, p.hot > 0 ? 1 : 0]), a: this.armies.map((a) => [r(a.cash), r(a.tickets * 10), r(a.hold * 10), a.queue.map((q) => [q.i, r(q.t * 10)])]), w: this.winner, g: this.rules?.pack() ?? null, tc: this.total ? 1 : 0, k: this.kits.map((v) => Math.ceil(v)), i: this.mines.flatMap((q) => [q.id, r(q.x * 10), r(q.z * 10), q.team, q.by, q.arm > 0 ? 1 : 0]), l: this.level, e: ev.map((e) => e.map((v) => (typeof v === 'number' && !Number.isInteger(v) ? Math.round(v * 20) / 20 : v))) };
  }
  /** Keeps enough of the war that this browser could carry it on if the host vanished. */
  apply(s: ReturnType<Sim['snapshot']>, me: string) {
    if (s.m && s.m !== currentMap.id) setMap(s.m as MapId);
    this.mapId = currentMap.id; const g = s.g as any; if (!g) this.rules = null; else { const R = this.rules?.mode === g.m ? this.rules! : (this.rules = new Rules(this, g.m)); R.unpack(g); }
    if (this.points.length !== POINTS.length) this.points = POINTS.map(() => ({ v: 0, owner: -1, hot: 0 }));
    if (this.hillT.length !== HILLS.length) this.hillT = HILLS.map(() => 0);
    this.kits = KITS.map((_, i) => (Array.isArray(s.k) ? s.k[i] || 0 : 0)); this.mines = []; if (Array.isArray(s.i)) for (let i = 0; i + 5 < s.i.length; i += 6) { const [id, x, z, team, by, arm] = s.i.slice(i, i + 6); this.mines.push({ id, x: x / 10, z: z / 10, team, by, arm: arm ? 0.5 : 0 }); } this.t = s.c / 10; this.winner = s.w; this.total = !!s.tc; this.level = s.l; const seen = new Set<number>();
    for (let i = 0; i + 9 < s.b.length; i += 10) { const [id, k, team, x, z, alt, yaw, aim, hp, f] = s.b.slice(i, i + 10); seen.add(id); let q = this.bodies.get(id); if (!q || q.k !== k) { q = this.make(k, team, x / 10, z / 10); this.bodies.delete(q.id); q.id = id; this.bodies.set(id, q); if (k === K.Hill) q.home = HILLS.findIndex((h) => hyp(h.x - q!.x, h.z - q!.z) < 3); else if (team >= 2) q.home = 0; } this.ids = Math.max(this.ids, id + 1); q.team = team; q.x = x / 10; q.z = z / 10; q.alt = alt / 10; q.y = ground(q.x, q.z); q.yaw = yaw / 50; q.aim = aim / 50; q.hp = hp; q.moving = !!(f & 1); q.dead = !!(f & 2); if (f & 4) q.ord.t = 'follow'; else q.ord.t = 'go'; q.driver = f & 8 ? q.driver || -1 : 0; q.big = f & 16 ? 1 : undefined; }
    for (const id of [...this.bodies.keys()]) if (!seen.has(id)) this.bodies.delete(id);
    for (const r of s.h as any[][]) { const q = this.bodies.get(r[0]); if (!q) continue; q.y = r[4] / 10; q.hero = { pid: r[1], name: String(r[2]).slice(0, 20), bot: !!r[3], pitch: r[5] / 50, w: r[6], owns: typeof r[16] === 'number' ? r[16] : 1, down: r[7] / 10, safe: r[8], sinceHurt: 0, nade: r[9] / 10, ride: r[10], sp: r[11], kills: r[12], deaths: r[13], bugs: r[14], caps: r[15], mag: 30, strafe: 0, st: r[17] || 0, lv: r[18] || 0, n: r[19] || 0, place: r[20] || 0 }; if (this.rules?.ffa) q.team = r[1] === me ? 0 : 1; const u = this.bodies.get(r[10]); if (u) u.driver = q.id; if (r[1] === me) for (const b of this.bodies.values()) if (b.ord.t === 'follow' && b.team === q.team) b.ord.h = q.id; }
    this.points.forEach((p, i) => { p.v = s.p[i * 3] / 100; p.owner = s.p[i * 3 + 1]; p.hot = s.p[i * 3 + 2]; }); this.armies.forEach((a, i) => { const r = s.a[i] as any[]; a.cash = r[0]; a.tickets = r[1] / 10; a.hold = r[2] / 10; a.queue = r[3].map((q: number[]) => ({ i: q[0], t: q[1] / 10, h: 0 })); });
  }
  /** The host has gone: drop everyone else and carry on with bots. */
  adopt(me: string) { for (const h of this.heroes()) if (h.hero!.pid !== me) this.removeHero(h.hero!.pid); for (const b of this.bodies.values()) if (b.ord.t === 'go') { b.ord.x = b.x; b.ord.z = b.z; } this.staff(); }
}
/** How much larger a boss is. */
export const BIG = 1.9;
/** How much of a figure still shows: lying down hides most of him. */
export const low = (b: Body) => { const s = b.hero?.st ?? 0; return s === 2 ? 0.36 : s ? 0.68 : 1; };
export const angle = (a: number) => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };
export const turn = (a: number, b: number, m: number) => { const d = angle(b - a); return Math.abs(d) <= m ? b : a + Math.sign(d) * m; };
