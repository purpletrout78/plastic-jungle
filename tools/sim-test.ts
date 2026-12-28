import { Sim } from '../src/sim';
import { K, DEFS, LEVELS, SUPPLY_CAP, BUNKER_COST, BUNKER_SUPPLY, BUNKER_CONTROL_R, BUNKER_MAX_SECTION } from '../src/defs';
import { PROPS, BASES, POINTS, setMap, wet, type MapId } from '../src/map';
let bad = 0; const ok = (n: string, v: boolean, x: unknown = '') => { console.log(v ? 'PASS' : 'FAIL', n, x); if (!v) bad++; };
const kinds: Record<string, number> = {}; PROPS.forEach((p) => (kinds[p.k] = (kinds[p.k] || 0) + 1)); console.log('props', PROPS.length, kinds);
const wins = [0, 0], times: number[] = []; let ms = 0, steps = 0, total = 0, size = 0;
for (let g = 0; g < 10; g++) { const s = new Sim(1); s.staff(); const bought = [0, 0, 0, 0]; let nan = false, own = 0; while (s.winner < 0 && s.t < 1800) { const a = performance.now(); s.step(1 / 30); ms += performance.now() - a; steps++; for (const e of s.ev) { if (e[0] === 'new' && (e[2] as number) < 4) bought[e[2] as number]++; } if (steps % 900 === 0) { size = Math.max(size, JSON.stringify(s.snapshot(s.ev)).length); for (const b of s.bodies.values()) if (!Number.isFinite(b.x + b.z + b.hp)) nan = true; } own = Math.max(own, s.owned(0), s.owned(1)); s.ev.length = 0; }
  ok('war ends ' + g, s.winner >= 0 && !nan, `winner ${s.winner} at ${(s.t / 60).toFixed(1)} min, total=${s.total}, most points ${own}, tickets ${s.armies.map((a) => a.tickets | 0)}, bought r/m/t/h ${bought}, bug kills ${s.heroes().map((h) => h.hero!.bugs)}`); if (s.winner >= 0) wins[s.winner]++; if (s.total) total++; times.push(s.t / 60); }
console.log('wins', wins, 'total control', total, 'mean min', (times.reduce((a, b) => a + b) / times.length).toFixed(1), 'ms/step', (ms / steps).toFixed(3), 'max snapshot bytes', size);
{ // rules a player leans on
  const s = new Sim(1), h = s.addHero('me', 'Me', 0, false); s.staff(); s.armies[0].cash = 1000; ok('buy tank', s.buy(0, 2, h.id) === ''); for (let i = 0; i < 30 * 9; i++) s.step(1 / 30); const tank = s.list.find((b) => b.k === K.Tank && b.team === 0)!; ok('tank arrives and follows', !!tank && tank.ord.t === 'follow'); if (tank) { h.x = tank.x + 3; h.z = tank.z; s.ride(h); ok('drive it', h.hero!.ride === tank.id && tank.driver === h.id); s.ev.length = 0; h.cd = 0; s.fire(h, 0, 1, 0.05, 0, 0); ok('tank gun', s.ev.some((e) => e[0] === 'p')); s.hurt(tank, 9999, 'blast'); ok('thrown clear', !h.hero!.ride && !h.dead && h.hp > 0, h.hp); }
  ok('order', s.order(0, null, 'go', 10, 10) > 0); ok('cannot order the enemy', s.order(0, s.list.filter((b) => b.team === 1).map((b) => b.id), 'go', 0, 0) === 0); h.hero!.safe = 0; s.hurt(h, 9999, 'shot'); ok('sergeant falls', h.dead); for (let i = 0; i < 30 * 6; i++) s.step(1 / 30); ok('and returns', !h.dead); const x0 = h.x; s.pose(h, h.x + 60, 2, h.z, 0, 0, 0, true, h.hero!.sp, 0.05); ok('teleport refused', h.x - x0 < 4, (h.x - x0).toFixed(1)); s.armies[0].cash = 0; ok('no free tanks', s.buy(0, 2) !== '');
  const c = new Sim(); c.bodies.clear(); c.apply(JSON.parse(JSON.stringify(s.snapshot([]))), 'me'); ok('copy matches', c.bodies.size === s.bodies.size && c.byPid('me')!.team === 0); c.adopt('me'); for (let i = 0; i < 900; i++) c.step(1 / 30); ok('copy carries on', c.t > s.t + 25);
}
{ // army cap & queue limits
  ok('SUPPLY_CAP is 60', SUPPLY_CAP === 60, SUPPLY_CAP);
  const s = new Sim(1); s.addHero('me', 'Me', 0, false); s.armies[0].cash = 10000;
  let queued = true;
  for (let i = 0; i < 10; i++) if (s.buy(0, 0) !== '') queued = false;
  ok('queue accepts 10 recruits past old cap', queued && s.armies[0].queue.length === 10 && s.supply(0) === 34 && s.supply(0) > 24, s.supply(0));
  ok('11th queued recruit rejected', s.buy(0, 0) !== '');
  for (let i = 0; i < 30 * 24; i++) s.step(1 / 30);
  ok('queued recruits spawn cleanly', s.armies[0].queue.length === 0 && s.supply(0) === 34, s.supply(0));
  let filled = true;
  for (let i = 0; i < 6; i++) if (s.buy(0, 2) !== '') filled = false;
  if (s.buy(0, 1) !== '') filled = false;
  ok('recruits reach SUPPLY_CAP 60', filled && s.supply(0) === SUPPLY_CAP, s.supply(0));
  ok('recruit rejected at SUPPLY_CAP', s.buy(0, 0) !== '' && s.buy(0, 1) !== '');
}
{ // static MG bunker rules
  const s = new Sim(1); s.armies[0].cash = 1000;
  ok('canPlaceBunker rejects far from base/points', s.canPlaceBunker(0, BASES[0].x + BUNKER_CONTROL_R + 5, BASES[0].z) !== '' && s.canPlaceBunker(0, POINTS[0].x, POINTS[0].z) !== '');
  const cash0 = s.armies[0].cash, sup0 = s.supply(0);
  ok('placeBunker succeeds near own base', s.placeBunker(0, BASES[0].x + 12, BASES[0].z, 0) === '');
  ok('placeBunker deducts cost and adds supply (base)', s.armies[0].cash === cash0 - BUNKER_COST && s.supply(0) === sup0 + BUNKER_SUPPLY);

  s.points[0].owner = 0;
  const cash1 = s.armies[0].cash, sup1 = s.supply(0);
  ok('placeBunker succeeds near owned point', s.placeBunker(0, POINTS[0].x + 3, POINTS[0].z, 0.75) === '');
  ok('placeBunker deducts cost and adds supply (point)', s.armies[0].cash === cash1 - BUNKER_COST && s.supply(0) === sup1 + BUNKER_SUPPLY);
  ok('higher bunker price', BUNKER_COST >= 150, BUNKER_COST);
  s.armies[0].cash = 1000;
  ok('max 3 bunkers per section: 2nd succeeds', s.placeBunker(0, POINTS[0].x - 5, POINTS[0].z + 4, 0) === '');
  ok('max 3 bunkers per section: 3rd succeeds', s.placeBunker(0, POINTS[0].x + 4, POINTS[0].z - 7, 0) === '');
  ok('max 3 bunkers per section: 4th rejected', s.placeBunker(0, POINTS[0].x - 6, POINTS[0].z - 6, 0).includes(String(BUNKER_MAX_SECTION)));
  ok('another controlled section still allows bunkers', s.placeBunker(0, BASES[0].x + 15, BASES[0].z + 7, 0) === '');

  // AI commander places bunkers on its own
  const ai = new Sim(2);
  ai.staff();
  ai.armies[1].cash = 900;
  ai.points[4].owner = 1;
  for (let i = 0; i < 6; i++) ai.spawn(K.Rifle, 1, BASES[1].x - 8, (i - 2.5) * 2);
  let aiBunkers = 0;
  for (let i = 0; i < 30 * 50; i++) {
    ai.step(1 / 30);
    ai.ev.length = 0;
    aiBunkers = Math.max(aiBunkers, ai.list.filter((b) => b.team === 1 && b.k === K.Bunker).length);
  }
  ok('AI enemy places bunkers', aiBunkers > 0, aiBunkers);

  const ptBunker = s.list.find((b) => b.k === K.Bunker && b.team === 0 && Math.hypot(b.x - POINTS[0].x, b.z - POINTS[0].z) < 5)!;
  const bx0 = ptBunker.x, bz0 = ptBunker.z;
  ok('bunker ignores direct order', s.order(0, [ptBunker.id], 'go', 10, 10) === 0);
  s.order(0, null, 'go', 10, 10);
  for (let i = 0; i < 30; i++) s.step(1 / 30);
  ok('bunker ignores army-wide order and stays put', ptBunker.x === bx0 && ptBunker.z === bz0 && !ptBunker.moving);

  // Directional firing arc: enemy behind is ignored, enemy in front is shot and damaged
  const sb = new Sim(1);
  sb.bodies.clear();
  sb.armies[0].cash = 1000;
  sb.points[0].owner = 0;
  const bx = POINTS[0].x, bz = POINTS[0].z;
  ok('isolated bunker placed', sb.placeBunker(0, bx, bz, 0) === '');
  const bunker = sb.list.find((b) => b.k === K.Bunker)!;
  const behind = sb.spawn(K.Rifle, 1, bx, bz - 8);
  behind.ord = { t: 'go', x: bx, z: bz - 8, h: 0 };
  let bunkerShotBehind = false;
  for (let i = 0; i < 60; i++) {
    sb.step(1 / 30);
    if (sb.ev.some((e) => e[0] === 's' && e[1] === bunker.id)) bunkerShotBehind = true;
    sb.ev.length = 0;
  }
  ok('bunker does not shoot enemy behind', !bunkerShotBehind && bunker.tgt === 0 && behind.hp === DEFS[K.Rifle].hp, behind.hp);

  const front = sb.spawn(K.Rifle, 1, bx, bz + 8);
  front.ord = { t: 'go', x: bx, z: bz + 8, h: 0 };
  let bunkerShotFront = false;
  for (let i = 0; i < 90; i++) {
    sb.step(1 / 30);
    if (sb.ev.some((e) => e[0] === 's' && e[1] === bunker.id)) bunkerShotFront = true;
    sb.ev.length = 0;
  }
  ok('bunker shoots and damages enemy in front', bunkerShotFront && (front.dead || front.hp < DEFS[K.Rifle].hp) && behind.hp === DEFS[K.Rifle].hp, { frontHp: front.hp, frontDead: front.dead, behindHp: behind.hp });

  // Snapshot/apply roundtrip preserves K.Bunker, yaw, aim, hp
  bunker.yaw = 0.85;
  bunker.aim = 1.15;
  sb.hurt(bunker, 80, 'blast');
  const copy = new Sim();
  copy.bodies.clear();
  copy.apply(JSON.parse(JSON.stringify(sb.snapshot([]))), 'me');
  const cb = copy.bodies.get(bunker.id);
  ok(
    'bunker survives snapshot/apply roundtrip',
    !!cb && cb.k === K.Bunker && Math.abs(cb.yaw - bunker.yaw) < 0.03 && Math.abs(cb.aim - bunker.aim) < 0.03 && Math.round(cb.hp) === Math.round(bunker.hp),
    cb ? { k: cb.k, yaw: cb.yaw, aim: cb.aim, hp: cb.hp } : 'missing',
  );
}
{ // multi-map verification
  const expected: [MapId, number][] = [['garden', 5], ['kitchen', 6], ['desk', 4]];
  for (const [id, count] of expected) {
    const s = new Sim(1, id);
    ok(`map ${id} has ${count} points`, POINTS.length === count && s.points.length === count, { pts: POINTS.length, simPts: s.points.length });
    ok(`map ${id} points are dry`, POINTS.every((p) => !wet(p.x, p.z)), POINTS.filter((p) => wet(p.x, p.z)));
    if (id === 'kitchen' || id === 'desk') {
      s.armies[0].cash = 1000;
      s.points[0].owner = 0;
      const px = POINTS[0].x, pz = POINTS[0].z;
      const r1 = s.placeBunker(0, px, pz, 0);
      const r2 = s.placeBunker(0, px + 5.5, pz, 0);
      const r3 = s.placeBunker(0, px - 5.5, pz, 0);
      const r4 = s.placeBunker(0, px, pz + 5.5, 0);
      ok(`map ${id} bunker placement near owned point`, r1 === '' && r2 === '' && r3 === '', [r1, r2, r3]);
      ok(`map ${id} bunker respects BUNKER_MAX_SECTION = ${BUNKER_MAX_SECTION}`, r4.includes(String(BUNKER_MAX_SECTION)), r4);

      const war = new Sim(1, id);
      war.staff();
      let nan = false;
      for (let i = 0; i < 300; i++) {
        war.step(1 / 30);
        war.ev.length = 0;
        for (const b of war.bodies.values()) if (!Number.isFinite(b.x + b.y + b.z + b.hp)) nan = true;
      }
      ok(`map ${id} 300-step bot war has no NaNs`, !nan);
    }
  }
  setMap('garden');
}
process.exitCode = bad ? 1 : 0;
// an ordinary player: buys a mix, sends everyone to the nearest open point, hits a third of their shots
for (let L = 0; L < 3; L++) { let won = 0, min = 0, falls = 0, kills = 0; const N = 8; for (let g = 0; g < N; g++) { const s = new Sim(L), h = s.addHero('me', 'Me', 0, false); s.staff(); let n = 0, k = 0, goal = 0; while (s.winner < 0 && s.t < 1500) { const dt = 1 / 30; s.step(dt); s.ev.length = 0; k++; if (k % 30 === 0 && !s.buy(0, [0, 1, 0, 2, 0, 3][n % 6], h.id)) n++; if (k % 150 === 0) { const o = POINTS.map((_, i) => i).filter((i) => s.points[i].owner !== 0).sort((a, b) => Math.hypot(POINTS[a].x - h.x, POINTS[a].z - h.z) - Math.hypot(POINTS[b].x - h.x, POINTS[b].z - h.z)); goal = o[0] ?? 2; s.order(0, null, 'go', POINTS[goal].x, POINTS[goal].z, h.id); }
    if (h.dead) continue; const t = s.list.filter((b) => b.team !== 0 && !b.dead && b.k !== K.Hill).map((b) => ({ b, d: Math.hypot(b.x - h.x, b.z - h.z) })).sort((a, b) => a.d - b.d)[0], P = POINTS[goal], d = Math.hypot(P.x - h.x, P.z - h.z), v = t && t.d < 30 ? 3 : 8; if (d > 4) s.pose(h, h.x + ((P.x - h.x) / d) * v * dt, h.y, h.z + ((P.z - h.z) / d) * v * dt, 0, 0, 0, true, h.hero!.sp, dt); h.y = 0; h.y = s.mid(h).y * 0 + (await import('../src/map')).ground(h.x, h.z); if (t && t.d < 34 && k % 4 === 0 && k % 160 < 120) { const a = s.muzzle(h), c = s.mid(t.b), e = Math.random() < 0.35 ? 0 : t.d * 0.12; s.fire(h, 0, c.x - a.x + (Math.random() - 0.5) * e, c.y - a.y + e * 0.4, c.z - a.z + (Math.random() - 0.5) * e, 0); } }
  if (s.winner === 0) won++; min += s.t / 60 / N; falls += h.hero!.deaths / N; kills += h.hero!.kills / N; } console.log(`ordinary player, ${LEVELS[L].name}: won ${won} of ${N}, ${min.toFixed(1)} min, ${kills.toFixed(0)} kills, ${falls.toFixed(0)} falls`); }
