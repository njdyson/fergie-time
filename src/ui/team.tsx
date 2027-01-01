import type { JSX } from 'preact';
import { me, openPlayer, tab, theNorms, W } from './store.ts';
import { BROAD_NOTE, BroadCells, broadCols, Face, Glance, Meter, money, PlayerLink, PosTag, Rate, type Sorter, status, Tabs, useSort } from './kit.tsx';
import { Selection, Style } from './selection.tsx';
import { squadOf } from '../world/brains.ts';
import { seasonTotal } from '../world/week.ts';
import type { Player } from '../world/player.ts';
import { title } from '../world/style.ts';
import { HABITS } from '../engine/types.ts';

export function Team(): JSX.Element {
  const t = tab.value.team ?? 'side';
  return (
    <>
      <h1>{t === 'squad' ? 'Squad' : 'Team'}</h1>
      <Tabs of={[['side', 'Selection'], ['style', 'Style'], ['squad', 'Squad']]} value={t} onPick={(k) => { tab.value = { ...tab.value, team: k }; }} />
      {t === 'squad' ? <Squad /> : t === 'style' ? <Style /> : <Selection />}
    </>
  );
}

const avg = (p: Player): number => (p.form.length ? p.form.reduce((a, b) => a + b, 0) / p.form.length : 0);
function Squad(): JSX.Element {
  const w = W(), c = me(), sq = squadOf(w, c), nm = theNorms(), order = ['GK', 'LB', 'CB', 'RB', 'DM', 'CM', 'AM', 'LM', 'RM', 'LW', 'RW', 'ST'];
  const cols: Sorter<Player>[] = [
    { key: 'pos', label: 'Pos', get: (p) => 20 - order.indexOf(p.pos[0]!) }, { key: 'name', label: 'Name', get: (p) => p.last }, { key: 'age', label: 'Age', r: true, get: (p) => p.age }, ...broadCols<Player>((p) => p),
    { key: 'energy', label: 'Energy', hide: true, get: (p) => p.energy }, { key: 'form', label: 'Form', r: true, get: avg }, { key: 'apps', label: 'Apps', r: true, hide: true, get: (p) => seasonTotal(p, w.season).apps }, { key: 'goals', label: 'Goals', r: true, hide: true, get: (p) => seasonTotal(p, w.season).goals }, { key: 'assists', label: 'Assists', r: true, hide: true, get: (p) => seasonTotal(p, w.season).assists },
    { key: 'content', label: 'Mood', hide: true, get: (p) => p.content }, { key: 'wage', label: 'Wage', r: true, hide: true, get: (p) => p.wage }, { key: 'contract', label: 'Contract', r: true, hide: true, get: (p) => p.contract }, { key: 'value', label: 'Value', r: true, get: (p) => p.value },
  ];
  const { rows, head, by } = useSort(sq, cols, 'pos');
  return (
    <section class="panel flush"><div class="row hide-l" style="padding:14px 16px 4px">{by}</div><div class="scroll"><table><thead><tr>{cols.map(head)}</tr></thead><tbody>{rows.map((p) => { const s = status(p), t = seasonTotal(p, w.season); return (
      <tr key={p.id} class="press" onClick={() => openPlayer(p.id)}><td><PosTag pos={p.pos[0]!} /></td><td><span class="row"><Face p={p} size={44} /><span style="min-width:0"><PlayerLink p={p} full /><div class="tiny haze">{title(p, nm)}{s ? <span class={s.tone === 'bad' ? 'bad' : 'amber'}>, {s.text.toLowerCase()}</span> : ''}{p.listed ? ', for sale' : ''}</div><Glance p={p} cls="hide-l" /></span></span></td><td class="r">{p.age}</td><BroadCells p={p} /><td class="hide-s" style="width:74px"><Meter v={p.energy} label="Energy" /></td><td class="r"><Rate v={avg(p)} /></td><td class="r hide-s">{t.apps}</td><td class="r hide-s">{t.goals}</td><td class="r hide-s">{t.assists}</td><td class="hide-s small mist">{p.unhappy ? <span class="bad">Wants away</span> : p.content > 0.7 ? 'Happy' : p.content > 0.4 ? 'Fine' : p.content > 0.2 ? 'Restless' : 'Fed up'}</td><td class="r hide-s">{money(p.wage)}</td><td class="r hide-s">{p.contract <= 1 ? <span class="amber">This summer</span> : `${p.contract} yrs`}</td><td class="r">{money(p.value)}</td></tr>); })}</tbody></table></div><p class="tiny haze" style="padding:10px 20px 14px">{BROAD_NOTE}</p></section>
  );
}

export const HABIT_ASK: Array<[number, 1 | -1, string]> = [
  [0, 1, 'Keep it simple'], [1, 1, 'Look long earlier'], [1, -1, 'Stop hitting it long'], [2, 1, 'Look for the killer pass'], [2, -1, 'Stop forcing the killer pass'], [3, 1, 'Switch the play more'], [4, 1, 'Cross more often'], [4, -1, 'Cross less'],
  [5, 1, 'Carry the ball forward'], [5, -1, 'Release it instead of carrying'], [6, 1, 'Take your man on'], [6, -1, 'Stop taking men on'], [7, 1, 'Shoot when you get in the box'], [8, 1, 'Shoot from distance'], [8, -1, 'Stop shooting from distance'], [10, 1, 'Run in behind'], [10, -1, 'Stay in front of the defence'], [11, 1, 'Come short for it'], [11, -1, 'Stay high'],
];
export const habitAsk = (h: number, d: number): string => HABIT_ASK.find((x) => x[0] === h && x[1] === d)?.[2] ?? HABITS[h]!;
