/** The squad as a list to sort and narrow down, and the page where shirt numbers are given out. */
import { signal } from '@preact/signals';
import { useState } from 'preact/hooks';
import type { JSX } from 'preact';
import { act, me, openPlayer, theNorms, W } from './store.ts';
import { BROAD_NOTE, BroadCells, broadCols, Dialog, Face, Glance, Meter, money, PlayerLink, PosTag, Rate, type Sorter, status, useSort } from './kit.tsx';
import { Info } from './hint.tsx';
import { GN } from './market.tsx';
import { squadOf } from '../world/brains.ts';
import { GROUPS } from '../world/market.ts';
import { scoresOf } from '../world/numbers.ts';
import type { Player } from '../world/player.ts';
import { giveShirt, TOP_SHIRT } from '../world/shirts.ts';
import { groupOf, title, type Group } from '../world/style.ts';
import { seasonTotal } from '../world/week.ts';
import type { Pos } from '../engine/types.ts';

const avg = (p: Player): number => (p.form.length ? p.form.reduce((a, b) => a + b, 0) / p.form.length : 0);
const ORDER: Pos[] = ['GK', 'LB', 'CB', 'RB', 'DM', 'CM', 'AM', 'LM', 'RM', 'LW', 'RW', 'ST'];

const AGES: Record<string, [string, (n: number) => boolean]> = { a: ['21 or under', (n) => n <= 21], b: ['22 to 25', (n) => n >= 22 && n <= 25], c: ['26 to 29', (n) => n >= 26 && n <= 29], d: ['30 or over', (n) => n >= 30] };
const DEALS: Record<string, [string, (n: number) => boolean]> = { a: ['Ends this summer', (n) => n <= 1], b: ['2 years or less', (n) => n <= 2], c: ['3 years or more', (n) => n >= 3] };
/** What can be asked of him, all of it on show in the table. Nothing here may look at his real skills. */
const score = (k: 'att' | 'pas' | 'def' | 'phy') => (p: Player): number | undefined => { const at = scoresOf(W(), p.id)?.at; return k === 'def' ? at?.gk ?? at?.def : at?.[k]; };
const OUT_OF_100 = [30, 40, 50, 60, 70, 80], total = (k: 'apps' | 'goals' | 'assists') => (p: Player): number => seasonTotal(p, W().season)[k];
const STATS: Record<string, { name: string; at: number[]; get: (p: Player) => number | undefined }> = {
  att: { name: 'Attacking', at: OUT_OF_100, get: score('att') }, pas: { name: 'Passing', at: OUT_OF_100, get: score('pas') }, def: { name: 'Defending', at: OUT_OF_100, get: score('def') }, phy: { name: 'Physical', at: OUT_OF_100, get: score('phy') },
  form: { name: 'Form', at: [6, 6.5, 7, 7.5, 8], get: (p) => avg(p) || undefined }, apps: { name: 'Apps', at: [1, 5, 10, 20, 30], get: total('apps') }, goals: { name: 'Goals', at: [1, 3, 5, 10, 15], get: total('goals') }, assists: { name: 'Assists', at: [1, 3, 5, 10], get: total('assists') },
};
interface Ask { g: Group | ''; age: string; deal: string; stat: string; least: number; q: string }
const ANY: Ask = { g: '', age: '', deal: '', stat: '', least: 0, q: '' };
/** Kept while you look at a player or another page. */
const ask = signal<Ask>(ANY);
const does = (p: Player, g: Group): Pos | undefined => p.pos.find((x) => groupOf(x) === g);
function fits(p: Player, a: Ask): boolean {
  const q = a.q.trim().toLowerCase();
  return (!a.g || !!does(p, a.g)) && (!a.age || AGES[a.age]![1](p.age)) && (!a.deal || DEALS[a.deal]![1](p.contract)) && (!a.stat || (STATS[a.stat]!.get(p) ?? -1) >= a.least) && (!q || (/^\d+$/.test(q) ? p.num === Number(q) : `${p.first} ${p.last}`.toLowerCase().includes(q)));
}

export function Squad(): JSX.Element {
  const w = W(), c = me(), sq = squadOf(w, c), nm = theNorms(), a = ask.value, found = sq.filter((p) => fits(p, a)), set = (x: Partial<Ask>): void => { ask.value = { ...a, ...x }; };
  const on = [a.g, a.age, a.deal, a.stat, a.q.trim()].filter(Boolean).length, [open, setOpen] = useState(on > 0), [shirts, setShirts] = useState<string | null>(null);
  const cols: Sorter<Player>[] = [
    { key: 'num', label: 'No.', get: (p) => -p.num }, { key: 'pos', label: 'Pos', hide: true, get: (p) => 20 - ORDER.indexOf(p.pos[0]!) }, { key: 'name', label: 'Name', get: (p) => p.last }, { key: 'age', label: 'Age', r: true, get: (p) => p.age }, ...broadCols<Player>((p) => p),
    { key: 'energy', label: 'Energy', hide: true, get: (p) => p.energy }, { key: 'form', label: 'Form', r: true, get: avg }, { key: 'apps', label: 'Apps', r: true, hide: true, get: total('apps') }, { key: 'goals', label: 'Goals', r: true, hide: true, get: total('goals') }, { key: 'assists', label: 'Assists', r: true, hide: true, get: total('assists') },
    { key: 'content', label: 'Mood', hide: true, get: (p) => p.content }, { key: 'wage', label: 'Wage', r: true, hide: true, get: (p) => p.wage }, { key: 'contract', label: 'Contract', r: true, hide: true, get: (p) => p.contract }, { key: 'value', label: 'Value', r: true, get: (p) => p.value },
  ];
  const { rows, head, by } = useSort(found, cols, 'pos'), st = a.stat ? STATS[a.stat]! : null;
  const pick = (label: string, v: string, of: Array<[string, string]>, to: (k: string) => void, any = 'Any'): JSX.Element => <label class="field"><span>{label}</span><select value={v} onChange={(e) => to(e.currentTarget.value)}>{any && <option value="">{any}</option>}{of.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>;
  return (
    <>
      <section class="panel">
        <div class="row hide-l" style="align-items:flex-end;gap:12px">{by}<button class="btn" aria-expanded={open} onClick={() => setOpen(!open)}>Filters{on ? ` (${on})` : ''}</button></div>
        <div class={`sift ${open ? 'open' : ''}`}>
          {pick('Position', a.g, GROUPS.map((g) => [g, GN[g]]), (k) => set({ g: k as Group | '' }))}
          {pick('Age', a.age, Object.entries(AGES).map(([k, x]) => [k, x[0]]), (k) => set({ age: k }))}
          {pick('Contract', a.deal, Object.entries(DEALS).map(([k, x]) => [k, x[0]]), (k) => set({ deal: k }))}
          {pick('Stat', a.stat, Object.entries(STATS).map(([k, x]) => [k, x.name]), (k) => set({ stat: k, least: k ? STATS[k]!.at[k in { att: 1, pas: 1, def: 1, phy: 1 } ? 2 : 0]! : 0 }))}
          {st && pick('At least', String(a.least), st.at.map((n) => [String(n), String(n)]), (k) => set({ least: Number(k) }), '')}
          <label class="field"><span>Name or number</span><input type="search" value={a.q} onInput={(e) => set({ q: e.currentTarget.value })} /></label>
        </div>
      </section>
      <section class="panel flush"><div class="row between wrap" style="padding:12px 20px 4px"><span class="small mist" role="status">{on ? `${found.length} of ${sq.length} players` : `${sq.length} players`}<Info about="these columns" text={[a.g && 'Includes men who can play there as a second position.', ['att', 'pas', 'def', 'phy', 'form'].includes(a.stat) && 'Men who have not played enough to have that figure are left out.', BROAD_NOTE].filter(Boolean).join('\n')} />{on > 0 && <button class="link" style="margin-left:12px" onClick={() => { ask.value = ANY; }}>Clear filters</button>}</span><button class="btn small" onClick={() => setShirts('')}>Change numbers</button></div>
        <div class="scroll"><table class="squad"><thead><tr>{cols.map(head)}</tr></thead><tbody>{rows.map((p) => { const s = status(p), t = seasonTotal(p, w.season), as = a.g ? does(p, a.g) : undefined, tags = <>{[p.pos[0]!, ...(as && as !== p.pos[0] ? [as] : [])].map((x, i) => <div key={x} style="margin-top:3px"><PosTag pos={x} off={i > 0} /></div>)}</>; return (
          <tr key={p.id} class="press" onClick={() => openPlayer(p.id)}><td><button class="shirtno" aria-label={`${p.last} wears ${p.num}. Change his number`} data-tip="Change his number" onClick={(e) => { e.stopPropagation(); setShirts(p.id); }}>{p.num}</button><div class="hide-l">{tags}</div></td><td class="hide-s">{tags}</td><td><span class="row"><Face p={p} size={44} /><span style="min-width:0"><PlayerLink p={p} full /><div class="tiny haze">{title(p, nm)}{s ? <span class={s.tone === 'bad' ? 'bad' : 'amber'}>, {s.text.toLowerCase()}</span> : ''}{p.listed ? ', for sale' : ''}</div><Glance p={p} cls="hide-l" /></span></span></td><td class="r">{p.age}</td><BroadCells p={p} /><td class="hide-s" style="width:74px"><Meter v={p.energy} label="Energy" /></td><td class="r formed"><Rate v={avg(p)} /></td><td class="r hide-s">{t.apps}</td><td class="r hide-s">{t.goals}</td><td class="r hide-s">{t.assists}</td><td class="hide-s small mist">{p.unhappy ? <span class="bad">Wants away</span> : p.content > 0.7 ? 'Happy' : p.content > 0.4 ? 'Fine' : p.content > 0.2 ? 'Restless' : 'Fed up'}</td><td class="r hide-s">{money(p.wage)}</td><td class="r hide-s">{p.contract <= 1 ? <span class="amber">This summer</span> : `${p.contract} yrs`}</td><td class="r">{money(p.value)}</td></tr>); })}{!found.length && <tr><td colSpan={cols.length} class="empty">Nobody fits. Loosen a filter.</td></tr>}</tbody></table></div></section>
      {shirts !== null && <Shirts first={shirts} onClose={() => setShirts(null)} />}
    </>
  );
}

/** Every number there is, and who has it. Press a man, then the number he should wear. */
function Shirts({ first, onClose }: { first: string; onClose: () => void }): JSX.Element {
  const w = W(), c = me(), by = new Map(squadOf(w, c).map((p) => [p.num, p])), [id, setId] = useState(first), [done, setDone] = useState(''), p = w.players[id];
  const press = (n: number): void => {
    const q = by.get(n);
    if (!p) { if (q) setId(q.id); return; }
    if (q !== p) { const had = act((x) => giveShirt(x, c, p.id, n)); setDone(had ? `${p.last} takes ${n} and ${had.last} takes ${had.num}.` : `${p.last} takes ${n}.`); }
    setId('');
  };
  return (
    <Dialog title="Squad numbers" onClose={onClose} wide>
      <p class="small mist shirtsay" role="status">{p ? <>Choose a number for <b style="color:var(--ink)">{p.first} {p.last}</b>, who wears {p.num}. If a team-mate has it, they swap.</> : <>{done && <b class="good">{done} </b>}Press a player, then the number he should wear.</>}</p>
      <div class="shirts">{Array.from({ length: TOP_SHIRT }, (_, i) => i + 1).map((n) => { const q = by.get(n); return <button key={n} class={q ? 'worn' : ''} disabled={!q && !p} aria-pressed={!!q && q === p} aria-label={q ? `${n}, ${q.first} ${q.last}` : `${n}, free`} onClick={() => press(n)}><b>{n}</b><span>{q?.last ?? ''}</span></button>; })}</div>
      <div class="row end shirtsdone"><button class="btn main" onClick={onClose}>Done</button></div>
    </Dialog>
  );
}
