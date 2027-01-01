/** Did a change work, or was it luck? */
import { useMemo, useState } from 'preact/hooks';
import type { JSX } from 'preact';
import { W } from './store.ts';
import { list, plural, Seg } from './kit.tsx';
import { Key, useTip } from './charts.tsx';
import { Info } from './hint.tsx';
import { clubOf } from '../world/brains.ts';
import { allowedFor, changes, FEWEST, myViews, verdict, type Change, type Verdict } from '../world/luck.ts';
import { cell, teamBy, teamValue, type Dial, type Season, type TeamFig, type View } from '../world/numbers.ts';

const DIAL: Record<Dial, string> = { mentality: 'mentality', line: 'defensive line', press: 'pressing', counterPress: 'winning it back at once', compact: 'tightness', marking: 'man marking', tempo: 'tempo', direct: 'long passing', width: 'width' };
const WAY: Record<string, string> = { mixed: 'anywhere', left: 'the left', centre: 'the middle', right: 'the right' };
const changed = (c: Change): string => { const xs = [...(c.shape ? [`${c.shape[0]} to ${c.shape[1]}`] : []), ...c.dials.map((d) => `${d.is > d.was ? 'more' : 'less'} ${DIAL[d.k]}`), ...(c.focus ? [`attack down ${WAY[c.focus[1]]}`] : [])]; const s = list(xs.length > 4 ? [...xs.slice(0, 3), `${xs.length - 3} more`] : xs); return s[0]!.toUpperCase() + s.slice(1); };

const SHOW = ['pts', 'xgd', 'gf', 'ga', 'xg', 'xga', 'shots', 'shotsA', 'poss', 'found', 'prog', 'ppda', 'won', 'sprint'];
/** In the words an honest analyst would use. */
export function word(v: Verdict): { text: string; tone: string } {
  if (v.luck === null) return { text: 'Too few matches', tone: 'haze' };
  if (v.luck < 0.05) return { text: 'Hard to put down to luck', tone: '' };
  if (v.luck < 0.2) return { text: 'A hint, no more', tone: 'mist' };
  return { text: 'Could easily be luck', tone: 'haze' };
}

type How = 'change' | 'match' | 'man' | 'shape';
export function Worked({ s }: { s: Season }): JSX.Element {
  const w = W(), vs = useMemo(() => myViews(s, w.me), [s, s.games.length, w.me]), cs = useMemo(() => changes(vs), [vs]);
  const [how, setHow] = useState<How>(cs.length ? 'change' : 'match'), [at, setAt] = useState<number | null>(null), [from, setFrom] = useState<number | null>(null), [near, setNear] = useState(false), [man, setMan] = useState(''), [sh, setSh] = useState('');
  const div = useMemo(() => new Set(w.clubs.filter((c) => c.div === clubOf(w, w.me).div).map((c) => c.id)), [s, w.me]);
  /** the divisions as they were when these matches were played: whoever I met in the league */
  const league = useMemo(() => new Set([...(s.season === w.season ? div : []), ...vs.map((v) => v.opponent), w.me]), [vs, div]);
  if (vs.length < 2) return <section class="panel"><p class="empty">You need a few league matches behind you first. Every one you play is kept here with how the side was set up.</p></section>;

  const shapes = [...new Set(vs.map((v) => v.g.shape[v.side]))], men = new Map<string, number>(); for (const v of vs) for (const id of v.g.plan!.xi) men.set(id, (men.get(id) ?? 0) + 1);
  const some = [...men].filter(([id, n]) => w.players[id] && n < vs.length).sort((a, b) => Math.abs(vs.length / 2 - a[1]) - Math.abs(vs.length / 2 - b[1]));
  const ci = Math.max(0, cs.findIndex((c) => c.at === at) >= 0 ? cs.findIndex((c) => c.at === at) : cs.length - 1), c = cs[ci], split = from ?? Math.floor(vs.length / 2), who = man || some[0]?.[0] || '', shape = shapes.includes(sh) ? sh : vs[vs.length - 1]!.g.shape[vs[vs.length - 1]!.side];
  const group = vs.map((v, i): 0 | 1 | -1 => {
    if (how === 'change') { if (!c) return -1; if (near && (i < (cs[ci - 1]?.at ?? 0) || i >= (cs[ci + 1]?.at ?? vs.length))) return -1; return i >= c.at ? 1 : 0; }
    if (how === 'match') return i >= split ? 1 : 0;
    if (how === 'man') return v.g.plan!.xi.includes(who) ? 1 : 0;
    return v.g.shape[v.side] === shape ? 1 : 0;
  });
  const A = vs.filter((_, i) => group[i] === 0), B = vs.filter((_, i) => group[i] === 1), name: [string, string] = how === 'man' ? [`Without ${w.players[who]?.last ?? 'him'}`, `With ${w.players[who]?.last ?? 'him'}`] : how === 'shape' ? ['Any other shape', shape] : ['Before', 'After'];
  const opp = (v: View): string => `${clubOf(w, v.opponent).name}${v.side ? ' away' : ' at home'}`;
  const told = vs.filter((v, i) => group[i] !== -1 && v.g.plan!.told > 0).length;
  return (
    <>
      <section class="panel lit col" style="gap:14px">
        <div style="overflow-x:auto"><Seg label="Compare" of={[['change', 'A change of tactics'], ['shape', 'A shape'], ['man', 'A player'], ['match', 'Two spells']]} value={how} onPick={setHow} /></div>
        {how === 'change' && (c ? <div class="row wrap" style="gap:12px 20px"><label class="field" style="flex:1 1 320px;max-width:560px"><span>Which change</span><select value={c.at} onChange={(e) => setAt(Number(e.currentTarget.value))}>{cs.map((x) => <option key={x.at} value={x.at}>{changed(x)}, from {opp(vs[x.at]!)}</option>)}</select></label>{cs.length > 1 && <label class="check small" style="align-self:flex-end;min-height:38px"><input type="checkbox" checked={near} onChange={(e) => setNear(e.currentTarget.checked)} />Leave out matches beyond the changes either side</label>}</div> : <p class="note">You have set the side up the same way in every match so far. Change something under Team and it will be listed here.</p>)}
        {how === 'match' && <label class="field" style="max-width:420px"><span>The second spell starts with</span><select value={split} onChange={(e) => setFrom(Number(e.currentTarget.value))}>{vs.slice(1).map((v, i) => <option key={v.g.f} value={i + 1}>Match {i + 2}, {opp(v)}</option>)}</select></label>}
        {how === 'man' && (who ? <label class="field" style="max-width:320px"><span>In the starting eleven or not</span><select value={who} onChange={(e) => setMan(e.currentTarget.value)}>{some.map(([id, n]) => <option key={id} value={id}>{w.players[id]!.first} {w.players[id]!.last}, started {n} of {vs.length}</option>)}</select></label> : <p class="note">The same eleven has started every match, so there is nobody to compare with and without.</p>)}
        {how === 'shape' && (shapes.length > 1 ? <label class="field" style="max-width:260px"><span>Shape</span><select value={shape} onChange={(e) => setSh(e.currentTarget.value)}>{shapes.map((x) => <option key={x} value={x}>{x}, {plural(vs.filter((v) => v.g.shape[v.side] === x).length, 'match', 'matches')}</option>)}</select></label> : <p class="note">You have only used {shapes[0]} so far.</p>)}
      </section>
      {A.length > 0 && B.length > 0 && <Result s={s} vs={vs} group={group} name={name} league={league} told={told} opp={opp} seed={`${w.seed}${s.season}${how}${ci}${split}${who}${shape}${near}`} />}
    </>
  );
}

function Result({ s, vs, group, name, league, told, opp, seed }: { s: Season; vs: View[]; group: Array<0 | 1 | -1>; name: [string, string]; league: ReadonlySet<string>; told: number; opp: (v: View) => string; seed: string }): JSX.Element {
  const key = group.join(), A = vs.filter((_, i) => group[i] === 0), B = vs.filter((_, i) => group[i] === 1);
  const rows = useMemo(() => SHOW.map((k) => { const f = teamBy(k), xs = allowedFor(f, s, league, vs), side = (g: 0 | 1): number[] => xs.filter((x, i): x is number => x !== null && group[i] === g); return { f, v: verdict(side(0), side(1), seed + k), a: teamValue(f, A), b: teamValue(f, B) }; }), [key, s, vs.length, seed]);
  const main = rows.find((r) => r.f.key === 'xgd')!, v = main.v, up = v.gap > 0, few = Math.min(A.length, B.length) < FEWEST, need = v.need;
  return (
    <>
      <section class="panel"><header><h2>{few ? 'Too few matches to say' : v.luck! < 0.05 ? `A real difference, for the ${up ? 'better' : 'worse'}` : v.luck! < 0.2 ? `Perhaps ${up ? 'better' : 'worse'}, but do not bet on it` : 'No difference you could tell from luck'}</h2></header>
        <p class="note">{few ? `There have to be at least ${FEWEST} matches on each side of it. You have ${A.length} and ${B.length}.` : <>Allowing for who you played and where, your expected goals less theirs {Math.abs(v.gap) < 0.05 ? 'hardly moved' : <>went {up ? 'up' : 'down'} by <b class="num">{Math.abs(v.gap).toFixed(2)}</b> a match</>}. Shuffle the same matches at random and a gap that big turns up <b class="num">{Math.max(1, Math.round(v.luck! * 100))} times in 100</b>. {v.luck! >= 0.05 && need < Infinity ? need > 60 ? 'If that is all it is worth, a whole season would not be enough to prove it.' : `It would take about ${need} matches each way for a gap this size to stand out.` : ''}</>}</p>
        <Timeline vs={vs} group={group} name={name} opp={opp} /></section>
      <section class="panel flush"><header><h2>Every figure<Info about="this table" text={`Fair difference | takes off what your opponents usually allow and what playing at home is worth, so it will not always match the two averages\nLikely range | holds the true difference four times out of five. If the bar crosses the middle line, it may be no difference at all\nYou are looking at ${rows.length} figures at once, so expect one now and then to look real by luck. Decide which one matters before you look.\nLeague matches only.`} /></h2></header><div class="scroll"><table><thead><tr><th>A match</th><th class="r">{name[0]}<div class="tiny haze">{plural(A.length, 'match', 'matches')}</div></th><th class="r">{name[1]}<div class="tiny haze">{plural(B.length, 'match', 'matches')}</div></th><th class="r">Fair difference</th><th class="hide-s" style="width:24%">Likely range</th><th class="r hide-xs">By luck</th><th>Verdict</th></tr></thead>
        <tbody>{rows.map(({ f, v: x, a, b }) => { const q = word(x), good = (x.gap > 0) !== !!f.less; return <tr key={f.key}><td>{f.name}</td><td class="r">{a === null ? '-' : f.show(a)}</td><td class="r">{b === null ? '-' : f.show(b)}</td><td class="r"><b>{gap(f, x.gap)}</b></td><td class="hide-s"><Span v={x} /></td><td class="r hide-xs mist">{x.luck === null ? '-' : `${Math.max(1, Math.round(x.luck * 100))} in 100`}</td><td class={`small ${x.luck !== null && x.luck < 0.05 && f.key !== 'ppda' ? (good ? 'good' : 'bad') : q.tone}`}>{q.text}</td></tr>; })}</tbody></table></div>
        {told > 0 && <p class="tiny haze" style="padding:10px 20px 16px">You also changed instructions during {plural(told, 'match', 'matches')} here, and those count as the way you started.</p>}</section>
    </>
  );
}
const gap = (f: TeamFig, v: number): string => { const t = f.show(Math.abs(v)).replace(/^\+/, ''); return /[1-9]/.test(t) ? `${v < 0 ? '-' : '+'}${t}` : t; };
function Span({ v }: { v: Verdict }): JSX.Element | null {
  const top = Math.max(Math.abs(v.lo), Math.abs(v.hi), 1e-9) * 1.1, at = (x: number): number => 50 + (50 * x) / top;
  if (v.luck === null) return null;
  return <div class="span" aria-hidden="true"><i class="mid" /><i class="rng" style={{ left: `${at(v.lo)}%`, width: `${at(v.hi) - at(v.lo)}%` }} /><i class="pt" style={{ left: `${at(v.gap)}%` }} /></div>;
}
function Timeline({ vs, group, name, opp }: { vs: View[]; group: Array<0 | 1 | -1>; name: [string, string]; opp: (v: View) => string }): JSX.Element {
  const { tip, show, hide, box } = useTip(), d = vs.map((v) => cell(v.own, 'xg') - cell(v.opp, 'xg')), top = Math.max(0.5, ...d.map(Math.abs)), bw = 100 / vs.length, C = ['var(--third)', 'var(--us)'];
  return (
    <div class="col" style="gap:8px;margin-top:16px"><div class="row wrap"><Key of={[[C[0]!, name[0]], [C[1]!, name[1]]]} /><Info about="this chart" text="Your expected goals less theirs in each league match, in order. Above the line you made the better chances." /></div>
      <div ref={box} style="position:relative"><svg viewBox="0 0 100 40" width="100%" height="140" preserveAspectRatio="none" role="img" aria-label={`Expected goals for less against, match by match: ${d.map((x) => x.toFixed(1)).join(', ')}`}>
        {vs.map((v, i) => { const h = Math.max(0.3, (Math.abs(d[i]!) / top) * 19), g = group[i]!, say = `${opp(v)}, ${v.g.s[v.side]}-${v.g.s[1 - v.side]}. Expected goals ${cell(v.own, 'xg').toFixed(1)} to ${cell(v.opp, 'xg').toFixed(1)}`; return <g key={v.g.f} onMouseMove={(e) => show(e, say)} onMouseLeave={hide}><rect x={i * bw} y="0" width={bw} height="40" fill="transparent" /><rect x={i * bw + bw * 0.14} width={bw * 0.72} y={d[i]! > 0 ? 20 - h : 20} height={h} fill={g < 0 ? 'var(--seat)' : C[g]} /></g>; })}
        <path d="M0 20H100" stroke="var(--haze)" vector-effect="non-scaling-stroke" /></svg>{tip}</div></div>
  );
}
