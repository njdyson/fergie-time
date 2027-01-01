/** The analysis room. It shows what was counted and how far to trust it, and leaves the conclusions to the manager. */
import { signal } from '@preact/signals';
import type { JSX } from 'preact';
import { tab, W } from './store.ts';
import { Seg, Tabs } from './kit.tsx';
import { Info } from './hint.tsx';
import { Plot, Players } from './figures.tsx';
import { Study } from './study.tsx';
import { Worked } from './worked.tsx';
import { LastMatch } from './match.tsx';
import { seasonOf, type Season } from '../world/numbers.ts';
import { seasonName } from '../world/season.ts';

/** Which season was asked for. Until somebody asks, last season is shown while this one has no matches in it. */
const asked = signal<boolean | null>(null);
const inPast = (): boolean => { const n = W().numbers; return asked.value ?? (!!n?.last && !n.now.games.length); };
/** The season being looked at. Shots and maps are only kept for the one being played. */
export function looking(): Season { const w = W(), n = w.numbers; return inPast() && n?.last ? n.last : n?.now ?? seasonOf(w); }

const SAY: Record<string, string> = {
  last: 'Everything noted about your latest match, until you play the next one.',
  players: 'Everybody in both divisions, on anything that is counted.', plot: 'Set one figure against another and see who stands apart, and which things go together.',
  study: 'What a side does, where it does it, and what it lets others do.', worked: 'Two sets of your own matches, side by side, and how often luck alone would do the same.',
};
export function Room(): JSX.Element {
  const w = W(), t = tab.value.room ?? 'players', s = looking(), last = w.numbers?.last;
  return (
    <>
      <div class="row between wrap"><div><h1>Analysis<Info about="this page" text={SAY[t]!} /></h1></div>
        {last && t !== 'last' && <Seg label="Season" of={[['now', seasonName(w.season)], ['last', seasonName(last.season)]]} value={inPast() ? 'last' : 'now'} onPick={(k) => { asked.value = k === 'last'; }} />}</div>
      <Tabs of={[['players', 'Players'], ['last', 'Review last match'], ['plot', 'Patterns'], ['study', 'Opponent'], ['worked', 'Did it work?']]} value={t} onPick={(k) => { tab.value = { ...tab.value, room: k }; }} />
      {t === 'last' ? <LastMatch /> : !s.games.length ? <section class="panel"><p class="empty">{inPast() ? 'Nothing was kept from that season.' : 'Nothing to study yet. Every match in both divisions is counted from the next one on.'}{!inPast() && last ? ' Last season\'s figures are still here if you want them.' : ''}</p></section>
        : t === 'players' ? <Players s={s} /> : t === 'plot' ? <Plot s={s} /> : t === 'study' ? <Study s={s} /> : <Worked s={s} />}
      {t !== 'last' && s.from > 0 && s.games.length > 0 && <p class="tiny haze">Counted from matchday {s.from + 1}. Earlier matches were played before these figures were kept.</p>}
    </>
  );
}
