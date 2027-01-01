/** Everybody who played, on every figure, to sort any way you like. */
import { useState } from 'preact/hooks';
import type { JSX } from 'preact';
import { W } from './store.ts';
import { PlayerLink, plural, Rate, Seg } from './kit.tsx';
import { Key } from './charts.tsx';
import { Info } from './hint.tsx';
import { explainOnce } from './explain.ts';
import { FAMILY, FIGURES, placeIn, write, type Family, type Man } from './matchfigs.ts';
import type { Report } from '../world/report.ts';
import type { Side } from '../engine/types.ts';

export function MatchTable({ r, men, side, names, open }: { r: Report; men: Man[]; side: Side; names: [string, string]; open: (id: string) => void }): JSX.Element {
  const w = W(), [team, setTeam] = useState<'both' | 'us' | 'them'>('both'), [fam, setFam] = useState<Family>('goal'), [by, setBy] = useState<{ k: string; down: boolean }>({ k: 'Rating', down: true });
  const among = fam === 'keep' ? men.filter((m) => m.l.pos === 'GK') : men, figs = FIGURES[fam].filter((g) => among.some((m) => g[1](m))), f = figs.find((x) => x[0] === by.k), cols = figs.map((g) => among.flatMap((m) => g[1](m) ?? []));
  const get = (m: Man): number | string | null => (by.k === 'Name' ? m.l.name.replace(/^\S+\s/, '') : by.k === 'Mins' ? m.l.mins : f ? f[1](m) : m.l.rating);
  const rows = among.filter((m) => team === 'both' || (m.l.side === side) === (team === 'us')).sort((x, y) => { const u = get(x), v = get(y); if (u === null || v === null) return u === v ? 0 : u === null ? 1 : -1; const d = typeof u === 'string' ? u.localeCompare(v as string) : u - (v as number); return by.down ? -d : d; });
  const head = (k: string, text = false, less = false): JSX.Element => <th key={k} class={text ? 'named' : 'r'} aria-sort={by.k === k ? (by.down ? 'descending' : 'ascending') : undefined}><button data-tip={explainOnce(k)} onClick={() => setBy({ k, down: by.k === k ? !by.down : !text && !less })}>{k}{by.k === k ? (by.down ? ' ▾' : ' ▴') : ''}</button></th>;
  return (
    <section class="panel flush">
      <div class="row wrap between" style="padding:16px 20px 12px;gap:12px"><Seg label="Team" of={[['both', 'Both sides'], ['us', names[side]], ['them', names[1 - side]!]]} value={team} onPick={setTeam} />
        <Seg label="Which figures" of={(Object.keys(FIGURES) as Family[]).map((k) => [k, FAMILY[k]])} value={fam} onPick={(k) => { setFam(k); if (f) setBy({ k: 'Rating', down: true }); }} />
        <div class="row wrap between" style="width:100%"><Key of={[['var(--us)', names[side]], ['var(--them)', names[1 - side]!]]} /><Info about="this table" text={'Press a heading to sort, a row for his match, or his name for his own page.\nBrighter squares are better among everybody who played, both sides, however long they were on.\nRest on a heading for what it means. Anything nobody did is left out.'} /></div></div>
      <div class="scroll"><table class="heat after-table"><thead><tr><th class="r hide-s">No.</th>{head('Name', true)}{head('Mins')}{head('Rating')}{figs.map((g) => head(g[0], false, g[3]))}</tr></thead><tbody>{rows.map((m) => { const l = m.l, p = w.players[l.id]; return <tr key={l.id} class="press" onClick={() => open(l.id)}>
        <td class="r hide-s haze">{l.num}</td><td class="named"><i class="whose" style={{ background: l.side === side ? 'var(--us)' : 'var(--them)' }} />{p ? <PlayerLink p={p} /> : l.name}<div class="tiny haze">{l.pos}{l.sub ? ', came on' : ''}{l.st.goals ? <span class="good">, {plural(l.st.goals, 'goal')}</span> : ''}{l.st.assists ? <span class="good">, {plural(l.st.assists, 'assist')}</span> : ''}{l.red ? <span class="bad">, sent off</span> : l.yellow ? <span class="amber">, booked</span> : ''}{l.id === r.motm ? <span class="amber">, best on the pitch</span> : ''}</div></td>
        <td class="r">{Math.round(l.mins)}</td><td class="r"><Rate v={l.rating} /></td>
        {figs.map((g, i) => { const v = g[1](m); return <td key={g[0]} class="r" style={!v ? undefined : { background: `color-mix(in oklab, var(--us) ${Math.round((58 * Math.max(0, placeIn(cols[i]!, v, g[3]) - 0.35)) / 0.65)}%, transparent)` }}>{v ? write(g, v) : <span class="none">{v === null ? '-' : '0'}</span>}</td>; })}</tr>; })}</tbody></table></div>
    </section>
  );
}
