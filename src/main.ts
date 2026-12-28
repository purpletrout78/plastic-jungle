import '@fontsource/black-ops-one'; import '@fontsource-variable/rubik'; import './style.css';
import { og } from '@opengamehq/sdk';
import * as T from 'three';
import { Sim, type Ev, type Body, isVehicle, flies, isBuilding } from './sim';
import { K, DEFS, RECRUITS, WEAPONS, WEAPON_COSTS, BUILDINGS, BASE_BUILD_R, NADE_CD, SUPPLY_CAP, TICKETS, CONTROL_TIME, CAP_R, LEVELS, ARMY, COLORS, RESPAWN, BUNKER_COST, BUNKER_SUPPLY, BUNKER_ARC } from './defs';
import { MAPS, currentMap, setMap, hasCreek, type MapId, POINTS, HILLS, BASES, EDGE, ground, collide, wet } from './map';
import { View, type Me, type Weather } from './view'; import { Net, MAX_GUESTS } from './net'; import { LobbyDirectory, type PublicLobby } from './lobby'; import { Sound } from './audio'; import { rigs } from './models';

const $ = <E extends HTMLElement = HTMLElement>(s: string) => document.querySelector(s) as E, menu = $('#menu'), hud = $('#hud');
const el = (t: string, c = '', x = '') => { const e = document.createElement(t); if (c) e.className = c; if (x) e.textContent = x; return e; };
const store = { get: (k: string) => { try { return JSON.parse(localStorage.getItem('pj-' + k) || 'null'); } catch { return null; } }, set: (k: string, v: unknown) => { try { localStorage.setItem('pj-' + k, JSON.stringify(v)); } catch { /* private window */ } } };
const WEATHERS: Weather[] = ['sunny', 'golden', 'rain'], WEATHER_NAMES = ['Sunny', 'Golden Hour', 'Rain'];
const set = { sens: 1, invert: false, vol: 0.8, music: 0.5, q: 2, weather: 0, calm: matchMedia('(prefers-reduced-motion: reduce)').matches, level: 1, coop: false, map: 'garden' as MapId, ...(store.get('set') || {}) }, save = () => store.set('set', set);
const activeWeather = (): Weather => WEATHERS[set.weather] || 'sunny';
const activeMap = (): MapId => (MAPS.some((m) => m.id === set.map) ? set.map : 'garden') as MapId;
const mapName = (id?: string) => MAPS.find((m) => m.id === id)?.name || 'Garden';
const snd = new Sound(), net = new Net(), lobbyDir = new LobbyDirectory(); let view: View;
interface LobbyPlayer { id: string; name: string; team: number; host: boolean }
let sim = new Sim(1), mode: 'title' | 'lobby' | 'play' = 'title', command = false, paused = false, hostPaused = false, pid = 'me', over = false, out: Ev[] = [], acc = 0, sendT = 0, poseT = 0, last = performance.now(), lastSp = -1, busy = '', warT = 0;
let lobby = { name: '', pub: true, code: '', weather: 'sunny' as Weather, map: 'garden' as MapId, players: [] as LobbyPlayer[] }, publicLobbies: PublicLobby[] = [], lobbiesLoading = false, announceTimer = 0, fetchGen = 0, srvListEl: HTMLElement | null = null, srvRefreshBtn: HTMLButtonElement | null = null;
let placingKind: K | null = null, buildYaw = 0, buildPos: { x: number; z: number; valid: boolean; why: string } | null = null;
const me: Me = { id: 0, x: 0, y: 0, z: 0, yaw: Math.PI / 2, pitch: -0.05, moving: false, ride: 0, ads: 0 }; let vx = 0, vz = 0, vy = 0, air = false, w = 0, mag = WEAPONS.map((q) => q.mag), reload = 0, cool = 0, nadeCd = 0, spread = 0, lastHp = 100, stepT = 0; const keys = new Set<string>(), mouse = { x: 0, y: 0, l: false, r: false, sx: 0, sy: 0, drag: false }, sel = new Set<number>();
let pick: ReturnType<View['pick']> | null = null; const nick = 'Sgt. ' + ['Button', 'Marble', 'Bramble', 'Thimble', 'Pebble', 'Clover', 'Biscuit', 'Nettle', 'Cricket', 'Acorn'][(Math.random() * 10) | 0], name = () => { try { return og.player.handle || nick; } catch { return nick; } };
const hero = () => sim.byPid(pid), host = () => net.role !== 'client';

// ---- doing things: here if this browser runs the war, by message if not
const act = (m: any) => { const h = hero(); if (!h) return; if (host()) command_(h, m); else net.send(m); };
function command_(h: Body, m: any) {
  const num = (v: any) => (Number.isFinite(v) ? +v : 0); if (m.t === 'f' && Array.isArray(m.d)) sim.fire(h, num(m.w) | 0, num(m.d[0]), num(m.d[1]), num(m.d[2]), num(m.i));
  else if (m.t === 'buy') { const r = sim.buy(h.team, num(m.i) | 0, h.id); tell(h, r ? { t: 'say', m: r, s: 'no' } : { t: 'say', m: '', s: 'buy' }); }
  else if (m.t === 'ord') sim.order(h.team, Array.isArray(m.ids) ? m.ids.slice(0, 150).map(num) : null, m.o === 'follow' ? 'follow' : 'go', num(m.x), num(m.z), h.id); else if (m.t === 'ride') sim.ride(h);
  else if (m.t === 'bunker') { const r = sim.placeBunker(h.team, num(m.x), num(m.z), num(m.yaw)); tell(h, r ? { t: 'say', m: r, s: 'no' } : { t: 'say', m: 'MG Bunker deployed', s: 'buy' }); }
  else if (m.t === 'buyw') { const wi = num(m.w) | 0; const r = sim.buyWeapon(h, wi); tell(h, r ? { t: 'say', m: r, s: 'no' } : { t: 'say', m: `${WEAPONS[wi]?.name || 'Weapon'} unlocked!`, s: 'buy', eq: wi }); }
  else if (m.t === 'build') { const k = num(m.k) as K; const r = sim.placeBuilding(h.team, k, num(m.x), num(m.z), num(m.yaw)); tell(h, r ? { t: 'say', m: r, s: 'no' } : { t: 'say', m: `${DEFS[k]?.name || 'Building'} built`, s: 'buy' }); }
}
const tell = (h: Body, m: any) => { if (h.hero!.pid === pid) hear(m); else net.send(m, h.hero!.pid); };
const hear = (m: any) => { if (m.m) toast(m.m); if (m.s) snd.fx(m.s); if (typeof m.eq === 'number' && m.eq >= 0 && m.eq < WEAPONS.length) { w = m.eq; reload = 0; cool = 0.25; } if (m.s === 'buy' && typeof m.m === 'string' && (m.m.endsWith('built') || m.m.endsWith('deployed'))) snd.fx('radio', 0.8, 0); };
const broadcastLobby = () => net.send({ t: 'lobby', name: lobby.name, code: lobby.code, pub: lobby.pub, weather: lobby.weather, map: lobby.map, players: lobby.players });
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
  sim.addHero(id, n, team, false); sim.staff(); toast(`${n} joined ${ARMY[team]}`); snd.fx('order'); net.send({ t: 'start', weather: lobby.weather, map: lobby.map }, id); net.send({ ...sim.snapshot([]), t: 's' }, id); announceLobby('playing');
};
net.onLeave = (id) => {
  if (mode === 'lobby') { lobby.players = lobby.players.filter((p) => p.id !== id); broadcastLobby(); lobbySheet(); announceLobby('waiting'); return; }
  const h = sim.byPid(id); if (h) toast(`${h.hero!.name} left. A bot takes over.`); sim.removeHero(id); if (mode === 'play') { sim.staff(); announceLobby('playing'); }
};
const seenPose = new Map<string, number>();
net.onMsg = (id, m) => {
  if (net.role === 'client') {
    if (m.t === 'lobby') { const w: Weather = WEATHERS.includes(m.weather) ? m.weather : 'sunny', mp: MapId = MAPS.some((x) => x.id === m.map) ? m.map : 'garden'; lobby = { name: String(m.name || 'Server'), pub: !!m.pub, code: String(m.code || net.code), weather: w, map: mp, players: Array.isArray(m.players) ? m.players.map((p: any) => ({ id: String(p.id || ''), name: String(p.name || 'Guest'), team: p.team === 1 ? 1 : 0, host: !!p.host })) : [] }; view.setWeather(w); switchMap(lobby.map, currentMap.id !== lobby.map); pid = net.self; busy = ''; mode = 'lobby'; lobbySheet(); return; }
    if (m.t === 'start') { if (WEATHERS.includes(m.weather)) { lobby.weather = m.weather; view.setWeather(m.weather); } if (MAPS.some((x) => x.id === m.map)) { lobby.map = m.map; switchMap(lobby.map); } pid = net.self; busy = ''; view.disp.clear(); begin(); return; }
    if (m.t === 's' && mode === 'play') { if (m.m && MAPS.some((x) => x.id === m.m) && m.m !== currentMap.id) switchMap(m.m as MapId); const was = sim.winner; sim.apply(m, pid); view.events(sim, m.e, me.id); heard(m.e); if (was >= 0 && sim.winner < 0) { over = false; menu.replaceChildren(); begin(false); } }
    else if (m.t === 'say') hear(m);
    return;
  }
  if (mode === 'lobby' && m.t === 'team') { const p = lobby.players.find((q) => q.id === id); if (p) { p.team = 1 - p.team; broadcastLobby(); lobbySheet(); } return; }
  if (mode !== 'play') return;
  const h = sim.byPid(id); if (!h) return; if (m.t === 'p') { const now = performance.now(), dt = (now - (seenPose.get(id) ?? now - 60)) / 1000; seenPose.set(id, now); sim.pose(h, m.x, m.y, m.z, m.a, m.b, (m.w | 0) % 3, !!m.m, m.s, dt); } else command_(h, m);
};
net.onLost = () => {
  if (mode === 'lobby') { net.close(); pid = 'me'; mode = 'title'; lobby = { name: '', pub: true, code: '', weather: 'sunny', map: 'garden' as MapId, players: [] }; view.setWeather(activeWeather()); switchMap(activeMap(), true); title('The host closed the lobby.'); return; }
  pid = 'me'; const h = sim.heroes().find((q) => q.id === me.id); if (h) h.hero!.pid = 'me'; sim.adopt('me'); toast('The host left. Bots have taken over and the war goes on.'); if (over) results();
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
function begin(fresh = true) { mode = 'play'; command = false; paused = false; over = false; setPlacing(null); lastSp = -1; warT = 0; w = 0; mag = WEAPONS.map((q) => q.mag); reload = 0; sel.clear(); hud.hidden = false; hud.className = ''; menu.replaceChildren(); if (fresh) out = []; me.pitch = -0.05; todoI = store.get('taught') ? 99 : 0; lock(); banner('Take the garden', 'Hold more points than the enemy to drain their army. Hold all ' + POINTS.length + ' to win outright.', 5); snd.fx('deploy'); }
function war() { const guests = sim.heroes().filter((h) => !h.hero!.bot && h.hero!.pid !== pid).map((h) => ({ p: h.hero!.pid, n: h.hero!.name, t: h.team })), mine = net.role === 'host' ? hero()?.team ?? 0 : 0, m = net.role === 'host' ? lobby.map : activeMap(); switchMap(m); sim = new Sim(set.level, m); sim.addHero(pid, name(), mine, false); for (const g of guests) if (net.guests.includes(g.p)) sim.addHero(g.p, g.n, g.t, false); sim.staff(); view.disp.clear(); if (net.role === 'host') { announceLobby('playing'); announceTimer = 45; } begin(); }
function solo() { net.close(); pid = 'me'; const m = activeMap(); lobby = { name: '', pub: true, code: '', weather: 'sunny', map: m, players: [] }; view.setWeather(activeWeather()); switchMap(m); sim = new Sim(set.level, m); war(); }
async function createLobby(serverName: string, isPublic: boolean) {
  if (busy) return; snd.start(); wait('Creating server');
  try {
    await net.host(false); if (!busy) { net.close(); return; }
    const w = activeWeather(), mp = activeMap();
    lobby = { name: serverName.trim().slice(0, 36) || `${name()}'s War`, pub: isPublic, code: net.code, weather: w, map: mp, players: [{ id: 'host', name: name(), team: 0, host: true }] };
    view.setWeather(w);
    switchMap(lobby.map, true);
    pid = 'host'; mode = 'lobby'; busy = ''; lobbySheet();
    if (lobby.pub) { announceLobby('waiting'); announceTimer = 45; }
  } catch { if (!busy) return; busy = ''; net.close(); title('Online play cannot be reached right now. Playing against bots still works.'); }
}
function startLobbyMatch() {
  if (net.role !== 'host') return;
  switchMap(lobby.map);
  sim = new Sim(set.level, lobby.map);
  for (const p of lobby.players) if (p.id === 'host' || net.guests.includes(p.id)) sim.addHero(p.id, p.name, p.team, false);
  sim.staff(); view.disp.clear(); net.send({ t: 'start', weather: lobby.weather, map: lobby.map }); net.send({ ...sim.snapshot([]), t: 's' }); announceLobby('playing'); announceTimer = 45; begin();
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
    await net.host(kind === 'quick'); if (!busy) { net.close(); return; } busy = ''; pid = 'host'; lobby = { name: '', pub: false, code: net.code, weather: activeWeather(), map: activeMap(), players: [] }; war(); toast(kind === 'quick' ? 'No open war, so you are hosting one. Anyone can drop in.' : `Your code is ${net.code}. Friends can drop in any time.`, 7);
  } catch (e: any) { if (!busy) return; busy = ''; net.close(); const why = e?.message; title(why === 'nobody' ? 'No war is open under that code. Check it, or host your own.' : why === 'full' ? 'That war already has four players.' : why === 'timeout' ? 'The other player could not be reached. Some networks block direct connections.' : 'Online play cannot be reached right now. Playing against bots still works.'); }
}
function quit() { if (net.role === 'host' && lobby.pub) announceLobby('closed'); net.close(); pid = 'me'; mode = 'title'; over = false; command = false; setPlacing(null); lobby = { name: '', pub: true, code: '', weather: 'sunny', map: 'garden' as MapId, players: [] }; announceTimer = 0; hud.hidden = true; document.exitPointerLock?.(); view.setWeather(activeWeather()); const m = activeMap(); switchMap(m, false); sim = new Sim(set.level, m); sim.staff(); for (let i = 0; i < 900; i++) { sim.step(1 / 30); sim.ev.length = 0; } view.disp.clear(); title(); }

// ---- menus
const btn = (t: string, f: () => void, small = '', cls = '') => { const b = el('button', cls, t) as HTMLButtonElement; if (small) b.append(el('small', '', small)); b.onclick = () => { snd.start(); snd.fx('ui'); f(); }; return b; };
const sheet = (mid: boolean, ...k: (Node | string)[]) => { const s = el('div', 'sheet' + (mid ? ' mid' : ' title')); s.append(...k); menu.replaceChildren(s); (s.querySelector('button.go') as HTMLElement | null)?.focus(); return s; };
const row = (...k: Node[]) => { const r = el('div', 'row'); r.append(...k); return r; };
const choice = (opts: string[], i: number, f: (i: number) => void) => { const r = row(...opts.map((o, j) => btn(o, () => { f(j); [...r.children].forEach((c, x) => { c.classList.toggle('sel', x === j); c.setAttribute('aria-pressed', String(x === j)); }); }, '', j === i ? 'sel' : ''))); return r; };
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
function title(note = '') {
  const h = el('h1', '', 'Plastic'); h.append(el('em', '', 'Jungle')); const code = el('input') as HTMLInputElement; code.type = 'text'; code.maxLength = 6; code.placeholder = 'Code'; code.setAttribute('aria-label', 'War code'); const go = () => { const c = code.value.trim().toUpperCase(); if (/^[A-Z0-9]{4,6}$/.test(c)) void online('join', c); else code.focus(); }; code.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') go(); };
  const j = btn('Join', go); j.style.width = 'auto'; const msg = el('p', '', note || 'Two toy armies. One overgrown garden. The ants want both of you gone.'); if (note) { msg.style.color = 'var(--go)'; msg.setAttribute('role', 'alert'); }
  const left = el('div', 'sheet title');
  left.append(h, msg, btn('Play', solo, 'Against bots', 'go'), choice(LEVELS.map((l) => l.name), set.level, (i) => { set.level = i; save(); }), choice(MAPS.map((m) => m.name), MAPS.findIndex((m) => m.id === activeMap()), (i) => { set.map = MAPS[i].id; save(); switchMap(set.map, true); }), btn('Create Server', createServer, 'Public or private lobby'), row(code, j), row(btn('How to play', () => help(() => title())), btn('Settings', () => settings(() => title()))), el('p', 'sm', 'Online players connect directly, so they can see each other’s IP address.'));
  const panel = el('div', 'servers-panel'), head = el('div', 'srv-head');
  srvRefreshBtn = btn('Refresh', () => void refreshLobbies()) as HTMLButtonElement;
  head.append(el('h2', '', 'Public Servers'), srvRefreshBtn);
  srvListEl = el('div', 'srv-list');
  panel.append(head, srvListEl);
  const grid = el('div', 'menu-grid'); grid.append(left, panel); menu.replaceChildren(grid);
  (left.querySelector('button.go') as HTMLElement | null)?.focus();
  void refreshLobbies();
}
function createServer() {
  let isPublic = true;
  const nameIn = el('input', 'normal-input') as HTMLInputElement;
  nameIn.type = 'text'; nameIn.maxLength = 36; nameIn.value = `${name()}'s War`; nameIn.placeholder = 'Server name'; nameIn.setAttribute('aria-label', 'Server name');
  const submit = () => void createLobby(nameIn.value, isPublic);
  nameIn.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') submit(); };
  const visNote = el('p', 'sm', 'Public servers appear in the main menu. Private servers are joinable by code or invite only.');
  const vis = choice(['Public', 'Private'], 0, (i) => { isPublic = i === 0; });
  const coopL = el('label', '', 'Friends join my army'), coopI = el('input') as HTMLInputElement; coopI.type = 'checkbox'; coopI.checked = set.coop; coopI.onchange = () => { set.coop = coopI.checked; apply(); }; coopL.append(coopI);
  sheet(true, el('h2', '', 'Create Server'), el('p', '', 'Server name'), nameIn, el('p', '', 'Visibility'), vis, visNote, el('p', '', 'Map'), choice(MAPS.map((m) => m.name), MAPS.findIndex((m) => m.id === activeMap()), (i) => { set.map = MAPS[i].id; save(); switchMap(set.map, true); }), el('p', '', 'Difficulty'), choice(LEVELS.map((l) => l.name), set.level, (i) => { set.level = i; save(); }), el('p', '', 'Weather'), choice(WEATHER_NAMES, set.weather, (i) => { set.weather = i; apply(); }), coopL, btn('Create Lobby', submit, '', 'go'), btn('Back', () => title()));
}
function lobbySheet() {
  const meta = el('div', 'lobby-meta');
  meta.append(el('span', `srv-badge ${lobby.pub ? 'waiting' : 'playing'}`, lobby.pub ? 'Public Server' : 'Private Server'), el('span', '', mapName(lobby.map)), el('span', '', WEATHER_NAMES[WEATHERS.indexOf(lobby.weather)] || 'Sunny'), el('span', '', `Code: ${lobby.code}`));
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
function keysList() { const d = el('dl', 'keys'); for (const [k, t] of [['W A S D', 'Move. Hold Shift to run, Space to jump'], ['Mouse', 'Aim and fire. Hold right button to aim closer'], ['1 2 3', 'Rifle, bazooka, flamethrower (buy 2 & 3 after Barracks). R reloads'], ['G', 'Throw a grenade'], ['4 5 6 7', 'Recruit riflemen, mortar, tank, helicopter (needs buildings)'], ['8', 'Place an MG bunker (Q/E or wheel rotates)'], ['Z X C', 'Build Barracks, Armory, Helipad near base'], ['E', 'Send your army to where you are aiming'], ['Q', 'Call your army back to you'], ['F', 'Climb in or out of a tank or helicopter'], ['Tab', 'Command view: drag to select, right click to send'], ['Esc', 'Pause']]) { const dt = el('dt'); k.split(' ').forEach((x) => dt.append(el('kbd', '', x), ' ')); d.append(dt, el('dd', '', t)); } return d; }
function help(back: () => void) { sheet(true, el('h2', '', 'How to play'), el('p', '', 'Stand inside a ring to capture it. Each point you hold earns plastic for recruits. Holding more points than the enemy drains their army, and holding all five for 20 seconds wins at once.'), keysList(), el('p', '', 'Tanks beat infantry and beetles. Helicopters beat tanks and mortars. Riflemen beat helicopters. Fire beats insects. Destroy an anthill for 70 plastic and some peace.'), btn('Back', back, '', 'go')); }
function settings(back: () => void) {
  const range = (t: string, k: 'sens' | 'vol' | 'music', max: number) => { const l = el('label', '', t), i = el('input') as HTMLInputElement; i.type = 'range'; i.min = k === 'sens' ? '0.2' : '0'; i.max = String(max); i.step = '0.05'; i.value = String(set[k]); i.oninput = () => { set[k] = +i.value; apply(); }; l.append(i); return l; }, check = (t: string, k: 'invert' | 'calm' | 'coop') => { const l = el('label', '', t), i = el('input') as HTMLInputElement; i.type = 'checkbox'; i.checked = set[k]; i.onchange = () => { set[k] = i.checked; apply(); }; l.append(i); return l; };
  sheet(true, el('h2', '', 'Settings'), range('Mouse speed', 'sens', 3), check('Invert look', 'invert'), range('Sound', 'vol', 1), range('Music', 'music', 1), el('p', '', 'Picture'), choice(['Fast', 'Balanced', 'Sharp'], set.q, (i) => { set.q = i; apply(); }), el('p', '', 'Weather'), choice(WEATHER_NAMES, set.weather, (i) => { set.weather = i; apply(); }), check('Less shake and flash', 'calm'), check('Friends join my army', 'coop'), btn('Back', back, '', 'go'));
}
function apply() { save(); snd.volume = set.vol; snd.music = set.music; snd.level(); view.calm = set.calm; view.quality(set.q); view.setWeather(net.role === 'client' ? lobby.weather : activeWeather()); }
function invite() { const code = net.code || lobby.code, link = (() => { try { return og.invite.link(code); } catch { return null; } })(), b = btn(link ? 'Copy invite link' : 'Copy code', () => { const ok = () => { b.firstChild!.textContent = 'Copied'; }; navigator.clipboard?.writeText(link || code).then(ok).catch(() => { b.firstChild!.textContent = link || code; }); }, code); return b; }
function pause() { if (mode !== 'play' || over || busy) return; paused = true; command = false; setPlacing(null); hud.classList.remove('cmd'); keys.clear(); mouse.l = mouse.r = false; document.exitPointerLock?.(); const k: Node[] = [el('h2', '', 'Paused')]; if (net.role !== 'solo') k.push(el('p', '', 'The war goes on while this menu is open.')); k.push(btn('Keep fighting', resume, '', 'go')); if (net.role === 'host') k.push(invite()); k.push(btn('How to play', () => help(pause)), btn('Settings', () => settings(pause)), btn('Leave the war', quit)); sheet(true, ...k); }
function resume() { paused = false; menu.replaceChildren(); lock(); }
function results() {
  over = true; paused = false; command = false; setPlacing(null); hud.classList.remove('cmd'); document.exitPointerLock?.(); const h = hero(), won = h?.team === sim.winner, tb = el('table'), hd = el('tr'); ['Sergeant', 'Kills', 'Insects', 'Captures', 'Falls'].forEach((t) => hd.append(el('th', '', t))); tb.append(hd); for (const q of sim.heroes().sort((a, b) => b.hero!.kills - a.hero!.kills)) { const r = el('tr', 't' + q.team), x = q.hero!; [x.name + (x.bot ? ' (bot)' : q === h ? ' (you)' : ''), x.kills, x.bugs, x.caps, x.deaths].forEach((v) => r.append(el('td', '', String(v)))); tb.append(r); }
  const x = h?.hero, score = x ? Math.round((x.kills * 10 + x.bugs * 3 + x.caps * 40 + (won ? 400 + sim.armies[h!.team].tickets * 3 : 0)) * [0.7, 1, 1.4][sim.level]) : 0, best = store.get('best') || 0; if (net.role !== 'client' && score > 0) { void og.leaderboard('war').submit(score).catch(() => {}); } if (score > best) store.set('best', score); if (won) { unlock('first_win'); if (sim.total) unlock('total_control'); if (net.role !== 'solo') unlock('drop_in'); }
  sheet(true, el('h2', '', won ? 'The garden is yours' : `${ARMY[sim.winner] ?? 'Nobody'} holds the garden`), el('p', '', (sim.total ? 'All ' + POINTS.length + ' points were held at once.' : `${ARMY[1 - sim.winner]} ran out of soldiers.`) + ` You scored ${score}. ${score > best ? 'That is your best war yet.' : `Your best is ${best}.`}`), tb, ...(net.role === 'client' ? [el('p', '', 'The host can start the next war.')] : [btn('Fight again', war, '', 'go')]), btn('Leave', quit));
}
const unlock = (a: string) => void og.achievements.unlock(a).catch(() => {});

// ---- small messages
let toastT = 0, banT = 0; const toast = (t: string, s = 3) => { $('#toast').textContent = t; $('#toast').style.opacity = '1'; toastT = s; };
function banner(a: string, b = '', s = 3.5) { const q = $('#banner'); q.children[0].textContent = a; q.children[1].textContent = b; q.style.opacity = '1'; banT = s; }
let hitT = 0; const alerts: { x: number; z: number; t: number }[] = [];
function heard(ev: Ev[]) {
  const h = hero(), mine = h?.team ?? 0; for (const e of ev as any[]) {
    if (e[0] === 'h' && e[1] === me.id) { $('#hit').className = e[2] ? 'k' : ''; hitT = e[2] ? 0.28 : 0.13; snd.fx(e[2] ? 'kill' : 'hit'); } else if (e[0] === 'o' && e[1] === me.id) { const a = Math.atan2(e[2] - me.x, e[3] - me.z), i = el('i'); i.dataset.a = String(a); i.dataset.t = '0.8'; $('#dirs').append(i); while ($('#dirs').children.length > 5) $('#dirs').firstChild!.remove(); snd.fx('hurt'); } else if (e[0] === 'd' && e[1] === me.id) { snd.fx('down'); view.shake = 1; } else if (e[0] === 'ride' && e[1] === me.id) unlock('behind_the_wheel');
    else if (e[0] === 'm') {
      if (e[1] === 'point') { const n = currentMap.points[e[2]]?.name || 'Point'; alerts.push({ ...POINTS[e[2]], t: 3 }); snd.fx('radio', 0.8, 0); if (e[3] === mine) { banner(`${n} is ours`); snd.fx('take'); if (h && Math.hypot(h.x - POINTS[e[2]].x, h.z - POINTS[e[2]].z) < CAP_R) unlock('first_flag'); } else if (e[3] >= 0) { banner(`${ARMY[e[3]]} took ${n}`); snd.fx('lose'); } else if (e[4] === mine) { banner(`We lost ${n}`); snd.fx('lose'); } }
      else if (e[1] === 'swarm') { banner('The colony is marching', `${currentMap.points[e[2]]?.name || 'Point'} is about to be overrun`, 4.5); snd.fx('radio', 0.8, 0); snd.fx('swarm'); alerts.push({ ...POINTS[e[2]], t: 8 }); } else if (e[1] === 'hill') { if (e[2] === mine) { banner(`${currentMap.nestName} destroyed`, '70 plastic for the army'); snd.fx('take'); unlock('exterminator'); } } else if (e[1] === 'bldg') { if (e[3] === mine) { banner(`${DEFS[e[2]].name} destroyed!`, 'Rebuild near base to unlock units', 4); snd.fx('lose'); snd.fx('radio', 0.8, 0); } else if (e[4] === mine) { banner(`Enemy ${DEFS[e[2]].name} destroyed!`, `+${DEFS[e[2]].bounty} plastic`, 3.5); snd.fx('take'); } } else if (e[1] === 'win') { snd.fx(e[2] === mine ? 'win' : 'defeat'); overT = 1.6; }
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
  if (e.code === 'Tab') return setCommand(!command); if (n >= 1 && n <= 3) swap(n - 1); if (n >= 4 && n <= 7) { act({ t: 'buy', i: n - 4 }); done(2); } if (n === 8) { setPlacing(placingKind === K.Bunker ? null : K.Bunker); return; }
  if (e.code === 'KeyZ') { setPlacing(placingKind === K.Barracks ? null : K.Barracks); return; }
  if (e.code === 'KeyX') { setPlacing(placingKind === K.Armory ? null : K.Armory); return; }
  if (e.code === 'KeyC') { setPlacing(placingKind === K.Helipad ? null : K.Helipad); return; }
  if (placingKind !== null && e.code === 'KeyQ') { buildYaw += Math.PI / 12; return; } if (placingKind !== null && e.code === 'KeyE') { buildYaw -= Math.PI / 12; return; }
  if (e.code === 'KeyQ') { order('follow', me.x, me.z); } if (e.code === 'KeyE' && !command && pick) { order('go', pick.p.x, pick.p.z); done(3); } if (e.code === 'KeyF' && !command) act({ t: 'ride' }); if (e.code === 'KeyR') startReload(); if (e.code === 'KeyG' && !command) nade(); if (e.code === 'KeyA' && e.ctrlKey && command) { e.preventDefault(); sel.clear(); for (const b of sim.bodies.values()) if (b.team === hero()?.team && !b.hero && b.k !== K.Bunker && !isBuilding(b.k)) sel.add(b.id); }
});
addEventListener('keyup', (e) => keys.delete(e.code)); addEventListener('blur', () => { keys.clear(); mouse.l = mouse.r = false; }); addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('mousemove', (e) => { mouse.x = e.clientX; mouse.y = e.clientY; if (!live() || command) return; const s = 0.0021 * set.sens * (me.ads > 0.5 ? 0.55 : 1), lim = (v: number) => Math.max(-250, Math.min(250, v)); me.yaw -= lim(e.movementX) * s; me.pitch = Math.max(-1.15, Math.min(1.1, me.pitch - lim(e.movementY) * s * (set.invert ? -1 : 1))); });
$('#c').addEventListener('mousedown', (e) => { snd.start(); if (!live()) return; if (placingKind !== null) { if (e.button === 0) { if (buildPos) { if (buildPos.valid) { const px = Math.round(buildPos.x * 10) / 10, pz = Math.round(buildPos.z * 10) / 10, py = Math.round(buildYaw * 100) / 100; if (placingKind === K.Bunker) { act({ t: 'bunker', x: px, z: pz, yaw: py }); if (!e.shiftKey) setPlacing(null); } else if (isBuilding(placingKind)) { act({ t: 'build', k: placingKind, x: px, z: pz, yaw: py }); setPlacing(null); } } else { toast(buildPos.why); snd.fx('no'); } } return; } if (e.button === 2) { setPlacing(null); return; } } if (command) { if (e.button === 0) { mouse.drag = true; mouse.sx = e.clientX; mouse.sy = e.clientY; } if (e.button === 2) { const g = view.groundAt(e.clientX, e.clientY); if (g) order('go', g.x, g.z, sel.size ? [...sel] : null); } return; } if (!document.pointerLockElement) lock(); if (e.button === 0) mouse.l = true; if (e.button === 2) mouse.r = true; });
addEventListener('mouseup', (e) => { if (e.button === 0) mouse.l = false; if (e.button === 2) mouse.r = false; if (mouse.drag && e.button === 0) { mouse.drag = false; $('#box').style.display = 'none'; if (!e.shiftKey) sel.clear(); const x0 = Math.min(mouse.sx, e.clientX), x1 = Math.max(mouse.sx, e.clientX), y0 = Math.min(mouse.sy, e.clientY), y1 = Math.max(mouse.sy, e.clientY), tiny = x1 - x0 < 6 && y1 - y0 < 6; let best = 0, bd = 40; for (const b of sim.bodies.values()) { if (b.team !== hero()?.team || b.hero || b.driver || b.k === K.Bunker || isBuilding(b.k)) continue; const d = view.disp.get(b.id); if (!d) continue; const s = view.screen(d.x, d.y + 1, d.z); if (tiny) { const q = Math.hypot(s.x - e.clientX, s.y - e.clientY); if (q < bd) { bd = q; best = b.id; } } else if (s.x > x0 && s.x < x1 && s.y > y0 && s.y < y1) sel.add(b.id); } if (best) sel.add(best); if (sel.size) snd.fx('click'); } });
addEventListener('wheel', (e) => { if (!live()) return; if (placingKind !== null) { buildYaw += Math.sign(e.deltaY) * (Math.PI / 12); return; } if (command) view.cmd.h = Math.max(30, Math.min(105, view.cmd.h + Math.sign(e.deltaY) * 7)); else { const owns = hero()?.hero?.owns ?? 1, step = e.deltaY > 0 ? 1 : 2; let nextW = (w + step) % WEAPONS.length; for (let k = 0; k < WEAPONS.length; k++) { if (owns & (1 << nextW)) break; nextW = (nextW + step) % WEAPONS.length; } swap(nextW); } }, { passive: true });
$('#map').addEventListener('mousedown', (e) => { if (!command) return; const r = $('#map').getBoundingClientRect(); view.cmd.x = ((e.clientX - r.left) / r.width - 0.5) * 2 * EDGE; view.cmd.z = ((e.clientY - r.top) / r.height - 0.5) * 2 * EDGE; });
function order(o: 'go' | 'follow', x: number, z: number, ids: number[] | null = null) { act({ t: 'ord', o, x: Math.round(x * 10) / 10, z: Math.round(z * 10) / 10, ids }); if (o === 'go') view.ping(x, z); snd.fx('order'); snd.fx('radio', 0.8, 0); toast(o === 'go' ? (ids ? `${ids.length} moving out` : 'Army moving out') : 'Army, on me', 1.4); }
function swap(i: number) { if (me.ride) return; const h = hero(); if (i > 0 && h && !(h.hero!.owns & (1 << i))) { act({ t: 'buyw', w: i }); return; } if (w === i) return; w = i; reload = 0; cool = 0.25; if (mag[w] <= 0) startReload(); snd.fx('click'); }
function startReload() { if (me.ride || reload > 0 || mag[w] >= WEAPONS[w].mag) return; reload = WEAPONS[w].reload; snd.fx('reload'); }
function nade() { const h = hero(); if (!h || h.dead || me.ride || nadeCd > 0) return; nadeCd = NADE_CD; const d = new T.Vector3(); view.cam.getWorldDirection(d); act({ t: 'f', w: 9, d: [d.x, d.y, d.z], i: 0 }); }

// ---- the player's own body: moved here at once, checked by the host
function body(h: Body, dt: number) {
  const x = h.hero!; if (x.sp !== lastSp) { lastSp = x.sp; me.x = h.x; me.z = h.z; me.y = ground(h.x, h.z); vx = vz = vy = 0; if (x.ride !== me.ride) { reload = 0; } else { me.yaw = h.team ? -Math.PI / 2 : Math.PI / 2; mag = WEAPONS.map((q) => q.mag); reload = 0; } } me.id = h.id; me.ride = x.ride; const u = sim.bodies.get(me.ride), on = live() && !h.dead; cool -= dt; nadeCd -= dt; spread = Math.max(0, spread - dt * 5);
  let f = 0, s = 0; if (on && !command) { if (keys.has('KeyW') || keys.has('ArrowUp')) f++; if (keys.has('KeyS') || keys.has('ArrowDown')) f--; if (keys.has('KeyD') || keys.has('ArrowRight')) s++; if (keys.has('KeyA') || keys.has('ArrowLeft')) s--; } const l = Math.hypot(f, s) || 1, firing = on && !command && placingKind === null && mouse.l, run = (keys.has('ShiftLeft') || keys.has('ShiftRight')) && f > 0 && !firing && !mouse.r; me.ads += ((on && !command && placingKind === null && mouse.r && !u && w !== 2 ? 1 : 0) - me.ads) * Math.min(1, dt * 14);
  let top = u ? (u.k === K.Heli ? 14 : 6.8) : run ? 12 : me.ads > 0.5 ? 4.4 : 8; if (!(u?.k === K.Heli) && wet(me.x, me.z)) top *= 0.7; const sn = Math.sin(me.yaw), cs = Math.cos(me.yaw), tx = ((sn * f - cs * s) / l) * top, tz = ((cs * f + sn * s) / l) * top, k = 1 - Math.exp(-dt * (u ? 3 : air ? 4 : 14)); vx += (tx - vx) * k; vz += (tz - vz) * k;
  me.x += vx * dt; me.z += vz * dt; if (u?.k === K.Heli) { me.x = Math.max(-EDGE, Math.min(EDGE, me.x)); me.z = Math.max(-EDGE, Math.min(EDGE, me.z)); } else collide(me, u ? DEFS[K.Tank].r : 0.6, me.y); const g = ground(me.x, me.z); if (on && !command && !u && keys.has('Space') && !air) { vy = 8.5; air = true; } if (air) { vy -= 23 * dt; me.y += vy * dt; if (me.y <= g) { me.y = g; air = false; vy = 0; } } else me.y = g; me.moving = Math.hypot(vx, vz) > 1; if (me.moving) done(0);
  if (on && !command && !u && !air && me.moving) { stepT -= dt * (run ? 1.45 : 1); if (stepT <= 0) { stepT = 0.36; snd.fx('step', 1, 0, wet(me.x, me.z) ? 1 : 0); } } else stepT = Math.min(stepT, 0.1);
  if (host()) sim.pose(h, me.x, me.y, me.z, me.yaw, me.pitch, w, me.moving, x.sp, Math.max(dt, 0.016)); else if ((poseT += dt) > 0.05) { poseT = 0; const r = (v: number) => Math.round(v * 100) / 100; net.send({ t: 'p', x: r(me.x), y: r(me.y), z: r(me.z), a: r(me.yaw), b: r(me.pitch), w, m: me.moving ? 1 : 0, s: x.sp }); h.x = me.x; h.z = me.z; }
  if (!u && w > 0 && !(x.owns & (1 << w))) w = 0;
  if (reload > 0 && (reload -= dt) <= 0) { mag[w] = WEAPONS[w].mag; snd.fx('click'); } if (!on || command || placingKind !== null || !pick) return;
  const m = view.muzzleAt(sim, me.id); if (!m) return; const shoot = (wp: number, speed: number, drop: number) => { const d = pick!.p.clone().sub(m), L = Math.max(1, d.length()); if (pick!.dist < 2 || L < 2) view.cam.getWorldDirection(d).multiplyScalar(20); d.normalize(); if (speed) d.y += (drop * L) / (2 * speed * speed); act({ t: 'f', w: wp, d: [d.x, d.y, d.z].map((v) => Math.round(v * 1e4) / 1e4), i: pick!.id }); return d; };
  if (u) { if (u.k === K.Tank) { if (mouse.l && cool <= 0) { cool = 1.55; shoot(0, 62, 5); } } else { if (mouse.r && nadeCd <= 0) { nadeCd = 2.5; shoot(1, 55, 3); } if (mouse.l && cool <= 0) { cool = 0.1; shoot(0, 0, 0); view.shot(sim, me.id, jitter(0.5), !!pick.id); } } return; }
  if (!mouse.l || cool > 0 || reload > 0) return; if (mag[w] <= 0) { startReload(); return; } cool = WEAPONS[w].rate; mag[w]--; done(1);
  if (w === 0) { shoot(0, 0, 0); view.shot(sim, me.id, jitter(0.1), !!pick.id); snd.fx('myrifle'); spread = Math.min(1, spread + 0.3); me.pitch += 0.0035 * (1 - me.ads * 0.5); me.yaw += (Math.random() - 0.5) * 0.004; } else if (w === 1) { shoot(1, 58, 2.5); me.pitch += 0.02; view.shake = Math.max(view.shake, 0.25); } else { const d = shoot(2, 0, 0); view.flame(sim, me.id, d.x, d.y, d.z); } if (mag[w] <= 0) startReload();
}
const jitter = (a: number) => pick!.p.clone().add(new T.Vector3((Math.random() - 0.5) * a, (Math.random() - 0.5) * a, (Math.random() - 0.5) * a));

// ---- first steps, shown until each is done once
let todoI = 0; const todos: [string, string][] = [['W A S D', 'to move, mouse to aim'], ['Click', 'to fire. 1 2 3 change weapon'], ['4', 'to recruit riflemen'], ['E', 'sends your army where you aim'], ['Tab', 'opens the command view']], did = new Set<number>();
function done(i: number) { if (todoI < 99) did.add(i); }
function todo() { const t = $('#todo'); if (todoI >= 99) { if (t.firstChild) t.replaceChildren(); return; } const key = [...did].join(); if (t.dataset.k === key && t.firstChild) return; t.dataset.k = key; const i = todos.findIndex((_, j) => !did.has(j)), p = el('p'); if (i >= 0) { todos[i][0].split(' ').forEach((x) => p.append(el('kbd', '', x), ' ')); p.append(todos[i][1]); } else p.append('Ready. Take the garden.'); t.replaceChildren(p); if (did.size === todos.length) { store.set('taught', 1); setTimeout(() => (todoI = 99), 1500); } }

// ---- the HUD
const marks: HTMLElement[] = [], pts: HTMLElement[] = [], items: HTMLElement[] = [], bldgBtns: HTMLElement[] = []; let cash!: HTMLElement, bunkerBtn!: HTMLElement; const css = (e: HTMLElement, k: string, v: string) => { if (e.style.getPropertyValue(k) !== v) e.style.setProperty(k, v); }, txt = (e: Element, v: string) => { if (e.textContent !== v) e.textContent = v; };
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
  rebuildPointsHud();
  WEAPONS.forEach((q, i) => { const d = el('div', 'it w'); const im = el('img') as HTMLImageElement; im.src = icons[i]; im.alt = ''; d.append(im, el('kbd', '', String(i + 1))); if (i > 0) d.append(el('em', '', String(WEAPON_COSTS[i]))); d.append(q.name === 'Flamethrower' ? 'Flamer' : q.name); $('#bar').append(d); items.push(d); }); cash = el('div'); cash.id = 'cash'; cash.append(el('b'), el('span', '', 'plastic'), el('span')); $('#bar').append(cash);
  RECRUITS.forEach((q, i) => { const d = el('div', 'it'); d.title = `${q.tip} (Requires ${DEFS[q.req].name})`; const im = el('img') as HTMLImageElement; im.src = icons[i + 3]; im.alt = ''; d.append(im, el('kbd', '', String(i + 4)), el('em', '', String(q.cost)), el('s'), q.name); d.onclick = () => { if (!live()) return; snd.start(); act({ t: 'buy', i }); done(2); }; $('#bar').append(d); items.push(d); });
  const bd = el('div', 'it'), bim = el('img') as HTMLImageElement; bim.src = icons[7]; bim.alt = ''; bd.title = 'Defensive machine gun emplacement'; bd.append(bim, el('kbd', '', '8'), el('em', '', String(BUNKER_COST)), 'Bunker'); bd.onclick = () => { if (!live()) return; snd.start(); setPlacing(placingKind === K.Bunker ? null : K.Bunker); }; $('#bar').append(bd); bunkerBtn = bd;
  BUILDINGS.forEach((b, i) => { const d = el('div', 'it b'); d.title = b.tip; const im = el('img') as HTMLImageElement; im.src = icons[8 + i]; im.alt = ''; d.append(im, el('kbd', '', b.key), el('em', '', String(b.cost)), b.name); d.onclick = () => { if (!live()) return; snd.start(); setPlacing(placingKind === b.k ? null : b.k); }; $('#bar').append(d); bldgBtns.push(d); });
}
const tags = new Map<number, HTMLElement>(); let mapT = 0;
function drawHud(h: Body, dt: number) {
  const x = h.hero!, team = h.team, a = sim.armies[team]; $('#top').querySelectorAll<HTMLElement>('.side').forEach((s, t) => { txt(s.children[0], String(Math.ceil(sim.armies[t].tickets))); txt(s.children[1], ARMY[t] + (t === team ? ' (you)' : '')); css(s.querySelector('i')!, 'width', `${((sim.armies[t].tickets / TICKETS) * 100).toFixed(1)}%`); });
  sim.points.forEach((p, i) => { if (!pts[i] || !marks[i]) return; const c = `pt own${p.owner}${p.hot > 0 ? ' hot' : ''}`; if (pts[i].className !== c) pts[i].className = c; const f = pts[i].children[0] as HTMLElement; css(f, 'height', `${Math.round(Math.abs(p.v) * 100)}%`); css(f, 'background', COLORS[p.v >= 0 ? 0 : 1]); const s = view.screen(POINTS[i].x, ground(POINTS[i].x, POINTS[i].z) + (command ? 2 : 12.5), POINTS[i].z), m = marks[i], vis = s.on && s.x > 20 && s.x < innerWidth - 20 && s.y > 60 && s.y < innerHeight - 110; css(m, 'display', vis ? 'block' : 'none'); if (vis) { m.style.transform = `translate(${s.x | 0}px,${s.y | 0}px)`; m.className = 'mk t' + p.owner; txt(m.children[1], command ? (currentMap.points[i]?.name || 'Point ' + 'ABCDEF'[i]) : `${Math.round(Math.hypot(POINTS[i].x - me.x, POINTS[i].z - me.z))} m`); } });
  const hold = sim.armies.findIndex((q) => q.hold > 0); txt($('#hold'), hold >= 0 ? `${ARMY[hold]} has total control: ${Math.ceil(CONTROL_TIME - sim.armies[hold].hold)}` : '');
  const at = POINTS.findIndex((p) => Math.hypot(p.x - me.x, p.z - me.z) < CAP_R), cp = $('#cap'); css(cp, 'opacity', at >= 0 && !h.dead && !command ? '1' : '0'); if (at >= 0) { const p = sim.points[at], i = cp.querySelector('i') as HTMLElement, mine = team ? -p.v : p.v, pname = currentMap.points[at]?.name || 'Point ' + 'ABCDEF'[at]; txt(cp.children[0], me.ride ? 'Climb out to capture' : p.owner === team && mine >= 1 ? `${pname} is ours` : mine < 0 ? `Driving them out of ${pname}` : `Capturing ${pname}`); css(i, 'width', `${Math.round(Math.abs(p.v) * 100)}%`); css(i, 'background', COLORS[p.v >= 0 ? 0 : 1]); }
  const u = sim.bodies.get(me.ride), hp = u ? u.hp / DEFS[u.k].hp : h.hp / 100; css($('#hp').children[0] as HTMLElement, 'width', `${Math.round(hp * 100)}%`); $('#hp').classList.toggle('low', hp < 0.35); txt($('#hp').children[1], u ? `${DEFS[u.k].name} ${Math.ceil(u.hp)}` : String(Math.ceil(h.hp))); css($('#vig'), 'opacity', String(Math.max(0, Math.min(0.75, (0.5 - hp) * 1.5)).toFixed(2))); if (h.hp > lastHp + 50) $('#dirs').replaceChildren(); lastHp = h.hp;
  txt($('#gun').children[0], u ? (cool > 0.12 ? 'Loading' : 'Ready') : reload > 0 ? 'Reload' : String(mag[w])); txt($('#gun').children[1], u ? (u.k === K.Tank ? 'Cannon' : 'Minigun') : WEAPONS[w].name); txt($('#nade'), u ? (u.k === K.Heli ? (nadeCd > 0 ? 'Rockets loading' : 'Right click: rockets') : 'F to climb out') : nadeCd > 0 ? `Grenade in ${Math.ceil(nadeCd)}` : 'Grenade ready (G)');
  const hasBarracks = sim.hasBuilding(team, K.Barracks), nearBase = Math.hypot(me.x - BASES[team].x, me.z - BASES[team].z) <= BASE_BUILD_R;
  WEAPONS.forEach((_, i) => { const e = items[i], owned = !!(x.owns & (1 << i)); e.classList.toggle('on', i === w && !u); e.classList.toggle('no', !owned && (!hasBarracks || !nearBase || a.cash < WEAPON_COSTS[i])); const em = e.querySelector('em'); if (em) txt(em, owned ? '' : String(WEAPON_COSTS[i])); });
  const sup = sim.supply(team); RECRUITS.forEach((r, i) => { const e = items[i + 3], q = a.queue.filter((z) => z.i === i), unlocked = sim.hasBuilding(team, r.req); e.classList.toggle('no', !unlocked || a.cash < r.cost || sup + r.supply * r.n > SUPPLY_CAP); css(e.querySelector('s')!, 'height', a.queue[0]?.i === i ? `${Math.round((1 - a.queue[0].t / r.time) * 100)}%` : '0%'); txt(e.querySelector('em')!, q.length ? `×${q.length}` : !unlocked ? 'Lock' : String(r.cost)); }); txt(cash.children[0], String(Math.floor(a.cash))); txt(cash.children[2], `Army ${sup} of ${SUPPLY_CAP}`);
  bunkerBtn.classList.toggle('on', placingKind === K.Bunker); bunkerBtn.classList.toggle('no', a.cash < BUNKER_COST || sup + BUNKER_SUPPLY > SUPPLY_CAP); txt(bunkerBtn.querySelector('em')!, String(BUNKER_COST));
  BUILDINGS.forEach((b, i) => { const built = sim.hasBuilding(team, b.k), e = bldgBtns[i]; e.classList.toggle('on', placingKind === b.k); e.classList.toggle('no', built || a.cash < b.cost); txt(e.querySelector('em')!, built ? 'Built' : String(b.cost)); });
  const placeLabel = placingKind !== null ? (placingKind === K.Bunker ? `MG Bunker (${BUNKER_COST} plastic)` : `${DEFS[placingKind].name} (${BUILDINGS.find((b) => b.k === placingKind)?.cost ?? 0} plastic) near base`) : '';
  const placeTip = placingKind !== null ? (buildPos && !buildPos.valid ? `${buildPos.why} · Q/E or Wheel to rotate · Right-click to cancel` : `Click to build ${placeLabel} · Q/E or Wheel to rotate · Right-click to cancel`) : '';
  const near = !u && !h.dead && placingKind === null ? [...sim.bodies.values()].find((b) => b.team === team && isVehicle(b.k) && !b.driver && Math.hypot(b.x - me.x, b.z - me.z) < 9) : undefined; const pr = $('#prompt'), want = placingKind !== null ? `P|${placeTip}` : near ? `F|to take the ${DEFS[near.k].name.toLowerCase()}` : ''; if (pr.dataset.k !== want) { pr.dataset.k = want; pr.replaceChildren(...(placingKind !== null ? [placeTip] : want ? [el('kbd', '', 'F'), ' ' + want.slice(2)] : [])); }
  const dead = h.dead; css($('#dead'), 'display', dead ? 'block' : 'none'); if (dead) txt($('#dead').children[1], `Back in ${Math.max(1, Math.ceil(Math.min(RESPAWN, x.down)))}`); const cr = $('#cross'); css(cr, 'display', dead || over ? 'none' : ''); cr.className = pick?.id ? 'foe' : pick?.friend ? 'friend' : ''; css(cr, '--s', `${(4 + spread * 9 + (me.moving ? 3 : 0) - me.ads * 3).toFixed(1)}px`);
  hitT -= dt; css($('#hit'), 'opacity', hitT > 0 ? '1' : '0'); for (const i of [...$('#dirs').children] as HTMLElement[]) { const t = +i.dataset.t! - dt; if (t <= 0) { i.remove(); continue; } i.dataset.t = String(t); i.style.opacity = String(Math.min(1, t * 2)); i.style.transform = `rotate(${me.yaw - +i.dataset.a!}rad)`; } if (mouse.drag) { const b = $('#box').style; b.display = 'block'; b.left = Math.min(mouse.x, mouse.sx) + 'px'; b.top = Math.min(mouse.y, mouse.sy) + 'px'; b.width = Math.abs(mouse.x - mouse.sx) + 'px'; b.height = Math.abs(mouse.y - mouse.sy) + 'px'; }
  if (command) txt($('#cmdtip'), placingKind !== null ? placeTip : sel.size ? `${sel.size} selected. Right click sends them` : 'Drag to select. Right click sends the whole army. Tab returns'); txt($('#net'), net.role === 'solo' ? '' : `${net.role === 'host' ? 'Hosting' : 'Joined'} ${net.code} · ${sim.heroes().filter((q) => !q.hero!.bot).length} of 4`);
  for (const q of sim.heroes()) { if (q.id === me.id || q.team !== team || q.hero!.bot) continue; let t = tags.get(q.id); if (!t) { t = el('div', 'mk nm', q.hero!.name); $('#marks').append(t); tags.set(q.id, t); } const d = view.disp.get(q.id), s = d ? view.screen(d.x, d.y + 2.8, d.z) : null; css(t, 'display', s?.on && !q.dead ? 'block' : 'none'); if (s) t.style.transform = `translate(${s.x | 0}px,${s.y | 0}px)`; } for (const [id, t] of tags) if (!sim.bodies.has(id)) { t.remove(); tags.delete(id); }
  if ((mapT -= dt) > 0) return; mapT = 0.1; const c = ($('#map') as HTMLCanvasElement).getContext('2d')!, S = 400, m = (v: number) => (v / (EDGE * 2) + 0.5) * S; c.drawImage(view.mapImg, 0, 0, S, S); for (let i = 0; i < HILLS.length; i++) { const b = [...sim.bodies.values()].find((q) => q.k === K.Hill && Math.hypot(q.x - HILLS[i].x, q.z - HILLS[i].z) < 4); if (b) { c.fillStyle = '#7a3a1c'; c.beginPath(); c.moveTo(m(HILLS[i].x), m(HILLS[i].z) - 12); c.lineTo(m(HILLS[i].x) + 13, m(HILLS[i].z) + 9); c.lineTo(m(HILLS[i].x) - 13, m(HILLS[i].z) + 9); c.fill(); } } BASES.forEach((b, t) => { c.fillStyle = COLORS[t]; c.fillRect(m(b.x) - 11, m(b.z) - 11, 22, 22); });
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = "22px 'Black Ops One'"; POINTS.forEach((p, i) => { const o = sim.points[i].owner; c.fillStyle = o >= 0 ? COLORS[o] : '#efe8d2'; c.beginPath(); c.arc(m(p.x), m(p.z), 17, 0, 7); c.fill(); c.strokeStyle = '#10281a'; c.lineWidth = 3; c.stroke(); c.fillStyle = '#10281a'; c.fillText('ABCDEF'[i], m(p.x), m(p.z) + 1); });
  for (const b of sim.bodies.values()) { if (b.dead || b.k !== K.Bunker) continue; if (b.team !== team && b.team < 2 && !seen(b, team)) continue; const bx = m(b.x), bz = m(b.z), ang = Math.PI / 2 - b.yaw, rad = (DEFS[K.Bunker].range / (EDGE * 2)) * S; c.fillStyle = b.team === 0 ? 'rgba(63,134,255,0.22)' : 'rgba(255,154,43,0.22)'; c.beginPath(); c.moveTo(bx, bz); c.arc(bx, bz, rad, ang - BUNKER_ARC, ang + BUNKER_ARC); c.closePath(); c.fill(); }
  for (const b of sim.bodies.values()) { if (b.dead || b.k === K.Hill || b.id === me.id || b.hero?.ride) continue; if (b.team !== team && b.team < 2 && !seen(b, team)) continue; if (isBuilding(b.k)) { const bx = m(b.x), bz = m(b.z), r = 7.5; c.fillStyle = COLORS[b.team]; c.strokeStyle = '#fff'; c.lineWidth = 2.5; c.fillRect(bx - r, bz - r, r * 2, r * 2); c.strokeRect(bx - r, bz - r, r * 2, r * 2); c.fillStyle = '#fff'; c.beginPath(); c.arc(bx, bz, 2.2, 0, 7); c.fill(); continue; } if (b.k === K.Bunker) { c.save(); c.translate(m(b.x), m(b.z)); c.rotate(Math.PI / 4); c.fillStyle = COLORS[b.team]; c.strokeStyle = '#10281a'; c.lineWidth = 2.5; c.beginPath(); c.rect(-6, -6, 12, 12); c.fill(); c.stroke(); c.restore(); continue; } const r = isVehicle(b.k) ? 7 : b.team === 2 ? 3 : 4.5; c.fillStyle = b.team === 2 ? '#8e2213' : COLORS[b.team]; c.strokeStyle = sel.has(b.id) ? '#fff' : '#10281a'; c.lineWidth = 2; c.beginPath(); if (isVehicle(b.k)) c.rect(m(b.x) - r, m(b.z) - r, r * 2, r * 2); else c.arc(m(b.x), m(b.z), r, 0, 7); c.stroke(); c.fill(); }
  for (const q of alerts) { c.strokeStyle = '#ff4a30'; c.lineWidth = 5; c.beginPath(); c.arc(m(q.x), m(q.z), 20 + ((q.t * 1.6) % 1) * 22, 0, 7); c.stroke(); } c.save(); c.translate(m(me.x), m(me.z)); c.rotate(Math.PI - me.yaw); c.fillStyle = '#fff'; c.strokeStyle = '#10281a'; c.lineWidth = 3; c.beginPath(); c.moveTo(0, -14); c.lineTo(9, 10); c.lineTo(0, 5); c.lineTo(-9, 10); c.closePath(); c.stroke(); c.fill(); c.restore(); if (command) { c.strokeStyle = '#fff'; c.lineWidth = 2; const r = view.cmd.h * 0.55; c.strokeRect(m(view.cmd.x - r * 1.5), m(view.cmd.z - r), (r * 3 * S) / EDGE / 2, (r * 2 * S) / EDGE / 2); }
}
/** The enemy is only on the map while somebody of ours is close enough to see them. */
const seen = (b: Body, team: number) => { for (const q of sim.bodies.values()) if (q.team === team && !q.dead && Math.hypot(q.x - b.x, q.z - b.z) < (flies(b.k) ? 55 : 42)) return true; return false; };

// ---- the clock
const snapshotOut = () => { if (net.role === 'host' && net.count) { net.send(sim.snapshot(out)); } out = []; };
function tick(dt: number) { if (net.role === 'client') return; acc = Math.min(acc + dt, 0.25); while (acc >= 1 / 30) { acc -= 1 / 30; sim.step(1 / 30); if (sim.ev.length) { const ev = sim.ev; sim.ev = []; if (mode === 'play') { heard(ev); out.push(...ev); } view.events(sim, ev, mode === 'play' ? me.id : -1); } } if ((sendT += dt) >= 1 / 15) { sendT = 0; if (mode === 'play') snapshotOut(); } }
let ready = false;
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
  view.update(sim, halt ? 0.0001 : dt, h ? me : null, mode !== 'play' || !h ? 'title' : command ? 'command' : 'play', sel); view.adapt(raw);
  if (h) { drawHud(h, dt); todo(); } if (toastT > 0 && (toastT -= dt) <= 0) $('#toast').style.opacity = '0'; if (banT > 0 && (banT -= dt) <= 0) $('#banner').style.opacity = '0'; for (let i = alerts.length - 1; i >= 0; i--) if ((alerts[i].t -= dt) <= 0) alerts.splice(i, 1);
  if (mode === 'play' && sim.winner >= 0 && !over) { if (overT <= 0) overT = 1.6; if ((overT -= dt) <= 0) results(); } if (mode !== 'play' && sim.winner >= 0) { sim = new Sim(set.level, currentMap.id); sim.staff(); }
  let chop = 0, heat = 0, tankVol = h && sim.bodies.get(me.ride)?.k === K.Tank ? 0.85 : 0, tankMove = tankVol > 0 ? me.moving : false; const ear = view.cam.position; for (const b of sim.bodies.values()) { const d = Math.hypot(b.x - ear.x, b.z - ear.z); if (b.k === K.Heli) chop = Math.max(chop, 1 - d / 55); if (b.k === K.Tank && !b.dead && !(h && b.id === me.ride)) { const tv = (1 - d / 42) * 0.55; if (tv > tankVol) { tankVol = tv; tankMove = b.moving; } } if (h && b.team !== h.team && !b.dead && b.k !== K.Hill && d < 45) heat += 0.12; }
  const active = mode === 'play' && !halt; snd.rotor(active ? Math.max(0, chop) : 0); snd.tank(active ? Math.max(0, tankVol) : 0, tankMove); snd.heat += (Math.min(1, heat) - snd.heat) * dt;
  const creekNear = hasCreek() ? Math.max(0, Math.min(1, 1 - Math.max(0, Math.abs(ear.x - 14 * Math.sin(ear.z * 0.045)) - 5) / 22)) : (wet(ear.x, ear.z) ? 0.35 : 0), rainLevel = view.weather === 'rain' ? 1 : 0; snd.ambience(creekNear, snd.heat, rainLevel, active);
  if (!ready) { ready = true; try { og.ready(); } catch { /* outside OpenGame */ } }
}
/** Pictures for the recruiting bar, taken of the real models. */
function icons() {
  const c = document.createElement('canvas'); c.width = 192; c.height = 156; const r = new T.WebGLRenderer({ canvas: c, alpha: true, antialias: true, preserveDrawingBuffer: true }), s = new T.Scene(), cam = new T.PerspectiveCamera(28, 192 / 156, 0.1, 90), mat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, color: '#f3ead0' }); s.add(new T.HemisphereLight('#ffffff', '#6a7a55', 2.4)); const L = new T.DirectionalLight('#fff3d8', 3); L.position.set(3, 5, 4); s.add(L);
  const shot = (parts: [T.BufferGeometry, number, number, number][]) => { const g = new T.Group(); for (const [q, x, y, z] of parts) { const m = new T.Mesh(q, mat); m.position.set(x, y, z); g.add(m); } s.add(g); const b = new T.Box3().setFromObject(g), o = b.getCenter(new T.Vector3()), R = b.getSize(new T.Vector3()).length() / 2; cam.position.set(o.x + R * 2.4, o.y + R * 1.3, o.z + R * 2.6); cam.lookAt(o); r.render(s, cam); s.remove(g); return c.toDataURL(); }; const man = (x: number, z: number): [T.BufferGeometry, number, number, number][] => [[rigs.soldier[0], x, 0, z], [rigs.soldier[1], x, 1.38, z], [rigs.soldier[2], x + 0.15, 0.88, z], [rigs.soldier[3], x - 0.15, 0.88, z]];
  const o = [shot([[rigs.soldier[1], 0, 0, 0]]), shot([[rigs.bazooka[0], 0, 0, 0]]), shot([[rigs.flamer[0], 0, 0, 0]]), shot([...man(0, 0.5), ...man(0.9, -0.4), ...man(-0.9, -0.4)]), shot([[rigs.mortar[0], 0, 0, 0]]), shot([[rigs.tank[0], 0, 0, 0], [rigs.tank[1], 0, 0, 0]]), shot([[rigs.heli[0], 0, 0, 0], [rigs.heli[1], 0, 1.75, 0.1]]), shot([[rigs.bunker[0], 0, 0, 0], [rigs.bunker[1], 0, 0, 0]]), shot([[rigs.barracks[0], 0, 0, 0]]), shot([[rigs.armory[0], 0, 0, 0]]), shot([[rigs.helipad[0], 0, 0, 0]])]; r.dispose(); r.forceContextLoss(); return o;
}
// a hidden tab stops drawing, so a worker keeps the war moving for the guests
function heartbeat() { let t = performance.now(), k1 = t; const beat = () => { const n = performance.now(); if (n - k1 > 1000) { k1 = n; net.tick(); } if (document.hidden && net.role === 'host' && mode === 'play') { tick((n - t) / 1000); last = n; } t = n; }; try { const k = new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),40)'], { type: 'text/javascript' }))); k.onmessage = beat; let fell = false; k.onerror = () => { if (!fell) { fell = true; setInterval(beat, 40); } }; } catch { setInterval(beat, 40); } }
async function start() {
  const m = activeMap(); setMap(m); sim = new Sim(set.level, m);
  const init = og.init(); try { view = new View($<HTMLCanvasElement>('#c')); } catch { menu.textContent = ''; sheet(true, el('h2', '', 'This browser cannot draw the garden'), el('p', '', 'Plastic Jungle needs WebGL 2. Try a current version of Chrome, Edge, Firefox or Safari, with hardware acceleration on.')); return; }
  view.onFx = (n, x, y, z, v) => { const c = view.cam, d = Math.hypot(x - c.position.x, y - c.position.y, z - c.position.z), rt = new T.Vector3(1, 0, 0).applyQuaternion(c.quaternion), fall = n === 'boom' || n === 'cannon' ? 120 : n === 'whiz' || n === 'whistle' ? 40 : 75; snd.fx(n, n === 'deploy' ? (hero()?.team === v ? 1 : 0) : Math.max(0, 1 - d / fall), Math.max(-0.8, Math.min(0.8, ((x - c.position.x) * rt.x + (z - c.position.z) * rt.z) / Math.max(8, d))), v); };
  buildHud(icons()); apply(); sim.staff(); for (let i = 0; i < 1500; i++) { sim.step(1 / 30); sim.ev.length = 0; } view.warm(); title(); heartbeat(); requestAnimationFrame(frame); $('#c').addEventListener('webglcontextlost', (e) => { e.preventDefault(); sheet(true, el('h2', '', 'The picture stopped'), el('p', '', 'The graphics driver reset. Reload to carry on.'), btn('Reload', () => location.reload(), '', 'go')); });
  addEventListener('pagehide', () => { if (net.role === 'host' && lobby.pub) announceLobby('closed'); net.bye(); }); document.addEventListener('visibilitychange', () => { if (document.hidden && net.role === 'solo' && live()) pause(); });
  try { await init; og.onPause((p) => { hostPaused = p; }); og.audio.onHostMute((m) => { snd.muted = m; snd.level(); }); } catch { /* standalone */ } const code = (() => { try { return og.invite.code; } catch { return null; } })() || new URLSearchParams(location.search).get('join'); if (code && /^[A-Z0-9]{4,6}$/.test(code) && mode === 'title') void online('join', code);
}
if (import.meta.env.DEV || location.search.includes('qa')) (window as any).qa = { get sim() { return sim; }, get view() { return view; }, me, net, snd, get mode() { return mode; }, get command() { return command; }, step: (s: number) => { for (let i = 0; i < s * 30; i++) { sim.step(1 / 30); sim.ev.length = 0; } } };
void start();
