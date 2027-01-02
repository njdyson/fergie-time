/** Every player on any figure: a table to sort, men side by side, and one figure drawn against another. */
import { signal } from '@preact/signals';
import { useMemo, useState } from 'preact/hooks';
import type { JSX } from 'preact';
import { me, openClub, openPlayer, W } from './store.ts';
import { Face, MoreFilters, PlayerLink, plural, Seg } from './kit.tsx';
import { useTip } from './charts.tsx';
import { Info } from './hint.tsx';
import { phone } from './screen.ts';
import { explain, ROUGH, trust } from './explain.ts';
import { GN } from './market.tsx';
import { GROUPS } from '../world/market.ts';
import { clubOf } from '../world/brains.ts';
import { cell, FAMILY, figBy, FIGS, FOUR_IN_FIVE, placeOf, playedAs, settled, swing, tallyOf, TEAM, teamBy, teamValue, valueOf, views, wobble, type Family, type Fig, type Season, type Tally } from '../world/numbers.ts';
import type { Group } from '../world/style.ts';
import type { Player } from '../world/player.ts';
import { leagues, type Club, type World } from '../world/types.ts';

interface Man { p: Player; c: Club | null; as: Group; t: Tally }
interface Ask { g: Group | ''; div: '' | '0' | '1' | 'me'; mins: number; age: number; q: string }
/** Both tabs look at the same men. A least number of minutes of 0 means a third of what could have been played. */
const ask = signal<Ask>({ g: 'ST', div: '', mins: 0, age: 0, q: '' });
const most = (s: Season): number => { const n = new Map<string, number>(); for (const g of s.games) for (const id of [g.h, g.a]) n.set(id, (n.get(id) ?? 0) + 1); return n.size ? Math.max(0, ...n.values()) : Math.max(0, ...Object.values(s.men).map((t) => Object.values(t).reduce((a, x) => a + cell(x.n, 'mins'), 0))) / 90; };
const least = (s: Season, a: Ask): number => a.mins || Math.round((most(s) * 90) / 3);

function gather(w: World, s: Season, a: Ask): Man[] {
  const own = new Map<string, Club>(), floor = least(s, a), out: Man[] = [];
  for (const c of w.clubs) for (const id of c.squad) own.set(id, c);
  for (const id of Object.keys(s.men)) {
    const p = w.players[id], c = own.get(id) ?? null, as = playedAs(s, id)!;
    // keepers and the rest are never in one list
    if (!p || (!a.g && as === 'GK') || (a.age && p.age > a.age) || (a.div === 'me' ? c?.id !== w.me : a.div && String(c?.div) !== a.div)) continue;
    const t = tallyOf(s, id, a.g);
    if (t && cell(t.n, 'mins') >= floor) out.push({ p, c, as: a.g || as, t });
  }
  return out;
}
/** What to shade and rank them against: the same men, whatever name, age or club is being asked for. */
export const peers = (w: World, s: Season, a: Ask): Man[] => gather(w, s, { ...a, div: a.div === 'me' ? '' : a.div, age: 0, q: '' });
const useMen = (s: Season): { a: Ask; men: Man[]; all: Man[] } => {
  const w = W(), a = ask.value, key = `${s.season}.${s.games.length}.${JSON.stringify(a)}.${w.clubs.reduce((n, c) => n + c.squad.length, 0)}.${w.md}`;
  return { a, ...useMemo(() => { const q = a.q.trim().toLowerCase(), men = gather(w, s, a); return { men: q ? men.filter((m) => `${m.p.first} ${m.p.last} ${m.c?.name ?? ''}`.toLowerCase().includes(q)) : men, all: peers(w, s, a) }; }, [key, s]) };
};

/** On a phone the question that matters most is on show, and the rest wait behind a button. */
function Filters({ s, more }: { s: Season; more?: JSX.Element }): JSX.Element {
  const a = ask.value, set = (x: Partial<Ask>): void => { ask.value = { ...a, ...x }; }, [open, setOpen] = useState(false), on = [a.div, a.mins, a.age, a.q.trim()].filter(Boolean).length;
  const as = <select aria-label="Played as" value={a.g} onChange={(e) => set({ g: e.currentTarget.value as Group | '' })}>{GROUPS.map((g) => <option key={g} value={g}>{GN[g]}</option>)}<option value="">Any outfield position</option></select>;
  const rest = (
    <div class="row wrap asks" style="align-items:flex-end;gap:12px">
      {!phone.value && <label class="field" style="flex:0 1 190px"><span>Played as</span>{as}</label>}
      <label class="field" style="flex:0 1 170px"><span>Where</span><select value={a.div} onChange={(e) => set({ div: e.currentTarget.value as Ask['div'] })}><option value="">Both divisions</option><option value="0">{leagues(W())[0]}</option><option value="1">{leagues(W())[1]}</option><option value="me">Our own players</option></select></label>
      <label class="field" style="flex:0 1 215px"><span>Minutes played</span><select value={a.mins} onChange={(e) => set({ mins: Number(e.currentTarget.value) })}><option value={0}>A third or more ({least(s, { ...a, mins: 0 })})</option>{[1, 90, 270, 450, 900, 1800].map((x) => <option key={x} value={x}>{x === 1 ? 'Any at all' : `${x} or more`}</option>)}</select></label>
      <label class="field" style="flex:0 1 110px"><span>Age up to</span><select value={a.age} onChange={(e) => set({ age: Number(e.currentTarget.value) })}><option value={0}>Any</option>{[19, 21, 23, 26, 29].map((x) => <option key={x} value={x}>{x}</option>)}</select></label>
      <label class="field" style="flex:1 1 150px"><span>Name or club</span><input type="search" value={a.q} onInput={(e) => set({ q: e.currentTarget.value })} /></label>
    </div>
  );
  if (!phone.value) return rest;
  return <><div class="row" style="gap:8px"><span class="grow">{as}</span>{more && <span class="grow">{more}</span>}<MoreFilters slim on={on} open={open} set={setOpen} /></div>{open && rest}</>;
}

interface Col_ { f: Fig; pool: number; sorted: number[]; real: number | null }
/** Where a value falls among the others, 0 to 1, with 1 the best. */
export const placeIn = (c: Col_, v: number): number => placeOf(c.sorted, v, c.f.less);
export function columnsFor(figs: Fig[], all: Man[]): Col_[] {
  return figs.map((f) => { const pool = swing(f, all.map((m) => m.t)), vs = all.flatMap((m) => { const v = valueOf(f, m.t.n); return v === null ? [] : [{ v, se: wobble(f, m.t, pool) }]; }); return { f, pool, sorted: vs.map((x) => x.v).sort((x, y) => x - y), real: settled(vs) }; });
}
export const range = (c: Col_, t: Tally): [string, string] | null => { const v = valueOf(c.f, t.n), se = wobble(c.f, t, c.pool); if (v === null || se === null) return null; const d = se * FOUR_IN_FIVE; return [c.f.show(v < 0 || c.f.num === 'threat' || c.f.either ? v - d : Math.max(0, v - d)), c.f.show(c.f.share ? Math.min(1, v + d) : v + d)]; };

/** Brighter is better, and grey where it is mostly luck. */
const shade = (c: Col_, v: number): string => { const k = Math.max(0, placeIn(c, v) - 0.35) / 0.65, rough = c.real !== null && c.real < ROUGH; return `color-mix(in oklab, var(${rough ? '--haze' : '--us'}) ${Math.round((rough ? 30 : 58) * k)}%, transparent)`; };

const picked = signal<string[]>([]);
export function Players({ s }: { s: Season }): JSX.Element {
  const w = W(), { a, men, all } = useMen(s), [fam, setFam] = useState<Family>('goal'), [by, setBy] = useState<{ k: string; down: boolean }>({ k: 'xg', down: true }), [n, setN] = useState(30);
  const family: Family = fam === 'keep' && a.g !== 'GK' ? 'goal' : fam === 'goal' && a.g === 'GK' ? 'keep' : fam, figs = FIGS.filter((f) => f.fam === family || (f.fam === 'all' && family !== 'all'));
  const cols = useMemo(() => columnsFor(figs, all), [all, family]);
  const f = figs.find((x) => x.key === by.k), get = (m: Man): number | string | null => (by.k === 'name' ? m.p.last : by.k === 'age' ? m.p.age : by.k === 'mins' ? cell(m.t.n, 'mins') : valueOf(f ?? figs[0]!, m.t.n));
  const rows = [...men].sort((x, y) => { const u = get(x), v = get(y); if (u === null || v === null) return u === v ? 0 : u === null ? 1 : -1; const d = typeof u === 'string' ? u.localeCompare(v as string) : u - (v as number); return by.down ? -d : d; });
  const head = (k: string, l: string, r = true, less = false, tip?: string): JSX.Element => <th key={k} class={r ? 'r' : ''} aria-sort={by.k === k ? (by.down ? 'descending' : 'ascending') : undefined}><button data-tip={tip} onClick={() => setBy({ k, down: by.k === k ? !by.down : k !== 'name' && !less })}>{l}{by.k === k ? (by.down ? ' ▾' : ' ▴') : ''}</button></th>;
  const says = (c: Col_): string => [explain(c.f), trust(c.real)].filter(Boolean).join('\n'), on = cols.find((c) => c.f.key === by.k);
  const pick = (id: string): void => { picked.value = picked.value.includes(id) ? picked.value.filter((x) => x !== id) : [...picked.value, id].slice(-3); };
  // setting men side by side takes more width than an upright phone has
  const beside = !phone.value, chosen = beside ? picked.value.filter((id) => w.players[id] && s.men[id]) : [];
  const fams: Array<[Family, string]> = (['goal', 'pass', 'ball', 'win', 'run', 'keep'] as Family[]).filter((k) => (k === 'keep') === (a.g === 'GK') || (k !== 'keep' && k !== 'goal')).map((k) => [k, FAMILY[k]]), pickFam = (k: Family): void => { setFam(k); setBy({ k: FIGS.find((x) => x.fam === k)!.key, down: true }); };
  return (
    <>
      <section class="panel col" style="gap:14px"><Filters s={s} more={<select aria-label="Which figures" value={family} onChange={(e) => pickFam(e.currentTarget.value as Family)}>{fams.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>} />
        {!phone.value && <div style="overflow-x:auto;max-width:100%"><Seg label="Which figures" of={fams} value={family} onPick={pickFam} /></div>}</section>
      {chosen.length > 0 && <Beside s={s} ids={chosen} g={a.g} all={all} drop={pick} />}
      <section class="panel flush">
        <p class="small mist" style="padding:12px 20px 0" role="status">{plural(rows.length, 'player')}{beside ? '. Tick up to three to see them side by side.' : ''}<Info about="this table" text={`${on ? `${on.f.name} | ${says(on)}\n` : ''}Brighter squares | better among ${a.g ? GN[a.g].toLowerCase() : 'outfield players'} with enough minutes.\nGrey squares | mostly luck so far.\nRest on a heading for what it means, or on a figure for the range his usual level is probably in. With a finger, tap a figure, or sort by a heading and open this again.${beside ? '' : '\nTurn the phone on its side, or use a bigger screen, to set players side by side.'}`} /></p>
        <div class="scroll"><table class="heat"><thead><tr>{beside && <th><span class="sr">Compare</span></th>}{head('name', 'Name', false)}<th class="r hide-s" aria-sort={by.k === 'age' ? (by.down ? 'descending' : 'ascending') : undefined}><button onClick={() => setBy({ k: 'age', down: by.k === 'age' ? !by.down : false })}>Age{by.k === 'age' ? (by.down ? ' ▾' : ' ▴') : ''}</button></th>{head('mins', 'Mins')}{cols.map((c) => head(c.f.key, c.f.name, true, c.f.less, says(c)))}</tr></thead>
          <tbody>{rows.slice(0, n).map((m) => <tr key={m.p.id} class={m.c?.id === w.me ? 'mine' : ''}>{beside && <td><input type="checkbox" aria-label={`Compare ${m.p.last}`} checked={picked.value.includes(m.p.id)} onChange={() => pick(m.p.id)} /></td>}
            <td class="named"><PlayerLink p={m.p} full /><div class="tiny haze">{a.g ? '' : `${m.as}, `}{m.c ? <button onClick={() => openClub(m.c!.id)}>{m.c.name}</button> : 'No club'}</div></td><td class="r hide-s">{m.p.age}</td><td class="r">{cell(m.t.n, 'mins').toLocaleString('en-GB')}</td>
            {cols.map((c) => { const v = valueOf(c.f, m.t.n), r = range(c, m.t); return <td key={c.f.key} class="r" style={v === null ? undefined : { background: shade(c, v) }} data-tip={r ? `His usual level is probably between ${r[0]} and ${r[1]}.` : undefined}>{v === null ? <span class="haze">-</span> : c.f.show(v)}</td>; })}</tr>)}
            {!rows.length && <tr><td colSpan={cols.length + 4} class="empty">Nobody fits. Ask for fewer minutes, or loosen a filter.</td></tr>}</tbody></table></div>
        {rows.length > n && <div style="padding:10px 20px 16px"><button class="btn" onClick={() => setN(n + 40)}>Show more</button></div>}
      </section>
    </>
  );
}

/** Up to three men, every figure, and where each puts them. */
function Beside({ s, ids, g, all, drop }: { s: Season; ids: string[]; g: Group | ''; all: Man[]; drop: (id: string) => void }): JSX.Element {
  const w = W(), men = ids.map((id) => ({ p: w.players[id]!, c: w.clubs.find((c) => c.squad.includes(id)) ?? null, t: tallyOf(s, id, g) })), keeper = g === 'GK';
  const cols = useMemo(() => columnsFor(FIGS, all), [all]), own = men.filter((m) => (s.mine[m.p.id]?.length ?? 0) > 1);
  const list = (fam: Family): JSX.Element => <table class="beside" key={fam}><thead><tr><th>{FAMILY[fam]}</th>{men.map((m) => <th key={m.p.id}>{m.p.last}</th>)}</tr></thead><tbody>{cols.filter((c) => c.f.fam === fam).map((c) => <tr key={c.f.key}><td class="mist" data-tip={[explain(c.f), trust(c.real)].filter(Boolean).join('\n')}>{c.f.name}</td>{men.map((m) => { const v = m.t && valueOf(c.f, m.t.n), at = v === null || v === undefined ? 0 : placeIn(c, v), r = m.t && range(c, m.t); return <td key={m.p.id} data-tip={v === null || v === undefined ? undefined : `Ahead of ${Math.round(at * 100)}%.${r ? `\nHis usual level is probably between ${r[0]} and ${r[1]}.` : ''}`}>{v === null || v === undefined ? <span class="haze">-</span> : <><b class="num">{c.f.show(v)}</b><div class="bar"><i style={{ width: `${Math.max(2, at * 100)}%` }} /></div></>}</td>; })}</tr>)}</tbody></table>;
  return (
    <section class="panel lit"><header><h2>Side by side<Info about="the bars" text={`Bars are his place among ${g ? GN[g].toLowerCase() : 'outfield players'} with enough minutes. A full bar is the best of them.`} /></h2><button class="btn quiet small" onClick={() => { picked.value = []; }}>Clear</button></header>
      <div class="row wrap" style="gap:12px 28px;margin-bottom:14px">{men.map((m) => <div key={m.p.id} class="row"><Face p={m.p} size={52} /><div><PlayerLink p={m.p} full /><div class="tiny haze">{m.p.age}, {m.c?.name ?? 'no club'}. {m.t ? `${cell(m.t.n, 'mins').toLocaleString('en-GB')} minutes${g ? ' here' : ''}` : `Has not played ${g ? 'here' : ''}`}</div><button class="link tiny" onClick={() => drop(m.p.id)}>Remove</button></div></div>)}</div>
      <div class="every">{(keeper ? ['all', 'keep', 'pass', 'ball'] : ['all', 'goal', 'pass', 'ball', 'win', 'run'] as Family[]).map((k) => list(k as Family))}</div>
      {own.length > 0 && <Matches s={s} men={own.map((m) => m.p)} />}
    </section>
  );
}

/** One of my own men, match by match. */
function Matches({ s, men }: { s: Season; men: Player[] }): JSX.Element {
  const w = W(), [id, setId] = useState(men[0]!.id), [k, setK] = useState('rating/apps'), { tip, show, hide, box } = useTip();
  const p = men.find((x) => x.id === id) ?? men[0]!, f = figBy(k), pts = s.mine[p.id]!.flatMap(([gid, , r]) => { const g = s.games.find((x) => x.f === gid), v = valueOf(f, r); return g && v !== null ? [{ g, v, m: cell(r, 'mins') }] : []; });
  const lo = f.key === 'rating/apps' ? 4 : 0, hi = Math.max(lo + 1e-6, ...pts.map((x) => x.v)), X = (i: number): number => 3 + (i * 94) / Math.max(1, pts.length - 1), Y = (v: number): number => 32 - (28 * (v - lo)) / (hi - lo || 1);
  return (
    <div style="margin-top:18px"><div class="row wrap between" style="margin-bottom:8px"><h3>Match by match</h3><div class="row wrap">{men.length > 1 && <Seg label="Who" of={men.map((x) => [x.id, x.last])} value={p.id} onPick={setId} />}<Pick value={k} on={setK} keeper={p.pos[0] === 'GK'} label="Figure" /></div></div>
      {pts.length < 2 ? <p class="empty">Not enough matches with that in them.</p> : <div ref={box} style="position:relative" role="img" aria-label={`${p.last}, ${f.name}, match by match: ${pts.map((x) => f.show(x.v)).join(', ')}`}>
        <svg viewBox="0 0 100 36" width="100%" height="150" preserveAspectRatio="none"><path d="M0 32H100" stroke="var(--seat-2)" vector-effect="non-scaling-stroke" /><path d={pts.map((x, i) => `${i ? 'L' : 'M'}${X(i)} ${Y(x.v)}`).join('')} fill="none" stroke="var(--us)" stroke-width="2" vector-effect="non-scaling-stroke" stroke-linejoin="round" /></svg>
        {pts.map((x, i) => { const opp = clubOf(w, x.g.h === w.me ? x.g.a : x.g.h), say = `${opp?.name ?? ''}${x.g.h === w.me ? '' : ', away'}: ${f.show(x.v)} in ${x.m} minutes`; return <button key={x.g.f} aria-label={say} class="spot" style={{ left: `${X(i)}%`, top: `${(Y(x.v) / 36) * 150}px` }} onMouseMove={(e) => show(e, say)} onFocus={(e) => show(e, say)} onMouseLeave={hide} onBlur={hide}><i /></button>; })}{tip}</div>}
      <p class="tiny haze">{f.name}{f.of ? '' : ', for every 90 minutes'}. The top of the chart is {f.show(hi)}, the bottom {f.show(lo)}.</p></div>
  );
}
function Pick({ value, on, keeper, label }: { value: string; on: (k: string) => void; keeper: boolean; label: string }): JSX.Element {
  return <select class="slim" style="width:auto;max-width:230px" aria-label={label} value={value} onChange={(e) => on(e.currentTarget.value)}>{(Object.keys(FAMILY) as Family[]).filter((k) => k !== 'keep' || keeper).map((k) => <optgroup key={k} label={FAMILY[k]}>{FIGS.filter((f) => f.fam === k).map((f) => <option key={f.key} value={f.key}>{f.name}</option>)}</optgroup>)}</select>;
}

// ── One figure against another ──────────────────────────────────────────────

interface Dot { id: string; x: number; y: number; name: string; sub: string; mine: boolean; open: () => void }
export function Plot({ s }: { s: Season }): JSX.Element {
  const w = W(), { a, men } = useMen(s), [of, setOf] = useState<'men' | 'clubs'>('men'), [x, setX] = useState('xg'), [y, setY] = useState('goals'), [cx, setCx] = useState('ppda'), [cy, setCy] = useState('pts'), [div, setDiv] = useState<'0' | '1'>(String(me().div) as '0' | '1');
  const fx = figBy(x), fy = figBy(y), tx = teamBy(cx), ty = teamBy(cy);
  const dots: Dot[] = of === 'men' ? men.flatMap((m) => { const u = valueOf(fx, m.t.n), v = valueOf(fy, m.t.n); return u === null || v === null ? [] : [{ id: m.p.id, x: u, y: v, name: `${m.p.first} ${m.p.last}`, sub: m.c?.name ?? 'no club', mine: m.c?.id === w.me, open: () => openPlayer(m.p.id) }]; })
    : w.clubs.filter((c) => String(c.div) === div).flatMap((c) => { const vs = views(s, c.id).filter((v) => !v.g.cup), u = teamValue(tx, vs), v = teamValue(ty, vs); return u === null || v === null ? [] : [{ id: c.id, x: u, y: v, name: c.name, sub: plural(vs.length, 'league match', 'league matches'), mine: c.id === w.me, open: () => openClub(c.id) }]; });
  const team = (value: string, on: (k: string) => void, label: string): JSX.Element => <select class="slim" style="width:auto;max-width:250px" aria-label={label} value={value} onChange={(e) => on(e.currentTarget.value)}>{TEAM.map((f) => <option key={f.key} value={f.key}>{f.name}</option>)}</select>;
  return (
    <>
      <section class="panel col" style="gap:14px"><div><Seg label="Who" of={[['men', 'Players'], ['clubs', 'Clubs']]} value={of} onPick={setOf} /></div>
        {of === 'men' ? <Filters s={s} /> : <div><Seg label="Division" of={[['0', leagues(w)[0]], ['1', leagues(w)[1]]]} value={div} onPick={setDiv} /></div>}</section>
      <section class="panel"><div class="row wrap" style="margin-bottom:12px;gap:10px 22px"><label class="row small"><span class="mist">Up</span>{of === 'men' ? <Pick value={y} on={setY} keeper={a.g === 'GK'} label="Up the side" /> : team(cy, setCy, 'Up the side')}</label><label class="row small"><span class="mist">Across</span>{of === 'men' ? <Pick value={x} on={setX} keeper={a.g === 'GK'} label="Along the bottom" /> : team(cx, setCx, 'Along the bottom')}</label></div>
        <Scatter dots={dots} x={of === 'men' ? fx : tx} y={of === 'men' ? fy : ty} /></section>
    </>
  );
}
const ends = (vs: number[]): [number, number] => { const lo = Math.min(...vs), hi = Math.max(...vs), d = (hi - lo || Math.abs(hi) || 1) * 0.06; return [lo >= 0 ? Math.max(0, lo - d) : lo - d, hi + d]; };
/** Do they go together? From -1 to 1. */
export function together(ds: Array<{ x: number; y: number }>): number {
  const n = ds.length, a = ds.reduce((t, d) => t + d.x, 0) / n, b = ds.reduce((t, d) => t + d.y, 0) / n; let u = 0, v = 0, z = 0;
  for (const d of ds) { u += (d.x - a) * (d.y - b); v += (d.x - a) ** 2; z += (d.y - b) ** 2; }
  return v && z ? u / Math.sqrt(v * z) : 0;
}
function Scatter({ dots, x, y }: { dots: Dot[]; x: { name: string; show: (v: number) => string }; y: { name: string; show: (v: number) => string } }): JSX.Element {
  const { tip, show, hide, box } = useTip(), [table, setTable] = useState(false);
  if (dots.length < 4) return <p class="empty">Too few to draw. Ask for fewer minutes, or loosen a filter.</p>;
  const [x0, x1] = ends(dots.map((d) => d.x)), [y0, y1] = ends(dots.map((d) => d.y)), L = (v: number): number => (100 * (v - x0)) / (x1 - x0), T = (v: number): number => 100 - (100 * (v - y0)) / (y1 - y0);
  const mx = dots.reduce((a, d) => a + d.x, 0) / dots.length, my = dots.reduce((a, d) => a + d.y, 0) / dots.length, r = together(dots), k = Math.abs(r), sure = k > 2 / Math.sqrt(dots.length);
  return (
    <>
      <p class="small" style="margin-bottom:10px">{!sure ? 'No link you could rely on between the two.' : `${k > 0.7 ? 'They go closely together' : k > 0.4 ? 'They tend to go together' : 'There is a loose link'}: more of one usually means ${r > 0 ? 'more' : 'less'} of the other.`} <span class="haze">Correlation {r.toFixed(2)} over {dots.length}.</span><Info about="the link between them" text={'Correlation runs from -1 to 1. Near 0 there is no link, and near either end they move together or opposite ways.\nA link does not say which causes which.'} /></p>
      <div class="plot"><span class="small mist up">{y.name}</span>
        <div class="area" ref={box}><i class="v" style={{ left: `${L(mx)}%` }} /><i class="h" style={{ top: `${T(my)}%` }} />
          {[...dots].sort((p, q) => Number(p.mine) - Number(q.mine)).map((d) => { const say = `${d.name}, ${d.sub}. ${y.show(d.y)} up, ${x.show(d.x)} across`; return <button key={d.id} class={`spot ${d.mine ? 'us' : ''}`} style={{ left: `${L(d.x)}%`, top: `${T(d.y)}%` }} aria-label={say} onClick={d.open} onMouseMove={(e) => show(e, say)} onFocus={(e) => show(e, say)} onMouseLeave={hide} onBlur={hide}><i /></button>; })}{tip}</div>
        <span class="tiny haze ends-y"><span>{y.show(y1)}</span><span>{y.show(y0)}</span></span><span class="tiny haze ends-x"><span>{x.show(x0)}</span><span class="small mist">{x.name}</span><span>{x.show(x1)}</span></span></div>
      <div class="row wrap between" style="margin-top:12px"><span class="row small mist" style="gap:16px"><span class="row" style="gap:6px"><i class="blob us" />Ours</span><span class="row" style="gap:6px"><i class="blob" />Everyone else</span><Info about="this picture" text="Thin lines are the average. Press a dot to open it." /></span><button class="btn quiet small" aria-expanded={table} onClick={() => setTable(!table)}>{table ? 'Hide the numbers' : 'Show the numbers'}</button></div>
      {table && <div class="scroll" style="max-height:340px;overflow-y:auto;margin-top:8px"><table class="figs"><thead><tr><th>Name</th><th class="r">{y.name}</th><th class="r">{x.name}</th></tr></thead><tbody>{[...dots].sort((p, q) => q.y - p.y).map((d) => <tr key={d.id}><td><button class="link" onClick={d.open}>{d.name}</button></td><td class="r">{y.show(d.y)}</td><td class="r">{x.show(d.x)}</td></tr>)}</tbody></table></div>}
    </>
  );
}
