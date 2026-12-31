import { useState } from 'preact/hooks';
import type { JSX } from 'preact';
import { me, W } from './store.ts';
import { Crest, Face, PlayerLink, plural, Rate, Seg } from './kit.tsx';
import { FlowChart, PassNet, ShotMap, Versus } from './charts.tsx';
import { compName } from '../world/season.ts';
import { Result } from './league.tsx';
import { clubOf, squadOf } from '../world/brains.ts';
import { HABITS, type Habit, type PlayerStats, type Side } from '../engine/types.ts';
import type { Report } from '../world/report.ts';
import type { Fixture } from '../world/types.ts';

export interface Before { report: Report; /** as they were before; null when looking back later, when the change can no longer be told apart */ habits: Record<string, number[]> | null; foes: Record<string, Record<string, number>>; md: number }

const LEARN: Record<Habit, [string, string]> = {
  short: ['is less inclined to play it simple', 'found comfort in the simple pass'], long: ['is losing faith in the long ball', 'liked what his long passing brought'], through: ['will think twice before forcing the killer pass', 'saw his through balls come off and will look for more'],
  switch: ['went off switching the play', 'enjoyed spraying it across the pitch'], cross: ['is losing patience with crossing', 'fancies his delivery more after today'], carry: ['got caught carrying it and will be warier', 'found he can carry it past people'],
  takeOn: ['ran into trouble taking men on and may stop trying', 'got the better of his man and will want to do it again'], shootBox: ['is starting to hesitate in front of goal', 'has a taste for goal now'], shootFar: ['is learning that shooting from there does not pay', 'thinks he can score from anywhere'],
  hold: ['was punished for dwelling on it', 'grew into putting his foot on the ball'], runBehind: ['tired of runs that nobody found', 'got joy running in behind'], dropShort: ['stopped coming short for it', 'enjoyed dropping in to get it'],
};

/** Everything he did, a few columns at a time, so that a strength or a weakness has somewhere to show. */
type Look = 'ball' | 'off' | 'legs';
const of = (won: number, tried: number): string => `${won}/${tried}`;
const SHOWN: Record<Look, Array<[string, (s: PlayerStats) => string | number]>> = {
  ball: [['Shots', (s) => s.shots], ['Passes', (s) => of(s.passesOk, s.passes)], ['Chances', (s) => s.keyPasses], ['Beaten', (s) => of(s.takeOnsOk, s.takeOns)]],
  off: [['Tackles', (s) => of(s.tacklesOk, s.tackles)], ['Headers', (s) => of(s.aerialsOk, s.aerials)], ['Cut out', (s) => s.interceptions], ['Fouls', (s) => s.fouls]],
  legs: [['Km', (s) => (s.dist / 1000).toFixed(1)], ['Sprinted', (s) => `${Math.round(s.sprint)}m`], ['Lost it', (s) => s.lost]],
};

/** What the numbers say happened, in the order a pundit would say it. */
function verdict(r: Report, us: Side, name: string): string {
  const d = r.score[us] - r.score[1 - us]!, x = r.xg[us] - r.xg[1 - us]!, late = r.goals.filter((g) => g.min >= 85), decider = late.length > 0 && Math.abs(d) <= 1;
  const first = d > 0 ? (x < -0.5 ? 'You got away with one. They had the better chances.' : x > 1 ? 'A deserved win, and it could have been more.' : 'You took your moments. That is the job.') : d < 0 ? (x > 0.5 ? 'You will wonder how you lost that. The chances were yours.' : x < -1 ? 'Second best all over the pitch.' : 'There was not much in it, but they had it.') : Math.abs(x) < 0.4 ? 'Honours even, and nobody can complain.' : x > 0 ? 'Two points dropped. You made enough to win it.' : 'A point you were lucky to have.';
  const g = decider ? late[late.length - 1]! : null, eq = g && d === 0;
  return `${first}${g ? ` ${g.name.replace(/^\S+\.\s/, '')} ${eq ? 'levelled it' : 'settled it'} in minute ${g.label}${g.side === us ? `, and ${name} will be talking about it for a week` : ''}.` : ''}`;
}

export function PostMatch({ f, side, before, done, watch }: { f: Fixture; side: Side; before: Before; done: () => void; watch: (shot?: { t: number; side: Side }) => void }): JSX.Element {
  const w = W(), r = before.report, h = clubOf(w, f.home), a = clubOf(w, f.away), c = me(), names: [string, string] = [h.name, a.name], [team, setTeam] = useState<'us' | 'them'>('us'), [look, setLook] = useState<Look>('ball'), view: Side = team === 'us' ? side : ((1 - side) as Side);
  const lines = r.lines.filter((l) => l.side === view && l.mins > 0).sort((x, y) => Number(y.started) - Number(x.started) || y.rating - x.rating), motm = r.lines.find((l) => l.id === r.motm);
  // what changed in their heads: one man, one lesson, and not the same lesson four times
  const tell = (x: { h: Habit; d: number }): number => Math.abs(x.d) * (x.h === 'short' || x.h === 'hold' ? 0.45 : 1);
  const shifts = squadOf(w, c).flatMap((p) => { const b = before.habits?.[p.id]; return b ? p.habits.map((v, i) => ({ p, h: HABITS[i]!, d: v - b[i]! })) : []; }).filter((x) => Math.abs(x.d) > 0.018 && r.lines.some((l) => l.id === x.p.id)).sort((x, y) => tell(y) - tell(x));
  const seen = new Set<string>(), learned = shifts.filter((x) => (seen.has(x.p.id) || seen.has(x.h) ? false : (seen.add(x.p.id), seen.add(x.h), true))).slice(0, 4);
  const scars = squadOf(w, c).flatMap((p) => Object.entries(p.foes ?? {}).filter(([q, v]) => Math.abs(v) > 0.34 && Math.abs(v) > Math.abs(before.foes[p.id]?.[q] ?? 0) + 0.05 && w.players[q]).map(([q, v]) => ({ p, q: w.players[q]!, v }))).sort((x, y) => Math.abs(y.v) - Math.abs(x.v)).slice(0, 3);
  const [x, y] = [0, 1].map((s) => { const ls = r.lines.filter((l) => l.side === s), t = (k: 'shots' | 'onTarget' | 'passes' | 'passesOk' | 'tacklesOk' | 'fouls' | 'takeOnsOk'): number => ls.reduce((q, l) => q + l.st[k], 0); return { shots: t('shots'), on: t('onTarget'), passes: t('passes'), ok: Math.round((100 * t('passesOk')) / Math.max(1, t('passes'))), tackles: t('tacklesOk'), fouls: t('fouls'), beat: t('takeOnsOk') }; }) as [Record<'shots' | 'on' | 'passes' | 'ok' | 'tackles' | 'fouls' | 'beat', number>, Record<'shots' | 'on' | 'passes' | 'ok' | 'tackles' | 'fouls' | 'beat', number>];
  const others = w.fixtures.filter((q) => q.md === before.md && q.id !== f.id && (f.comp === 'cup' || q.comp === f.comp)), scorers = (s: Side): string => r.goals.filter((g) => g.side === s).map((g) => `${g.name} ${g.label}${g.pen ? ' (pen)' : ''}${g.own ? ' (og)' : ''}`).join(', ');
  return (
    <main class="page" style="max-width:1240px">
      <section class="panel lit" style="text-align:center"><p class="mist small" style="margin-bottom:10px">{compName(f)}, {f.gate.toLocaleString('en-GB')} in the ground</p>
        <div style="display:grid;grid-template-columns:1fr auto 1fr;gap:16px;align-items:center"><div class="col" style="align-items:center;gap:6px"><Crest club={h} size={58} /><b class="wide">{h.name}</b><span class="tiny mist">{scorers(0)}</span></div><div><div class="big num" style="font-size:clamp(2.6rem,7vw,4.2rem)">{r.score[0]} - {r.score[1]}</div>{r.pens && <div class="mist small">{r.pens[0]} - {r.pens[1]} on penalties</div>}</div><div class="col" style="align-items:center;gap:6px"><Crest club={a} size={58} /><b class="wide">{a.name}</b><span class="tiny mist">{scorers(1)}</span></div></div>
        <p style="margin:16px auto 0;max-width:62ch;font-size:1.06rem">{verdict(r, side, c.name)}</p>
        <div class="row wrap" style="margin-top:16px;justify-content:center"><button class="btn main big" onClick={done}>{before.habits ? 'Continue' : 'Back to the office'}</button><button class="btn big" onClick={() => watch()}>Watch it back</button></div></section>
      <div class="cols two">
        <div class="stack">
          <section class="panel"><header><h2>Every shot</h2></header><ShotMap r={r} us={side} names={names} watch={watch} /></section>
          <section class="panel"><header><h2>The run of it</h2></header><FlowChart r={r} us={side} names={names} /></section>
          <section class="panel flush"><header><h2>Players</h2><Seg label="Team" of={[['us', c.name], ['them', names[1 - side]!]]} value={team} onPick={setTeam} /></header>
            <div style="padding:0 20px 12px"><Seg label="What to look at" of={[['ball', 'On the ball'], ['off', 'Winning it'], ['legs', 'Running']]} value={look} onPick={setLook} /></div>
            <div class="scroll"><table><thead><tr><th>Name</th><th class="r hide-s">Min</th><th class="r">Rating</th>{SHOWN[look].map(([n]) => <th class="r" key={n}>{n}</th>)}</tr></thead><tbody>{lines.map((l) => { const p = w.players[l.id]; return <tr key={l.id}><td><span class="row">{p && <Face p={p} size={36} />}<span>{p ? <PlayerLink p={p} /> : l.name}<div class="tiny haze">{l.pos}{l.sub ? ', came on' : ''}{l.st.goals ? <span class="good">, {plural(l.st.goals, 'goal')}</span> : ''}{l.st.assists ? <span class="good">, {plural(l.st.assists, 'assist')}</span> : ''}{l.red ? <span class="bad">, sent off</span> : l.yellow ? <span class="amber">, booked</span> : ''}{l.id === r.motm ? <span class="amber">, best on the pitch</span> : ''}</div></span></span></td><td class="r hide-s">{Math.round(l.mins)}</td><td class="r"><Rate v={l.rating} /></td>{SHOWN[look].map(([n, f]) => <td class="r" key={n}>{f(l.st)}</td>)}</tr>; })}</tbody></table></div></section>
        </div>
        <div class="stack">
          {before.habits && <section class="panel"><header><h2>What it taught them</h2></header>{learned.length || scars.length ? <ul class="list">{learned.map((s) => <li key={s.p.id} class="row"><Face p={s.p} size={40} /><span><PlayerLink p={s.p} /> <span class="mist">{LEARN[s.h][s.d > 0 ? 1 : 0]}.</span></span></li>)}{scars.map((s) => <li key={s.p.id + s.q.id}><PlayerLink p={s.p} /> <span class="mist">{s.v > 0 ? 'will not want to see' : 'has the measure of'}</span> <PlayerLink p={s.q} /><span class="mist">{s.v > 0 ? ' again in a hurry.' : ', and will remember it.'}</span></li>)}</ul> : <p class="empty">Nothing that will change how anybody plays. Some afternoons are like that.</p>}</section>}
          <section class="panel"><header><h2>Numbers</h2></header><div class="row between small" style="margin-bottom:6px"><b class="row" style="gap:7px"><i style="width:10px;height:10px;border-radius:3px;background:var(--home)" />{h.name}</b><b class="row" style="gap:7px">{a.name}<i style="width:10px;height:10px;border-radius:3px;background:var(--away)" /></b></div>
            <Versus a={r.xg[0]} b={r.xg[1]} label="Expected goals" show={(v) => v.toFixed(2)} /><Versus a={x.shots} b={y.shots} label="Shots" /><Versus a={x.on} b={y.on} label="On target" /><Versus a={r.poss[0]} b={r.poss[1]} label="Possession" show={(v) => `${Math.round(v)}%`} /><Versus a={x.passes} b={y.passes} label="Passes" /><Versus a={x.ok} b={y.ok} label="Passes found" show={(v) => `${v}%`} /><Versus a={x.beat} b={y.beat} label="Men beaten" /><Versus a={x.tackles} b={y.tackles} label="Tackles won" /><Versus a={x.fouls} b={y.fouls} label="Fouls" />
            {motm && <p class="small mist" style="margin-top:10px">Best on the pitch: <b style="color:var(--ink)">{motm.name}</b>, {motm.rating.toFixed(1)}.</p>}</section>
          <section class="panel"><header><h2>Who found whom</h2></header><PassNet r={r} side={view} colour={view === side ? 'var(--us)' : 'var(--them)'} /><p class="tiny haze">{names[view]}, average positions, attacking left to right. Thicker lines mean more passes.</p></section>
          <section class="panel"><header><h2>Elsewhere</h2></header><div class="small">{others.map((q) => <Result key={q.id} f={q} />)}</div></section>
        </div>
      </div>
      <div class="row end"><button class="btn main big" onClick={done}>{before.habits ? 'Continue' : 'Back to the office'}</button></div>
    </main>
  );
}
