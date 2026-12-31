import { Sim } from '../src/sim'; import { KITS, setMap, ground, PROPS } from '../src/map';
const ok = (n: string, v: boolean, x: unknown = '') => console.log(v ? 'PASS' : 'FAIL', n, x);
for (const map of ['garden', 'kitchen', 'desk'] as const) {
  setMap(map); const s = new Sim(1), h = s.addHero('me', 'Me', 0, false); ok(map + ' kits', KITS.length > 0, KITS.length);
  ok(map + ' mirrored', KITS.every((k) => KITS.some((q) => Math.hypot(q.x + k.x, q.z + k.z) < 0.1)));
  ok(map + ' clear of props', KITS.every((k) => PROPS.every((q) => Math.hypot(q.x - k.x, q.z - k.z) > q.r)));
  const k = KITS[0]; h.dead = false; h.hp = 30; h.hero!.sinceHurt = 0; h.x = k.x; h.z = k.z; h.y = ground(k.x, k.z); s.step(1 / 30); ok(map + ' heals 60', h.hp >= 89 && h.hp <= 92, h.hp); ok(map + ' kit gone', s.kits[0] > 24, s.kits[0]);
  const c = new Sim(1); c.apply(JSON.parse(JSON.stringify(s.snapshot([])))); ok(map + ' client sees it gone', c.kits[0] > 0, c.kits[0]);
  h.x = -900; for (let i = 0; i < 26 * 30; i++) s.step(1 / 30); ok(map + ' kit back', s.kits[0] === 0 || s.kits[0] > 20, s.kits[0]);
}
