import type { JSX } from 'preact';
import { tab } from './store.ts';
import { Tabs } from './kit.tsx';
import { Selection, Style } from './selection.tsx';
import { Squad } from './squad.tsx';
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

export const HABIT_ASK: Array<[number, 1 | -1, string]> = [
  [0, 1, 'Keep it simple'], [1, 1, 'Look long earlier'], [1, -1, 'Stop hitting it long'], [2, 1, 'Look for the killer pass'], [2, -1, 'Stop forcing the killer pass'], [3, 1, 'Switch the play more'], [4, 1, 'Cross more often'], [4, -1, 'Cross less'],
  [5, 1, 'Carry the ball forward'], [5, -1, 'Release it instead of carrying'], [6, 1, 'Take your man on'], [6, -1, 'Stop taking men on'], [7, 1, 'Shoot when you get in the box'], [8, 1, 'Shoot from distance'], [8, -1, 'Stop shooting from distance'], [10, 1, 'Run in behind'], [10, -1, 'Stay in front of the defence'], [11, 1, 'Come short for it'], [11, -1, 'Stay high'],
];
export const habitAsk = (h: number, d: number): string => HABIT_ASK.find((x) => x[0] === h && x[1] === d)?.[2] ?? HABITS[h]!;
