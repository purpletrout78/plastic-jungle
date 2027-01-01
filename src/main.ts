import '@fontsource/black-ops-one/latin-400.css'; import '@fontsource-variable/rubik'; import './style.css'; import './toybox.css';
import { og } from '@opengamehq/sdk';
import * as T from 'three';
import { Sim, type Ev, type Body, isVehicle, flies, isBuilding } from './sim';
import { K, DEFS, RECRUITS, WEAPONS, WEAPON_COSTS, BUILDINGS, BASE_BUILD_R, NADE_CD, NESTS, WAR_TIME, isMount, seatOf, CHARGE, BREATH, CEILING, SUPPLY_CAP, TICKETS, CONTROL_TIME, CAP_R, LEVELS, ARMY, COLORS, RESPAWN, BUNKER_COST, BUNKER_SUPPLY, BUNKER_ARC, MINE_COST, MINE_MAX } from './defs';
import { carousel } from './carousel'; import ICONS from './icons.json';
import { MAPS, currentMap, setMap, hasCreek, type MapId, POINTS, HILLS, KITS, BASES, EDGE, ground, collide, wet } from './map';
import { clean, RIVAL } from './look'; import { dressing, figure, studio } from './dress';
import { TIME, MODES, LADDER, PER_GUN, KILLS, WAVES, LIVES, KNIFE, BASH, isMode, type Mode } from './modes';
import { View, type Me, type Weather } from './view'; import { Net, MAX_GUESTS } from './net'; import { LobbyDirectory, type PublicLobby } from './lobby'; import { Sound } from './audio';

const $ = <E extends HTMLElement = HTMLElement>(s: string) => document.querySelector(s) as E, menu = $('#menu'), hud = $('#hud');
const el = (t: string, c = '', x = '') => { const e = document.createElement(t); if (c) e.className = c; if (x) e.textContent = x; return e; };
const store = { get: (k: string) => { try { return JSON.parse(localStorage.getItem('pj-' + k) || 'null'); } catch { return null; } }, set: (k: string, v: unknown) => { try { localStorage.setItem('pj-' + k, JSON.stringify(v)); } catch { /* private window */ } } };
const WEATHERS: Weather[] = ['sunny', 'golden', 'rain'], WEATHER_NAMES = ['Sunny', 'Golden Hour', 'Rain'];
const set = { sens: 1, invert: false, vol: 0.8, music: 0.5, q: 2, weather: 0, calm: matchMedia('(prefers-reduced-motion: reduce)').matches, level: 1, coop: false, map: 'garden' as MapId, play: 'ffa' as Mode, ...(store.get('set') || {}) }, save = () => store.set('set', set); set.look = clean(set.look ?? { style: 1 }); if (!store.get('v3')) { set.look.style = 1; store.set('v3', 1); save(); } // since version 3 figures stand on their own feet unless asked otherwise
const activeWeather = (): Weather => WEATHERS[set.weather] || 'sunny';
if (!isMode(set.play)) set.play = 'ffa'; const modeOf = (m: Mode) => MODES.find((q) => q.id === m)!;
const MAP_IDS = MAPS.map((q) => q.id), activeMap = (): MapId => (MAPS.some((m) => m.id === set.map) ? set.map : 'garden') as MapId;
const mapName = (id?: string) => MAPS.find((m) => m.id === id)?.name || 'Garden';
const snd = new Sound(), net = new Net(), lobbyDir = new LobbyDirectory(); let view: View;
interface LobbyPlayer { id: string; name: string; team: number; host: boolean }
/** Did this player win? In a free-for-all only one does. */
const won_ = () => { const h = hero(); return !!h && sim.winner >= 0 && (sim.rules?.ffa ? sim.rules.champ === h.id : sim.winner === h.team); };
let sim = new Sim(1), mode: 'title' | 'lobby' | 'play' = 'title', command = false, paused = false, hostPaused = false, pid = 'me', over = false, out: Ev[] = [], acc = 0, sendT = 0, poseT = 0, last = performance.now(), lastSp = -1, busy = '', warT = 0;
let lobby = { name: '', pub: true, code: '', weather: 'sunny' as Weather, map: 'garden' as MapId, kind: 'war' as Mode, players: [] as LobbyPlayer[] }, publicLobbies: PublicLobby[] = [], lobbiesLoading = false, announceTimer = 0, fetchGen = 0, srvListEl: HTMLElement | null = null, srvRefreshBtn: HTMLButtonElement | null = null;
let placingKind: K | null = null, buildYaw = 0, buildPos: { x: number; z: number; valid: boolean; why: string } | null = null;
const me: Me = { id: 0, x: 0, y: 0, z: 0, yaw: Math.PI / 2, pitch: -0.05, moving: false, ride: 0, ads: 0 }; let vx = 0, vz = 0, vy = 0, air = false, w = 0, mag = WEAPONS.map((q) => q.mag), reload = 0, cool = 0, nadeCd = 0, spread = 0, lastHp = 100, stepT = 0; const keys = new Set<string>(), mouse = { x: 0, y: 0, l: false, r: false, sx: 0, sy: 0, drag: false }, sel = new Set<number>();
let pick: ReturnType<View['pick']> | null = null; const nick = 'Sgt. ' + ['Button', 'Marble', 'Bramble', 'Thimble', 'Pebble', 'Clover', 'Biscuit', 'Nettle', 'Cricket', 'Acorn'][(Math.random() * 10) | 0], name = () => { try { return og.player.handle || nick; } catch { return nick; } };
const hero = () => sim.byPid(pid), host = () => net.role !== 'client';

// ---- doing things: here if this browser runs the war, by message if not
const act = (m: any) => { const h = hero(); if (!h) return; if (host()) command_(h, m); else net.send(m); };
function command_(h: Body, m: any) {
  const num = (v: any) => (Number.isFinite(v) ? +v : 0); if (m.t === 'f' && Array.isArray(m.d)) sim.fire(h, num(m.w) | 0, num(m.d[0]), num(m.d[1]), num(m.d[2]), num(m.i));
  else if (m.t === 'emo') sim.emote(h, num(m.i) | 0); else if (m.t === 'ride') sim.ride(h); else if (sim.rules) return;
  else if (m.t === 'buy') { const r = sim.buy(h.team, num(m.i) | 0, h.id); tell(h, r ? { t: 'say', m: r, s: 'no' } : { t: 'say', m: '', s: 'buy' }); }
  else if (m.t === 'ord') sim.order(h.team, Array.isArray(m.ids) ? m.ids.slice(0, 150).map(num) : null, m.o === 'follow' ? 'follow' : 'go', num(m.x), num(m.z), h.id);
  else if (m.t === 'bunker') { const r = sim.placeBunker(h.team, num(m.x), num(m.z), num(m.yaw)); tell(h, r ? { t: 'say', m: r, s: 'no' } : { t: 'say', m: 'MG Bunker deployed', s: 'buy' }); }
  else if (m.t === 'buyw') { const wi = num(m.w) | 0; const r = sim.buyWeapon(h, wi); tell(h, r ? { t: 'say', m: r, s: 'no' } : { t: 'say', m: `${WEAPONS[wi]?.name || 'Weapon'} unlocked!`, s: 'buy', eq: wi }); }
  else if (m.t === 'mine') { const r = sim.layMine(h); tell(h, r ? { t: 'say', m: r === 'no' ? '' : r, s: 'no' } : { t: 'say', m: `Mine set. ${sim.mines.filter((q) => q.by === h.id).length} of ${MINE_MAX} out`, s: 'click' }); }
  else if (m.t === 'build') { const k = num(m.k) as K; const r = sim.placeBuilding(h.team, k, num(m.x), num(m.z), num(m.yaw)); tell(h, r ? { t: 'say', m: r, s: 'no' } : { t: 'say', m: `${DEFS[k]?.name || 'Building'} built`, s: 'buy' }); }
}
const tell = (h: Body, m: any) => { if (h.hero!.pid === pid) hear(m); else net.send(m, h.hero!.pid); };
const hear = (m: any) => { if (m.m) toast(m.m); if (m.s) snd.fx(m.s); if (typeof m.eq === 'number' && m.eq >= 0 && m.eq < WEAPONS.length) { w = m.eq; reload = 0; cool = 0.25; } if (m.s === 'buy' && typeof m.m === 'string' && (m.m.endsWith('built') || m.m.endsWith('deployed'))) snd.fx('radio', 0.8, 0); };
const broadcastLobby = () => net.send({ t: 'lobby', name: lobby.name, code: lobby.code, pub: lobby.pub, weather: lobby.weather, map: lobby.map, kind: lobby.kind, players: lobby.players });
function announceLobby(status: 'waiting' | 'playing' | 'closed') {
  if (net.role !== 'host' || !lobby.pub || !lobby.code) return;
  const count = status === 'closed' ? 0 : mode === 'lobby' ? lobby.players.length : sim.heroes().filter((h) => !h.hero!.bot).length;
  void lobbyDir.announce({ roomCode: lobby.code, name: lobby.name, hostName: name(), players: count, maxPlayers: MAX_GUESTS + 1, status, map: lobby.map });
}
function switchMap(id: MapId, rebuildSim = false) {
  if (currentMap.id !== id) {
    setMap(id);
    view.rebuildWorld();
    rebuildPointsHud();
  }
  if (rebuildSim) {
    sim = new Sim(set.level, id);
    sim.staff();
    for (let i = 0; i < 600; i++) { sim.step(1 / 30); sim.ev.length = 0; }
    view.disp.clear();
  }
}

net.onJoin = (id, n) => {
  if (mode === 'lobby') {
    if (lobby.players.some((p) => p.id === id)) return;
    const c = [0, 1].map((t) => lobby.players.filter((p) => p.team === t).length), hostTeam = lobby.players.find((p) => p.host)?.team ?? 0, team = set.coop ? hostTeam : c[0] <= c[1] ? 0 : 1;
    lobby.players.push({ id, name: n, team, host: false }); broadcastLobby(); lobbySheet(); snd.fx('order'); announceLobby('waiting');
    return;
  }
  switchMap(lobby.map);
  const c = [0, 1].map((t) => sim.heroes(t).filter((h) => !h.hero!.bot).length), mine = hero()?.team ?? 0, team = set.coop && !net.code.startsWith('OPEN') ? mine : c[0] <= c[1] ? 0 : 1;
  { const h = sim.addHero(id, n, team, false); if (sim.mode === 'last' && sim.t > 8) { h.dead = true; h.hp = 0; h.hero!.down = 1e6; } } sim.staff(); toast(sim.rules?.ffa ? `${n} joined` : `${n} joined ${ARMY[team]}`); snd.fx('order'); net.send({ t: 'start', weather: lobby.weather, map: lobby.map, kind: lobby.kind }, id); net.send({ ...sim.snapshot([]), t: 's' }, id); announceLobby('playing');
};
net.onLeave = (id) => {
  if (mode === 'lobby') { lobby.players = lobby.players.filter((p) => p.id !== id); broadcastLobby(); lobbySheet(); announceLobby('waiting'); return; }
  const h = sim.byPid(id); if (h) toast(`${h.hero!.name} left. A bot takes over.`); sim.removeHero(id); if (mode === 'play') { sim.staff(); announceLobby('playing'); }
};
const seenPose = new Map<string, number>();
net.onMsg = (id, m) => {
  if (net.role === 'client') {
    if (m.t === 'lobby') { const w: Weather = WEATHERS.includes(m.weather) ? m.weather : 'sunny', mp: MapId = MAPS.some((x) => x.id === m.map) ? m.map : 'garden'; lobby = { name: String(m.name || 'Server'), pub: !!m.pub, code: String(m.code || net.code), weather: w, map: mp, kind: isMode(m.kind) ? m.kind : 'war', players: Array.isArray(m.players) ? m.players.map((p: any) => ({ id: String(p.id || ''), name: String(p.name || 'Guest'), team: p.team === 1 ? 1 : 0, host: !!p.host })) : [] }; view.setWeather(w); switchMap(lobby.map, currentMap.id !== lobby.map); pid = net.self; busy = ''; mode = 'lobby'; lobbySheet(); return; }
    if (m.t === 'start') { if (WEATHERS.includes(m.weather)) { lobby.weather = m.weather; view.setWeather(m.weather); } if (MAPS.some((x) => x.id === m.map)) { lobby.map = m.map; switchMap(lobby.map); } lobby.kind = isMode(m.kind) ? m.kind : 'war'; sim = new Sim(set.level, lobby.map, lobby.kind); pid = net.self; busy = ''; view.disp.clear(); begin(); return; }
    if (m.t === 's' && mode === 'play') { if (m.m && MAPS.some((x) => x.id === m.m) && m.m !== currentMap.id) switchMap(m.m as MapId); const was = sim.winner; sim.apply(m, pid); view.events(sim, m.e, me.id); heard(m.e); if (was >= 0 && sim.winner < 0) { over = false; menu.replaceChildren(); begin(false); } }
    else if (m.t === 'say') hear(m);
    return;
  }
  if (mode === 'lobby' && m.t === 'team') { const p = lobby.players.find((q) => q.id === id); if (p) { p.team = 1 - p.team; broadcastLobby(); lobbySheet(); } return; }
  if (mode !== 'play') return;
  const h = sim.byPid(id); if (!h) return; if (m.t === 'p') { const now = performance.now(), dt = (now - (seenPose.get(id) ?? now - 60)) / 1000; seenPose.set(id, now); sim.pose(h, m.x, m.y, m.z, m.a, m.b, m.w | 0, !!m.m, m.s, dt, m.q | 0); } else command_(h, m);
};
net.onLost = () => {
  if (mode === 'lobby') { net.close(); pid = 'me'; mode = 'title'; lobby = { name: '', pub: true, code: '', weather: 'sunny', map: 'garden' as MapId, kind: 'war', players: [] }; view.setWeather(activeWeather()); switchMap(activeMap(), true); title('The host closed the lobby.'); return; }
  pid = 'me'; const h = sim.heroes().find((q) => q.id === me.id); if (h) h.hero!.pid = 'me'; sim.adopt('me'); toast('The host left. Bots have taken over.'); if (over) results();
};

// ---- starting and stopping
function setPlacing(k: K | null) {
  const h = hero();
  if (k !== null && (!live() || !h || h.dead)) return;
  if (k !== null && isBuilding(k) && h && sim.hasBuilding(h.team, k)) { toast(`${DEFS[k].name} already built`); snd.fx('no'); return; }
  if (placingKind === k) return;
  placingKind = k;
  if (k !== null) { buildYaw = command ? 0 : me.yaw; mouse.l = mouse.r = false; snd.fx('ui'); }
  else { buildPos = null; view?.setBuildPreview(null); }
}
let champName = ''; // kept, so the result still reads right once the host has gone
function begin(fresh = true) { mode = 'play'; champName = ''; command = false; paused = false; over = false; setPlacing(null); lastSp = -1; warT = 0; run_ = bestRun = 0; w = 0; mag = WEAPONS.map((q) => q.mag); reload = 0; sel.clear(); hud.hidden = false; hud.className = sim.rules ? `quick m-${sim.mode}` : ''; view.star = 0; scoreKey = ''; me.st = 0; $('#feed').replaceChildren(); menu.replaceChildren(); if (fresh) out = []; me.pitch = -0.05; todoI = store.get('taught') ? 99 : 0; lock(); snd.fx('deploy'); if (sim.rules) { if (sim.rules.open) w = 0; else w = 5; const q = modeOf(sim.mode); banner(q.name, q.go, 3.6); return; } banner(`Take the ${currentMap.name.toLowerCase()}`, 'Hold more points than the enemy to drain their army. Hold all ' + POINTS.length + ' to win outright.', 5); }
function war() { const guests = sim.heroes().filter((h) => !h.hero!.bot && h.hero!.pid !== pid).map((h) => ({ p: h.hero!.pid, n: h.hero!.name, t: h.team })), mine = net.role === 'host' ? hero()?.team ?? 0 : 0, m = net.role === 'host' ? lobby.map : activeMap(); switchMap(m); sim = new Sim(set.level, m, net.role === 'host' ? lobby.kind : set.play); sim.addHero(pid, name(), mine, false); for (const g of guests) if (net.guests.includes(g.p)) sim.addHero(g.p, g.n, g.t, false); sim.staff(); view.disp.clear(); if (net.role === 'host') { announceLobby('playing'); announceTimer = 45; } begin(); }
function solo() { net.close(); pid = 'me'; const m = activeMap(); lobby = { name: '', pub: true, code: '', weather: 'sunny', map: m, kind: set.play, players: [] }; view.setWeather(activeWeather()); war(); }
async function createLobby(serverName: string, isPublic: boolean) {
  if (busy) return; snd.start(); wait('Creating server');
  try {
    await net.host(false); if (!busy) { net.close(); return; }
    const w = activeWeather(), mp = activeMap();
    lobby = { name: serverName.trim().slice(0, 36) || `${name()}'s game`, pub: isPublic, code: net.code, weather: w, map: mp, kind: set.play, players: [{ id: 'host', name: name(), team: 0, host: true }] };
    view.setWeather(w);
    switchMap(lobby.map, true);
    pid = 'host'; mode = 'lobby'; busy = ''; lobbySheet();
    if (lobby.pub) { announceLobby('waiting'); announceTimer = 45; }
  } catch { if (!busy) return; busy = ''; net.close(); title('Online play cannot be reached right now. Playing against bots still works.'); }
}
function startLobbyMatch() {
  if (net.role !== 'host') return;
  switchMap(lobby.map);
  sim = new Sim(set.level, lobby.map, lobby.kind);
  for (const p of lobby.players) if (p.id === 'host' || net.guests.includes(p.id)) sim.addHero(p.id, p.name, p.team, false);
  sim.staff(); view.disp.clear(); net.send({ t: 'start', weather: lobby.weather, map: lobby.map, kind: lobby.kind }); net.send({ ...sim.snapshot([]), t: 's' }); announceLobby('playing'); announceTimer = 45; begin();
}
async function online(kind: 'quick' | 'host' | 'join', code = '') {
  if (busy) return; snd.start(); wait(kind === 'quick' ? 'Looking for an open war' : kind === 'host' ? 'Opening your war' : `Joining ${code}`);
  try {
    if (kind === 'join') {
      await net.join(code, name());
      if (mode === 'lobby' || mode === 'play') { busy = ''; return; }
      if (!busy) { net.close(); return; }
      pid = net.self; view.disp.clear(); busy = ''; begin(); return;
    }
    const joined = kind === 'quick' ? await net.quick(name()) : false;
    if (mode === 'lobby' || mode === 'play') { busy = ''; return; }
    if (!busy) { net.close(); return; }
    if (joined) { pid = net.self; view.disp.clear(); busy = ''; begin(); return; }
    await net.host(kind === 'quick'); if (!busy) { net.close(); return; } busy = ''; pid = 'host'; lobby = { name: '', pub: false, code: net.code, weather: activeWeather(), map: activeMap(), kind: set.play, players: [] }; war(); toast(kind === 'quick' ? 'No open war, so you are hosting one. Anyone can drop in.' : `Your code is ${net.code}. Friends can drop in any time.`, 7);
  } catch (e: any) { if (!busy) return; busy = ''; net.close(); const why = e?.message; title(why === 'nobody' ? 'No war is open under that code. Check it, or host your own.' : why === 'full' ? 'That war already has four players.' : why === 'timeout' ? 'The other player could not be reached. Some networks block direct connections.' : 'Online play cannot be reached right now. Playing against bots still works.'); }
}
function quit() { if (net.role === 'host' && lobby.pub) announceLobby('closed'); net.close(); pid = 'me'; mode = 'title'; over = false; command = false; setPlacing(null); lobby = { name: '', pub: true, code: '', weather: 'sunny', map: 'garden' as MapId, kind: 'war', players: [] }; announceTimer = 0; hud.hidden = true; document.exitPointerLock?.(); view.setWeather(activeWeather()); const m = activeMap(); switchMap(m, false); sim = new Sim(set.level, m); sim.staff(); for (let i = 0; i < 900; i++) { sim.step(1 / 30); sim.ev.length = 0; } view.disp.clear(); title(); }

// ---- menus
const btn = (t: string, f: () => void, small = '', cls = '') => { const b = el('button', cls, t) as HTMLButtonElement; if (small) b.append(el('small', '', small)); b.onclick = () => { snd.start(); snd.fx('ui'); f(); }; return b; };
const sheet = (mid: boolean, ...k: (Node | string)[]) => { const s = el('div', 'sheet' + (mid ? ' mid' : ' title')); s.append(...k); menu.replaceChildren(s); (s.querySelector('button.go') as HTMLElement | null)?.focus(); return s; };
const row = (...k: Node[]) => { const r = el('div', 'row'); r.append(...k); return r; };
const choice = (opts: string[], i: number, f: (i: number) => void) => { const r = row(...opts.map((o, j) => btn(o, () => { f(j); [...r.children].forEach((c, x) => { c.classList.toggle('sel', x === j); c.setAttribute('aria-pressed', String(x === j)); }); }, '', j === i ? 'sel' : ''))); return r; };
/** The three battlefields, each shown by a toy from it. */
function mapCards() {
  const g = el('div', 'maps'); MAPS.forEach((m, i) => { const b = btn('', () => { set.map = m.id; save(); switchMap(m.id, true); [...g.children].forEach((c, j) => { c.classList.toggle('sel', j === i); c.setAttribute('aria-pressed', String(j === i)); }); }, '', m.id === activeMap() ? 'sel' : ''), im = el('img') as HTMLImageElement; im.src = pics[11 + i]; im.alt = ''; b.append(im, m.name); b.title = m.tagline; b.setAttribute('aria-pressed', String(m.id === activeMap())); g.append(b); }); return g;
}
function renderServerList() {
  if (!srvListEl || !srvListEl.isConnected) return;
  if (srvRefreshBtn && srvRefreshBtn.isConnected) srvRefreshBtn.disabled = lobbiesLoading;
  if (lobbiesLoading) { srvListEl.replaceChildren(el('p', 'srv-empty', 'Searching for open servers...')); return; }
  if (!publicLobbies.length) { srvListEl.replaceChildren(el('p', 'srv-empty', 'No public servers right now. Create one to host a war!')); return; }
  const rows = publicLobbies.map((srv) => {
    const r = el('div', 'srv-row'), info = el('div', 'srv-info'), sub = el('div', 'srv-sub');
    info.append(el('div', 'srv-name', srv.name));
    sub.append(el('span', '', `${mapName(srv.map)} · by ${srv.hostName}`), el('span', `srv-badge ${srv.status}`, srv.status === 'waiting' ? 'Waiting' : 'In Match'), el('span', '', `${srv.players}/${srv.maxPlayers}`));
    info.append(sub);
    const joinBtn = btn('Join', () => void online('join', srv.roomCode)) as HTMLButtonElement;
    joinBtn.disabled = srv.players >= srv.maxPlayers;
    r.append(info, joinBtn);
    return r;
  });
  srvListEl.replaceChildren(...rows);
}
async function refreshLobbies() {
  const gen = ++fetchGen; lobbiesLoading = true; renderServerList();
  const list = await lobbyDir.fetch();
  if (gen !== fetchGen) return;
  publicLobbies = list; lobbiesLoading = false;
  if (mode === 'title') renderServerList();
}
/** Play, mode, colour, fight. Everything else sits one step to the side. */
function title(note = '') {
  const h = el('h1', '', 'Plastic'); h.append(el('em', '', 'Jungle')); const s = el('div', 'sheet title front'); s.append(h); if (note) { const m = el('p', 'note', note); m.setAttribute('role', 'alert'); s.append(m); }
  s.append(btn('Play', () => pickMode(), '', 'go huge'), row(btn('Online', () => onlineSheet()), btn('How to play', () => help(() => title())), btn('Settings', () => settings(() => title())))); menu.replaceChildren(s); (s.querySelector('button.go') as HTMLElement).focus();
}
function pickMode(then: () => void = pickColour, back: () => void = () => title()) {
  const c = carousel(set.look, set.play as Mode, () => { snd.start(); snd.fx('ui'); }, (m) => { set.play = m; save(); snd.start(); snd.fx('ui'); then(); }, back); menu.replaceChildren(c.root); c.focus();
}
function pickColour() {
  if (!store.get('v6')) { store.set('v6', 1); if (set.look.rival === 1) set.look.rival = RIVAL[set.look.mine]; save(); redress(side); }
  const m = modeOf(set.play), s = el('div', 'sheet mid wide quickdress'), gun = m.id === 'race' ? KNIFE : m.id === 'last' ? 5 : m.id === 'horde' ? 3 : 0, foot = row(btn('Back', () => pickMode()), btn('Hats and style', () => wardrobe(pickColour)));
  s.append(dressing(set.look, () => { save(); redress(side); }, btn('Fight', solo, '', 'go'), () => { snd.start(); snd.fx('ui'); }, { gun, more: [el('h3', '', 'Where'), mapCards(), el('h3', '', 'How hard'), choice(LEVELS.map((l) => l.name), set.level, (i) => { set.level = i; save(); })], foot: [foot] })); menu.replaceChildren(s); (s.querySelector('button.go') as HTMLElement).focus();
}
function onlineSheet() {
  const code = el('input') as HTMLInputElement; code.type = 'text'; code.maxLength = 6; code.placeholder = 'Code'; code.setAttribute('aria-label', 'Game code'); const go = () => { const c = code.value.trim().toUpperCase(); if (/^[A-Z0-9]{4,6}$/.test(c)) void online('join', c); else code.focus(); }; code.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') go(); };
  const j = btn('Join', go), panel = el('div', 'servers-panel'), head = el('div', 'srv-head'), s = el('div', 'sheet mid online'); j.style.width = 'auto'; srvRefreshBtn = btn('Refresh', () => void refreshLobbies()) as HTMLButtonElement; head.append(el('h2', '', 'Open games'), srvRefreshBtn); srvListEl = el('div', 'srv-list'); panel.append(head, srvListEl);
  s.append(btn('Create a game', createServer, 'Your friends join with a code', 'go'), row(code, j), panel, el('p', 'sm', 'Online players connect directly, so they can see each other’s IP address.'), btn('Back', () => title())); menu.replaceChildren(s); void refreshLobbies();
}
function createServer() {
  let isPublic = true;
  const nameIn = el('input', 'normal-input') as HTMLInputElement;
  nameIn.type = 'text'; nameIn.maxLength = 36; nameIn.value = `${name()}'s game`; nameIn.placeholder = 'Server name'; nameIn.setAttribute('aria-label', 'Server name');
  const submit = () => void createLobby(nameIn.value, isPublic);
  nameIn.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') submit(); };
  const visNote = el('p', 'sm', 'Public servers appear in the main menu. Private servers are joinable by code or invite only.');
  const vis = choice(['Public', 'Private'], 0, (i) => { isPublic = i === 0; });
  const coopL = el('label', '', 'Friends join my army'), coopI = el('input') as HTMLInputElement; coopI.type = 'checkbox'; coopI.checked = set.coop; coopI.onchange = () => { set.coop = coopI.checked; apply(); }; coopL.append(coopI);
  sheet(true, el('h2', '', 'Create Server'), el('p', '', 'Server name'), nameIn, el('p', '', 'Visibility'), vis, visNote, el('p', '', 'Mode'), choice(MODES.map((m) => m.name), MODES.findIndex((m) => m.id === set.play), (i) => { set.play = MODES[i].id; save(); }), el('p', '', 'Map'), choice(MAPS.map((m) => m.name), MAPS.findIndex((m) => m.id === activeMap()), (i) => { set.map = MAPS[i].id; save(); switchMap(set.map, true); }), el('p', '', 'Difficulty'), choice(LEVELS.map((l) => l.name), set.level, (i) => { set.level = i; save(); }), el('p', '', 'Weather'), choice(WEATHER_NAMES, set.weather, (i) => { set.weather = i; apply(); }), coopL, btn('Create Lobby', submit, '', 'go'), btn('Back', () => onlineSheet()));
}
function lobbySheet() {
  const meta = el('div', 'lobby-meta');
  meta.append(el('span', `srv-badge ${lobby.pub ? 'waiting' : 'playing'}`, lobby.pub ? 'Public Server' : 'Private Server'), el('span', '', modeOf(lobby.kind).name), el('span', '', mapName(lobby.map)), el('span', '', WEATHER_NAMES[WEATHERS.indexOf(lobby.weather)] || 'Sunny'), el('span', '', `Code: ${lobby.code}`));
  const list = el('div', 'lobby-players');
  for (const p of lobby.players) {
    const r = el('div', 'lobby-player');
    const tags = [p.host ? '(Host)' : '', p.id === pid ? '(You)' : ''].filter(Boolean).join(' ');
    r.append(el('i', `team-dot t${p.team}`), el('span', 'lp-name', `${p.name}${tags ? ' ' + tags : ''}`), el('span', 'lp-team', ARMY[p.team]));
    list.append(r);
  }
  const switchTeam = btn('Switch Team', () => {
    if (net.role === 'host') { const meP = lobby.players.find((p) => p.host); if (meP) { meP.team = 1 - meP.team; broadcastLobby(); lobbySheet(); } }
    else net.send({ t: 'team' });
  });
  const nodes: (Node | string)[] = [el('h2', '', lobby.name), meta, invite(), el('p', '', `Players (${lobby.players.length} / ${MAX_GUESTS + 1})`), list, switchTeam];
  if (net.role === 'host') nodes.push(btn('Start Match', startLobbyMatch, '', 'go'), el('p', 'sm', 'You can start anytime — bots fill any open slots, and friends can still join mid-match.'));
  else nodes.push(el('p', '', 'Waiting for host to start the match...'));
  nodes.push(btn('Leave Lobby', quit));
  sheet(true, ...nodes);
}
function wait(t: string) { busy = t; sheet(true, el('h2', '', t), el('p', '', 'This takes up to half a minute.'), btn('Cancel', () => { busy = ''; net.close(); title(); })); }
const keyList = (l: [string, string][]) => { const d = el('dl', 'keys'); for (const [k, t] of l) { const dt = el('dt'); k.split(' ').forEach((x) => dt.append(el('kbd', '', x), ' ')); d.append(dt, el('dd', '', t)); } return d; };
function help(back: () => void) {
  const c = el('div', 'cols'), a = el('div'), b = el('div');
  a.append(el('h3', '', 'Every mode'), keyList([['W A S D', 'Move'], ['Shift', 'Run'], ['Space', 'Jump'], ['Mouse', 'Aim and fire. Right button aims closer'], ['1 to 7', 'Your guns'], ['R', 'Reload. Bullets never run out'], ['G', 'Grenade'], ['F', 'Hit with the gun butt, or get on and off'], ['C', 'Crouch. Hold it to crawl'], ['X', 'Roll out of the way'], ['J K L', 'Salute, cheer, dance'], ['Esc', 'Pause']]), el('p', '', 'Hurt? Stay out of fire for three seconds, or walk over a health kit: the hearts on the map. A shot to the head does almost double.'));
  b.append(el('h3', '', 'Only in the War'), keyList([['1 2 3 T V', 'Rifle, bazooka, flamethrower, shotgun, sniper'], ['4 5 6 7', 'Call riflemen, mortar, tank, helicopter'], ['8', 'Machine gun bunker. Q and E turn it'], ['Z N M', 'Barracks, Armory, Helipad'], ['B', `Land mine, ${MINE_COST} plastic`], ['E', 'Send your army where you aim'], ['Q', 'Call your army back'], ['Tab', 'Command view']]), el('p', '', 'Stand inside a ring to capture it. Points earn plastic and drain the enemy. Hold all five for 20 seconds and you win at once.'), el('p', '', 'Tanks beat infantry, helicopters beat tanks, riflemen beat helicopters.'));
  c.append(a, b); sheet(true, el('h2', '', 'How to play'), c, btn('Back', back, '', 'go')).classList.add('manual');
}
function wardrobe(back: () => void = () => title()) { const s = el('div', 'sheet mid wide'); s.append(dressing(set.look, () => { save(); redress(side); }, btn('Ready', () => back(), '', 'go'), () => { snd.start(); snd.fx('ui'); })); menu.replaceChildren(s); }
let side = 0;
let sitting = 0;
/** Army colours at once; the two portraits follow as soon as the graphics card can take them without holding up the game. */
async function redress(team: number) {
  const n = ++sitting;
  side = team; view.dress(set.look, team); const st = document.documentElement.style; st.setProperty('--a', COLORS[0]); st.setProperty('--b', COLORS[1]); const { r, s, end, canvas: c } = studio(true), cam = new T.PerspectiveCamera(24, 1, 0.1, 20), pair = [true, false].map((mine) => { const g = figure(set.look, mine, true); g.scale.setScalar(1); g.rotation.y = 0.35; s.add(g); return g; });
  await r.compileAsync(s, cam).catch(() => {}); if (n !== sitting) { end(); return; } const was = r.getSize(new T.Vector2()), dpr = r.getPixelRatio(); r.setPixelRatio(1); r.setSize(156, 156, false);
  pair.forEach((g, i) => { pair[1 - i].visible = false; g.visible = true; cam.position.set(0, 1.74, 2.05); cam.lookAt(0, 1.63, 0); r.render(s, cam); pics[14 + (i ? 1 - team : team)] = c.toDataURL(); }); r.setPixelRatio(dpr); r.setSize(was.x, was.y, false); end(); delete $('#face').dataset.t; const f = $('#face').firstChild as HTMLImageElement | null; if (f?.tagName === 'IMG') f.src = pics[14 + team];
}
function settings(back: () => void) {
  const range = (t: string, k: 'sens' | 'vol' | 'music', max: number) => { const l = el('label', '', t), i = el('input') as HTMLInputElement; i.type = 'range'; i.min = k === 'sens' ? '0.2' : '0'; i.max = String(max); i.step = '0.05'; i.value = String(set[k]); i.oninput = () => { set[k] = +i.value; apply(); }; l.append(i); return l; }, check = (t: string, k: 'invert' | 'calm' | 'coop') => { const l = el('label', '', t), i = el('input') as HTMLInputElement; i.type = 'checkbox'; i.checked = set[k]; i.onchange = () => { set[k] = i.checked; apply(); }; l.append(i); return l; };
  sheet(true, el('h2', '', 'Settings'), range('Mouse speed', 'sens', 3), check('Invert look', 'invert'), range('Sound', 'vol', 1), range('Music', 'music', 1), el('p', '', 'Picture'), choice(['Fast', 'Balanced', 'Sharp'], set.q, (i) => { set.q = i; apply(); }), el('p', '', 'Weather'), choice(WEATHER_NAMES, set.weather, (i) => { set.weather = i; apply(); }), check('Less shake and flash', 'calm'), check('Friends join my army', 'coop'), btn('Back', back, '', 'go'));
}
function apply() { save(); snd.volume = set.vol; snd.music = set.music; snd.level(); view.calm = set.calm; view.quality(set.q); view.setWeather(net.role === 'client' ? lobby.weather : activeWeather()); }
function invite() { const code = net.code || lobby.code, link = (() => { try { return og.invite.link(code); } catch { return null; } })(), b = btn(link ? 'Copy invite link' : 'Copy code', () => { const ok = () => { b.firstChild!.textContent = 'Copied'; }; navigator.clipboard?.writeText(link || code).then(ok).catch(() => { b.firstChild!.textContent = link || code; }); }, code); return b; }
function pause() { if (mode !== 'play' || over || busy) return; paused = true; command = false; setPlacing(null); hud.classList.remove('cmd'); keys.clear(); mouse.l = mouse.r = false; document.exitPointerLock?.(); const k: Node[] = [el('h2', '', 'Paused')]; if (net.role !== 'solo') k.push(el('p', '', 'The match goes on while this menu is open.')); k.push(btn('Keep fighting', resume, '', 'go')); if (net.role === 'host') k.push(invite()); k.push(btn('How to play', () => help(pause)), btn('Settings', () => settings(pause)), btn('Leave', quit)); sheet(true, ...k); }
function resume() { paused = false; menu.replaceChildren(); lock(); }
/** The end of a quick match: what happened, who did what, and straight back in. */
function verdict() {
  over = true; paused = false; hud.classList.add('over'); document.exitPointerLock?.(); const g = sim.rules!, h = hero(), x = h?.hero, win = won_(), champ = (champName ||= sim.bodies.get(g.champ)?.hero?.name ?? '') || 'Nobody', all = sim.heroes(), place = x?.place || 1;
  const head = g.mode === 'last' ? (win ? 'Last toy standing' : `You came ${nth(place)} of ${all.length}`) : g.mode === 'race' ? (win ? 'You win the race' : `${champ} wins`) : g.mode === 'horde' ? (win ? 'The garden holds' : `Overrun on wave ${g.wave}`) : g.mode === 'ffa' ? (win ? 'You win' : `${champ} wins`) : win ? 'Victory' : 'Defeat';
  const mine = !x ? 0 : g.mode === 'horde' ? (win ? WAVES + g.lives : g.wave - 1) : g.mode === 'last' ? all.length + 1 - place : x.kills, bk = `best-${g.mode}`, best = store.get(bk) || 0; if (mine > best) store.set(bk, mine);
  const unit = g.mode === 'horde' ? `${Math.max(0, g.wave - (win ? 0 : 1))} waves cleared, ${x?.bugs ?? 0} bugs squashed.` : g.mode === 'dm' ? `${g.score[h?.team ?? 0]} to ${g.score[1 - (h?.team ?? 0)]}. You made ${x?.kills ?? 0}.` : g.mode === 'race' ? (win ? (x?.lv ?? 0) >= LADDER.length - 1 ? `Every gun and the gold knife, in ${clock(sim.t)}.` : 'Time ran out with you in front.' : `You got to the ${WEAPONS[LADDER[x?.lv ?? 0]].name.toLowerCase()}.`) : `${x?.kills ?? 0} ${x?.kills === 1 ? 'kill' : 'kills'}.${win ? '' : ` ${champ} won.`}`;
  const cols: [string, (q: Body) => string][] = [['Toy', (q) => q.hero!.name + (q === h ? ' (you)' : '')], ...(g.mode === 'last' ? [['Place', (q: Body) => String(q.hero!.place || '')] as [string, (q: Body) => string]] : g.mode === 'race' ? [['Gun', (q: Body) => WEAPONS[LADDER[q.hero!.lv ?? 0]].name] as [string, (q: Body) => string]] : []), g.mode === 'horde' ? ['Bugs', (q) => String(q.hero!.bugs)] : ['Kills', (q) => String(q.hero!.kills)], ...(g.mode === 'last' ? [] : [['Falls', (q: Body) => String(q.hero!.deaths)] as [string, (q: Body) => string]])];
  const rank = (q: Body) => g.mode === 'last' ? -(q.hero!.place || 99) : (g.mode === 'race' ? (q.hero!.lv ?? 0) * 100 + (q.id === g.champ ? 1e4 : 0) : 0) + (g.mode === 'horde' ? q.hero!.bugs : q.hero!.kills), tb = el('table'), hd = el('tr'); cols.forEach((c) => hd.append(el('th', '', c[0]))); tb.append(hd); all.sort((a, b) => rank(b) - rank(a)).forEach((q, i) => { if (i > 7 && q !== h) return; const r = el('tr', `t${q.team}${q === h ? ' you' : ''}`); cols.forEach((c) => r.append(el('td', '', c[1](q)))); tb.append(r); });
  sheet(true, el('h2', win ? 'won' : '', head), el('p', '', unit + (mine > best && best > 0 ? ' Your best yet.' : '')), medals(h), tb, ...(net.role === 'client' ? [el('p', '', 'The host starts the next one.')] : [btn('Play again', war, '', 'go')]), row(...(net.role === 'solo' ? [btn('Change mode', () => { quit(); pickMode(); })] : []), btn('Leave', quit)));
  menu.firstElementChild!.classList.add('verdict');
}
function results() {
  if (sim.rules) return verdict();
  over = true; paused = false; command = false; setPlacing(null); hud.classList.remove('cmd'); document.exitPointerLock?.(); const h = hero(), won = h?.team === sim.winner, tb = el('table'), hd = el('tr'); ['Sergeant', 'Kills', 'Insects', 'Captures', 'Falls'].forEach((t) => hd.append(el('th', '', t))); tb.append(hd); for (const q of sim.heroes().sort((a, b) => b.hero!.kills - a.hero!.kills)) { const r = el('tr', 't' + q.team), x = q.hero!; [x.name + (x.bot ? ' (bot)' : q === h ? ' (you)' : ''), x.kills, x.bugs, x.caps, x.deaths].forEach((v) => r.append(el('td', '', String(v)))); tb.append(r); }
  const x = h?.hero, score = x ? Math.round((x.kills * 10 + x.bugs * 3 + x.caps * 40 + (won ? 400 + sim.armies[h!.team].tickets * 3 : 0)) * [0.7, 1, 1.4][sim.level]) : 0, best = store.get('best') || 0; if (net.role !== 'client' && score > 0) { void og.leaderboard('war').submit(score).catch(() => {}); } if (score > best) store.set('best', score); if (won) { unlock('first_win'); if (sim.total) unlock('total_control'); if (net.role !== 'solo') unlock('drop_in'); }
  sheet(true, el('h2', '', won ? `The ${currentMap.name.toLowerCase()} is yours` : `${ARMY[sim.winner] ?? 'Nobody'} holds the ${currentMap.name.toLowerCase()}`), el('p', '', (sim.total ? 'All ' + POINTS.length + ' points were held at once.' : `${ARMY[1 - sim.winner]} ran out of soldiers.`) + ` You scored ${score}. ${score > best ? 'That is your best war yet.' : `Your best is ${best}.`}`), medals(h), tb, ...(net.role === 'client' ? [el('p', '', 'The host can start the next war.')] : [btn('Fight again', war, '', 'go')]), btn('Leave', quit));
}
/** Up to three things this player did well, so a lost war still ends on something. */
function medals(h?: Body) {
  const d = el('div', 'medals'), x = h?.hero; if (!x) return d; const all: [number, string, string][] = [[bestRun / 3, 'On a roll', `${bestRun} in a row`], [x.caps / 3, 'Flag planter', `${x.caps} captures`], [x.bugs / 25, 'Pest control', `${x.bugs} insects`], [x.kills / 20, 'Sharpshooter', `${x.kills} kills`], [x.deaths ? 0 : 1, 'Mint condition', 'Never fell']];
  for (const [v, a, b] of all.sort((p, q) => q[0] - p[0]).slice(0, 3)) if (v >= 1) { const s = el('span', '', a); s.append(el('small', '', b)); d.append(s); } return d;
}
const unlock = (a: string) => void og.achievements.unlock(a).catch(() => {});

// ---- small messages
let toastT = 0, banT = 0; const toast = (t: string, s = 3) => { $('#toast').textContent = t; $('#toast').style.opacity = '1'; toastT = s; };
function banner(a: string, b = '', s = 3.5) { const q = $('#banner'); q.children[0].textContent = a; q.children[1].textContent = b; q.style.opacity = '1'; again(q, 'in'); banT = s; }
/** Restarts a one-shot CSS animation. */
const again = (e: HTMLElement, c: string) => { e.classList.remove(c); void e.offsetWidth; e.classList.add(c); };
let run_ = 0, runT = 0, bestRun = 0; const RUNS = ['', '', 'Double!', 'Triple!', 'Rampage!', 'Unstoppable!'];
function streak() { const n = performance.now(); run_ = n - runT < 4000 ? run_ + 1 : 1; runT = n; bestRun = Math.max(bestRun, run_); if (run_ > 1) { const c = $('#combo'); c.textContent = (RUNS[run_] || 'Toy story!') + (run_ > 5 ? ` ×${run_}` : ''); again(c, 'in'); } }
let hitT = 0; const alerts: { x: number; z: number; t: number }[] = [];
let slain = ''; const who = (id: number, k?: K) => { const b = sim.bodies.get(id); return b?.hero ? b.hero.name : b ? DEFS[b.k].name : k !== undefined ? DEFS[k].name : ''; };
/** One line per fallen sergeant, vehicle or building, newest at the bottom. */
function report(id: number, k: K, team: number, how: number, by: number) {
  const f = $('#feed'), p = el('p', id === me.id || by === me.id ? 'me' : ''), b = sim.bodies.get(by), tag = (t: string, m: number) => el('b', `n${m}`, t); if (b && b.id !== id) p.append(tag(who(by), b.team), el('i', '', how === 1 ? 'blew up' : how === 2 ? 'melted' : how === 3 ? (b.hero?.w === KNIFE ? 'stabbed' : 'clobbered') : 'downed')); p.append(tag(who(id, k), team)); if (!b || b.id === id) p.append(el('i', '', 'fell'));
  f.append(p); while (f.children.length > 5) f.firstChild!.remove(); setTimeout(() => p.remove(), 6500);
}
function heard(ev: Ev[]) {
  const h = hero(), mine = h?.team ?? 0; for (const e of ev as any[]) {
    if (e[0] === 'h' && e[1] === me.id) { const hx = $('#hit'); hx.className = (e[2] ? 'k' : '') + (e[4] ? ' head' : ''); again(hx, 'pop'); hitT = e[2] ? 0.34 : 0.15; snd.fx(e[4] ? 'head' : e[2] ? 'kill' : 'hit'); if (e[4] && e[2]) toast('Headshot', 1); if (e[2]) { streak(); if (!set.calm && (w === 1 || w > 2 || e[4])) view.hold = 0.055; } } else if (e[0] === 'o' && e[1] === me.id) { const a = Math.atan2(e[2] - me.x, e[3] - me.z), i = el('i'); i.dataset.a = String(a); i.dataset.t = '0.8'; $('#dirs').append(i); while ($('#dirs').children.length > 5) $('#dirs').firstChild!.remove(); snd.fx('hurt'); } else if (e[0] === 'd') { if (e[2] === K.Hero || isVehicle(e[2]) || isBuilding(e[2])) report(e[1], e[2], e[3], e[8], e[9]); if (e[1] === me.id) { snd.fx('down'); view.shake = 1; view.foe = e[9] && e[9] !== e[1] ? e[9] : 0; const n = e[9] && e[9] !== e[1] ? who(e[9]) : ''; slain = n ? `${n} got you${e[8] === 1 ? ' with a blast' : e[8] === 2 ? ' with fire' : e[8] === 3 ? ' up close' : e[8] === 4 ? ' at a gallop' : ''}` : sim.mode === 'last' ? 'The ring got you' : 'The jungle got you'; if (sim.mode === 'horde') toast(`${Math.max(0, sim.rules!.lives)} lives left`, 2.4); } } else if (e[0] === 'kit' && e[1] === me.id) { snd.fx('take'); toast('Patched up: +60 health', 1.8); again($('#hp'), 'mend'); } else if (e[0] === 'ride' && e[1] === me.id) { if (isMount(e[2])) { snd.fx('take'); if (e[2] === K.Rhino) toast('Hold Shift and run them over', 2.4); } else unlock('behind_the_wheel'); } else if (e[0] === 'toss' && e[1] === me.id) { vx = e[2] * 0.09; vz = e[3] * 0.09; vy = 9.5; air = true; me.y += 0.1; view.shake = 1; snd.fx('ram'); } else if (e[0] === 'mount') toast(e[2] === K.Lady ? 'A ladybird has landed. Climb on and fly' : 'A beetle is loose', 2.4);
    else if (e[0] === 'lvl' && e[1] === me.id) { const n = WEAPONS[LADDER[e[2]]].name; if (e[3]) { snd.fx('level'); banner(n, e[2] === LADDER.length - 1 ? 'One kill with this and you win' : '', 1.7); } else { snd.fx('lose'); toast(`Clobbered! Back to the ${n.toLowerCase()}`, 2.4); } }
    else if (e[0] === 'lvl' && e[3] && e[2] === LADDER.length - 1) { snd.fx('swarm'); banner(`${who(e[1])} has the gold knife`, 'Stop them!', 2.6); }
    else if (e[0] === 'loot' && e[1] === me.id) { snd.fx('buy'); toast(`${WEAPONS[e[2]].name} picked up`, 1.8); if (w === 5 || w === 6) { w = e[2]; mag[w] = WEAPONS[w].mag; reload = 0; cool = 0.25; } }
    else if (e[0] === 'm') {
      if (e[1] === 'point') { const n = currentMap.points[e[2]]?.name || 'Point'; alerts.push({ ...POINTS[e[2]], t: 3 }); snd.fx('radio', 0.8, 0); if (e[3] === mine) { banner(`${n} is ours`); snd.fx('take'); if (h && Math.hypot(h.x - POINTS[e[2]].x, h.z - POINTS[e[2]].z) < CAP_R) unlock('first_flag'); } else if (e[3] >= 0) { banner(`${ARMY[e[3]]} took ${n}`); snd.fx('lose'); } else if (e[4] === mine) { banner(`We lost ${n}`); snd.fx('lose'); } }
      else if (e[1] === 'ring') { banner('The ring is closing', '', 2); snd.fx('radio', 0.8, 0); snd.fx('swarm'); } else if (e[1] === 'wave') { banner(`Wave ${e[2]}`, '', 1.8); snd.fx('swarm'); } else if (e[1] === 'boss') { banner('Something big is coming', 'Aim for it together', 2.6); snd.fx('lose'); } else if (e[1] === 'clear') { snd.fx('take'); const n = e[3]; banner(`Wave ${e[2]} cleared`, n >= 0 ? `New gun: ${WEAPONS[n].name}` : '', 2.8); if (n >= 0) { w = n; mag[w] = WEAPONS[w].mag; reload = 0; } }
      else if (e[1] === 'swarm') { banner('The colony is marching', `${currentMap.points[e[2]]?.name || 'Point'} is about to be overrun`, 4.5); snd.fx('radio', 0.8, 0); snd.fx('swarm'); alerts.push({ ...POINTS[e[2]], t: 8 }); } else if (e[1] === 'hill') { if (e[2] === mine) { banner(`${currentMap.nestName} destroyed`, '70 plastic for the army'); snd.fx('take'); unlock('exterminator'); } } else if (e[1] === 'bldg') { if (e[3] === mine) { banner(`${DEFS[e[2]].name} destroyed!`, 'Rebuild near base to unlock units', 4); snd.fx('lose'); snd.fx('radio', 0.8, 0); } else if (e[4] === mine) { banner(`Enemy ${DEFS[e[2]].name} destroyed!`, `+${DEFS[e[2]].bounty} plastic`, 3.5); snd.fx('take'); } } else if (e[1] === 'win') { const v = sim.rules ? won_() : e[2] === mine; snd.fx(v ? 'win' : 'defeat'); overT = sim.rules ? 4.4 : 1.6; if (sim.rules) { hud.classList.add('end'); const c = sim.bodies.get(sim.rules.champ)?.hero; banner(sim.mode === 'horde' ? (v ? 'All ten waves!' : 'Overrun') : v ? 'Victory!' : sim.rules.ffa ? `${c?.name ?? 'Nobody'} wins` : 'Defeat', '', 4); } }
    }
  }
}
let overT = 0;

// ---- input
const lock = () => { try { const p = $('#c').requestPointerLock() as unknown as Promise<void> | undefined; p?.catch?.(() => {}); } catch { /* the frame may refuse: the mouse still aims without it */ } };
const live = () => mode === 'play' && !paused && !over && !menu.firstChild;
function setCommand(on: boolean) { command = on; hud.classList.toggle('cmd', on); mouse.l = mouse.r = mouse.drag = false; $('#box').style.display = 'none'; if (on) { view.cmd.x = me.x; view.cmd.z = me.z; wantUnlock = true; document.exitPointerLock?.(); done(4); } else { sel.clear(); lock(); } snd.fx('ui'); } let wantUnlock = false;
document.addEventListener('pointerlockchange', () => { if (document.pointerLockElement) return; if (wantUnlock || command) { wantUnlock = false; return; } if (live()) pause(); });
addEventListener('keydown', (e) => {
  if (e.code === 'Tab' && mode === 'play' && !menu.firstChild) e.preventDefault(); if (e.repeat) return; if (e.code === 'Escape') { if (placingKind !== null) setPlacing(null); else if (command) setCommand(false); else if (paused) resume(); else if (live()) pause(); return; } if (!live()) return; if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Slash'].includes(e.code)) e.preventDefault(); keys.add(e.code); const n = e.code.startsWith('Digit') ? +e.code.slice(5) : 0;
  if (!command && ['KeyJ', 'KeyK', 'KeyL'].includes(e.code)) return act({ t: 'emo', i: ['KeyJ', 'KeyK', 'KeyL'].indexOf(e.code) });
  if (sim.rules) { const g = myGuns(); if (n >= 1 && n <= g.length) swap(g[n - 1]); else if (e.code === 'KeyF') { if (me.ride || loose()) act({ t: 'ride' }); else butt(); } else if (e.code === 'KeyR') startReload(); else if (e.code === 'KeyG') nade(); else if (e.code === 'KeyC') sink(); else if (e.code === 'KeyX') roll(); else if (e.code === 'Space' && !me.ride && (me.st === 1 || me.st === 2)) { me.st = 0; heldC = -1; keys.delete('Space'); } return; }
  if (e.code === 'Tab') return setCommand(!command); if (n >= 1 && n <= 3) swap(n - 1); if (e.code === 'KeyT' && !command) return swap(3); if (e.code === 'KeyV' && !command) return swap(4); if (e.code === 'KeyB' && !command) return act({ t: 'mine' }); if (n >= 4 && n <= 7) { act({ t: 'buy', i: n - 4 }); done(2); } if (n === 8) { setPlacing(placingKind === K.Bunker ? null : K.Bunker); return; }
  if (e.code === 'KeyZ') { setPlacing(placingKind === K.Barracks ? null : K.Barracks); return; }
  if (e.code === 'KeyN') { setPlacing(placingKind === K.Armory ? null : K.Armory); return; }
  if (e.code === 'KeyM') { setPlacing(placingKind === K.Helipad ? null : K.Helipad); return; }
  if (placingKind !== null && e.code === 'KeyQ') { buildYaw += Math.PI / 12; return; } if (placingKind !== null && e.code === 'KeyE') { buildYaw -= Math.PI / 12; return; }
  if (e.code === 'Space' && !command && !me.ride && (me.st === 1 || me.st === 2)) { me.st = 0; heldC = -1; keys.delete('Space'); return; }
  if (e.code === 'KeyC' && !command) return sink(); if (e.code === 'KeyX' && !command) return roll();
  if (e.code === 'KeyQ') { order('follow', me.x, me.z); } if (e.code === 'KeyE' && !command && pick) { order('go', pick.p.x, pick.p.z); done(3); } if (e.code === 'KeyF' && !command) { if (me.ride || $('#prompt').dataset.k?.startsWith('F|')) act({ t: 'ride' }); else butt(); } if (e.code === 'KeyR') startReload(); if (e.code === 'KeyG' && !command) nade(); if (e.code === 'KeyA' && e.ctrlKey && command) { e.preventDefault(); sel.clear(); for (const b of sim.bodies.values()) if (b.team === hero()?.team && !b.hero && b.k !== K.Bunker && !isBuilding(b.k)) sel.add(b.id); }
});
addEventListener('keyup', (e) => keys.delete(e.code)); addEventListener('blur', () => { keys.clear(); mouse.l = mouse.r = false; }); addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('mousemove', (e) => { mouse.x = e.clientX; mouse.y = e.clientY; if (!live() || command) return; const s = 0.0021 * set.sens * (me.ads > 0.5 ? (me.scope ? 0.24 : 0.55) : 1), lim = (v: number) => Math.max(-250, Math.min(250, v)); me.yaw -= lim(e.movementX) * s; me.pitch = Math.max(-1.15, Math.min(1.1, me.pitch - lim(e.movementY) * s * (set.invert ? -1 : 1))); });
$('#c').addEventListener('mousedown', (e) => { snd.start(); if (!live()) return; if (placingKind !== null) { if (e.button === 0) { if (buildPos) { if (buildPos.valid) { const px = Math.round(buildPos.x * 10) / 10, pz = Math.round(buildPos.z * 10) / 10, py = Math.round(buildYaw * 100) / 100; if (placingKind === K.Bunker) { act({ t: 'bunker', x: px, z: pz, yaw: py }); if (!e.shiftKey) setPlacing(null); } else if (isBuilding(placingKind)) { act({ t: 'build', k: placingKind, x: px, z: pz, yaw: py }); setPlacing(null); } } else { toast(buildPos.why); snd.fx('no'); } } return; } if (e.button === 2) { setPlacing(null); return; } } if (command) { if (e.button === 0) { mouse.drag = true; mouse.sx = e.clientX; mouse.sy = e.clientY; } if (e.button === 2) { const g = view.groundAt(e.clientX, e.clientY); if (g) order('go', g.x, g.z, sel.size ? [...sel] : null); } return; } if (!document.pointerLockElement) lock(); if (e.button === 0) mouse.l = true; if (e.button === 2) mouse.r = true; });
addEventListener('mouseup', (e) => { if (e.button === 0) mouse.l = false; if (e.button === 2) mouse.r = false; if (mouse.drag && e.button === 0) { mouse.drag = false; $('#box').style.display = 'none'; if (!e.shiftKey) sel.clear(); const x0 = Math.min(mouse.sx, e.clientX), x1 = Math.max(mouse.sx, e.clientX), y0 = Math.min(mouse.sy, e.clientY), y1 = Math.max(mouse.sy, e.clientY), tiny = x1 - x0 < 6 && y1 - y0 < 6; let best = 0, bd = 40; for (const b of sim.bodies.values()) { if (b.team !== hero()?.team || b.hero || b.driver || b.k === K.Bunker || isBuilding(b.k)) continue; const d = view.disp.get(b.id); if (!d) continue; const s = view.screen(d.x, d.y + 1, d.z); if (tiny) { const q = Math.hypot(s.x - e.clientX, s.y - e.clientY); if (q < bd) { bd = q; best = b.id; } } else if (s.x > x0 && s.x < x1 && s.y > y0 && s.y < y1) sel.add(b.id); } if (best) sel.add(best); if (sel.size) snd.fx('click'); } });
addEventListener('wheel', (e) => { if (!live()) return; if (placingKind !== null) { buildYaw += Math.sign(e.deltaY) * (Math.PI / 12); return; } if (command) view.cmd.h = Math.max(30, Math.min(105, view.cmd.h + Math.sign(e.deltaY) * 7)); else { const owns = hero()?.hero?.owns ?? 1, step = e.deltaY > 0 ? 1 : WEAPONS.length - 1; let nextW = (w + step) % WEAPONS.length; for (let k = 0; k < WEAPONS.length; k++) { if (owns & (1 << nextW)) break; nextW = (nextW + step) % WEAPONS.length; } swap(nextW); } }, { passive: true });
$('#map').addEventListener('mousedown', (e) => { if (!command) return; const r = $('#map').getBoundingClientRect(); view.cmd.x = ((e.clientX - r.left) / r.width - 0.5) * 2 * EDGE; view.cmd.z = ((e.clientY - r.top) / r.height - 0.5) * 2 * EDGE; });
function order(o: 'go' | 'follow', x: number, z: number, ids: number[] | null = null) { act({ t: 'ord', o, x: Math.round(x * 10) / 10, z: Math.round(z * 10) / 10, ids }); if (o === 'go') view.ping(x, z); snd.fx('order'); snd.fx('radio', 0.8, 0); toast(o === 'go' ? (ids ? `${ids.length} moving out` : 'Army moving out') : 'Army, on me', 1.4); }
/** The free animal within reach. */
function loose() { const h = hero(); if (!h || h.dead || me.ride) return undefined; return [...sim.bodies.values()].find((b) => isMount(b.k) && !b.driver && !b.dead && Math.hypot(b.x - me.x, b.z - me.z) < 4); }
function butt() { const h = hero(); if (!h || h.dead || me.ride || rollT > 0 || buttCd > 0) return; if (w === KNIFE) { mouse.l = true; setTimeout(() => (mouse.l = false), 60); return; } buttCd = 0.72; cool = Math.max(cool, 0.4); const d = new T.Vector3(); view.cam.getWorldDirection(d); act({ t: 'f', w: BASH, d: [d.x, d.y, d.z], i: 0 }); if (!air) { vx += Math.sin(me.yaw) * 5; vz += Math.cos(me.yaw) * 5; } } let buttCd = 0;
/** Shut inside something. In the saddle he keeps his own gun. */
const shut = () => { const u = sim.bodies.get(me.ride); return !!u && !isMount(u.k); }; let breath = BREATH, puffed = false, hoof = 0;
function swap(i: number) { if (shut()) return; const h = hero(); if (sim.rules && h && !(h.hero!.owns & (1 << i))) return; if (i > 0 && h && !(h.hero!.owns & (1 << i))) { act({ t: 'buyw', w: i }); return; } if (w === i) return; w = i; reload = 0; cool = 0.25; if (mag[w] <= 0) startReload(); snd.fx('click'); }
function startReload() { if (shut() || reload > 0 || mag[w] >= WEAPONS[w].mag) return; reload = WEAPONS[w].reload; snd.fx('reload'); }
function nade() { const h = hero(); if (sim.mode === 'race' || !h || h.dead || shut() || nadeCd > 0) return; nadeCd = NADE_CD; const d = new T.Vector3(); view.cam.getWorldDirection(d); act({ t: 'f', w: 9, d: [d.x, d.y, d.z], i: 0 }); }

// ---- getting down: C crouches, holding it lies flat, X rolls the way you are going
let heldC = -1, rollT = 0, rollCd = 0, rx = 0, rz = 0, after = 0;
function sink() { if (me.ride || rollT > 0 || hero()?.dead) return; heldC = 0; if (me.st) { heldC = -1; me.st = 0; } else me.st = 1; snd.fx('step', 0.7, 0, 0); }
function roll() { if (me.ride || rollT > 0 || rollCd > 0 || air || hero()?.dead) return; const m = Math.hypot(vx, vz), s = m > 1.5 ? vx / m : Math.sin(me.yaw), c = m > 1.5 ? vz / m : Math.cos(me.yaw); rx = s; rz = c; after = me.st === 2 ? 2 : me.st ? 1 : 0; me.st = 3; rollT = 0.64; rollCd = 1.15; heldC = -1; snd.fx('step', 1, 0, wet(me.x, me.z) ? 1 : 0); }
// ---- the player's own body: moved here at once, checked by the host
function body(h: Body, dt: number) {
  const x = h.hero!; if (x.sp !== lastSp) { lastSp = x.sp; me.x = h.x; me.z = h.z; me.y = Math.max(ground(h.x, h.z), sim.rules && !h.dead ? h.y : -99); vx = vz = vy = 0; breath = sim.bodies.get(x.ride)?.k === K.Lady ? BREATH * 6 : BREATH; puffed = false; if (!x.ride && me.y > ground(me.x, me.z) + 0.3) air = true; if (x.ride !== me.ride) { reload = 0; } else { me.yaw = sim.rules ? h.yaw : h.team ? -Math.PI / 2 : Math.PI / 2; mag = WEAPONS.map((q) => q.mag); reload = 0; } } me.id = h.id; me.ride = x.ride; const rd = sim.bodies.get(me.ride), mt = rd && isMount(rd.k) ? rd : undefined, u = mt ? undefined : rd, on = live() && !h.dead; cool -= dt; nadeCd -= dt; spread = Math.max(0, spread - dt * 5);
  buttCd -= dt; rollCd -= dt; if (!on || rd) { me.st = 0; rollT = 0; heldC = -1; } if (heldC >= 0) { if (!keys.has('KeyC')) heldC = -1; else if ((heldC += dt) > 0.24) { me.st = 2; heldC = -1; } } if (rollT > 0 && (rollT -= dt) <= 0) me.st = after;
  let f = 0, s = 0; if (on && !command) { if (keys.has('KeyW') || keys.has('ArrowUp')) f++; if (keys.has('KeyS') || keys.has('ArrowDown')) f--; if (keys.has('KeyD') || keys.has('ArrowRight')) s++; if (keys.has('KeyA') || keys.has('ArrowLeft')) s--; } const l = Math.hypot(f, s) || 1, firing = on && !command && placingKind === null && mouse.l, run = me.st !== 2 && (keys.has('ShiftLeft') || keys.has('ShiftRight')) && f > 0 && !firing && !mouse.r; if (run && me.st === 1) me.st = 0; me.scope = w === 4; me.ads += ((on && !command && placingKind === null && mouse.r && !u && w !== 2 && w !== KNIFE ? 1 : 0) - me.ads) * Math.min(1, dt * 14);
  // an animal charges on Shift until it runs out of breath; a ladybird spends the same breath on staying up
  const lady = mt?.k === K.Lady, up = lady ? me.y - ground(me.x, me.z) - seatOf(K.Lady) : 0, dash = !!mt && on && !command && f > 0 && !puffed && (keys.has('ShiftLeft') || keys.has('ShiftRight')); if (mt) { const full = lady ? BREATH * 6 : BREATH; if (lady ? up > 0.6 : dash) { if ((breath -= dt) <= 0) puffed = true; } else breath = Math.min(full, breath + dt * (lady ? 2.6 : 0.95)); if (puffed && breath > full * 0.45 && up < 0.6) puffed = false; }
  let top = mt ? (lady ? (dash ? 15 : 10.5) : dash ? CHARGE : 9) : u ? (u.k === K.Heli ? 14 : 6.8) : run ? 12 : me.ads > 0.5 ? 4.4 : 8; if (!(u?.k === K.Heli) && up < 0.6 && wet(me.x, me.z)) top *= 0.7; if (me.st === 2) top = 1.9; else if (me.st === 1) top = Math.min(top, 4.4); const sn = Math.sin(me.yaw), cs = Math.cos(me.yaw), tx = ((sn * f - cs * s) / l) * top, tz = ((cs * f + sn * s) / l) * top, k = 1 - Math.exp(-dt * (mt ? (dash ? 3.4 : 5) : u ? 3 : air ? 4 : 14)); vx += (tx - vx) * k; vz += (tz - vz) * k; if (rollT > 0) { const q = 5 + 7 * Math.min(1, rollT / 0.4); vx = rx * q; vz = rz * q; }
  me.x += vx * dt; me.z += vz * dt; if (u?.k === K.Heli) { me.x = Math.max(-EDGE, Math.min(EDGE, me.x)); me.z = Math.max(-EDGE, Math.min(EDGE, me.z)); } else { if (up < 4) collide(me, u ? DEFS[K.Tank].r : mt ? 1.1 : 0.6, me.y); else { me.x = Math.max(-EDGE, Math.min(EDGE, me.x)); me.z = Math.max(-EDGE, Math.min(EDGE, me.z)); } sim.rules?.pen(me); } const g = ground(me.x, me.z) + (mt ? seatOf(mt.k) : 0); if (lady) { const rise = on && keys.has('Space') && !puffed ? 1 : puffed ? -0.55 : on && keys.has('KeyC') ? -1 : 0; vy += (rise * 8 - vy) * Math.min(1, dt * 4); if (up < 0.05 && rise <= 0) vy = 0; } if (on && !command && !u && keys.has('Space') && me.st && me.st < 3) { me.st = 0; keys.delete('Space'); } if (on && !command && !u && keys.has('Space') && !air && !me.st && !lady) { vy = mt ? 9.5 : 8.5; air = true; } if (lady) { air = false; me.y = Math.max(g, Math.min(g + CEILING, me.y + vy * dt)); } else if (air) { vy -= 23 * dt; me.y += vy * dt; if (me.y <= g) { me.y = g; air = false; vy = 0; } } else me.y = g; me.moving = Math.hypot(vx, vz) > 1; if (me.moving) done(0); me.low = (me.low ?? 0) + ((me.st === 2 ? 1 : me.st ? 0.5 : 0) - (me.low ?? 0)) * Math.min(1, dt * 9); me.load = reload > 0;
  if (mt && !lady && on && !air && me.moving && (hoof -= dt * Math.hypot(vx, vz)) < 0) { hoof = 2.1; snd.fx('hoof'); if (dash) view.shake = Math.max(view.shake, 0.16); }
  if (on && !command && !rd && !air && me.moving) { stepT -= dt * (run ? 1.45 : 1); if (stepT <= 0) { stepT = 0.36; snd.fx('step', 1, 0, wet(me.x, me.z) ? 1 : 0); } } else stepT = Math.min(stepT, 0.1);
  if (host()) sim.pose(h, me.x, me.y, me.z, me.yaw, me.pitch, w, me.moving, x.sp, Math.max(dt, 0.016), me.st); else if ((poseT += dt) > 0.05) { poseT = 0; const r = (v: number) => Math.round(v * 100) / 100; net.send({ t: 'p', x: r(me.x), y: r(me.y), z: r(me.z), a: r(me.yaw), b: r(me.pitch), w, m: me.moving ? 1 : 0, s: x.sp, q: me.st }); h.x = me.x; h.z = me.z; }
  if (!u && !(x.owns & (1 << w)) && x.owns) { w = 0; while (!(x.owns & (1 << w))) w++; mag[w] = WEAPONS[w].mag; reload = 0; cool = 0.2; }
  if (reload > 0 && (reload -= dt) <= 0) { mag[w] = WEAPONS[w].mag; snd.fx('click'); } if (!on || command || placingKind !== null || !pick) return;
  const m = view.muzzleAt(sim, me.id); if (!m) return; const shoot = (wp: number, speed: number, drop: number) => { const d = pick!.p.clone().sub(m), L = Math.max(1, d.length()); if (pick!.dist < 2 || L < 2) view.cam.getWorldDirection(d).multiplyScalar(20); d.normalize(); if (speed) d.y += (drop * L) / (2 * speed * speed); act({ t: 'f', w: wp, d: [d.x, d.y, d.z].map((v) => Math.round(v * 1e4) / 1e4), i: pick!.id }); return d; };
  if (u) { if (u.k === K.Tank) { if (mouse.l && cool <= 0) { cool = 1.55; shoot(0, 62, 5); } } else { if (mouse.r && nadeCd <= 0) { nadeCd = 2.5; shoot(1, 55, 3); } if (mouse.l && cool <= 0) { cool = 0.1; shoot(0, 0, 0); view.shot(sim, me.id, jitter(0.5), !!pick.id); } } return; }
  if (!mouse.l || cool > 0 || reload > 0 || rollT > 0) return; if (mag[w] <= 0) { startReload(); return; } cool = WEAPONS[w].rate; if (w !== KNIFE) mag[w]--; done(1);
  if (w === 0) { shoot(0, 0, 0); view.shot(sim, me.id, jitter(me.st ? 0.05 : 0.1), !!pick.id); snd.fx('myrifle'); spread = Math.min(1, spread + (me.st === 2 ? 0.12 : me.st ? 0.2 : 0.3)); me.pitch += (me.st === 2 ? 0.0015 : 0.0035) * (1 - me.ads * 0.5); me.yaw += (Math.random() - 0.5) * 0.004; } else if (w === 1) { shoot(1, 58, 2.5); me.pitch += 0.02; view.shake = Math.max(view.shake, 0.25); } else if (w === 3) { shoot(3, 0, 0); snd.fx('myshotgun'); spread = 1; me.pitch += 0.03; view.shake = Math.max(view.shake, 0.45); vx -= Math.sin(me.yaw) * 3; vz -= Math.cos(me.yaw) * 3; } else if (w === 4) { shoot(4, 0, 0); view.shot(sim, me.id, pick.p.clone(), !!pick.id, 3); snd.fx('mysniper'); spread = 1; me.pitch += 0.022; view.shake = Math.max(view.shake, 0.5); } else if (w === 5 || w === 6) { shoot(w, 0, 0); const s = w === 6; view.shot(sim, me.id, jitter(s ? 0.34 : 0.08), !!pick.id, s ? 5 : 4); snd.fx(s ? 'mysmg' : 'mypistol'); spread = Math.min(1, spread + (s ? 0.16 : 0.34)); me.pitch += s ? 0.0022 : 0.007; me.yaw += (Math.random() - 0.5) * (s ? 0.007 : 0.003); } else if (w === KNIFE) { shoot(KNIFE, 0, 0); if (!air) { vx += Math.sin(me.yaw) * 6; vz += Math.cos(me.yaw) * 6; } } else { const d = shoot(2, 0, 0); view.flame(sim, me.id, d.x, d.y, d.z); } if (mag[w] <= 0) startReload();
}
const jitter = (a: number) => pick!.p.clone().add(new T.Vector3((Math.random() - 0.5) * a, (Math.random() - 0.5) * a, (Math.random() - 0.5) * a));

// ---- the quick matches: score on top, a few words at the start
const nth = (n: number) => n + (n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th'); let scoreKey = '', tickS = 0; const ORD = [5, 6, 3, 0, 2, 4, 1, 7], WPIC = [0, 1, 2, 16, 17, 19, 20, 21], myGuns = () => { const o = hero()?.hero?.owns ?? 1; return ORD.filter((i) => o & (1 << i)); };
const clock = (s: number) => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, '0')}`;
function drawScore(h: Body) {
  const g = sim.rules!, x = h.hero!, box = $('#score'), up = sim.heroes().filter((q) => !q.dead).length, lead = g.mode === 'race' ? sim.heroes().filter((q) => q !== h).sort((a, b) => (b.hero!.lv ?? 0) - (a.hero!.lv ?? 0) || (b.hero!.n ?? 0) - (a.hero!.n ?? 0))[0] : undefined, danger = g.outside(h) && !h.dead;
  if (g.clock > 0 && g.clock < 10.5 && TIME[g.mode] && Math.ceil(g.clock) !== tickS) { tickS = Math.ceil(g.clock); snd.fx('click'); } const late = g.clock < 30 ? ' warn' : '', time = (t: string) => { const m = el('div', 'n mid' + late); m.append(el('b', '', clock(Math.ceil(g.clock))), el('span', '', g.clock <= 0 ? 'Next kill wins' : t)); return m; }, best = g.mode === 'ffa' ? sim.heroes().filter((q) => q !== h).sort((a, b) => b.hero!.kills - a.hero!.kills)[0] : undefined;
  const key = g.mode === 'ffa' ? `${x.kills}|${clock(Math.ceil(g.clock))}|${best?.id}|${best?.hero!.kills}` : g.mode === 'dm' ? `${g.score}|${clock(Math.ceil(g.clock))}|${h.team}` : g.mode === 'race' ? `${x.lv}|${x.n}|${lead?.id}|${lead?.hero!.lv}|${clock(Math.ceil(g.clock))}` : g.mode === 'last' ? `${up}|${g.moving}|${Math.ceil(g.clock)}|${danger}` : `${g.wave}|${g.left}|${g.lives}|${clock(Math.ceil(g.clock))}`; if (key === scoreKey) return; scoreKey = key;
  const img = (i: number, c = '') => { const m = el('img', c) as HTMLImageElement; m.src = pics[WPIC[i]]; m.alt = WEAPONS[i].name; return m; }, big = (n: string, t: string, c = '') => { const d = el('div', 'n ' + c); d.append(el('b', '', n), el('span', '', t)); return d; };
  if (g.mode === 'ffa') box.replaceChildren(big(String(x.kills), 'You', 'a' + h.team), time('Most kills wins'), big(String(best?.hero!.kills ?? 0), best && best.hero!.kills > x.kills ? `${best.hero!.name} leads` : best?.hero!.name ?? '', 'a' + (1 - h.team)));
  else if (g.mode === 'dm') { const m = time(`First to ${KILLS}`), a = h.team; box.replaceChildren(big(String(g.score[a]), 'Us', 'a' + a), m, big(String(g.score[1 - a]), 'Them', 'a' + (1 - a))); }
  else if (g.mode === 'race') { const r = el('div', 'ladder'), lv = x.lv ?? 0; LADDER.forEach((i, k) => { const d = el('div', k < lv ? 'did' : k === lv ? 'now' : ''); d.append(img(i)); if (k === lv) { const p = el('p'); for (let q = 0; q < (k === LADDER.length - 1 ? 1 : PER_GUN); q++) p.append(el('i', q < (x.n ?? 0) ? 'on' : '')); d.append(p); } if (lead && (lead.hero!.lv ?? 0) === k) d.append(el('u', '', '')); r.append(d); }); box.replaceChildren(r, el('span', 'sub', clock(Math.ceil(g.clock)) + '  ·  ' + ( lv === LADDER.length - 1 ? 'One knife kill wins it' : lead && (lead.hero!.lv ?? 0) > lv ? `${lead.hero!.name} leads with the ${WEAPONS[LADDER[lead.hero!.lv ?? 0]].name.toLowerCase()}` : 'You are in front'))); }
  else if (g.mode === 'last') box.replaceChildren(big(String(up), 'left'), big(g.clock > 900 ? '0:00' : clock(Math.ceil(g.clock)), danger ? 'Get back inside!' : g.moving ? 'Ring closing' : 'Ring closes in', danger ? 'bad' : g.moving ? 'warn' : ''));
  else { const l = big('', 'lives'); for (let i = 0; i < LIVES; i++) l.firstChild!.appendChild(el('i', i < g.lives ? 'heart' : 'heart off')); box.replaceChildren(big(`${Math.max(1, g.wave)}/${WAVES}`, 'Wave'), big(String(g.left), 'bugs left'), ...(g.clock > 0 && g.wave < WAVES ? [big(clock(Math.ceil(g.clock)), 'next wave', g.clock < 15 ? 'warn' : '')] : []), l); }
}
/** The keys, for the first seconds of a match. */
function hint() { const t = $('#todo'); if (warT > 11) { if (t.firstChild) t.replaceChildren(); t.dataset.k = ''; return; } if (t.dataset.k === 'q' + sim.mode) return; t.dataset.k = 'q' + sim.mode; const p = el('p', 'tips'); for (const [k, v] of [['Click', 'shoot'], ['F', sim.mode === 'horde' ? 'gun butt, or ride' : 'gun butt'], ...(sim.mode === 'race' ? [] : [['G', 'grenade']]), ['X', 'roll'], ['C', 'crouch'], ['J K L', 'salute, cheer, dance']]) { const d = el('span'); k.split(' ').forEach((q) => d.append(el('kbd', '', q), ' ')); d.append(v); p.append(d); } t.replaceChildren(p); }

// ---- first steps, shown until each is done once
let todoI = 0; const todos: [string, string][] = [['W A S D', 'to move, mouse to aim'], ['Click', 'to fire. 1 2 3 change weapon'], ['4', 'to recruit riflemen'], ['E', 'sends your army where you aim'], ['Tab', 'opens the command view'], ['Z', 'places a Barracks near your base, for 200 plastic. It unlocks recruits']], ORDER = [0, 1, 3, 4, 5, 2], did = new Set<number>();
function done(i: number) { if (todoI < 99) did.add(i); }
/** After the first steps: the most useful thing to do next, and how close it is. */
function next(h: Body): { k: string; t: string; f: number } | null {
  const a = sim.armies[h.team], c = Math.floor(a.cash), has = (k: K) => sim.hasBuilding(h.team, k), save_ = (b: typeof BUILDINGS[number], why: string) => c >= b.cost ? { k: b.key, t: `Build the ${b.name} near your base. ${why}`, f: 1 } : { k: '', t: `Save for the ${b.name}: ${c} of ${b.cost} plastic`, f: c / b.cost };
  if (h.dead || command) return null; if (h.hp < 55 && !me.ride) { let kd = 1e9; KITS.forEach((q, i) => { if (!(sim.kits[i] > 0)) kd = Math.min(kd, Math.hypot(q.x - me.x, q.z - me.z)); }); if (kd < 60) return { k: '', t: `Health kit ${Math.round(kd / 5) * 5} m away. The hearts on the map`, f: h.hp / 100 }; } if (!has(K.Barracks)) return save_(BUILDINGS[0], 'It unlocks recruits.');
  const lost = sim.points.findIndex((p) => p.owner === h.team && p.hot > 0 && Math.abs(p.v) < 0.7); if (lost >= 0) return { k: '', t: `Defend ${POINTS[lost].name}. It is slipping away`, f: Math.abs(sim.points[lost].v) };
  if (sim.supply(h.team) < 8) return c >= RECRUITS[0].cost ? { k: '4', t: 'Recruit riflemen. Your army is thin', f: 1 } : { k: '', t: `Save for riflemen: ${c} of ${RECRUITS[0].cost} plastic`, f: c / RECRUITS[0].cost };
  if (sim.owned(h.team) <= POINTS.length / 2) { let bi = -1, bd = 1e9; POINTS.forEach((p, i) => { const d = Math.hypot(p.x - me.x, p.z - me.z); if (sim.points[i].owner !== h.team && d < bd) { bd = d; bi = i; } }); if (bi >= 0) return { k: '', t: `Take ${POINTS[bi].name}, ${Math.round(bd / 5) * 5} m away`, f: -1 }; }
  if (!has(K.Armory)) return save_(BUILDINGS[1], 'It unlocks tanks.'); if (!has(K.Helipad)) return save_(BUILDINGS[2], 'It unlocks helicopters.'); return null;
}
let nextT = 0;
function coach(t: HTMLElement) {
  const n = performance.now(); if (n < nextT) return; nextT = n + 400; const h = hero(), g = h ? next(h) : null, id = g ? g.k + g.t.replace(/\d+/g, '') : ''; if (!g) { if (t.firstChild) t.replaceChildren(); t.dataset.k = ''; return; }
  if (t.dataset.k !== id || !t.firstChild) { t.dataset.k = id; const p = el('p'); p.append(el('small', '', 'Next'), ...(g.k ? [el('kbd', '', g.k), ' '] : []), el('span'), ...(g.f >= 0 ? [(() => { const u = el('u'); u.append(el('i')); return u; })()] : [])); t.replaceChildren(p); }
  txt(t.querySelector('span')!, g.t); const i = t.querySelector('u i') as HTMLElement | null; if (i) css(i, 'width', `${Math.round(Math.min(1, g.f) * 100)}%`);
}
function todo() { const t = $('#todo'); if (todoI >= 99) return coach(t); if (sim.hasBuilding(hero()?.team ?? 0, K.Barracks)) done(5); const key = [...did].join(); if (t.dataset.k === key && t.firstChild) return; t.dataset.k = key; const i = ORDER.find((j) => !did.has(j)) ?? -1, p = el('p'); if (i >= 0) { todos[i][0].split(' ').forEach((x) => p.append(el('kbd', '', x), ' ')); p.append(todos[i][1]); } else p.append('Ready. Take the garden.'); t.replaceChildren(p); if (did.size === todos.length) { store.set('taught', 1); setTimeout(() => (todoI = 99), 1500); } }

// ---- the HUD
const marks: HTMLElement[] = [], pts: HTMLElement[] = [], items: HTMLElement[] = [], bldgBtns: HTMLElement[] = []; let pics: string[] = [], cashWas = 0, hpWas = 1; let cash!: HTMLElement, bunkerBtn!: HTMLElement, mineBtn!: HTMLElement; const css = (e: HTMLElement, k: string, v: string) => { if (e.style.getPropertyValue(k) !== v) e.style.setProperty(k, v); }, txt = (e: Element, v: string) => { if (e.textContent !== v) e.textContent = v; };
function rebuildPointsHud() {
  $('#pts').replaceChildren();
  pts.length = 0;
  for (const m of marks) m.remove();
  marks.length = 0;
  POINTS.forEach((_, i) => {
    const p = el('div', 'pt');
    p.append(el('i'), el('b', '', 'ABCDEF'[i]));
    $('#pts').append(p);
    pts.push(p);
    const m = el('div', 'mk');
    m.append(el('b', '', 'ABCDEF'[i]), el('span'));
    $('#marks').append(m);
    marks.push(m);
  });
}
function buildHud(icons: string[]) {
  pics = icons; const fc = el('img') as HTMLImageElement; fc.src = icons[14]; fc.alt = ''; $('#face').append(fc);
  rebuildPointsHud();
  // three named trays; a tray only holds what can be used now, so the bar grows with the army
  const tray = (id: string, t: string) => { const g = el('div', 'tray'), k = el('div', 'its'); g.id = id; g.append(el('h6', '', t), k); $('#bar').append(g); return k; }, card = (im: string, key: string, cost: number, name: string, tip: string, cls = '') => { const d = el('div', 'it' + cls), i = el('img') as HTMLImageElement; i.src = im; i.alt = ''; d.title = tip; d.append(i, el('kbd', '', key), el('em', '', cost ? String(cost) : ''), el('span', '', name)); return d; };
  const tw = tray('t-w', 'Your weapon'); WEAPONS.forEach((q, i) => { const d = card(icons[WPIC[i]], ['1', '2', '3', 'T', 'V', '', '', ''][i], WEAPON_COSTS[i] ?? 0, q.name === 'Flamethrower' ? 'Flamer' : q.name, i ? 'Buy it once, near your base' : 'Always yours'); tw.append(d); items.push(d); });
  mineBtn = card(icons[18], 'B', MINE_COST, 'Mine', 'Set it at your feet. It goes off under the enemy'); mineBtn.onclick = () => { if (live()) act({ t: 'mine' }); }; tw.append(mineBtn);
  cash = el('div'); cash.id = 'cash'; cash.append(el('b'), el('span', '', 'plastic'), el('span')); $('#bar').append(cash);
  const tr = tray('t-r', 'Call soldiers'); RECRUITS.forEach((q, i) => { const d = card(icons[i + 3], String(i + 4), q.cost, q.name === 'Helicopter' ? 'Copter' : q.name, q.tip); d.insertBefore(el('s'), d.lastChild); d.onclick = () => { if (!live()) return; snd.start(); act({ t: 'buy', i }); done(2); }; tr.append(d); items.push(d); });
  const tb = tray('t-b', 'Build'); BUILDINGS.forEach((b, i) => { const d = card(icons[8 + i], b.key, b.cost, b.name, b.tip, ' b'); d.onclick = () => { if (!live()) return; snd.start(); setPlacing(placingKind === b.k ? null : b.k); }; tb.append(d); bldgBtns.push(d); });
  bunkerBtn = card(icons[7], '8', BUNKER_COST, 'Bunker', 'A machine gun nest. Goes near your base or a point you hold'); bunkerBtn.onclick = () => { if (!live()) return; snd.start(); setPlacing(placingKind === K.Bunker ? null : K.Bunker); }; tb.append(bunkerBtn);
}
const show = (e: HTMLElement, on: boolean) => { if (e.hidden === on) e.hidden = !on; };
const tags = new Map<number, HTMLElement>(); let mapT = 0;
function drawHud(h: Body, dt: number) {
  const quick = !!sim.rules; show($('#score'), quick); if (quick) drawScore(h); for (const m of marks) if (quick) css(m, 'display', 'none');
  const x = h.hero!, team = h.team, a = sim.armies[team]; $('#top').querySelectorAll<HTMLElement>('.side').forEach((s, t) => { txt(s.children[0], String(Math.ceil(sim.armies[t].tickets))); txt(s.children[1], ARMY[t] + (t === team ? ' (you)' : '')); css(s.querySelector('i')!, 'width', `${((sim.armies[t].tickets / TICKETS) * 100).toFixed(1)}%`); });
  if (!quick) sim.points.forEach((p, i) => { if (!pts[i] || !marks[i]) return; const c = `pt own${p.owner}${p.hot > 0 ? ' hot' : ''}`; if (pts[i].className !== c) pts[i].className = c; const f = pts[i].children[0] as HTMLElement; css(f, 'height', `${Math.round(Math.abs(p.v) * 100)}%`); css(f, 'background', COLORS[p.v >= 0 ? 0 : 1]); const s = view.screen(POINTS[i].x, ground(POINTS[i].x, POINTS[i].z) + (command ? 2 : 12.5), POINTS[i].z), m = marks[i], vis = s.on && s.x > 20 && s.x < innerWidth - 20 && s.y > 60 && s.y < innerHeight - 110; css(m, 'display', vis ? 'block' : 'none'); if (vis) { m.style.transform = `translate(${s.x | 0}px,${s.y | 0}px)`; m.className = 'mk t' + p.owner; txt(m.children[1], command ? (currentMap.points[i]?.name || 'Point ' + 'ABCDEF'[i]) : `${Math.round(Math.hypot(POINTS[i].x - me.x, POINTS[i].z - me.z))} m`); } });
  const hold = sim.armies.findIndex((q) => q.hold > 0); txt($('#hold'), hold >= 0 ? `${ARMY[hold]} has total control: ${Math.ceil(CONTROL_TIME - sim.armies[hold].hold)}` : quick ? '' : clock(WAR_TIME - sim.t)); if (!quick) $('#hold').classList.toggle('warn', WAR_TIME - sim.t < 30);
  const at = quick ? -1 : POINTS.findIndex((p) => Math.hypot(p.x - me.x, p.z - me.z) < CAP_R), cp = $('#cap'); css(cp, 'opacity', at >= 0 && hold < 0 && !h.dead && !command ? '1' : '0'); if (at >= 0) { const p = sim.points[at], i = cp.querySelector('i') as HTMLElement, mine = team ? -p.v : p.v, pname = currentMap.points[at]?.name || 'Point ' + 'ABCDEF'[at]; txt(cp.children[0], me.ride ? 'Climb out to capture' : p.owner === team && mine >= 1 ? `${pname} is ours` : mine < 0 ? `Driving them out of ${pname}` : `Capturing ${pname}`); css(i, 'width', `${Math.round(Math.abs(p.v) * 100)}%`); css(i, 'background', COLORS[p.v >= 0 ? 0 : 1]); }
  const ru = sim.bodies.get(me.ride), saddle = ru && isMount(ru.k) ? ru : undefined, u = saddle ? undefined : ru, hp = u ? u.hp / DEFS[u.k].hp : h.hp / 100; css($('#hp').children[0] as HTMLElement, 'width', `${Math.round(hp * 100)}%`); $('#hp').classList.toggle('low', hp < 0.35); const fa = $('#face'); if (fa.classList.toggle('b', team === 1), fa.dataset.t !== String(team)) { fa.dataset.t = String(team); (fa.firstChild as HTMLImageElement).src = pics[14 + team]; } fa.classList.toggle('low', hp < 0.35 && !h.dead); if (hp < hpWas - 0.02) again(fa, 'ouch'); hpWas = hp; $('#cash').classList.toggle('up', a.cash > cashWas + 2); cashWas = a.cash; txt($('#hp').children[1], u ? `${DEFS[u.k].name} ${Math.ceil(u.hp)}` : String(Math.ceil(h.hp))); css($('#vig'), 'opacity', String(Math.max(0, Math.min(0.75, (0.5 - hp) * 1.5)).toFixed(2))); if (h.hp > lastHp + 50) $('#dirs').replaceChildren(); lastHp = h.hp;
  const full = WEAPONS[w].mag, load = u ? (cool > 0.12 ? 0 : 1) : reload > 0 ? 1 - reload / WEAPONS[w].reload : mag[w] / full, dry = !u && reload <= 0 && full > 1 && load <= 0.27; $('#gun').classList.toggle('busy', u ? cool > 0.12 : reload > 0); txt($('#gun').children[0], u ? (cool > 0.12 ? 'Loading' : 'Ready') : reload > 0 ? 'Loading' : w === KNIFE ? 'Stab' : String(mag[w])); txt($('#gun').children[1], u || reload > 0 || w === KNIFE ? '' : `/ ${full}`); txt($('#gun').children[2], u ? (u.k === K.Tank ? 'Cannon' : 'Minigun') : w === 2 ? 'Flamer' : WEAPONS[w].name); css($('#clip').firstChild as HTMLElement, 'width', `${Math.round(load * 100)}%`); $('#clip').classList.toggle('low', dry); txt($('#ammo'), u || w === KNIFE ? '' : dry ? 'R to reload' : reload > 0 ? '' : '∞ ammo'); txt($('#nade'), u ? (u.k === K.Heli ? (nadeCd > 0 ? 'Rockets loading' : 'Right click: rockets') : 'F to climb out') : sim.mode === 'race' ? 'F: gun butt' : nadeCd > 0 ? `Grenade in ${Math.ceil(nadeCd)}` : 'G: grenade');
  const hasBarracks = sim.hasBuilding(team, K.Barracks), nearBase = Math.hypot(me.x - BASES[team].x, me.z - BASES[team].z) <= BASE_BUILD_R;
  if (quick) { const g = myGuns(); show($('#t-w'), g.length > 1); WEAPONS.forEach((_, i) => { const e = items[i], k = g.indexOf(i); show(e, k >= 0); e.classList.toggle('on', i === w); e.classList.remove('no'); if (k >= 0) { css(e, 'order', String(k)); txt(e.querySelector('kbd')!, String(k + 1)); txt(e.querySelector('em')!, ''); } }); } else show($('#t-w'), true);
  if (!quick) WEAPONS.forEach((_, i) => { const e = items[i], owned = !!(x.owns & (1 << i)); e.classList.toggle('on', i === w && !u); e.classList.toggle('no', !owned && (!hasBarracks || !nearBase || a.cash < WEAPON_COSTS[i])); const em = e.querySelector('em'); if (em) txt(em, owned ? '' : String(WEAPON_COSTS[i])); css(e, 'order', '0'); txt(e.querySelector('kbd')!, ['1', '2', '3', 'T', 'V', '', '', ''][i]); show(e, owned || (i < WEAPON_COSTS.length && hasBarracks && nearBase)); });
  const laid = sim.mines.filter((q) => q.by === h.id).length; show(mineBtn, hasBarracks); mineBtn.classList.toggle('no', a.cash < MINE_COST || laid >= MINE_MAX); txt(mineBtn.querySelector('em')!, laid ? `${laid}/${MINE_MAX}` : String(MINE_COST)); const sc = !u && !h.dead && w === 4 && me.ads > 0.6; $('#scope').classList.toggle('on', sc); if (sc) $('#cross').style.display = 'none';
  const sup = sim.supply(team); RECRUITS.forEach((r, i) => { const e = items[i + WEAPONS.length], q = a.queue.filter((z) => z.i === i), unlocked = sim.hasBuilding(team, r.req); e.classList.toggle('no', !unlocked || a.cash < r.cost || sup + r.supply * r.n > SUPPLY_CAP); css(e.querySelector('s')!, 'height', a.queue[0]?.i === i ? `${Math.round((1 - a.queue[0].t / r.time) * 100)}%` : '0%'); txt(e.querySelector('em')!, q.length ? `×${q.length}` : String(r.cost)); show(e, unlocked || q.length > 0); }); show($('#t-r'), RECRUITS.some((r) => sim.hasBuilding(team, r.req))); txt(cash.children[0], String(Math.floor(a.cash))); txt(cash.children[2], `Army ${sup} of ${SUPPLY_CAP}`);
  // a card hops once when it becomes affordable
  for (const e of [...items, bunkerBtn, ...bldgBtns]) { const off = e.classList.contains('no'); if (e.dataset.off === '1' && !off) again(e, 'can'); e.dataset.off = off ? '1' : '0'; }
  bunkerBtn.classList.toggle('on', placingKind === K.Bunker); bunkerBtn.classList.toggle('no', a.cash < BUNKER_COST || sup + BUNKER_SUPPLY > SUPPLY_CAP); txt(bunkerBtn.querySelector('em')!, String(BUNKER_COST));
  BUILDINGS.forEach((b, i) => { const built = sim.hasBuilding(team, b.k), e = bldgBtns[i]; e.classList.toggle('on', placingKind === b.k); e.classList.toggle('no', a.cash < b.cost); show(e, !built && (i === 0 || hasBarracks)); }); show(bunkerBtn, hasBarracks);
  const placeLabel = placingKind !== null ? (placingKind === K.Bunker ? `MG Bunker (${BUNKER_COST} plastic)` : `${DEFS[placingKind].name} (${BUILDINGS.find((b) => b.k === placingKind)?.cost ?? 0} plastic) near base`) : '';
  const placeTip = placingKind !== null ? (buildPos && !buildPos.valid ? `${buildPos.why} · Q/E or Wheel to rotate · Right-click to cancel` : `Click to build ${placeLabel} · Q/E or Wheel to rotate · Right-click to cancel`) : '';
  const freeOne = loose(), near = !ru && !h.dead && placingKind === null ? [...sim.bodies.values()].find((b) => b.team === team && isVehicle(b.k) && !b.driver && Math.hypot(b.x - me.x, b.z - me.z) < 9) : undefined; const pr = $('#prompt'), want = placingKind !== null ? `P|${placeTip}` : saddle ? `R|${saddle.k}|${Math.ceil(saddle.hp / 10)}|${Math.round((breath / (saddle.k === K.Lady ? BREATH * 6 : BREATH)) * 24)}|${puffed}` : freeOne ? `F|to ride the ${DEFS[freeOne.k].name.toLowerCase()}` : near ? `F|to take the ${DEFS[near.k].name.toLowerCase()}` : ''; if (pr.dataset.k !== want) { pr.dataset.k = want; pr.classList.toggle('mount', !!saddle); if (saddle) { const lady = saddle.k === K.Lady, meter = (n: string, v: number, c: string) => { const d = el('div', 'meter ' + c), i = el('i'); i.style.width = `${Math.round(Math.max(0, Math.min(1, v)) * 100)}%`; d.append(el('span', '', n), i); return d; }, keysRow = el('p'); for (const [k, v] of lady ? [['Space', 'up'], ['C', 'down'], ['F', 'jump off']] : [['Shift', 'charge'], ['F', 'jump off']]) keysRow.append(el('kbd', '', k), ' ' + v + ' '); pr.replaceChildren(meter(DEFS[saddle.k].name, saddle.hp / DEFS[saddle.k].hp, 'life'), meter(puffed ? 'Out of breath' : 'Breath', breath / (lady ? BREATH * 6 : BREATH), puffed ? 'out' : 'breath'), keysRow); } else pr.replaceChildren(...(placingKind !== null ? [placeTip] : want ? [el('kbd', '', 'F'), ' ' + want.slice(2)] : [])); }
  const dead = h.dead; css($('#dead'), 'display', dead ? 'block' : 'none'); if (dead) { txt($('#dead').children[1], slain); txt($('#dead').children[2], sim.mode === 'last' ? `You came ${nth(x.place || 1)} of ${sim.heroes().length}` : `Back in ${Math.max(1, Math.ceil(Math.min(RESPAWN, x.down)))}`); } const cr = $('#cross'); css(cr, 'display', dead || over || $('#scope').classList.contains('on') ? 'none' : ''); cr.className = pick?.id ? 'foe' : pick?.friend ? 'friend' : ''; css(cr, '--s', `${(4 + spread * 9 + (me.moving ? 3 : 0) - me.ads * 3).toFixed(1)}px`);
  hitT -= dt; css($('#hit'), 'opacity', hitT > 0 ? '1' : '0'); for (const i of [...$('#dirs').children] as HTMLElement[]) { const t = +i.dataset.t! - dt; if (t <= 0) { i.remove(); continue; } i.dataset.t = String(t); i.style.opacity = String(Math.min(1, t * 2)); i.style.transform = `rotate(${me.yaw - +i.dataset.a!}rad)`; } if (mouse.drag) { const b = $('#box').style; b.display = 'block'; b.left = Math.min(mouse.x, mouse.sx) + 'px'; b.top = Math.min(mouse.y, mouse.sy) + 'px'; b.width = Math.abs(mouse.x - mouse.sx) + 'px'; b.height = Math.abs(mouse.y - mouse.sy) + 'px'; }
  if (command) txt($('#cmdtip'), placingKind !== null ? placeTip : sel.size ? `${sel.size} selected. Right click sends them` : 'Drag to select. Right click sends the whole army. Tab returns'); txt($('#net'), net.role === 'solo' ? '' : `${net.role === 'host' ? 'Hosting' : 'Joined'} ${net.code} · ${sim.heroes().filter((q) => !q.hero!.bot).length} of 4`);
  for (const q of sim.heroes()) { if (q.id === me.id || q.team !== team || q.hero!.bot) continue; let t = tags.get(q.id); if (!t) { t = el('div', 'mk nm', q.hero!.name); $('#marks').append(t); tags.set(q.id, t); } const d = view.disp.get(q.id), s = d ? view.screen(d.x, d.y + 2.8, d.z) : null; css(t, 'display', s?.on && !q.dead ? 'block' : 'none'); if (s) t.style.transform = `translate(${s.x | 0}px,${s.y | 0}px)`; } for (const [id, t] of tags) if (!sim.bodies.has(id)) { t.remove(); tags.delete(id); }
  if ((mapT -= dt) > 0) return; mapT = 0.1; const c = ($('#map') as HTMLCanvasElement).getContext('2d')!, S = 400, Z = sim.rules?.hard ? 54 : EDGE, m = (v: number) => (v / (Z * 2) + 0.5) * S, B0 = m(-EDGE), B1 = m(EDGE) - B0; c.drawImage(view.mapImg, B0, B0, B1, B1); if (!quick && NESTS) for (let i = 0; i < HILLS.length; i++) { const b = [...sim.bodies.values()].find((q) => q.k === K.Hill && Math.hypot(q.x - HILLS[i].x, q.z - HILLS[i].z) < 4); if (b) { c.fillStyle = '#7a3a1c'; c.beginPath(); c.moveTo(m(HILLS[i].x), m(HILLS[i].z) - 12); c.lineTo(m(HILLS[i].x) + 13, m(HILLS[i].z) + 9); c.lineTo(m(HILLS[i].x) - 13, m(HILLS[i].z) + 9); c.fill(); } } if (!quick) BASES.forEach((b, t) => { c.fillStyle = COLORS[t]; c.fillRect(m(b.x) - 11, m(b.z) - 11, 22, 22); });
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = "22px 'Black Ops One'"; if (sim.rules) { const g = sim.rules, k = S / (Z * 2); c.fillStyle = g.hard ? '#0a1a10b0' : '#a5200a70'; c.beginPath(); c.rect(0, 0, S, S); c.moveTo(m(g.zone.x) + g.zone.r * k, m(g.zone.z)); c.arc(m(g.zone.x), m(g.zone.z), g.zone.r * k, 0, Math.PI * 2); c.fill('evenodd'); c.strokeStyle = g.hard ? '#ffc93d' : '#ff6a3a'; c.lineWidth = 4; c.beginPath(); c.arc(m(g.zone.x), m(g.zone.z), g.zone.r * k, 0, 7); c.stroke(); if (!g.hard) { c.strokeStyle = '#fff'; c.lineWidth = 3; c.setLineDash([9, 7]); c.beginPath(); c.arc(m(g.next.x), m(g.next.z), Math.max(2, g.next.r * k), 0, 7); c.stroke(); c.setLineDash([]); } for (const l of g.loot) { c.fillStyle = '#ffd84a'; c.fillRect(m(l.x) - 3.5, m(l.z) - 3.5, 7, 7); } } if (!quick) POINTS.forEach((p, i) => { const o = sim.points[i].owner; c.fillStyle = o >= 0 ? COLORS[o] : '#efe8d2'; c.beginPath(); c.arc(m(p.x), m(p.z), 17, 0, 7); c.fill(); c.strokeStyle = '#10281a'; c.lineWidth = 3; c.stroke(); c.fillStyle = '#10281a'; c.fillText('ABCDEF'[i], m(p.x), m(p.z) + 1); });
  for (const b of sim.bodies.values()) { if (b.dead || b.k !== K.Bunker) continue; if (b.team !== team && b.team < 2 && !seen(b, team)) continue; const bx = m(b.x), bz = m(b.z), ang = Math.PI / 2 - b.yaw, rad = (DEFS[K.Bunker].range / (EDGE * 2)) * S; c.fillStyle = b.team === 0 ? 'rgba(63,134,255,0.22)' : 'rgba(255,154,43,0.22)'; c.beginPath(); c.moveTo(bx, bz); c.arc(bx, bz, rad, ang - BUNKER_ARC, ang + BUNKER_ARC); c.closePath(); c.fill(); }
  for (const b of sim.bodies.values()) { if (b.dead || b.k === K.Hill || b.id === me.id || b.hero?.ride) continue; if (b.team === 3) { const x = m(b.x), z = m(b.z); c.fillStyle = '#ffc93d'; c.strokeStyle = '#10281a'; c.lineWidth = 3; c.beginPath(); c.moveTo(x, z - 10); c.lineTo(x + 9, z); c.lineTo(x, z + 10); c.lineTo(x - 9, z); c.closePath(); c.stroke(); c.fill(); continue; } if (isMount(b.k)) continue; if (b.team !== team && b.team < 2 && !seen(b, team)) continue; if (isBuilding(b.k)) { const bx = m(b.x), bz = m(b.z), r = 7.5; c.fillStyle = COLORS[b.team]; c.strokeStyle = '#fff'; c.lineWidth = 2.5; c.fillRect(bx - r, bz - r, r * 2, r * 2); c.strokeRect(bx - r, bz - r, r * 2, r * 2); c.fillStyle = '#fff'; c.beginPath(); c.arc(bx, bz, 2.2, 0, 7); c.fill(); continue; } if (b.k === K.Bunker) { c.save(); c.translate(m(b.x), m(b.z)); c.rotate(Math.PI / 4); c.fillStyle = COLORS[b.team]; c.strokeStyle = '#10281a'; c.lineWidth = 2.5; c.beginPath(); c.rect(-6, -6, 12, 12); c.fill(); c.stroke(); c.restore(); continue; } const r = isVehicle(b.k) ? 7 : b.team === 2 ? 3 : 4.5; c.fillStyle = b.team === 2 ? '#8e2213' : COLORS[b.team]; c.strokeStyle = sel.has(b.id) ? '#fff' : '#10281a'; c.lineWidth = 2; c.beginPath(); if (isVehicle(b.k)) c.rect(m(b.x) - r, m(b.z) - r, r * 2, r * 2); else c.arc(m(b.x), m(b.z), r, 0, 7); c.stroke(); c.fill(); }
  KITS.forEach((q, i) => { if (sim.kits[i] > 0) return; const x = m(q.x), y = m(q.z); c.fillStyle = '#ff5a6e'; c.strokeStyle = '#fff'; c.lineWidth = 2.5; c.beginPath(); c.moveTo(x, y + 8); c.bezierCurveTo(x - 15, y - 3, x - 6, y - 12, x, y - 4); c.bezierCurveTo(x + 6, y - 12, x + 15, y - 3, x, y + 8); c.stroke(); c.fill(); });
  for (const q of alerts) { c.strokeStyle = '#ff4a30'; c.lineWidth = 5; c.beginPath(); c.arc(m(q.x), m(q.z), 20 + ((q.t * 1.6) % 1) * 22, 0, 7); c.stroke(); } c.save(); c.translate(m(me.x), m(me.z)); c.rotate(Math.PI - me.yaw); c.fillStyle = '#fff'; c.strokeStyle = '#10281a'; c.lineWidth = 3; c.beginPath(); c.moveTo(0, -14); c.lineTo(9, 10); c.lineTo(0, 5); c.lineTo(-9, 10); c.closePath(); c.stroke(); c.fill(); c.restore(); if (command) { c.strokeStyle = '#fff'; c.lineWidth = 2; const r = view.cmd.h * 0.55; c.strokeRect(m(view.cmd.x - r * 1.5), m(view.cmd.z - r), (r * 3 * S) / EDGE / 2, (r * 2 * S) / EDGE / 2); }
}
/** The enemy is only on the map while somebody of ours is close enough to see them. */
const seen = (b: Body, team: number) => { for (const q of sim.bodies.values()) if (q.team === team && !q.dead && Math.hypot(q.x - b.x, q.z - b.z) < (flies(b.k) ? 55 : 42)) return true; return false; };

// ---- the clock
const snapshotOut = () => { if (net.role === 'host' && net.count) { net.send(sim.snapshot(out)); } out = []; };
function tick(dt: number) { if (net.role === 'client') return; acc = Math.min(acc + dt, 0.25); while (acc >= 1 / 30) { acc -= 1 / 30; sim.step(1 / 30); if (sim.ev.length) { const ev = sim.ev; sim.ev = []; if (mode === 'play') { heard(ev); out.push(...ev); } view.events(sim, ev, mode === 'play' ? me.id : -1); } } if ((sendT += dt) >= 1 / 15) { sendT = 0; if (mode === 'play') snapshotOut(); } }
let ready = false;
/** A paused picture does not move, so it is drawn four times a second and the machine rests. */
let still = 0; addEventListener('resize', () => { still = 0; });
function frame(now: number) {
  requestAnimationFrame(frame); const raw = now - last, dt = Math.min(0.05, Math.max(0.001, raw / 1000)); last = now; const halt = (paused || hostPaused) && net.role === 'solo' && mode === 'play';
  if (!halt) tick(Math.min(0.25, raw / 1000)); const h = mode === 'play' ? hero() : undefined;
  if (h) { if (!halt) { pick = command || h.dead ? null : view.pick(sim, me, h.team); body(h, dt); } if (command) { const s = view.cmd.h * 0.9 * dt, c = view.cmd; let dx = 0, dz = 0; if (keys.has('KeyW') || keys.has('ArrowUp') || mouse.y < 8) dz--; if (keys.has('KeyS') || keys.has('ArrowDown') || mouse.y > innerHeight - 8) dz++; if (keys.has('KeyA') || keys.has('ArrowLeft') || mouse.x < 8) dx--; if (keys.has('KeyD') || keys.has('ArrowRight') || mouse.x > innerWidth - 8) dx++; c.x = Math.max(-100, Math.min(100, c.x + dx * s)); c.z = Math.max(-100, Math.min(100, c.z + dz * s)); for (const id of sel) if (!sim.bodies.has(id)) sel.delete(id); } warT += dt; }
  if (h && h.dead && placingKind !== null) setPlacing(null);
  if (h && live() && placingKind !== null && !h.dead) {
    const rawG = command ? view.groundAt(mouse.x, mouse.y) : (view.groundAt(innerWidth / 2, innerHeight / 2) ?? { x: me.x + Math.sin(me.yaw) * 14, z: me.z + Math.cos(me.yaw) * 14 });
    if (rawG) { const gx = Math.max(-EDGE + 5, Math.min(EDGE - 5, rawG.x)), gz = Math.max(-EDGE + 5, Math.min(EDGE - 5, rawG.z)), why = placingKind === K.Bunker ? sim.canPlaceBunker(h.team, gx, gz) : sim.canPlaceBuilding(h.team, placingKind, gx, gz); buildPos = { x: gx, z: gz, valid: !why, why }; view.setBuildPreview({ k: placingKind, x: gx, z: gz, yaw: buildYaw, valid: !why, base: BASES[h.team] }); }
    else { buildPos = null; view.setBuildPreview(null); }
  } else { buildPos = null; view.setBuildPreview(null); }
  if (net.role === 'host' && lobby.pub && (mode === 'lobby' || mode === 'play') && (announceTimer -= dt) <= 0) { announceTimer = 45; announceLobby(mode === 'lobby' ? 'waiting' : 'playing'); }
  if (h && h.team !== side) redress(h.team); if (!halt || (still -= raw) <= 0) { still = halt ? 250 : 0; view.update(sim, halt ? 0.0001 : dt, h ? me : null, mode !== 'play' || !h ? 'title' : command ? 'command' : 'play', sel); } if (!halt) view.adapt(raw); if (mode !== 'play' && !menu.inert) view.ahead(MAP_IDS);
  if (h) { drawHud(h, dt); if (sim.rules) hint(); else todo(); } if (toastT > 0 && (toastT -= dt) <= 0) $('#toast').style.opacity = '0'; if (banT > 0 && (banT -= dt) <= 0) $('#banner').style.opacity = '0'; for (let i = alerts.length - 1; i >= 0; i--) if ((alerts[i].t -= dt) <= 0) alerts.splice(i, 1);
  if (mode === 'play' && sim.winner >= 0 && !over) { if (overT <= 0) overT = sim.rules ? 4.4 : 1.6; if ((overT -= dt) <= 0) results(); } if (mode !== 'play' && (sim.winner >= 0 || sim.rules)) { sim = new Sim(set.level, currentMap.id); sim.staff(); }
  let chop = 0, heat = 0, tankVol = h && sim.bodies.get(me.ride)?.k === K.Tank ? 0.85 : 0, tankMove = tankVol > 0 ? me.moving : false; const ear = view.cam.position; for (const b of sim.bodies.values()) { const d = Math.hypot(b.x - ear.x, b.z - ear.z); if (b.k === K.Heli) chop = Math.max(chop, 1 - d / 55); if (b.k === K.Tank && !b.dead && !(h && b.id === me.ride)) { const tv = (1 - d / 42) * 0.55; if (tv > tankVol) { tankVol = tv; tankMove = b.moving; } } if (h && b.team !== h.team && !b.dead && b.team < 3 && b.k !== K.Hill && d < 45) heat += 0.12; }
  const active = mode === 'play' && !halt; snd.rotor(active ? Math.max(0, chop) : 0); snd.tank(active ? Math.max(0, tankVol) : 0, tankMove); snd.heat += (Math.min(1, heat) - snd.heat) * dt;
  const creekNear = hasCreek() ? Math.max(0, Math.min(1, 1 - Math.max(0, Math.abs(ear.x - 14 * Math.sin(ear.z * 0.045)) - 5) / 22)) : (wet(ear.x, ear.z) ? 0.35 : 0), rainLevel = view.weather === 'rain' ? 1 : 0; snd.ambience(creekNear, snd.heat, rainLevel, active);
  if (!ready) { ready = true; try { og.ready(); } catch { /* outside OpenGame */ } }
}
/** Pictures for the recruiting bar, taken of the real models. */
// a hidden tab stops drawing, so a worker keeps the war moving for the guests
function heartbeat() { let t = performance.now(), k1 = t; const beat = () => { const n = performance.now(); if (n - k1 > 1000) { k1 = n; net.tick(); } if (document.hidden && net.role === 'host' && mode === 'play') { tick((n - t) / 1000); last = n; } t = n; }; try { const k = new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),40)'], { type: 'text/javascript' }))); k.onmessage = beat; let fell = false; k.onerror = () => { if (!fell) { fell = true; setInterval(beat, 40); } }; } catch { setInterval(beat, 40); } }
/** The bar on the opening screen: the first part is the download, the rest is setting up. */
const boot = (f: number) => { const b = document.querySelector<HTMLElement>('#boot i'); if (b) b.style.width = `${Math.round(f * 100)}%`; };
/** Waits for the picture to be drawn. A hidden tab draws nothing, so it never waits long. */
const frames = (n: number) => Promise.race([(async () => { while (n-- > 0) await new Promise((ok) => requestAnimationFrame(ok)); })(), new Promise((ok) => setTimeout(ok, 1200))]);
async function start() {
  const m = activeMap(); setMap(m); sim = new Sim(set.level, m);
  const init = og.init(); try { view = new View($<HTMLCanvasElement>('#c')); } catch (e) { console.error(e); $('#boot')?.remove(); menu.textContent = ''; sheet(true, el('h2', '', 'This browser cannot draw the garden'), el('p', '', 'Plastic Jungle needs WebGL 2. Try a current version of Chrome, Edge, Firefox or Safari, with hardware acceleration on.')); return; }
  view.onFx = (n, x, y, z, v) => { const c = view.cam, d = Math.hypot(x - c.position.x, y - c.position.y, z - c.position.z), rt = new T.Vector3(1, 0, 0).applyQuaternion(c.quaternion), fall = n === 'boom' || n === 'cannon' ? 120 : n === 'whiz' || n === 'whistle' ? 40 : 75; snd.fx(n, n === 'deploy' ? (hero()?.team === v ? 1 : 0) : Math.max(0, 1 - d / fall), Math.max(-0.8, Math.min(0.8, ((x - c.position.x) * rt.x + (z - c.position.z) * rt.z) / Math.max(8, d))), v); };
  const warm = view.warm(); buildHud([...ICONS]); view.dress(set.look, 0); apply(); boot(0.75); menu.inert = true; pickMode(); await frames(2); // the graphics card prepares its materials while the war below gets going
  boot(0.82); sim.staff(); for (let i = 0; i < 1500; i++) { sim.step(1 / 30); sim.ev.length = 0; } snd.start(); boot(0.88); pickColour(); await frames(2); await warm; boot(0.95); requestAnimationFrame(frame); await frames(2); menu.inert = false; boot(1); title(); $('#boot')?.classList.add('gone'); setTimeout(() => $('#boot')?.remove(), 500); heartbeat(); setTimeout(() => redress(side), 700); $('#c').addEventListener('webglcontextlost', (e) => { e.preventDefault(); sheet(true, el('h2', '', 'The picture stopped'), el('p', '', 'The graphics driver reset. Reload to carry on.'), btn('Reload', () => location.reload(), '', 'go')); });
  addEventListener('pagehide', () => { if (net.role === 'host' && lobby.pub) announceLobby('closed'); net.bye(); }); document.addEventListener('visibilitychange', () => { if (document.hidden && net.role === 'solo' && live()) pause(); });
  try { await init; og.onPause((p) => { hostPaused = p; }); og.audio.onHostMute((m) => { snd.muted = m; snd.level(); }); } catch { /* standalone */ } const code = (() => { try { return og.invite.code; } catch { return null; } })() || new URLSearchParams(location.search).get('join'); if (code && /^[A-Z0-9]{4,6}$/.test(code) && mode === 'title') void online('join', code);
}
if (import.meta.env.DEV || location.search.includes('qa')) (window as any).qa = { get sim() { return sim; }, get view() { return view; }, me, net, snd, get mode() { return mode; }, get command() { return command; }, step: (s: number) => { for (let i = 0; i < s * 30; i++) { sim.step(1 / 30); sim.ev.length = 0; } } };
if (import.meta.env.DEV) (window as any).takeIcons = async () => (await import('./icons')).icons();
void start();
