import { K, DEFS, WEAPONS, isMount } from './defs';
import { ground, collide, wet, cast, EDGE } from './map';
import type { Sim, Body, HeroX } from './sim';

/** The quick matches: no base, no money, no army. Pick one, pick a colour, shoot. */
export type Mode = 'war' | 'ffa' | 'dm' | 'race' | 'last' | 'horde';
export interface ModeDef { id: Mode; name: string; rule: string; go: string; /** Two plain sentences for the menu. */ about: string; /** Clock, crowd and goal, in as few words as possible. */ facts: [string, string, string]; /** The colour of its box on the shelf. */ sky: string }
export const MODES: ModeDef[] = [
  { id: 'ffa', name: 'Deathmatch', rule: 'Everyone for himself. Most kills when the clock stops wins.', about: 'Eight toys, no friends. Every gun is yours from the start and you come right back when you fall. Most kills when time runs out wins.', facts: ['5 min', '8 toys', 'Most kills'], go: 'Most kills in five minutes', sky: '#ff8a4c' },
  { id: 'dm', name: 'Team Deathmatch', rule: 'Five against five. First team to 75 kills, or ahead after five minutes.', about: 'Your squad against theirs. Stick together, cover each other and be the first team to 75 kills, or be ahead when time runs out.', facts: ['Up to 5 min', '5 vs 5', 'First to 75'], go: 'First team to 75 kills', sky: '#3fa9f5' },
  { id: 'race', name: 'Gun Race', rule: 'Two kills, next gun. The gold knife ends it.', about: 'You start with a pistol. Every two kills hand you the next gun, and a kill with the gold knife wins it all. A gun butt sends a rival one gun back.', facts: ['Up to 6 min', '8 toys', '8 guns'], go: 'Two kills give you the next gun', sky: '#8f6bf0' },
  { id: 'last', name: 'Last Toy Standing', rule: 'Twelve toys, one life. The ring closes.', about: 'One life, one pistol. Run for the guns lying in the light, stay inside the ring as it closes, and be the only toy still on its feet.', facts: ['Up to 3 min', '12 toys', 'One life'], go: 'One life. Find guns, stay inside the ring', sky: '#f0506e' },
  { id: 'horde', name: 'Bug Horde', rule: 'Ten waves of insects. Ride the beetle, fly the ladybird.', about: 'Four toys against every bug in the house. Each wave brings more of them and a new gun for you. Tame a beetle, and when it gets ugly, fly.', facts: ['10 waves', '4 toys', '5 lives'], go: 'Hold out for ten waves', sky: '#ffc42e' },
  { id: 'war', name: 'War', rule: 'The big one: bases, tanks, an army to lead.', about: 'The long game. Take the five points, earn plastic, build your base and send in soldiers, tanks and helicopters.', facts: ['Up to 15 min', '2 armies', '5 points'], go: '', sky: '#e8cfa0' },
];
export const isMode = (m: unknown): m is Mode => MODES.some((q) => q.id === m);
/** Pistol, SMG, shotgun, rifle, flamethrower, sniper, bazooka, gold knife. */
/** Seconds on the clock. When it stops, whoever is ahead wins; a tie goes on until somebody scores. */
export const TIME: Partial<Record<Mode, number>> = { ffa: 300, dm: 300, race: 360 };
export const LADDER = [5, 6, 3, 0, 2, 4, 1, 7], PER_GUN = 2, KILLS = 75, WAVE_TIME = 70, WAVES = 10, LIVES = 5, KNIFE = 7, BASH = 8;
/** What the horde pays after each wave. */
const PAY = [3, 0, 2, 4, 1];
const NAMES = ['Sgt. Bluebell', 'Sgt. Marmalade', 'Pvt. Crumb', 'Cpl. Button', 'Pvt. Noodle', 'Cpl. Turnip', 'Pvt. Sprocket', 'Cpl. Waffle', 'Pvt. Radish', 'Cpl. Domino', 'Pvt. Pickle', 'Cpl. Truffle'];
/** How far away each gun likes to be. */
const REACH = [18, 22, 7, 7, 32, 13, 12, 0];
const SHRINK = [{ wait: 30, r: 62, t: 26 }, { wait: 20, r: 38, t: 24 }, { wait: 16, r: 18, t: 20 }, { wait: 10, r: 1.5, t: 18 }];
const hyp = Math.hypot, rnd = Math.random;
export interface Loot { id: number; x: number; z: number; w: number }
const first = (o: number) => { for (let i = 0; i < WEAPONS.length; i++) if (o & (1 << i)) return i; return 0; };

export class Rules {
  score = [0, 0]; champ = 0; wave = 0; lives = LIVES; left = 0; rest = 4; zone = { x: 0, z: 0, r: 46 }; next = { x: 0, z: 0, r: 46 }; from = { x: 0, z: 0, r: 46 }; clock = 0; phase = 0; moving = false; loot: Loot[] = [];
  private todo: K[] = []; private spawnT = 0; private ids = 1; private guns = (1 << 5) | (1 << 6); private lone = 0; private herd: number[] = []; private bugT = 0;
  constructor(private s: Sim, public mode: Mode) {
    if (mode === 'last') { this.zone = { x: 0, z: 0, r: EDGE - 4 }; this.clock = SHRINK[0].wait; this.aim_(0); for (let i = 0; i < 34; i++) { const p = this.spot(EDGE - 12); this.drop(p.x, p.z, [6, 3, 0, 4, 2, 1, 0, 6, 3][i % 9]); } } else this.clock = TIME[mode] ?? 0;
  }
  get ffa() { return this.mode === 'race' || this.mode === 'last' || this.mode === 'ffa'; }
  /** Every gun from the start. */
  get open() { return this.mode === 'dm' || this.mode === 'ffa'; }
  /** Who is winning a match that ends by the clock; undefined while two are level. */
  leader(): Body | undefined { const v = (b: Body) => this.mode === 'race' ? (b.hero!.lv ?? 0) * 10 + (b.hero!.n ?? 0) : b.hero!.kills, l = this.s.heroes().sort((a, b) => v(b) - v(a)); return l[1] && v(l[0]) === v(l[1]) ? undefined : l[0]; }
  /** A fence nobody can cross, or a ring that hurts. */
  get hard() { return this.mode !== 'last'; }
  get size() { return this.mode === 'dm' ? 10 : this.mode === 'race' || this.mode === 'ffa' ? 8 : this.mode === 'last' ? 12 : 4; }
  alive() { return this.s.heroes().filter((h) => !h.dead).length; }
  side(pid: string, team: number) { return this.ffa ? (pid === 'me' || pid === 'host' ? 0 : 1) : this.mode === 'horde' ? 0 : team; }
  /** Bots fill the empty places and step aside for people. */
  staff() {
    if (this.mode === 'last' && this.s.t > 2) return; const s = this.s, hs = s.heroes(), free = () => { const used = new Set(s.heroes().map((h) => h.hero!.name)); return NAMES.find((n) => !used.has(n)) ?? 'Pvt. Spare'; }, count = (t: number) => s.heroes(t).length;
    if (this.mode === 'dm') { for (const t of [0, 1]) { while (count(t) > 5) { const b = s.heroes(t).find((h) => h.hero!.bot); if (!b) break; s.removeHero(b.hero!.pid); } while (count(t) < 5) s.addHero('bot' + this.ids++, free(), t, true); } return; }
    for (const b of hs) if (s.heroes().length > this.size && b.hero!.bot) s.removeHero(b.hero!.pid); while (s.heroes().length < this.size) s.addHero('bot' + this.ids++, free(), this.ffa ? 1 : 0, true);
  }
  private spot(r: number, x = this.zone.x, z = this.zone.z) { const p = { x, z }; for (let i = 0; i < 24; i++) { const a = rnd() * 6.283, d = Math.sqrt(rnd()) * r; p.x = x + Math.sin(a) * d; p.z = z + Math.cos(a) * d; collide(p, 0.9); if (!wet(p.x, p.z) && ground(p.x, p.z) > -0.7) break; } return p; }
  private drop(x: number, z: number, w: number) { this.loot.push({ id: this.ids++, x, z, w }); }
  /** Comes back where the enemy is not. */
  place(b: Body) {
    const h = b.hero!; let best = { x: 0, z: 0 }, bs = -1e9; for (let i = 0; i < 14; i++) { const p = this.mode === 'last' ? this.spot(8, Math.sin(b.slot * 2.618) * 82, Math.cos(b.slot * 2.618) * 82) : this.spot(this.mode === 'horde' ? 9 : this.zone.r - 4); let d = 60; for (const q of this.s.bodies.values()) if (!q.dead && q.id !== b.id && this.s.foe(b, q)) d = Math.min(d, hyp(q.x - p.x, q.z - p.z)); d += rnd() * 12; if (d > bs) { bs = d; best = p; } }
    b.x = best.x; b.z = best.z; b.y = ground(b.x, b.z); b.hp = DEFS[K.Hero].hp; b.dead = false; b.tgt = 0; b.ord.x = b.x; b.ord.z = b.z; h.safe = this.mode === 'last' ? 3 : 1.6; h.sp++; h.st = 0; { const c = Math.atan2(this.zone.x - b.x, this.zone.z - b.z); let bs = -1; for (let i = 0; i < 12; i++) { const a = c + (i * Math.PI) / 6, v = cast(b.x, b.y + 1.6, b.z, Math.sin(a), 0, Math.cos(a), 40) + Math.cos(a - c) * 14; if (v > bs) { bs = v; b.yaw = b.aim = a; } } } this.arm(b);
  }
  private arm(b: Body) { const h = b.hero!; h.owns = this.open ? 127 : this.mode === 'race' ? 1 << LADDER[h.lv ?? 0] : this.mode === 'horde' ? this.guns : 1 << 5; if (h.bot) { h.w = this.open ? [0, 0, 6, 3, 4, 6, 1, 0][(rnd() * 8) | 0] : first(h.owns); h.mag = WEAPONS[h.w].mag; } else if (!(h.owns & (1 << h.w))) h.w = first(h.owns); }
  wait(b: Body) { return this.mode === 'last' ? 1e6 : this.mode === 'horde' ? (b.hero!.bot ? 9 : 4) : 2.4; }
  private win(b: Body | null, team = b?.team ?? 0) { if (this.s.winner >= 0) return; if (!b || b.dead) b = this.s.heroes().filter((h) => !h.dead && h.team === team).sort((p, q) => q.hero!.kills + q.hero!.bugs - p.hero!.kills - p.hero!.bugs)[0] ?? b; this.champ = b?.id ?? 0; this.s.win(team); }

  killed(b: Body, by: Body | undefined, how: string) {
    const s = this.s, h = b.hero, k = by?.hero; if (k?.bot && h && rnd() < 0.4) k.gloat = s.t + 0.9;
    if (this.mode === 'horde') { if (h && !h.bot && --this.lives <= 0) this.win(null, 1); return; } if (!h) return;
    if (this.mode === 'dm') { if (k && by!.team !== b.team && ++this.score[by!.team] >= KILLS) this.win(by!); return; }
    if (this.mode === 'ffa') return;
    if (this.mode === 'race') {
      if (!k || by!.id === b.id) return; if ((k.lv ?? 0) >= LADDER.length - 1) { if (how === 'blow') this.win(by!); return; }
      if (how === 'blow' && h.lv) { h.lv--; h.n = 0; s.ev.push(['lvl', b.id, h.lv, 0]); } k.n = (k.n ?? 0) + 1; if (k.n >= PER_GUN || how === 'blow') { k.n = 0; k.lv = (k.lv ?? 0) + 1; this.arm(by!); s.ev.push(['lvl', by!.id, k.lv, 1]); } return;
    }
    h.place = this.alive() + 1; const w = [...LADDER].reverse().find((q) => q !== 5 && q !== KNIFE && h.owns & (1 << q)); if (w !== undefined) this.drop(b.x, b.z, w); if (this.alive() <= 1) { const last = s.heroes().find((q) => !q.dead); if (last) last.hero!.place = 1; this.win(last ?? null); }
  }
  /** Keeps feet inside the fence. */
  pen(b: { x: number; z: number }) { if (!this.hard) return; const z = this.zone, d = hyp(b.x - z.x, b.z - z.z), m = z.r - 0.9; if (d > m) { b.x = z.x + ((b.x - z.x) / d) * m; b.z = z.z + ((b.z - z.z) / d) * m; } }
  outside(b: { x: number; z: number }) { return !this.hard && hyp(b.x - this.zone.x, b.z - this.zone.z) > this.zone.r; }
  private aim_(i: number) { const r = SHRINK[i].r, a = rnd() * 6.283, d = Math.min(40, (this.zone.r - r) * 0.55) * Math.sqrt(rnd()); this.next = { x: this.zone.x + Math.sin(a) * d, z: this.zone.z + Math.cos(a) * d, r }; }

  /** Animals to ride, only where there are insects at all: beetles from the third wave, ladybirds once it gets ugly. */
  private stable(dt: number) {
    const s = this.s; for (const [i, k, from] of [[0, K.Rhino, 3], [1, K.Lady, 6]] as [number, K, number][]) {
      let n = 0; for (const b of s.bodies.values()) if (b.k === k) n++; if (this.wave < from || n >= 2) { this.herd[i] = Math.max(this.herd[i] ?? 0, 3); continue; }
      if ((this.herd[i] = (this.herd[i] ?? 3) - dt) > 0) continue; this.herd[i] = 14; let p = this.spot(this.zone.r * 0.6); for (let q = 0; q < 8 && [...s.bodies.values()].some((b) => isMount(b.k) && hyp(b.x - p.x, b.z - p.z) < 14); q++) p = this.spot(this.zone.r * 0.6);
      const b = s.make(k, 3, p.x, p.z); b.yaw = b.aim = rnd() * 6.283; collide(b, DEFS[k].r); s.ev.push(['mount', b.id, k, b.x, b.z]);
    }
  }
  step(dt: number) {
    if (this.mode === 'horde') this.stable(dt); const s = this.s; if (this.hard) for (const b of s.bodies.values()) if (!b.dead) this.pen(b);
    if (this.mode === 'ffa' || this.mode === 'race') { if ((this.clock = Math.max(0, this.clock - dt)) <= 0) { const b = this.leader(); if (b) this.win(b); } }
    else if (this.mode === 'dm') { if ((this.clock = Math.max(0, this.clock - dt)) <= 0 && this.score[0] !== this.score[1]) { const t = this.score[0] > this.score[1] ? 0 : 1; this.win(s.heroes(t).sort((a, b) => b.hero!.kills - a.hero!.kills)[0] ?? null, t); } }
    else if (this.mode === 'last') this.storm(dt); else if (this.mode === 'horde') this.waves(dt);
  }
  private storm(dt: number) {
    const s = this.s; this.clock -= dt;
    if (this.moving) { const T = SHRINK[this.phase].t, u = Math.min(1, 1 - this.clock / T), m = (a: number, b: number) => a + (b - a) * u; this.zone = { x: m(this.from.x, this.next.x), z: m(this.from.z, this.next.z), r: m(this.from.r, this.next.r) }; if (this.clock <= 0) { this.moving = false; if (++this.phase < SHRINK.length) { this.clock = SHRINK[this.phase].wait; this.aim_(this.phase); } else { this.phase = SHRINK.length - 1; this.clock = 1e6; } } }
    else if (this.clock <= 0) { this.moving = true; this.from = { ...this.zone }; this.clock = SHRINK[this.phase].t; s.ev.push(['m', 'ring']); }
    for (const b of s.heroes()) if (!b.dead) { if (this.outside(b)) s.hurt(b, (4 + this.phase * 4) * dt * 2, 'ring'); for (const l of this.loot) if (hyp(l.x - b.x, l.z - b.z) < 1.9 && !(b.hero!.owns & (1 << l.w))) { b.hero!.owns |= 1 << l.w; l.id = 0; s.ev.push(['loot', b.id, l.w, l.x, l.z]); } } this.loot = this.loot.filter((l) => l.id);
    if (!s.heroes().some((h) => !h.hero!.bot && !h.dead)) { if ((this.lone += dt) > 2.6) { const up = s.heroes().filter((h) => !h.dead).sort((a, b) => b.hero!.kills - a.hero!.kills || b.hp - a.hp); up.forEach((h, i) => (h.hero!.place = i + 1)); this.win(up[0] ?? null); } }
  }
  /** The gun a wave was worth. */
  private pay() { const s = this.s, w = PAY[this.wave - 1]; if (w !== undefined) { this.guns |= 1 << w; for (const h of s.heroes()) h.hero!.owns |= 1 << w; } s.ev.push(['m', 'clear', this.wave, w ?? -1]); }
  private send() { const s = this.s; const n = ++this.wave, hard = [0.7, 0.85, 1.12][s.level] ?? 1, add = (k: K, c: number) => { for (let i = 0; i < Math.round(c * hard); i++) this.todo.push(k); }; add(K.Ant, 7 + n * 4); add(K.Wasp, n < 2 ? 0 : 1 + n * 1.5); add(K.Beetle, n < 3 ? 0 : n * 0.55); this.todo.sort(() => rnd() - 0.5); if (n % 5 === 0) this.todo.splice(this.todo.length >> 1, 0, K.Hero); this.clock = WAVE_TIME; s.ev.push(['m', 'wave', n]); }
  private waves(dt: number) {
    const s = this.s, bugs = s.list.filter((b) => b.team === 2 && !b.dead); this.left = bugs.length + this.todo.length;
    // dawdle and the next wave comes on top of this one
    if (this.left && this.wave < WAVES && this.wave > 0 && (this.clock = Math.max(0, this.clock - dt)) <= 0) { this.pay(); this.send(); return; }
    if (!this.left) {
      if (this.wave >= WAVES) { this.win(s.heroes().sort((a, b) => b.hero!.bugs - a.hero!.bugs)[0], 0); return; }
      if (this.rest <= 0) { this.rest = 6; this.clock = 0; for (const h of s.heroes()) if (!h.dead) h.hp = DEFS[K.Hero].hp; this.pay(); }
      if ((this.rest -= dt) > 0) return; this.rest = 0; this.send(); return;
    }
    if ((this.spawnT -= dt) <= 0 && this.todo.length && bugs.length < 46) { this.spawnT = Math.max(0.16, 0.5 - this.wave * 0.03); const k = this.todo.pop()!, a = rnd() * 6.283, r = this.zone.r - 2.5, big = k === K.Hero, b = s.make(big ? K.Beetle : k, 2, Math.sin(a) * r, Math.cos(a) * r); b.home = 0; b.ord.h = 1; if (big) { b.big = 1; b.hp = 900 + this.wave * 90; s.ev.push(['m', 'boss']); } if (k !== K.Wasp) collide(b, DEFS[b.k].r); }
    if ((this.bugT -= dt) <= 0) { this.bugT = 0.7; const hs = s.heroes().filter((h) => !h.dead); for (const b of bugs) { let bd = 1e9; for (const h of hs) { const d = hyp(h.x - b.x, h.z - b.z); if (d < bd) { bd = d; b.ord.x = h.x; b.ord.z = h.z; } } } }
  }

  /** A toy with a mind of its own: finds someone, keeps the distance his gun likes, ducks, rolls and shoots. */
  bot(b: Body, h: HeroX, dt: number, aim: number) {
    if (this.mode === 'dm' && h.bot && this.s.human(b.team)) aim = Math.min(aim, 0.16); if (this.mode === 'last' && h.bot) aim *= 0.5; // friends keep you company, they do not win it for you
    const s = this.s, w0 = h.w; if ((h.rt ?? 0) > 0 && !h.ride) { h.rt! -= dt; b.x += Math.sin(h.ra!) * 9 * dt; b.z += Math.cos(h.ra!) * 9 * dt; collide(b, 0.6); b.moving = true; if (h.rt! <= 0) h.st = 0; return; }
    if ((b.think -= dt) <= 0) {
      b.think = 0.3 + rnd() * 0.15; const was = b.tgt; b.tgt = s.find(b, s.list, this.mode === 'horde' ? 44 : this.mode === 'last' ? (s.t < 40 ? 12 : this.phase < 2 ? 16 : 24) : 40); if (b.tgt && b.tgt !== was) b.cd = Math.max(b.cd, 0.5 - aim); if (rnd() < 0.35) h.strafe = rnd() * 2 - 1; const q = s.bodies.get(b.tgt), d = q ? hyp(q.x - b.x, q.z - b.z) : 99, own = (i: number) => h.owns & (1 << i);
      if (this.mode === 'last' || this.mode === 'horde') { const hard = q && (q.k === K.Beetle); const list = !q ? [0, 6, 4, 3, 5] : hard ? [1, 0, 3, 6, 5] : d < 10 ? [3, 2, 6, 0, 5] : d > 26 ? [4, 0, 6, 5] : [0, 6, 5, 4]; h.w = list.find(own) ?? first(h.owns); } else if (!own(h.w)) h.w = first(h.owns); if (h.w !== w0) h.mag = WEAPONS[h.w].mag;
      if (!q) { let bd = 1e9, g: { x: number; z: number } | null = null; if (this.mode === 'last') { for (const l of this.loot) if (!own(l.w)) { const e = hyp(l.x - b.x, l.z - b.z); if (e < bd && e < 45 && hyp(l.x - this.next.x, l.z - this.next.z) < Math.max(this.next.r, 30)) { bd = e; g = l; } } if (own(0) || own(3) || own(4)) g = bd < 14 ? g : null; }
        if (!g && this.mode === 'last' && this.alive() > 3) { if (hyp(b.ord.x - b.x, b.ord.z - b.z) < 3 || rnd() < 0.02) { const p = this.spot(Math.max(4, this.next.r * 0.85), this.next.x, this.next.z); b.ord.x = p.x; b.ord.z = p.z; } } else if (!g && this.mode !== 'horde') for (const f of s.bodies.values()) if (!f.dead && f.hero && s.foe(b, f)) { const e = hyp(f.x - b.x, f.z - b.z) + ((f.id * 7 + b.id * 13) % 23); if (e < bd) { bd = e; g = f; } } if (g) { b.ord.x = g.x; b.ord.z = g.z; } else if (this.mode === 'horde' && rnd() < 0.12) { const p = this.spot(14); b.ord.x = p.x; b.ord.z = p.z; } }
      const c = this.next; if (this.mode === 'last' && hyp(b.x - c.x, b.z - c.z) > c.r * 0.9 && (this.moving || this.clock < 12)) { b.ord.x = c.x; b.ord.z = c.z; h.flee = !!this.outside(b); } else h.flee = false;
    }
    const q = s.bodies.get(b.tgt), live = q && !q.dead && s.foe(b, q) ? q : undefined, up = s.mountOf(b);
    // a third of them like to ride: they run for a loose beetle, then charge, turn and charge again
    if (!up && !live && b.id % 3 === 0 && this.mode === 'horde') for (const u of s.bodies.values()) if (u.k === K.Rhino && !u.driver) { const d = hyp(u.x - b.x, u.z - b.z); if (d < 3) { s.ride(b); return; } if (d < 24) { b.ord.x = u.x; b.ord.z = u.z; break; } }
    if (up) { h.st = 0; h.rt = 0; if ((h.cg = (h.cg ?? 0) - dt) < -0.9 && live) { h.cg = 1.7; h.ca = Math.atan2(live.x - b.x, live.z - b.z); } if ((h.cg ?? 0) > 0) { const ox = b.x, oz = b.z; b.x += Math.sin(h.ca!) * 14 * dt; b.z += Math.cos(h.ca!) * 14 * dt; collide(b, 1.1); b.moving = true; if (hyp(b.x - ox, b.z - oz) < 6 * dt) h.cg = 0; } else if (live) s.walk(b, live.x, live.z, 7, dt, 5); }
    if (!live && h.gloat && s.t > h.gloat) { if (s.t < h.gloat + 0.1) s.emote(b, (b.id + (s.t | 0)) % 3); b.moving = false; h.st = 0; if (s.t > h.gloat + 1.9) h.gloat = 0; return; } if (live) h.gloat = 0;
    if (!live) { h.st = 0; b.moving = false; if (hyp(b.ord.x - b.x, b.ord.z - b.z) > 2) s.walk(b, b.ord.x, b.ord.z, 8.6, dt, 1.4); b.aim = b.yaw; h.pitch = 0; if (h.mag < WEAPONS[h.w].mag * 0.5) { h.mag = WEAPONS[h.w].mag; b.cd = WEAPONS[h.w].reload; } return; }
    const c = s.mid(live), o = s.muzzle(b), d = hyp(c.x - o.x, c.z - o.z), like = REACH[h.w] ?? 14; b.aim += Math.atan2(Math.sin(Math.atan2(c.x - b.x, c.z - b.z) - b.aim), Math.cos(Math.atan2(c.x - b.x, c.z - b.z) - b.aim)) * Math.min(1, dt * (6 + aim * 8));
    if (!up && h.sinceHurt < 0.1 && s.t - (h.rolled ?? -9) > 3.4 && rnd() < 0.12 + aim * 0.4) { h.rolled = s.t; h.rt = 0.62; h.st = 3; h.ra = b.aim + (h.strafe < 0 ? -1.57 : 1.57); return; }
    h.st = !up && h.w !== KNIFE && d > 15 && (b.id * 3 + ((s.t / 3) | 0)) % 3 === 0 ? 1 : 0; const sx = Math.sin(b.aim), sz = Math.cos(b.aim), close = h.w === KNIFE ? 1 : d < like * 0.6 ? -1 : d > like * 1.35 ? 1 : 0, side = h.w === KNIFE ? h.strafe * 0.35 : h.strafe;
    if (up) void 0; else if (h.flee) s.walk(b, b.ord.x, b.ord.z, 8.6, dt, 1); else s.walk(b, b.x + sx * close * 4 - sz * side * 4, b.z + sz * close * 4 + sx * side * 4, h.st ? 3.4 : h.w === KNIFE ? 9.6 : 6.6, dt, 0.5); if (!up) b.yaw = b.aim; h.pitch = Math.atan2(c.y - o.y, d);
    if (!up && d < 2.3 + DEFS[live.k].r && (h.w === KNIFE || (rnd() < dt * 1.5 && this.mode !== 'horde'))) { s.fire(b, h.w === KNIFE ? KNIFE : BASH, sx, h.pitch, sz, live.id); return; } if (h.w === KNIFE || b.cd > 0 || (h.w === 2 && d > 11.5)) return;
    if (--h.mag < 0) { h.mag = WEAPONS[h.w].mag; b.cd = WEAPONS[h.w].reload + 0.3; return; } const e = rnd() < aim ? 0 : (h.w === 4 ? 0.07 : h.w === 3 ? 0.06 : 0.1) * d * (h.st ? 0.75 : 1); s.fire(b, h.w, c.x - o.x + (rnd() - 0.5) * e, c.y - o.y + (rnd() - 0.5) * e * 0.8, c.z - o.z + (rnd() - 0.5) * e, 0); b.cd = [0.17, 2.6, 0.1, 1, 2.3, 0.34, 0.12][h.w] ?? 0.2;
    if (h.w !== 2 && h.w !== 6 && h.nade <= 0 && this.mode !== 'race' && d > 10 && d < 24 && rnd() < 0.012) { s.fire(b, 9, (c.x - o.x) / d, 0.12 + d * 0.008, (c.z - o.z) / d, 0); h.nade = 14; }
  }

  pack() { const r = Math.round, z = this.zone, n = this.next; return { m: this.mode, s: this.score, z: [z.x, z.z, z.r, n.x, n.z, n.r].map((v) => r(v * 10)), c: r(Math.min(9999, this.clock) * 10), v: this.moving ? 1 : 0, w: this.wave, l: this.lives, q: this.left, h: this.champ, o: this.loot.flatMap((l) => [l.id, r(l.x * 10), r(l.z * 10), l.w]) }; }
  unpack(p: any) { if (!p || !Array.isArray(p.z) || !Array.isArray(p.o)) return; const [a, b, c, d, e, f] = p.z.map((v: number) => v / 10); this.score = [p.s?.[0] | 0, p.s?.[1] | 0]; this.zone = { x: a, z: b, r: c }; this.next = { x: d, z: e, r: f }; this.clock = p.c / 10; this.moving = !!p.v; this.wave = p.w | 0; this.lives = p.l | 0; this.left = p.q | 0; this.champ = p.h | 0; this.ids = 5000; this.from = { ...this.zone }; this.phase = Math.max(0, SHRINK.findIndex((q) => q.r === this.next.r)); this.loot = []; for (let i = 0; i + 3 < p.o.length; i += 4) this.loot.push({ id: p.o[i], x: p.o[i + 1] / 10, z: p.o[i + 2] / 10, w: p.o[i + 3] }); }
}
