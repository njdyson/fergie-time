import { useEffect, useMemo, useState } from 'preact/hooks';
import type { JSX } from 'preact';
import { me, W } from './store.ts';
import { Crest, Face, PlayerLink, plural, Rate, Seg } from './kit.tsx';
import { FlowChart, PassNet, ShotMap, Versus } from './charts.tsx';
import { HisMatch, type Shot, type Whole } from './hismatch.tsx';
import { Comments } from './review.tsx';
import { compName } from '../world/season.ts';
import { Result } from './league.tsx';
import { clubOf } from '../world/brains.ts';
import type { PlayerStats, Side } from '../engine/types.ts';
import { passing, type Pass, type Passing } from '../match/hisday.ts';
import type { Report } from '../world/report.ts';
import type { Taught } from '../world/learning.ts';
import type { Fixture } from '../world/types.ts';

/** Everything he did, a few columns at a time, so that a strength or a weakness has somewhere to show. */
type Look = 'ball' | 'pass' | 'off' | 'legs';
interface Row { s: PlayerStats; /** his passes, when they are on film */ p: Passing | null; /** metres a second */ top: number | null }
const of = (won: number, tried: number): string => `${won}/${tried}`;
const SHOWN: Record<Look, Array<[string, (r: Row) => string | number]>> = {
  ball: [['Shots', ({ s }) => s.shots], ['Passes', ({ s }) => of(s.passesOk, s.passes)], ['Chances', ({ s }) => s.keyPasses], ['Beaten', ({ s }) => of(s.takeOnsOk, s.takeOns)]],
  pass: [['Length', ({ p }) => (p?.kept ? `${p.length.toFixed(1)}m` : '-')], ['Forward', ({ p }) => (p?.tried ? `${Math.round((100 * p.forward) / p.tried)}%` : '-')], ['30m+', ({ p }) => p?.long ?? '-'], ['Cross', ({ s }) => of(s.crossesOk, s.crosses)]],
  off: [['Tackles', ({ s }) => of(s.tacklesOk, s.tackles)], ['Headers', ({ s }) => of(s.aerialsOk, s.aerials)], ['Cut out', ({ s }) => s.interceptions], ['Fouls', ({ s }) => s.fouls]],
  legs: [['Km', ({ s }) => (s.dist / 1000).toFixed(1)], ['Sprinted', ({ s }) => `${Math.round(s.sprint)}m`], ['Km/h', ({ top }) => (top ? (top * 3.6).toFixed(1) : '-')], ['Lost it', ({ s }) => s.lost]],
};

export function PostMatch({ f, side, r, taught, fresh, done, watch, film }: { f: Fixture; side: Side; r: Report; taught: Taught | null; /** the final whistle has only just gone */ fresh?: boolean; done: () => void; watch: (shot?: Shot) => void; film: () => Promise<Whole | null> }): JSX.Element {
  const w = W(), h = clubOf(w, f.home), a = clubOf(w, f.away), c = me(), names: [string, string] = [h.name, a.name], [team, setTeam] = useState<'us' | 'them'>('us'), [look, setLook] = useState<Look>('ball'), view: Side = team === 'us' ? side : ((1 - side) as Side);
  const lines = r.lines.filter((l) => l.side === view && l.mins > 0).sort((x, y) => Number(y.started) - Number(x.started) || y.rating - x.rating), motm = r.lines.find((l) => l.id === r.motm);
  const [who, setWho] = useState(() => [...r.lines].filter((l) => l.side === side && l.mins > 0).sort((p, q) => q.rating - p.rating)[0]!.id), [reel, setReel] = useState<Whole | null | undefined>(undefined);
  useEffect(() => { let here = true; void film().catch(() => null).then((x) => { if (here) setReel(x); }); return () => { here = false; }; }, []);
  const row = useMemo(() => { const by = new Map<string, Pass[]>(); for (const p of reel?.passes ?? []) { const xs = by.get(p.id); if (xs) xs.push(p); else by.set(p.id, [p]); } return new Map(r.lines.map((l): [string, Row] => [l.id, { s: l.st, p: reel?.passes ? passing(by.get(l.id) ?? []) : null, top: l.legs?.top ?? null }])); }, [reel, r]);
  const show = (id: string): void => { setWho(id); document.getElementById('his-match')?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }); };
  const [x, y] = [0, 1].map((s) => { const ls = r.lines.filter((l) => l.side === s), t = (k: 'shots' | 'onTarget' | 'passes' | 'passesOk' | 'tacklesOk' | 'fouls' | 'takeOnsOk'): number => ls.reduce((q, l) => q + l.st[k], 0); return { shots: t('shots'), on: t('onTarget'), passes: t('passes'), ok: Math.round((100 * t('passesOk')) / Math.max(1, t('passes'))), tackles: t('tacklesOk'), fouls: t('fouls'), beat: t('takeOnsOk') }; }) as [Record<'shots' | 'on' | 'passes' | 'ok' | 'tackles' | 'fouls' | 'beat', number>, Record<'shots' | 'on' | 'passes' | 'ok' | 'tackles' | 'fouls' | 'beat', number>];
  const others = w.fixtures.filter((q) => q.md === f.md && q.id !== f.id && (f.comp === 'cup' || q.comp === f.comp)), scorers = (s: Side): string => r.goals.filter((g) => g.side === s).map((g) => `${g.name} ${g.label}${g.pen ? ' (pen)' : ''}${g.own ? ' (og)' : ''}`).join(', ');
  return (
    <main class="page" style="max-width:1240px">
      <section class="panel lit" style="text-align:center"><p class="mist small" style="margin-bottom:10px">{compName(f)}, {f.gate.toLocaleString('en-GB')} in the ground</p>
        <div style="display:grid;grid-template-columns:1fr auto 1fr;gap:16px;align-items:center"><div class="col" style="align-items:center;gap:6px"><Crest club={h} size={58} /><b class="wide">{h.name}</b><span class="tiny mist">{scorers(0)}</span></div><div><div class="big num" style="font-size:clamp(2.6rem,7vw,4.2rem)">{r.score[0]} - {r.score[1]}</div>{r.pens && <div class="mist small">{r.pens[0]} - {r.pens[1]} on penalties</div>}</div><div class="col" style="align-items:center;gap:6px"><Crest club={a} size={58} /><b class="wide">{a.name}</b><span class="tiny mist">{scorers(1)}</span></div></div>
        <div class="row wrap" style="margin-top:16px;justify-content:center"><button class="btn main big" onClick={done}>{fresh ? 'Continue' : 'Back to the office'}</button><button class="btn big" onClick={() => watch()}>Watch it back</button></div></section>
      <div class="cols two after">
        <div class="stack">
          <section class="panel"><header><h2>Every shot</h2></header><ShotMap r={r} us={side} names={names} watch={watch} /></section>
          <section class="panel"><header><h2>The run of it</h2></header><FlowChart r={r} us={side} names={names} /></section>
          <HisMatch r={r} film={reel} side={side} id={who} pick={setWho} names={names} watch={watch} />
          <section class="panel flush"><header style="flex-wrap:wrap"><h2>Players</h2><Seg label="Team" of={[['us', c.name], ['them', names[1 - side]!]]} value={team} onPick={setTeam} /></header>
            <div style="padding:0 20px 12px"><Seg label="What to look at" of={[['ball', 'On the ball'], ...(reel?.passes ? [['pass', 'Passing'] as [Look, string]] : []), ['off', 'Winning it'], ['legs', 'Running']]} value={look} onPick={setLook} /></div>
            <div class="scroll"><table><thead><tr><th>Name</th><th class="r hide-s">Min</th><th class="r">Rating</th>{SHOWN[look].map(([n]) => <th class="r" key={n}>{n}</th>)}</tr></thead><tbody>{lines.map((l) => { const p = w.players[l.id]; return <tr key={l.id} class="press" onClick={() => show(l.id)}><td><span class="row">{p && <Face p={p} size={36} />}<span>{p ? <PlayerLink p={p} /> : l.name}<div class="tiny haze">{l.pos}{l.sub ? ', came on' : ''}{l.st.goals ? <span class="good">, {plural(l.st.goals, 'goal')}</span> : ''}{l.st.assists ? <span class="good">, {plural(l.st.assists, 'assist')}</span> : ''}{l.red ? <span class="bad">, sent off</span> : l.yellow ? <span class="amber">, booked</span> : ''}{l.id === r.motm ? <span class="amber">, best on the pitch</span> : ''}</div></span></span></td><td class="r hide-s">{Math.round(l.mins)}</td><td class="r"><Rate v={l.rating} /></td>{SHOWN[look].map(([n, f]) => <td class="r" key={n}>{f(row.get(l.id)!)}</td>)}</tr>; })}</tbody></table></div><p class="tiny haze" style="padding:4px 20px 14px">Press a row for his match, or his name for his own page.</p></section>
        </div>
        <div class="stack">
          <Comments r={r} side={side} taught={taught} turn={f.id} />
          <section class="panel"><header><h2>Numbers</h2></header><div class="row between small" style="margin-bottom:6px"><b class="row" style="gap:7px"><i style="width:10px;height:10px;border-radius:3px;background:var(--home)" />{h.name}</b><b class="row" style="gap:7px">{a.name}<i style="width:10px;height:10px;border-radius:3px;background:var(--away)" /></b></div>
            <Versus a={r.xg[0]} b={r.xg[1]} label="Expected goals" show={(v) => v.toFixed(2)} /><Versus a={x.shots} b={y.shots} label="Shots" /><Versus a={x.on} b={y.on} label="On target" /><Versus a={r.poss[0]} b={r.poss[1]} label="Possession" show={(v) => `${Math.round(v)}%`} /><Versus a={x.passes} b={y.passes} label="Passes" /><Versus a={x.ok} b={y.ok} label="Passes found" show={(v) => `${v}%`} /><Versus a={x.beat} b={y.beat} label="Men beaten" /><Versus a={x.tackles} b={y.tackles} label="Tackles won" /><Versus a={x.fouls} b={y.fouls} label="Fouls" />
            {motm && <p class="small mist" style="margin-top:10px">Best on the pitch: <b style="color:var(--ink)">{motm.name}</b>, {motm.rating.toFixed(1)}.</p>}</section>
          <section class="panel"><header><h2>Who found whom</h2></header><PassNet r={r} side={view} colour={view === side ? 'var(--us)' : 'var(--them)'} /><p class="tiny haze">{names[view]}, average positions, attacking left to right. Thicker lines mean more passes.</p></section>
          <section class="panel"><header><h2>Elsewhere</h2></header><div class="small">{others.map((q) => <Result key={q.id} f={q} />)}</div></section>
        </div>
      </div>
      <div class="row end"><button class="btn main big" onClick={done}>{fresh ? 'Continue' : 'Back to the office'}</button></div>
    </main>
  );
}
