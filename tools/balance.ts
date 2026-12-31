// How hard is each level for an ordinary player? npx vite-node tools/balance.ts [matches] [war|last|both] [level] ['{"aim":0.3}' to try other numbers]
import { Sim } from '../src/sim'; import { K, LEVELS } from '../src/defs'; import { BASES, POINTS, setMap, ground, type MapId } from '../src/map';
const N = +(process.argv[2] ?? 12), what = process.argv[3] ?? 'both', only = process.argv[4], say = process.argv[5]; if (only && say) Object.assign(LEVELS[+only], JSON.parse(say));
const dt = 1 / 30, MAPS = (process.env.MAPS?.split(',') ?? ['garden', 'kitchen', 'desk']) as MapId[]; // MAPS=garden looks at one map only
/** Buys a mix, sends everyone to the nearest open point, hits a third of the shots. */
function war(L: number, map: MapId) {
  setMap(map); const s = new Sim(L, map), h = s.addHero('me', 'Me', 0, false); s.staff(); let n = 0, k = 0, goal = 0;
  while (s.winner < 0 && s.t < 1500) {
    s.step(dt); s.ev.length = 0; k++;
    if (k % 30 === 0) { const need = [K.Barracks, K.Armory, K.Helipad].find((b) => !s.hasBuilding(0, b)); if (need !== undefined) for (let i = 0; i < 24; i++) if (!place(s, need, i * 0.8, 6 + (i % 3) * 3)) break; if (need !== K.Barracks) { if (!s.buy(0, [0, 1, 0, 2, 0, 3][n % 6], h.id)) n++; else if (need !== undefined && s.list.filter((b) => b.team === 0 && !b.hero && b.k !== K.Bunker && b.k < K.Barracks).length < 6 && !s.buy(0, 0, h.id)) n++; } }
    if (k % 150 === 0) { const far = (i: number) => Math.hypot(POINTS[i].x - h.x, POINTS[i].z - h.z), o = POINTS.map((_, i) => i).filter((i) => s.points[i].owner !== 0).sort((a, b) => far(a) - far(b)); goal = o[0] ?? 0; s.order(0, null, 'go', POINTS[goal].x, POINTS[goal].z, h.id); }
    if (h.dead) continue; const t = s.list.filter((b) => b.team !== 0 && !b.dead && b.k !== K.Hill).map((b) => ({ b, d: Math.hypot(b.x - h.x, b.z - h.z) })).sort((a, b) => a.d - b.d)[0], P = POINTS[goal], d = Math.hypot(P.x - h.x, P.z - h.z), v = t && t.d < 30 ? 3 : 8;
    if (d > 4) s.pose(h, h.x + ((P.x - h.x) / d) * v * dt, h.y, h.z + ((P.z - h.z) / d) * v * dt, 0, 0, 0, true, h.hero!.sp, dt); h.y = ground(h.x, h.z);
    if (t && t.d < 34 && k % 4 === 0 && k % 160 < 120) { const a = s.muzzle(h), c = s.mid(t.b), e = Math.random() < 0.35 ? 0 : t.d * 0.12; s.fire(h, 0, c.x - a.x + (Math.random() - 0.5) * e, c.y - a.y + e * 0.4, c.z - a.z + (Math.random() - 0.5) * e, 0); }
  }
  return { won: s.winner === 0, min: s.t / 60, falls: h.hero!.deaths, kills: h.hero!.kills };
}
const place = (s: Sim, k: K, a: number, r: number) => s.placeBuilding(0, k, BASES[0].x + Math.sin(a) * r, BASES[0].z + Math.cos(a) * r, 0);
function last(L: number, map: MapId) { setMap(map); const s = new Sim(L, map, 'last'), h = s.addHero('me', 'Me', 0, false); s.staff(); while (s.winner < 0 && s.t < 400) { if (!h.dead) s.rules!.bot(h, h.hero!, dt, 0.25); s.step(dt); s.ev.length = 0; } return { won: s.rules!.champ === h.id, min: s.t / 60, falls: h.hero!.deaths, kills: h.hero!.kills }; }
for (const [name, f] of [['war', war], ['last', last]] as const) if (what === 'both' || what === name) for (let L = 0; L < 3; L++) if (only === undefined || only === '' || L === +only) { const o = Array.from({ length: N }, (_, i) => f(L, MAPS[i % MAPS.length])), av = (k: 'min' | 'falls' | 'kills') => (o.reduce((a, q) => a + q[k], 0) / N).toFixed(1); console.log(`${name.padEnd(4)} ${LEVELS[L].name}: won ${o.filter((q) => q.won).length} of ${N} (${MAPS.join('/')} ${MAPS.map((_, m) => m).map((m) => o.filter((q, i) => i % MAPS.length === m && q.won).length).join('/')}), ${av('min')} min, ${av('kills')} kills, ${av('falls')} falls ${say ?? ''}`); }
