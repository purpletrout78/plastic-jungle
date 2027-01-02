/** Balance. Distances are in world units; a toy soldier is about 1.9 tall. */
export const enum K { Rifle, Mortar, Tank, Heli, Ant, Beetle, Wasp, Hero, Hill, Bunker, Barracks, Armory, Helipad, Rhino, Lady }
export const ARMY = ['Cobalt', 'Amber'] as const;
export const COLORS = ['#3f86ff', '#ff9a2b', '#c6543a'] as const;

export interface Def { name: string; hp: number; speed: number; r: number; h: number; range: number; min: number; rate: number; dmg: number; sight: number; tickets: number; bounty: number }
const d = (name: string, hp: number, speed: number, r: number, h: number, range: number, rate: number, dmg: number, tickets: number, bounty: number, min = 0, sight = range + 4): Def => ({ name, hp, speed, r, h, range, rate, dmg, tickets, bounty, min, sight });
export const DEFS: Def[] = [
  d('Rifleman', 55, 7, 0.6, 1.9, 27, 0.5, 5.4, 1, 5),
  d('Mortar', 60, 5.2, 0.9, 1.6, 62, 4.2, 58, 1, 18, 13),
  d('Tank', 380, 5.6, 2.2, 2.8, 36, 2.5, 72, 4, 40),
  d('Helicopter', 230, 11, 2.2, 2.6, 30, 0.17, 5, 4, 50),
  d('Ant', 16, 8.4, 0.8, 1, 1.5, 0.6, 5, 0, 3, 0, 24),
  d('Beetle', 260, 4.4, 1.7, 2.2, 2.4, 1.3, 34, 0, 25, 0, 26),
  d('Wasp', 26, 10.5, 0.9, 1.2, 2, 0.8, 8, 0, 6, 0, 32),
  d('Sergeant', 100, 8, 0.6, 2, 70, 0.11, 12, 3, 30),
  d('Anthill', 520, 0, 4.2, 5, 0, 9, 0, 0, 70),
  d('MG Bunker', 340, 0, 2.0, 2.2, 42, 0.14, 7.5, 2, 30),
  d('Barracks', 520, 0, 3.1, 3.4, 0, 9, 0, 3, 60),
  d('Armory', 720, 0, 3.4, 3.8, 0, 9, 0, 4, 100),
  d('Helipad', 680, 0, 3.8, 2.0, 0, 9, 0, 4, 120),
  d('Beetle', 260, 9, 1.35, 2.1, 0, 9, 0, 0, 0),
  d('Ladybird', 170, 11, 1.0, 1.2, 0, 9, 0, 0, 0),
];
export interface Recruit { k: K; name: string; n: number; cost: number; supply: number; time: number; req: K; tip: string }
export const RECRUITS: Recruit[] = [
  { k: K.Rifle, name: 'Riflemen', n: 3, cost: 55, supply: 1, time: 2.2, req: K.Barracks, tip: 'Three rifles. They hold ground and bring down helicopters.' },
  { k: K.Mortar, name: 'Mortar', n: 1, cost: 75, supply: 2, time: 3.0, req: K.Barracks, tip: 'Shells groups from far away. Helpless up close.' },
  { k: K.Tank, name: 'Tank', n: 1, cost: 150, supply: 4, time: 5.2, req: K.Armory, tip: 'Armoured. Crushes infantry and beetles, cannot hit helicopters.' },
  { k: K.Heli, name: 'Helicopter', n: 1, cost: 190, supply: 4, time: 6.5, req: K.Helipad, tip: 'Fast and out of the ants’ reach. Hunts tanks and mortars.' },
];
export interface BuildingDef { k: K; name: string; cost: number; key: string; tip: string }
export const BUILDINGS: BuildingDef[] = [
  { k: K.Barracks, name: 'Barracks', cost: 200, key: 'Z', tip: 'Unlocks Riflemen, Mortars, and buying Bazooka & Flamethrower.' },
  { k: K.Armory, name: 'Armory', cost: 500, key: 'N', tip: 'Unlocks Tanks.' },
  { k: K.Helipad, name: 'Helipad', cost: 750, key: 'M', tip: 'Unlocks Helicopters.' },
];
export const BASE_BUILD_R = 32;
export const WEAPON_COSTS = [0, 60, 60, 45, 70] as const;
export const SUPPLY: Record<number, number> = { [K.Rifle]: 1, [K.Mortar]: 2, [K.Tank]: 4, [K.Heli]: 4, [K.Bunker]: 2 };
export const SUPPLY_CAP = 60, START_CASH = 180, INCOME = 4.2, INCOME_POINT = 1.6, TICKETS = 450, CONTROL_TIME = 20, RESPAWN = 5, CAP_R = 10;
export const BUNKER_COST = 160, BUNKER_SUPPLY = 2, BUNKER_ARC = Math.PI / 3, BUNKER_CONTROL_R = 26, BUNKER_MAX_SECTION = 3;
export interface Weapon { name: string; rate: number; mag: number; reload: number }
export const WEAPONS: Weapon[] = [
  { name: 'Rifle', rate: 0.11, mag: 30, reload: 1.3 },
  { name: 'Bazooka', rate: 0.5, mag: 1, reload: 1.9 },
  { name: 'Flamethrower', rate: 0.1, mag: 60, reload: 2 },
  { name: 'Shotgun', rate: 0.78, mag: 6, reload: 1.8 },
  { name: 'Sniper', rate: 1.15, mag: 5, reload: 2.1 },
  { name: 'Pistol', rate: 0.2, mag: 12, reload: 1 },
  { name: 'SMG', rate: 0.075, mag: 36, reload: 1.4 },
  { name: 'Gold knife', rate: 0.5, mag: 1, reload: 0.1 },
];
export const NADE_CD = 6;
/** Seconds a war may last. */
export const WAR_TIME = 900;
/** Insects belong to the Bug Horde and nowhere else. Set to true to bring the anthills back into the war. */
export const NESTS = false;
/** The animals you ride: how high the rider sits, how fast they charge, how long their breath lasts, how high a ladybird may climb. */
export const isMount = (k: K) => k === K.Rhino || k === K.Lady, seatOf = (k: K) => (k === K.Rhino ? 1.74 : 1.28), CHARGE = 15.5, BREATH = 2.4, CEILING = 13;
/** Land mines: price, how many each player may have out, seconds until live, how close is too close. */
export const MINE_COST = 25, MINE_MAX = 3, MINE_ARM = 1.4, MINE_R = 1.5;
/** A clean shot to the head of a soldier. */
export const HEADSHOT = 1.8;
/** A health kit: how much it mends, how long until the next one, how close you have to come. */
export const KIT_HP = 60, KIT_TIME = 25, KIT_R = 2;
/** `income` and `aim` are the enemy's. `hurt` is how hard bots hit each other in the quick modes, `ring` how hard they hit you in last toy standing, `war` in the war. */
export const LEVELS = [
  { name: 'Recruit', income: 0.38, aim: 0.08, hurt: 0.5, ring: 0.4, war: 1 },
  { name: 'Soldier', income: 0.72, aim: 0.2, hurt: 0.62, ring: 0.52, war: 1 },
  { name: 'Veteran', income: 1.05, aim: 0.36, hurt: 0.9, ring: 0.75, war: 0.85 },
];
export const POINT_NAMES = ['Toy Pile', 'Flower Bed', 'Duck Pond', 'Daisy Ridge', 'Sandpit'];
