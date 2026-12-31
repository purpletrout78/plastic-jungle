import { ARMY, COLORS } from './defs';

/** How the armies are dressed. It lives in this browser only and never touches the rules or the other players. */
export interface Look { mine: number; rival: number; style: number; finish: number; troop: number; sarge: number }
export const LOOK: Look = { mine: 0, rival: 1, style: 1, finish: 0, troop: 6, sarge: 5 };
/** c is the plastic itself; ui is the same hue made bright enough for maps, flags and numbers. */
export const PLASTICS = [
  { name: 'Green', c: '#4c8f35', ui: '#86d95a' }, { name: 'Tan', c: '#c99a58', ui: '#f0c485' }, { name: 'Grey', c: '#76838b', ui: '#c0ced6' }, { name: 'Blue', c: '#1f66dc', ui: '#5a9bff' },
  { name: 'Red', c: '#c8281e', ui: '#ff6a58' }, { name: 'Orange', c: '#f2781a', ui: '#ffa23a' }, { name: 'Yellow', c: '#f0b414', ui: '#ffd84a' }, { name: 'Purple', c: '#6b3cc4', ui: '#b08cff' },
  { name: 'Pink', c: '#ee5598', ui: '#ff93c2' }, { name: 'Mint', c: '#1fb489', ui: '#5fe8bf' }, { name: 'Ivory', c: '#e4dac2', ui: '#fff6df' }, { name: 'Coal', c: '#2f353a', ui: '#a4aeb8' },
] as const;
/** The colour that stands out best against each plastic, and against grass. */
export const RIVAL = [4, 3, 5, 5, 3, 3, 3, 6, 3, 4, 4, 5];
export const HATS = ['helmet', 'net', 'goggles', 'beret', 'campaign', 'cap'] as const, HAT_NAMES = ['Helmet', 'Net helmet', 'Goggles', 'Beret', 'Ranger hat', 'Officer cap'];
export const STYLES = ['Classic', 'Commando'], STYLE_NOTES = ['On an oval base, hops into battle', 'No base, runs on both legs'], FINISHES = ['New', 'Matte', 'Played with'];
const pickN = (v: unknown, n: number, or: number) => (Number.isInteger(v) && (v as number) >= 0 && (v as number) < n ? (v as number) : or);
export const clean = (o: Partial<Look> | null | undefined): Look => { const l: Look = { mine: pickN(o?.mine, PLASTICS.length, 0), rival: pickN(o?.rival, PLASTICS.length, 1), style: pickN(o?.style, 2, 1), finish: pickN(o?.finish, 3, 0), troop: pickN(o?.troop, 7, 6), sarge: pickN(o?.sarge, 6, 5) }; if (l.rival === l.mine) l.rival = l.mine === 1 ? 0 : 1; return l; };
/** Hat for one figure. The rival never wears the same as you, so a shape tells friend from foe as well as a colour. */
export function hat(l: Look, mine: boolean, sarge: boolean, v: number): string {
  if (sarge) return 'sarge_' + HATS[mine ? l.sarge : l.sarge === 5 ? 4 : 5];
  const t = l.troop === 6 ? [0, 1, 2, 0][v & 3] : l.troop; return 'head_' + HATS[mine ? t : l.troop === 1 ? 0 : l.troop === 6 ? 3 : 1];
}
/** Paints both armies. `team` is the side this player fights for. */
export function dress(l: Look, team: number) { Object.assign(LOOK, l); const a = ARMY as unknown as string[], c = COLORS as unknown as string[]; [l.mine, l.rival].forEach((p, i) => { const t = i ? 1 - team : team; a[t] = PLASTICS[p].name; c[t] = PLASTICS[p].ui; }); return [0, 1].map((t) => PLASTICS[t === team ? l.mine : l.rival].c); }
