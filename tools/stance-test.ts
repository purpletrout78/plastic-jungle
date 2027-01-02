// Getting down: what it does to a target, and that it reaches the other players.
import { Sim, low } from '../src/sim'; import { setMap } from '../src/map'; import { K } from '../src/defs';
const ok = (n: string, v: boolean, x: unknown = '') => { console.log(v ? 'PASS' : 'FAIL', n, x); if (!v) process.exitCode = 1; };
setMap('garden' as any); const s = new Sim(1), h = s.addHero('me', 'Me', 0, false), b = h; b.dead = false; b.hp = 100; ok('hero exists', !!b, typeof h);
const go = (st: number, w = 0) => s.pose(b, b.x, b.y, b.z, 0, 0, w, false, b.hero!.sp, 1 / 30, st), tall = () => s.mid(b).y - b.y; go(0); const up = tall(); go(1); const mid = tall(); go(2); const flat = tall(); ok('lower and lower', up > mid && mid > flat && low(b) === 0.36, [up, mid, flat].map((v) => v.toFixed(2)));
const g = new Sim(1); g.apply(JSON.parse(JSON.stringify(s.snapshot([]))), 'other'); ok('guests see him lying down', g.byPid('me')?.hero?.st === 2, g.byPid('me')?.hero?.st);
go(3); ok('rolls', b.hero!.st === 3); go(0); go(3); ok('no rolling twice in a row', b.hero!.st === 1, b.hero!.st); go(99); ok('nonsense stance is refused', b.hero!.st === 0, b.hero!.st); go(0, 77); ok('nonsense weapon is refused', b.hero!.w === 0, b.hero!.w); go(0, 4); ok('sniper survives the network', b.hero!.w === 4, b.hero!.w); void K;
