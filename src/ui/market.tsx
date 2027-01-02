import { useMemo, useState } from 'preact/hooks';
import type { JSX } from 'preact';
import { act, me, openPlayer, rev, tab, theNorms, W } from './store.ts';
import { BROAD_NOTE, BroadCells, broadCols, ClubLink, Face, Glance, Meter, money, MoreFilters, PlayerLink, PlayTags, PosTag, type Sorter, Tabs, useSort } from './kit.tsx';
import { Info } from './hint.tsx';
import { OfferButtons } from './inbox.tsx';
import { Scouts } from './scouts.tsx';
import { Hiring } from './hiring.tsx';
import { asking, GROUPS, playsFor, refuses, wageBill, windowNote, windowOpen } from '../world/market.ts';
import { title, type Group } from '../world/style.ts';
import { clubName } from '../world/elsewhere.ts';
import type { Player } from '../world/player.ts';
import { playsAt, SIDES, type Side } from '../world/plays.ts';
import type { Club } from '../world/types.ts';

export const GN: Record<Group, string> = { GK: 'Keepers', CB: 'Centre backs', FB: 'Full backs', DM: 'Holding midfielders', CM: 'Central midfielders', AM: 'Attacking midfielders', W: 'Wide players', ST: 'Strikers' };
export function Market(): JSX.Element {
  const w = W(), t = tab.value.market ?? 'find', c = me();
  return (
    <>
      <div class="row between wrap pagehead"><h1>{t === 'staff' ? 'Staff market' : 'Transfer market'}</h1><span class="mist">{t === 'staff' ? 'Staff can come and go at any time' : windowNote(w)}. <b class="num" style="color:var(--ink)">{money(c.cash)}</b> to spend, wages {money(wageBill(w, c))} a week.</span></div>
      <Tabs of={[['find', 'Find a player'], ['scouts', 'Scouts'], ['list', 'Shortlist'], ['offers', 'Offers', w.offers.length], ['staff', 'Staff']]} value={t} onPick={(k) => { tab.value = { ...tab.value, market: k }; }} />
      {t === 'find' ? <Find /> : t === 'scouts' ? <Scouts /> : t === 'list' ? <Shortlist /> : t === 'staff' ? <Hiring /> : <Offers />}
    </>
  );
}
interface Row { p: Player; c: Club | null; /** the name of his club, ours or not */ at: string | null; ask: number }
/** He came on to the market since the last match. */
const isNew = (md: number, p: Player): boolean => p.came !== undefined && md - p.came <= 1;

function Find(): JSX.Element {
  const w = W(), my = me(), [q, setQ] = useState(''), [g, setG] = useState<Group | ''>(''), [max, setMax] = useState(-1), [side, setSide] = useState<Side>(''), [from, setFrom] = useState(0), [age, setAge] = useState(0), [will, setWill] = useState(true), [sale, setSale] = useState(false), [away, setAway] = useState(false), [n, setN] = useState(40), [open, setOpen] = useState(false);
  const all = useMemo(() => { const own = new Map<string, Club>(); for (const c of w.clubs) for (const id of c.squad) own.set(id, c); return Object.values(w.players).filter((p) => own.get(p.id)?.id !== w.me).map((p): Row => { const c = own.get(p.id) ?? null; return { p, c, at: playsFor(w, p, c), ask: asking(w, c, p) }; }); }, [w, rev.value]);
  const s = q.trim().toLowerCase();
  const found = all.filter(({ p, c, at, ask }) => !!playsAt(p, g, side) && (!max || ask <= (max < 0 ? Math.max(1, my.cash) : max)) && p.age >= from && (!age || p.age <= age) && (!s || `${p.first} ${p.last} ${at ?? ''}`.toLowerCase().includes(s)) && (!sale || p.listed || !c || p.unhappy || p.contract <= 1) && (!away || p.until !== undefined) && (!will || !refuses(w, p, my)));
  const cols: Sorter<Row>[] = [{ key: 'pos', label: 'Pos', get: (r) => r.p.pos[0]! }, { key: 'name', label: 'Name', get: (r) => r.p.last }, { key: 'club', label: 'Club', hide: true, get: (r) => r.at ?? '' }, { key: 'age', label: 'Age', r: true, get: (r) => r.p.age }, ...broadCols<Row>((r) => r.p), { key: 'known', label: 'Known', hide: true, get: (r) => r.p.known }, { key: 'wage', label: 'Wage', r: true, hide: true, get: (r) => r.p.wage }, { key: 'ask', label: 'Likely price', r: true, get: (r) => r.ask }];
  const { rows, head, by } = useSort(found, cols, 'ask'), nm = theNorms();
  return (
    <>
      <section class="panel"><div class="row hide-l" style="gap:12px">{by}<MoreFilters on={[q.trim(), g, side, max !== 0, from, age, will, sale, away].filter(Boolean).length} open={open} set={setOpen} /></div>
        <div class={`row wrap asks tucked ${open ? 'open' : ''}`} style="align-items:flex-end;gap:14px">
        <label class="field" style="flex:1 1 180px;max-width:360px"><span>Name or club</span><input type="search" value={q} onInput={(e) => setQ(e.currentTarget.value)} /></label>
        <label class="field" style="flex:0 1 190px"><span>Position</span><select value={g} onChange={(e) => setG(e.currentTarget.value as Group | '')}><option value="">Any</option>{GROUPS.map((x) => <option key={x} value={x}>{GN[x]}</option>)}</select></label>
        <label class="field" style="flex:0 1 100px"><span>Side</span><select value={side} onChange={(e) => setSide(e.currentTarget.value as Side)}><option value="">Any</option>{SIDES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
        <label class="field" style="flex:0 1 150px"><span>Price up to</span><select value={max} onChange={(e) => setMax(Number(e.currentTarget.value))}><option value={0}>Any</option><option value={-1}>What we have</option>{[250, 500, 1000, 2000, 4000, 8000, 15000].map((x) => <option key={x} value={x}>{money(x)}</option>)}</select></label>
        <label class="field" style="flex:0 1 110px"><span>Age from</span><select value={from} onChange={(e) => { const v = Number(e.currentTarget.value); setFrom(v); if (age && v > age) setAge(0); }}><option value={0}>Any</option>{[20, 22, 24, 27, 30, 32, 34].map((x) => <option key={x} value={x}>{x}</option>)}</select></label>
        <label class="field" style="flex:0 1 110px"><span>Age up to</span><select value={age} onChange={(e) => { const v = Number(e.currentTarget.value); setAge(v); if (v && v < from) setFrom(0); }}><option value={0}>Any</option>{[19, 21, 23, 26, 29, 31, 33].map((x) => <option key={x} value={x}>{x}</option>)}</select></label>
        <label class="check" style="min-height:38px"><input type="checkbox" checked={will} onChange={(e) => setWill(e.currentTarget.checked)} />Would join us</label><label class="check" style="min-height:38px"><input type="checkbox" checked={sale} onChange={(e) => setSale(e.currentTarget.checked)} />Could be available</label><label class="check" style="min-height:38px" data-tip="Men for sale abroad and below our divisions, and men out of contract. More come every week."><input type="checkbox" checked={away} onChange={(e) => setAway(e.currentTarget.checked)} />From outside our leagues</label>
      </div></section>
      <section class="panel flush"><p class="small mist" style="padding:12px 20px 0" role="status">{found.length.toLocaleString('en-GB')} players<Info about="these columns" text={(g || side ? 'Includes men who can play there as a second position.\n' : '') + BROAD_NOTE} /></p><div class="scroll"><table><thead><tr>{cols.map(head)}</tr></thead><tbody>{rows.slice(0, n).map(({ p, c, at, ask }) => <tr key={p.id} class="press" onClick={() => openPlayer(p.id)}><td><PlayTags p={p} g={g} side={side} /></td><td><span class="row"><Face p={p} size={52} /><span><PlayerLink p={p} full />{isNew(w.md, p) && <span class="tag good" style="margin-left:6px">New</span>}<div class="tiny haze">{title(p, nm)}{p.listed ? <span class="amber">, for sale</span> : p.unhappy ? <span class="amber">, wants away</span> : c && p.contract <= 1 ? ', contract ending' : ''}</div><Glance p={p} cls="hide-l" /></span></span></td><td class="hide-s">{c ? <ClubLink c={c} /> : <span class="mist">{at ?? 'None'}</span>}</td><td class="r">{p.age}</td><BroadCells p={p} /><td class="hide-s" style="width:70px"><Meter v={p.known} colour="var(--us)" label="How well we know him" /></td><td class="r hide-s">{money(p.wage)}</td><td class="r">{at ? money(ask) : 'Free'}</td></tr>)}{!found.length && <tr><td colSpan={11} class="empty">Nobody fits. Loosen a filter.</td></tr>}</tbody></table></div>{found.length > n && <div style="padding:12px 20px 16px"><button class="btn" onClick={() => setN(n + 60)}>Show more</button></div>}</section>
    </>
  );
}

function Shortlist(): JSX.Element {
  const w = W(), nm = theNorms(), row = (id: string, right: JSX.Element): JSX.Element | null => { const p = w.players[id]; if (!p) return null; const c = w.clubs.find((x) => x.squad.includes(id)); return <li key={id} class="row"><Face p={p} size={44} /><PosTag pos={p.pos[0]!} /><span class="grow"><PlayerLink p={p} full /><div class="small mist clip">{title(p, nm)}, {p.age}{playsFor(w, p, c) ? `, ${playsFor(w, p, c)}` : ''}.</div><Glance p={p} /></span>{right}</li>; };
  return (
    <section class="panel"><header><h2>Shortlist</h2></header><ul class="list">{w.shortlist.map((id) => row(id, <button class="btn quiet small" onClick={() => act((x) => { x.shortlist = x.shortlist.filter((i) => i !== id); })}>Remove</button>))}</ul>{!w.shortlist.length && <p class="empty">Players you add from their profile will wait here.</p>}</section>
  );
}

/** A club abroad or below us has no page of its own. */
function Bidder({ id }: { id: string }): JSX.Element { const c = W().clubs.find((x) => x.id === id); return c ? <ClubLink c={c} /> : <b>{clubName(W(), id)}</b>; }
function Offers(): JSX.Element {
  const w = W();
  return <section class="panel"><header><h2>Offers for your players</h2></header>{!w.offers.length && <p class="empty">{windowOpen(w) ? 'Nobody is asking. Put a player up for sale under Contract on his profile, and clubs here and abroad will hear about him.' : `Nobody can bid while the window is closed. ${windowNote(w)}.`}</p>}<ul class="list">{w.offers.map((o) => { const p = w.players[o.player]!; return <li key={o.id} class="row wrap"><Face p={p} size={52} /><div class="grow" style="flex-basis:190px"><PlayerLink p={p} full /><div class="small mist"><Bidder id={o.from} /> offer {money(o.fee)}. We value him at {money(p.value)}.</div></div><div class="row"><OfferButtons id={o.id} /></div></li>; })}</ul></section>;
}
