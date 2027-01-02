/** One side under the glass: how it plays, where, through whom, and what it gives away. */
import { useMemo, useState } from 'preact/hooks';
import type { JSX } from 'preact';
import { nextFixture, W } from './store.ts';
import { ClubLink, Crest, PlayerLink, plural, Seg, status } from './kit.tsx';
import { Key, Marks, OUT, useTip } from './charts.tsx';
import { Info } from './hint.tsx';
import { phone } from './screen.ts';
import { RivalPanel } from './rival.tsx';
import { clubOf, squadOf } from '../world/brains.ts';
import { ordinal } from '../world/week.ts';
import { cell, sumRows, tallyOf, TEAM, teamValue, views, zoneOf, type Col, type Season, type Shot, type View } from '../world/numbers.ts';
import { LEAGUE_NAMES, type Club, type World } from '../world/types.ts';

type Who = 'own' | 'opp';
/** Shares of where the ball was received, 96 squares, by the side itself or by those who play it. */
const spreadOf = (vs: View[], who: Who): number[] => { const t = new Array<number>(96).fill(0); for (const v of vs) zoneOf(v.g.zone[who === 'own' ? v.side : 1 - v.side]!).forEach((x, i) => { t[i]! += x; }); const n = t.reduce((a, b) => a + b, 0) || 1; return t.map((x) => x / n); };
const LANES: Array<[string, number[]]> = [['left', [0, 1, 2]], ['middle', [3, 4]], ['right', [5, 6, 7]]];
/** Of what is received in the last third, how much is down each lane. */
const lanes = (z: number[]): number[] => { const t = LANES.map(([, ys]) => ys.reduce((a, y) => a + [8, 9, 10, 11].reduce((b, x) => b + z[x * 8 + y]!, 0), 0)), n = t.reduce((a, b) => a + b, 0) || 1; return t.map((x) => x / n); };
const pc = (v: number): string => `${Math.round(v * 100)}%`;

export function Study({ s }: { s: Season }): JSX.Element {
  const w = W(), f = nextFixture(w), next = f ? (f.home === w.me ? f.away : f.home) : '', [pick, setPick] = useState(''), [span, setSpan] = useState<'all' | 'five'>('all'), [who, setWho] = useState<Who>('own');
  const id = pick || next || w.clubs.find((c) => c.id !== w.me)!.id, c = clubOf(w, id), all = views(s, id).sort((a, b) => a.g.md - b.g.md), vs = span === 'five' ? all.slice(-5) : all;
  const map = vs.some((v) => v.g.zone[0]);
  return (
    <>
      <section class="panel lit row wrap between"><div class="row"><Crest club={c} size={52} /><div><h2><ClubLink c={c} /></h2><div class="small mist">{id === next ? `Your next opponent, ${f!.home === w.me ? 'at home' : 'away'}. ` : ''}{LEAGUE_NAMES[c.div]}, {plural(vs.length, 'match', 'matches')} counted</div></div></div>
        <div class="row wrap"><select class="slim" style="width:auto" aria-label="Which club" value={id} onChange={(e) => setPick(e.currentTarget.value === next ? '' : e.currentTarget.value)}>{([0, 1] as const).map((d) => <optgroup key={d} label={LEAGUE_NAMES[d]}>{w.clubs.filter((x) => x.div === d).sort((a, b) => a.name.localeCompare(b.name)).map((x) => <option key={x.id} value={x.id}>{x.name}{x.id === next ? ' (next)' : x.id === w.me ? ' (us)' : ''}</option>)}</optgroup>)}</select>
          <Seg label="How far back" of={[['all', 'All season'], ['five', 'Last five']]} value={span} onPick={setSpan} /></div></section>
      {id === next && <RivalPanel f={f!} />}
      {!vs.length ? <section class="panel"><p class="empty">They have not played a match that was counted.</p></section> : <div class="cols two">
        <div class="stack">
          {map && <section class="panel"><header><h2>{who === 'own' ? 'Where they get the ball' : 'Where opponents get the ball'}<Info about="this picture" text={`Compared with the usual side in the ${LEAGUE_NAMES[c.div]}. The three figures are for the last third of the pitch.\n${who === 'own' ? 'Their left is your right.' : 'The attackers\' left is where this side\'s right back plays.'}`} /></h2></header>
            <Seg label="Whose ball" of={[['own', 'When they have it'], ['opp', 'When opponents have it']]} value={who} onPick={setWho} /><Zones w={w} s={s} c={c} vs={vs} who={who} /></section>}
          {map && <Shots w={w} vs={vs} />}
          {!phone.value && <Table w={w} s={s} c={c} five={span === 'five'} />}
        </div>
        <div class="stack"><Leaning s={s} c={c} />{!phone.value && <><Shapes vs={vs} /><When vs={vs} /></>}</div>
      </div>}
    </>
  );
}

function Zones({ w, s, c, vs, who }: { w: World; s: Season; c: Club; vs: View[]; who: Who }): JSX.Element {
  const { tip, show, hide, box } = useTip(), usual = useMemo(() => spreadOf(w.clubs.filter((x) => x.div === c.div).flatMap((x) => views(s, x.id)), 'own'), [s, s.games.length, c.div]);
  const z = spreadOf(vs, who), d = z.map((v, i) => v - usual[i]!), top = Math.max(0.004, ...d.map(Math.abs)), l = lanes(z), u = lanes(usual), deep = (q: number[]): number => q.slice(64).reduce((a, b) => a + b, 0);
  return (
    <div class="col" style="gap:8px;margin-top:12px"><Key of={[['var(--us)', 'More than most sides'], ['var(--them)', 'Less than most']]} />
      <div ref={box} style="position:relative"><svg viewBox="-2 -2 109 72" width="100%" role="img" aria-label={`Final third: ${LANES.map(([n], i) => `${n} ${pc(l[i]!)}, usually ${pc(u[i]!)}`).join('; ')}`}>
        {d.map((v, i) => <rect key={i} x={Math.floor(i / 8) * 8.75 + 0.2} y={(i % 8) * 8.5 + 0.2} width="8.35" height="8.1" rx="0.8" fill={v > 0 ? 'var(--us)' : 'var(--them)'} opacity={0.04 + 0.86 * (Math.abs(v) / top)} onMouseMove={(e) => show(e, `${(z[i]! * 100).toFixed(1)}% of it here, usually ${(usual[i]! * 100).toFixed(1)}%`)} onMouseLeave={hide} />)}
        <g pointer-events="none"><Marks /></g></svg>{tip}</div>
      <div class="lanes num">{LANES.map(([n], i) => <div key={n}><span class="small mist">{n === 'middle' ? 'Through the middle' : `Down ${who === 'own' ? 'their' : 'the attackers\''} ${n}`}</span><b>{pc(l[i]!)}</b><span class="tiny haze">most sides {pc(u[i]!)}</span></div>)}</div>
      <p class="tiny haze">{who === 'own' ? 'Attacking' : 'Opponents attacking'} left to right. {pc(deep(z))} of {who === 'own' ? 'their' : 'the'} ball is received in the last third, against {pc(deep(usual))} for most.</p></div>
  );
}

const HOW: Record<string, string> = { box: 'In the box, by foot', far: 'From range', header: 'Headers', free: 'Free kicks', pen: 'Penalties' };
function Shots({ w, vs }: { w: World; vs: View[] }): JSX.Element {
  const { tip, show, hide, box } = useTip(), [who, setWho] = useState<Who>('opp'), [all, setAll] = useState(false);
  const xs: Array<{ s: Shot; v: View }> = vs.flatMap((v) => v.g.shots.filter((x) => (x[0] === v.side) === (who === 'own')).map((x) => ({ s: x, v }))), sum = xs.reduce((a, x) => a + x.s[5], 0) || 1, big = xs.filter((x) => all || x.s[5] >= 10 || x.s[6] === 'goal'), colour = who === 'own' ? 'var(--us)' : 'var(--them)';
  const kinds = Object.keys(HOW).map((k) => { const ks = xs.filter((x) => x.s[7] === k); return { k, n: ks.length, goals: ks.filter((x) => x.s[6] === 'goal').length, xg: ks.reduce((a, x) => a + x.s[5], 0) }; }).filter((k) => k.n).sort((a, b) => b.xg - a.xg);
  return (
    <section class="panel"><header><h2>{who === 'opp' ? 'Where they concede' : 'Where they score from'}<Info about="this picture" text={`Bigger circles were better chances, white ones went in.${all ? '' : '\nChances under 10% that did not go in are left out.'}`} /></h2></header>
      <div class="row wrap between"><Seg label="Whose shots" of={[['opp', 'Shots against'], ['own', 'Their shots']]} value={who} onPick={setWho} /><label class="check small"><input type="checkbox" checked={all} onChange={(e) => setAll(e.currentTarget.checked)} />Poor chances too</label></div>
      <div ref={box} style="position:relative;margin-top:12px"><svg viewBox="50 -2 57 72" width="100%" style="max-height:520px" role="img" aria-label={`${big.length} shots, larger for better chances`}><Marks x0={52.5} />
        {big.sort((a, b) => Number(a.s[6] === 'goal') - Number(b.s[6] === 'goal') || b.s[5] - a.s[5]).map(({ s: [, id, min, x, y, xg, out, how], v }, i) => { const g = out === 'goal', r = 0.5 + Math.sqrt(xg / 100) * 1.9, say = `${w.players[id]?.last ?? 'Somebody since gone'}${who === 'opp' ? ` for ${clubOf(w, v.opponent).name}` : ` against ${clubOf(w, v.opponent).name}`}, ${min}'. ${OUT[out]}, ${xg}% chance${how === 'header' ? ', header' : ''}`; return <g key={i} onMouseMove={(e) => show(e, say)} onMouseLeave={hide}><circle cx={x} cy={y} r={Math.max(1.5, r)} fill="transparent" /><circle cx={x} cy={y} r={r} fill={g ? '#fff' : colour} fill-opacity={g ? 1 : 0.35} stroke={colour} stroke-width={g ? 0.5 : 0.25} /></g>; })}</svg>{tip}</div>
      <table class="figs"><thead><tr><th>How</th><th class="r">Shots</th><th class="r">Goals</th><th class="r">Expected</th><th class="r">Share of the danger</th></tr></thead><tbody>{kinds.map((k) => <tr key={k.k}><td>{HOW[k.k]}</td><td class="r">{k.n}</td><td class="r">{k.goals}</td><td class="r">{(k.xg / 100).toFixed(1)}</td><td class="r">{pc(k.xg / sum)}</td></tr>)}</tbody></table></section>
  );
}

const PERIODS = ['1-15', '16-30', '31-45', '46-60', '61-75', '76-90'];
function When({ vs }: { vs: View[] }): JSX.Element | null {
  const { tip, show, hide, box } = useTip(), t = PERIODS.map(() => [0, 0] as [number, number]);
  for (const v of vs) for (const x of v.g.shots) t[Math.min(5, Math.floor((Math.max(1, x[2]) - 1) / 15))]![x[0] === v.side ? 0 : 1] += x[5] / 100 / vs.length;
  const top = Math.max(0.05, ...t.flat());
  if (!vs.some((v) => v.g.shots.length)) return null;
  return (
    <section class="panel"><header><h2>When it happens<Info about="this chart" text="Expected goals a match in each quarter of an hour. Added time counts in the last one of its half." /></h2></header><Key of={[['var(--us)', 'Their chances'], ['var(--them)', 'Chances against']]} />
      <div ref={box} style="position:relative;margin-top:12px"><div class="when num">{t.map((x, i) => <div key={i}><div class="two">{x.map((v, k) => <i key={k} style={{ height: `${Math.max(2, (96 * v) / top)}px`, background: k ? 'var(--them)' : 'var(--us)' }} onMouseMove={(e) => show(e, `${PERIODS[i]}: ${v.toFixed(2)} expected goals a match ${k ? 'against' : 'for'}`)} onMouseLeave={hide} />)}</div><span class="tiny haze">{PERIODS[i]}</span></div>)}</div>{tip}</div>
      <p class="tiny haze" style="margin-top:8px">The tallest bar is {top.toFixed(2)} expected goals a match.</p></section>
  );
}

function Shapes({ vs }: { vs: View[] }): JSX.Element {
  const by = new Map<string, View[]>(); for (const v of vs) { const k = v.g.shape[v.side]; by.set(k, [...(by.get(k) ?? []), v]); }
  const xgd = TEAM.find((f) => f.key === 'xgd')!, rec = (xs: View[]): string => { const d = xs.map((v) => v.g.s[v.side] - v.g.s[1 - v.side]!); return `${d.filter((x) => x > 0).length}-${d.filter((x) => x === 0).length}-${d.filter((x) => x < 0).length}`; };
  return <section class="panel"><header><h2>How they line up</h2></header><table class="figs"><thead><tr><th>Shape</th><th class="r">Matches</th><th class="r">W-D-L</th><th class="r">Expected goals, less against</th></tr></thead><tbody>{[...by].sort((a, b) => b[1].length - a[1].length).map(([k, xs]) => <tr key={k}><td>{k}</td><td class="r">{xs.length}</td><td class="r">{rec(xs)}</td><td class="r">{xgd.show(teamValue(xgd, xs)!)}</td></tr>)}</tbody></table><p class="tiny haze">Last match: {vs[vs.length - 1]!.g.shape[vs[vs.length - 1]!.side]}.</p></section>;
}

const LEAN: Array<[string, Col]> = [['Getting chances', 'xg'], ['Making them', 'xa'], ['Moving it forward', 'progressive'], ['Running with it', 'carryDist'], ['Winning it back', 'won']];
/** Season totals, so it does not change with how far back the rest of the page looks. */
function Leaning({ s, c }: { s: Season; c: Club }): JSX.Element {
  const w = W(), men = squadOf(w, c).flatMap((p) => { const t = tallyOf(s, p.id, ''); return t ? [{ p, n: t.n }] : []; }), side = sumRows(men.map((m) => m.n));
  return (
    <section class="panel"><header><h2>Who they lean on<Info about="these shares" text="Each man's share of what the present squad has done all season, in every match they have played." /></h2></header>
      {LEAN.map(([name, col]) => { const all = cell(side, col) || 1, xs = [...men].sort((a, b) => cell(b.n, col) - cell(a.n, col)).slice(0, 3); return <div key={col} style="margin-bottom:14px"><h3 class="small mist" style="font-weight:600;margin-bottom:4px">{name}</h3>{xs.map(({ p, n }) => { const k = cell(n, col) / all, st = status(p); return <div key={p.id} class="lean"><span class="clip"><PlayerLink p={p} /> <span class="tiny haze">{p.pos[0]}</span>{st && st.tone === 'bad' && <span class="tag bad" style="margin-left:6px">{p.injury > 0 ? 'Injured' : 'Banned'}</span>}</span><span class="bar"><i style={{ width: `${Math.min(100, k * 200)}%` }} /></span><b class="num small">{pc(k)}</b></div>; })}</div>; })}</section>
  );
}

function Table({ w, s, c, five }: { w: World; s: Season; c: Club; five: boolean }): JSX.Element {
  const rank = useMemo(() => { const side = (x: Club): View[] => { const v = views(s, x.id).sort((a, b) => a.g.md - b.g.md); return five ? v.slice(-5) : v; }; return new Map(([0, 1] as const).map((d) => [d, w.clubs.filter((x) => x.div === d).map((x) => ({ id: x.id, vs: side(x) }))])); }, [s, s.games.length, five]);
  const mine = clubOf(w, w.me), cell_ = (x: Club, f: (typeof TEAM)[number]): [string, string] => { const all = rank.get(x.div)!.flatMap((y) => { const v = teamValue(f, y.vs); return v === null ? [] : [{ id: y.id, v }]; }), me = all.find((y) => y.id === x.id); return me ? [f.show(me.v), ordinal(1 + all.filter((y) => (f.less ? y.v < me.v - 1e-9 : y.v > me.v + 1e-9)).length)] : ['-', '']; };
  return (
    <section class="panel flush"><header><h2>{c.id === w.me ? 'Us, in figures' : 'Them and us'}<Info about="places" text="Place is within each side's own division. First has the most, except for goals, chances and shots against, balls lost and fouls, where first has the fewest." /></h2></header><div class="scroll"><table><thead><tr><th>A match</th><th class="r">{c.short}</th><th class="r">Place</th>{c.id !== w.me && <><th class="r">{mine.short}</th><th class="r">Place</th></>}</tr></thead><tbody>{TEAM.map((f) => { const a = cell_(c, f), b = cell_(mine, f); return <tr key={f.key}><td>{f.name}</td><td class="r"><b>{a[0]}</b></td><td class="r haze">{a[1]}</td>{c.id !== w.me && <><td class="r"><b>{b[0]}</b></td><td class="r haze">{b[1]}</td></>}</tr>; })}</tbody></table></div></section>
  );
}
