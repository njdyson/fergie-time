import { useMemo, useState } from 'preact/hooks';
import type { JSX } from 'preact';
import { act, me, openPlayer, rev, tab, theNorms, W } from './store.ts';
import { ClubLink, Face, guess, Level, Meter, money, PlayerLink, PosTag, promise, Tabs, useSort, type Sorter } from './kit.tsx';
import { OfferButtons } from './home.tsx';
import { asking, GROUPS, refuses, wageBill, windowNote } from '../world/market.ts';
import { groupOf, title, type Group } from '../world/style.ts';
import { clubOf } from '../world/brains.ts';
import { SCOUTS } from '../world/week.ts';
import type { Player } from '../world/player.ts';
import type { Club } from '../world/types.ts';

const GN: Record<Group, string> = { GK: 'Keepers', CB: 'Centre backs', FB: 'Full backs', DM: 'Holding midfielders', CM: 'Central midfielders', AM: 'Attacking midfielders', W: 'Wide players', ST: 'Strikers' };
export function Market(): JSX.Element {
  const w = W(), t = tab.value.market ?? 'find', c = me();
  return (
    <>
      <div class="row between wrap"><h1>Transfer market</h1><span class="mist">{windowNote(w)}. <b class="num" style="color:var(--ink)">{money(c.cash)}</b> to spend, wages {money(wageBill(w, c))} a week.</span></div>
      <Tabs of={[['find', 'Find a player'], ['list', 'Shortlist and scouts'], ['offers', 'Offers', w.offers.length]]} value={t} onPick={(k) => { tab.value = { ...tab.value, market: k }; }} />
      {t === 'find' ? <Find /> : t === 'list' ? <Shortlist /> : <Offers />}
    </>
  );
}
interface Row { p: Player; c: Club | null; ask: number }

function Find(): JSX.Element {
  const w = W(), my = me(), [q, setQ] = useState(''), [g, setG] = useState<Group | ''>(''), [max, setMax] = useState(-1), [age, setAge] = useState(0), [will, setWill] = useState(true), [sale, setSale] = useState(false), [n, setN] = useState(40);
  const all = useMemo(() => { const own = new Map<string, Club>(); for (const c of w.clubs) for (const id of c.squad) own.set(id, c); return Object.values(w.players).filter((p) => own.get(p.id)?.id !== w.me).map((p): Row => { const c = own.get(p.id) ?? null; return { p, c, ask: c ? asking(w, c, p) : 0 }; }); }, [w, rev.value]);
  const s = q.trim().toLowerCase();
  const found = all.filter(({ p, c, ask }) => (!g || p.pos.some((x) => groupOf(x) === g)) && (!max || ask <= (max < 0 ? Math.max(1, my.cash) : max)) && (!age || p.age <= age) && (!s || `${p.first} ${p.last} ${c?.name ?? ''}`.toLowerCase().includes(s)) && (!sale || p.listed || !c || p.unhappy || p.contract <= 1) && (!will || !c || !refuses(w, p, my)));
  const cols: Sorter<Row>[] = [{ key: 'pos', label: 'Pos', get: (r) => r.p.pos[0]! }, { key: 'name', label: 'Name', get: (r) => r.p.last }, { key: 'club', label: 'Club', hide: true, get: (r) => r.c?.name ?? '' }, { key: 'age', label: 'Age', r: true, get: (r) => r.p.age }, { key: 'level', label: 'Level', r: true, get: (r) => guess(r.p, 'level').mid }, { key: 'known', label: 'Known', hide: true, get: (r) => r.p.known }, { key: 'wage', label: 'Wage', r: true, hide: true, get: (r) => r.p.wage }, { key: 'ask', label: 'Likely price', r: true, get: (r) => r.ask }];
  const { rows, head } = useSort(found, cols, 'level'), nm = theNorms();
  return (
    <>
      <section class="panel"><div class="row wrap" style="align-items:flex-end;gap:14px">
        <label class="field" style="flex:1 1 180px"><span>Name or club</span><input type="search" value={q} onInput={(e) => setQ(e.currentTarget.value)} /></label>
        <label class="field" style="flex:0 1 190px"><span>Position</span><select value={g} onChange={(e) => setG(e.currentTarget.value as Group | '')}><option value="">Any</option>{GROUPS.map((x) => <option key={x} value={x}>{GN[x]}</option>)}</select></label>
        <label class="field" style="flex:0 1 150px"><span>Price up to</span><select value={max} onChange={(e) => setMax(Number(e.currentTarget.value))}><option value={0}>Any</option><option value={-1}>What we have</option>{[500, 1000, 2500, 5000, 10000, 25000].map((x) => <option key={x} value={x}>{money(x)}</option>)}</select></label>
        <label class="field" style="flex:0 1 110px"><span>Age up to</span><select value={age} onChange={(e) => setAge(Number(e.currentTarget.value))}><option value={0}>Any</option>{[19, 21, 23, 26, 29].map((x) => <option key={x} value={x}>{x}</option>)}</select></label>
        <label class="check" style="min-height:38px"><input type="checkbox" checked={will} onChange={(e) => setWill(e.currentTarget.checked)} />Would join us</label><label class="check" style="min-height:38px"><input type="checkbox" checked={sale} onChange={(e) => setSale(e.currentTarget.checked)} />Could be available</label>
      </div></section>
      <section class="panel flush"><p class="small mist" style="padding:12px 20px 0" role="status">{found.length.toLocaleString('en-GB')} players</p><div class="scroll"><table><thead><tr>{cols.map(head)}</tr></thead><tbody>{rows.slice(0, n).map(({ p, c, ask }) => <tr key={p.id} class="press" onClick={() => openPlayer(p.id)}><td><PosTag pos={p.pos[0]!} /></td><td><span class="row"><Face p={p} size={28} /><span><PlayerLink p={p} full /><div class="tiny haze">{title(p, nm)}{p.listed ? <span class="amber">, for sale</span> : p.unhappy ? <span class="amber">, wants away</span> : c && p.contract <= 1 ? ', contract ending' : ''}</div></span></span></td><td class="hide-s">{c ? <ClubLink c={c} /> : <span class="mist">None</span>}</td><td class="r">{p.age}</td><td class="r"><Level p={p} /></td><td class="hide-s" style="width:70px"><Meter v={p.known} colour="var(--us)" label="How well we know him" /></td><td class="r hide-s">{money(p.wage)}</td><td class="r">{c ? money(ask) : 'Free'}</td></tr>)}{!found.length && <tr><td colSpan={8} class="empty">Nobody fits. Loosen a filter.</td></tr>}</tbody></table></div>{found.length > n && <div style="padding:12px 20px 16px"><button class="btn" onClick={() => setN(n + 60)}>Show more</button></div>}</section>
    </>
  );
}

function Shortlist(): JSX.Element {
  const w = W(), nm = theNorms(), row = (id: string, right: JSX.Element): JSX.Element | null => { const p = w.players[id]; if (!p) return null; const c = w.clubs.find((x) => x.squad.includes(id)); return <li key={id} class="row"><Face p={p} size={34} /><PosTag pos={p.pos[0]!} /><span class="grow"><PlayerLink p={p} full /><div class="small mist clip">{title(p, nm)}, {p.age}{c ? `, ${c.name}` : ''}. {promise(p)}.</div></span><span class="hide-s"><Level p={p} /></span>{right}</li>; };
  return (
    <div class="cols two">
      <section class="panel"><header><h2>Shortlist</h2></header><ul class="list">{w.shortlist.map((id) => row(id, <button class="btn quiet small" onClick={() => act((x) => { x.shortlist = x.shortlist.filter((i) => i !== id); })}>Remove</button>))}</ul>{!w.shortlist.length && <p class="empty">Players you add from their profile will wait here.</p>}</section>
      <section class="panel lit"><header><h2>Scouts</h2><span class="small mist num">{w.scouts.length} of {SCOUTS} out</span></header><ul class="list">{w.scouts.map((s) => row(s.player, <div style="width:92px"><Meter v={w.players[s.player]?.known ?? 0} colour="var(--us)" label="How well we know him" /></div>))}</ul>{!w.scouts.length && <p class="empty">All your scouts are at home. Send one from a player's profile and you will learn his character as well as his numbers.</p>}</section>
    </div>
  );
}

function Offers(): JSX.Element {
  const w = W();
  return <section class="panel"><header><h2>Offers for your players</h2></header>{!w.offers.length && <p class="empty">Nobody is asking. Put a player up for sale from his profile and clubs that need him will come.</p>}<ul class="list">{w.offers.map((o) => { const p = w.players[o.player]!; return <li key={o.id} class="row wrap"><Face p={p} size={40} /><div class="grow"><PlayerLink p={p} full /><div class="small mist"><ClubLink c={clubOf(w, o.from)} /> offer {money(o.fee)}. We value him at {money(p.value)}.</div></div><div class="row"><OfferButtons id={o.id} /></div></li>; })}</ul></section>;
}
