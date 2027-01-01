/** A side's match on one big pitch: who found whom, where they played, their shape in each half and their passes. */
import { useMemo, useState } from 'preact/hooks';
import type { JSX } from 'preact';
import { Seg } from './kit.tsx';
import { HeatMap, MoveMap, PassMap, PassNet, Shape } from './charts.tsx';
import { Info } from './hint.tsx';
import { COLS, lengthOf, passing, ROWS, trackOf, type Pass, type Track } from '../match/hisday.ts';
import { explainOnce } from './explain.ts';
import { FAMILY, FIGURES, sideOf, write, type Family, type Man } from './matchfigs.ts';
import { minuteLabel, type Report } from '../world/report.ts';
import type { Side } from '../engine/types.ts';
import { Fact, HALF, NOFILM, type Half, type Shot, type Whole } from './hismatch.tsx';

type View = 'net' | 'heat' | 'shape' | 'passes' | 'got';
type Want = 'third' | 'box' | 'long' | 'lost';
const WANT: Record<Want, [string, (p: Pass) => boolean]> = {
  third: ['Into the last third', (p) => p.x < 70 && p.x2 >= 70], box: ['Into the box', (p) => p.x2 >= 88.5 && Math.abs(p.y2 - 34) <= 20.16 && !(p.x >= 88.5 && Math.abs(p.y - 34) <= 20.16)],
  long: ['30m or more', (p) => lengthOf(p) >= 30], lost: ['Given away in their own half', (p) => !p.ok && p.x < 52.5],
};
const last = (n: string): string => n.replace(/^\S+\s/, '');

export function TeamMatch({ r, film, men, side, names, open, watch }: { r: Report; film: Whole | null | undefined; men: Man[]; side: Side; names: [string, string]; /** go to one man's match */ open: (id: string) => void; watch: (s: Shot) => void }): JSX.Element {
  const [team, setTeam] = useState<'us' | 'them'>('us'), [view, setView] = useState<View>('net'), [half, setHalf] = useState<Half>('all'), [least, setLeast] = useState<'3' | '6' | '10'>('6'), [want, setWant] = useState<Want>('third'), [one, setOne] = useState('');
  const s: Side = team === 'us' ? side : side === 0 ? 1 : 0, colour = team === 'us' ? 'var(--us)' : 'var(--them)', mine = men.filter((m) => m.l.side === s), out = mine.filter((m) => m.l.pos !== 'GK'), needs = view === 'heat' || view === 'shape' || view === 'passes';
  /** everybody's movement, worked out once for each side, and only when a map asks for it */
  const tracks = useMemo(() => new Map(film?.whole && (view === 'heat' || view === 'shape') ? mine.flatMap((m): Array<[string, Track]> => { const t = trackOf(film.whole!, film.half, m.l.id); return t ? [[m.l.id, t]] : []; }) : []), [film, s, view === 'heat' || view === 'shape']);
  const where = useMemo(() => { const v: number[] = []; for (const m of out) tracks.get(m.l.id)?.where.forEach((h, k) => { if (half === 'all' || (half === 'second') === (k === 1)) h.forEach((x, i) => { v[i] = (v[i] ?? 0) + x; }); }); return v; }, [tracks, half]);
  const touched = useMemo(() => { const v = new Array<number>(96).fill(0); for (const m of mine) m.l.heat.forEach((x, i) => { v[i]! += x; }); return v; }, [r, s]);
  const ps = useMemo(() => { const ids = new Set(mine.map((m) => m.l.id)); return film?.passes?.filter((p) => ids.has(p.id) && WANT[want][1](p) && (half === 'all' || (p.t > film.half) === (half === 'second'))) ?? null; }, [film, s, want, half]);
  const spots = mine.flatMap((m) => { const t = tracks.get(m.l.id); return t ? [{ id: m.l.id, num: m.l.num, name: last(m.l.name), keeper: m.l.pos === 'GK', at: t.mean, secs: t.where.map((w) => w.reduce((a, x) => a + x, 0)) }] : []; });
  // five minutes of play in a half, or an average says little
  const shape = spots.map((x) => ({ ...x, at: x.at.map((q, i) => (x.secs[i]! >= 300 ? q : null)) }));
  const ground = [0, 1].map((k) => { const xs = shape.flatMap((x) => (x.keeper || !x.at[k] ? [] : [x.at[k]!])); return xs.length > 4 ? { high: xs.reduce((a, q) => a + q.x, 0) / xs.length, deep: Math.max(...xs.map((q) => q.x)) - Math.min(...xs.map((q) => q.x)), wide: Math.max(...xs.map((q) => q.y)) - Math.min(...xs.map((q) => q.y)) } : null; });
  const by = new Map(mine.map((m) => [m.l.id, m.l])), pairs = r.links.filter((k) => by.has(k.a) && by.has(k.b) && (!one || k.a === one || k.b === one)).sort((x, y) => y.n - x.n).slice(0, 12), most = Math.max(1, ...pairs.map((k) => k.n));
  const hitters = [...(ps ?? []).reduce((m, p) => m.set(p.id, [(m.get(p.id)?.[0] ?? 0) + 1, (m.get(p.id)?.[1] ?? 0) + Number(p.ok)]), new Map<string, [number, number]>())].sort((a, b) => b[1][0] - a[1][0]), sum = passing(ps ?? []);
  const areas = ['Defensive third', 'Middle third', 'Attacking third'].map((l, k) => ({ l, v: touched.reduce((a, x, i) => a + (Math.floor(Math.floor(i / 8) / 4) === k ? x : 0), 0) })), all = Math.max(1, areas.reduce((a, x) => a + x.v, 0));
  const person = (id: string): JSX.Element => <button class="link" onClick={() => open(id)}>{last(by.get(id)?.name ?? '')}</button>;
  const missing = needs && (!film?.whole || (view === 'passes' && !film.passes));
  return (
    <>
      <section class="panel">
        <div class="row wrap between" style="margin-bottom:14px;gap:12px"><Seg label="Team" of={[['us', names[side]], ['them', names[1 - side]!]]} value={team} onPick={(k) => { setTeam(k); setOne(''); }} />
          <Seg label="What to look at" of={[['net', 'Who found whom'], ['heat', 'Heatmap'], ['shape', 'Shape'], ['passes', 'Passes'], ['got', 'Received']]} value={view} onPick={setView} /></div>
        {missing ? <p class="empty" role="status">{film === undefined ? 'Fetching the film.' : film?.whole ? 'The passes were not kept with this film. They will be from your next match on.' : NOFILM}</p> : <div class="cols two mapped">
          <div>
            <div class="row wrap" style="margin-bottom:12px">
              {(view === 'heat' || view === 'passes') && <Seg label="Which half" of={(['all', 'first', 'second'] as Half[]).map((k) => [k, HALF[k]])} value={half} onPick={setHalf} />}
              {view === 'net' && <><Seg label="Fewest passes to draw" of={[['3', '3 or more'], ['6', '6 or more'], ['10', '10 or more']]} value={least} onPick={setLeast} /><select class="slim" style="width:auto;max-width:180px" aria-label="Whose passes" value={one} onChange={(e) => setOne(e.currentTarget.value)}><option value="">Everybody</option>{mine.filter((m) => m.l.started).map((m) => <option key={m.l.id} value={m.l.id}>{last(m.l.name)}</option>)}</select></>}
              {view === 'passes' && <select class="slim" style="width:auto" aria-label="Which passes" value={want} onChange={(e) => setWant(e.currentTarget.value as Want)}>{(Object.keys(WANT) as Want[]).map((k) => <option key={k} value={k}>{WANT[k][0]}</option>)}</select>}
            </div>
            {view === 'net' && <PassNet r={r} side={s} colour={colour} least={Number(least)} one={one} pick={(id) => setOne(one === id ? '' : id)} />}
            {view === 'heat' && <MoveMap where={where} mean={[]} colour={colour} team />}
            {view === 'shape' && <Shape men={shape} colour={colour} />}
            {view === 'passes' && ps && <PassMap passes={ps} colour={colour} who={(id) => last(by.get(id)?.name ?? '')} minute={(t) => minuteLabel(t, film!.half).label} watch={(x) => watch({ t: x.t, side: s, kind: 'flow', who: x.id })} />}
            {view === 'got' && <HeatMap heat={touched} colour={colour} label="Where they received the ball" />}
            <p class="tiny haze" style="margin-top:8px">Attacking left to right<Info about="this picture" text={view === 'net' ? 'The eleven who started, at their average positions. Thicker lines mean more passes, both ways.\nPress a player for his alone.' : view === 'heat' ? 'Everybody but the goalkeeper, while the ball was in play. Brighter where they spent more time.' : view === 'shape' ? 'Average positions while the ball was in play. Hollow is the first half, solid the second.\nOnly halves with five minutes of play or more are drawn.' : view === 'passes' ? 'Press a pass to watch it. Headers are not drawn.' : 'Every ball received, and where each shot was hit from.'} /></p>
          </div>
          <div>
            {view === 'net' && <><h3>{one ? `Passes with ${last(by.get(one)?.name ?? '')}` : 'Most often'}<Info about="these passes" text="Passes between the two, whoever hit them, substitutes included. Fewer than three are not kept." /></h3><table class="figs"><tbody>{pairs.map((k) => <tr key={k.a + k.b}><td>{person(k.a)} and {person(k.b)}</td><td style="width:34%"><span class="bar"><i style={{ width: `${(100 * k.n) / most}%`, background: colour }} /></span></td><td class="r"><b>{k.n}</b></td></tr>)}</tbody></table></>}
            {view === 'heat' && <Split where={where} colour={colour} />}
            {view === 'shape' && <><h3>How they stood<Info about="these distances" text={'Up the pitch | the average distance from their own goal line\nBack to front, side to side | the gaps between the average positions furthest apart, not how far they stretched at any one moment\nThe goalkeeper is left out.'} /></h3><table class="figs"><thead><tr><th /><th class="r">First half</th><th class="r">Second half</th></tr></thead><tbody>{([['high', 'Up the pitch'], ['deep', 'Back to front'], ['wide', 'Side to side']] as const).map(([k, l]) => <tr key={k}><td>{l}</td>{ground.map((g, i) => <td class="r" key={i}><b>{g ? `${Math.round(g[k])}m` : '-'}</b></td>)}</tr>)}</tbody></table>
              <h3 style="margin-top:16px">Who moved most</h3><table class="figs"><tbody>{shape.flatMap((x) => (x.at[0] && x.at[1] && !x.keeper ? [{ x, d: x.at[1].x - x.at[0].x }] : [])).sort((a, b) => Math.abs(b.d) - Math.abs(a.d)).slice(0, 6).map(({ x, d }) => <tr key={x.id}><td>{person(x.id)}</td><td class="r">{Math.abs(d) < 0.5 ? 'the same' : <><b>{Math.round(Math.abs(d))}m</b> {d > 0 ? 'further forward' : 'deeper'}</>}</td></tr>)}</tbody></table></>}
            {view === 'passes' && <><div class="facts" style="margin:0 0 14px"><Fact l="Tried" v={sum.tried} /><Fact l="Kept" v={sum.kept} /><Fact l="Average pass" v={sum.kept ? `${sum.length.toFixed(1)}m` : '-'} /></div><table class="figs"><thead><tr><th>Who hit them</th><th class="r">Kept</th><th class="r">Tried</th></tr></thead><tbody>{hitters.map(([id, [n, ok]]) => <tr key={id}><td>{person(id)}</td><td class="r">{ok}</td><td class="r"><b>{n}</b></td></tr>)}</tbody></table></>}
            {view === 'got' && <><h3>By third</h3><table class="figs"><tbody>{areas.map((x) => <tr key={x.l}><td>{x.l}</td><td class="r">{x.v}</td><td class="r"><b>{Math.round((100 * x.v) / all)}%</b></td></tr>)}</tbody></table></>}
          </div>
        </div>}
      </section>
      <Sides men={men} side={side} names={names} />
    </>
  );
}

/** How a side's time was shared out, by third and by lane. */
function Split({ where, colour }: { where: number[]; colour: string }): JSX.Element {
  const all = Math.max(1, where.reduce((a, v) => a + v, 0));
  /** the share in third `k`, across or along. A line can run through a square, which is then divided. */
  const share = (k: number, n: number, of: (i: number) => number): number => where.reduce((a, v, i) => a + v * Math.max(0, Math.min(of(i) + 1, ((k + 1) * n) / 3) - Math.max(of(i), (k * n) / 3)), 0) / all, up = (k: number): number => share(k, COLS, (i) => Math.floor(i / ROWS)), over = (k: number): number => share(k, ROWS, (i) => i % ROWS);
  const rows = (title: string, of: Array<[string, number]>): JSX.Element => <table class="figs"><thead><tr><th colSpan={3}>{title}</th></tr></thead><tbody>{of.map(([l, v]) => <tr key={l}><td>{l}</td><td style="width:40%"><span class="bar"><i style={{ width: `${v * 100}%`, background: colour }} /></span></td><td class="r"><b>{Math.round(v * 100)}%</b></td></tr>)}</tbody></table>;
  return <>{rows('By third', [['Defensive', up(0)], ['Middle', up(1)], ['Attacking', up(2)]])}{rows('By side', [['Left', over(0)], ['Middle', over(1)], ['Right', over(2)]])}</>;
}

/** Every figure, one side against the other. */
function Sides({ men, side, names }: { men: Man[]; side: Side; names: [string, string] }): JSX.Element {
  const us = sideOf(men, side), them = sideOf(men, side === 0 ? 1 : 0);
  return (
    <section class="panel"><header><h2>Side by side<Info about="this table" text={'The whole side added up. Bold is more of it, or less for offsides, losing it, fouls, freshness used and goals conceded.\nFastest is their quickest man, and freshness used is the average.'} /></h2></header>
      <div class="every">{(Object.keys(FIGURES) as Family[]).map((k) => <table class="figs sides" key={k}><thead><tr><th>{FAMILY[k]}</th><th class="r">{names[side]}</th><th class="r">{names[1 - side]}</th></tr></thead><tbody>{FIGURES[k].map((f) => { const a = f[1](us), b = f[1](them), better = a === null || b === null || Math.abs(a - b) < 1e-9 ? 0 : (a > b) !== !!f[3] ? 1 : -1; return <tr key={f[0]}><td data-tip={explainOnce(f[0])}>{f[0]}</td><td class={`r ${better < 0 ? 'haze' : ''}`}>{better > 0 ? <b>{write(f, a)}</b> : write(f, a)}</td><td class={`r ${better > 0 ? 'haze' : ''}`}>{better < 0 ? <b>{write(f, b)}</b> : write(f, b)}</td></tr>; })}</tbody></table>)}</div></section>
  );
}
