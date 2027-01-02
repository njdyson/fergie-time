/** Clubs that are only names: abroad, or below the two divisions. Nobody is seen playing for them, but plenty once did, and some are sold by them: see outsiders.ts. All invented. */
import type { Nation } from './names.ts';
import type { World } from './types.ts';

/** lowest and highest standing, on the same scale as our own clubs, where the best is 1 and the worst about 0.05 */
type Land = [low: number, high: number, clubs: string[]];
const split = (s: string): string[] => s.split(', ');
const LOWER: Land = [-0.45, 0.05, split('Applewick Town, Burnsedge, Cobbleton Rovers, Dunmere Borough, Emberley, Farnholt United, Gullane Park, Hawksmere Town, Inglethorpe, Kestrelby, Lowmarsh, Netherby Vale, Otterford Town, Penwhistle, Risborne Athletic, Stonebeck')];
const LANDS: Partial<Record<Nation, Land>> = {
  SCO: [-0.1, 0.6, split('Strathmorlich, Glenfarrow Thistle, Inverlochan, Kirkbrae Athletic, Dunskellar')], IRL: [-0.3, 0.25, split('Ballyfermoy Celtic, Carrigmore Town, Rathsheelin, Inishowen Harps')], WAL: [-0.35, 0.15, split('Llanfarwen Town, Cwmderi Valley, Porthmynydd')],
  FRA: [0.2, 1, split('Racing Valmont, Olympique Serrac, Stade Montrevel, AS Fontclaire, Étoile Rochemer, FC Aubrac-sur-Lys')], ESP: [0.25, 1, split('Real Almendra, Atlético Montejara, CD Ribera Alta, Deportivo Salinera, UD Torrequemada, Unión Valdemar')], GER: [0.25, 1, split('Eintracht Falkenau, SV Rheinfels, TSG Lindenburg, VfL Hohenwald, Fortuna Altstetten, SC Morgenthal')],
  ITA: [0.25, 1, split('Virtus Montalba, AC Ferrosa, Calcio Portovero, US Castelfiore, Sporting Lucerna Alta, Pro Brentella')], NED: [0.05, 0.8, split('SC Oosterwaard, FC Lindehoven, Sparta Zeewolde-Noord, VV Dijkstad, De Molens')], POR: [0.05, 0.85, split('Sporting Valedouro, CD Atalaia Norte, Académico Ribamar, União Serrinha')],
  BRA: [0.1, 0.8, split('Esporte Clube Itaranã, Atlético Jacarandá, Grêmio Paranaguara, Santa Vitória FC, Nacional do Cerrado')], ARG: [0.1, 0.75, split('Club Atlético Las Lomadas, Deportivo Río Pardo, Unión Quebrada, Racing de Alvear Sur')], CRO: [-0.1, 0.5, split('NK Vrelograd, HNK Jadranka, NK Slavonac Brod')],
  SWE: [-0.2, 0.35, split('IFK Norrvalla, Björkdalens IF, Västerhamn FF')], DEN: [-0.15, 0.45, split('Skovhavn BK, FC Vesterholm, Lillebjerg IF')], NGA: [-0.4, 0.05, split('Kaduru Stars, Lagoon City FC, Obanta United')], SEN: [-0.4, 0, split('Étoile de Ngorane, AS Casarine, Jeunesse Thiaroy')], GHA: [-0.4, 0, split('Ashanfo Gold Stars, Volta Hearts, Sekondra Lions')],
  MAR: [-0.25, 0.25, split('Wydan Atlas, Raja Tensift, Olympic Zerhoun')], JPN: [-0.15, 0.4, split('Minatogawa SC, Kitahama Blaze, Shiomi Albatross')], KOR: [-0.15, 0.35, split('Hanbit Tigers, Daeseong FC, Namhae Motors')], USA: [-0.2, 0.3, split('Cascade City SC, Lakeport Union, Redwood FC')],
};
export interface Elsewhere { id: string; name: string; rep: number; /** the middle of the league they play in */ mid: number }
const make = (key: string, [lo, hi, xs]: Land): Elsewhere[] => xs.map((name, i) => ({ id: `${key}${i}`, name, rep: Math.round((hi - ((hi - lo) * i) / Math.max(1, xs.length - 1)) * 100) / 100, mid: (lo + hi) / 2 }));
/** Below our two divisions. */
export const BELOW = make('low', LOWER);
/** Where a man of this nation starts out, if it is not with us. */
export const ABROAD = Object.fromEntries(Object.entries(LANDS).map(([k, v]) => [k, make(`${k.toLowerCase()}-`, v)])) as Partial<Record<Nation, Elsewhere[]>>;
export const CLUBS: ReadonlyMap<string, Elsewhere> = new Map([...BELOW, ...Object.values(ABROAD).flat()].map((c) => [c.id, c]));
/** The name of any club a player has been at, ours or not. */
export const clubName = (w: World, id: string): string => w.clubs.find((c) => c.id === id)?.name ?? w.called?.others[id] ?? CLUBS.get(id)?.name ?? 'Another club';
/** A club that is only a name, by what this career calls it. */
export const outside = (w: World, id: string): Elsewhere | undefined => { const c = CLUBS.get(id); return c && { ...c, name: clubName(w, id) }; };
