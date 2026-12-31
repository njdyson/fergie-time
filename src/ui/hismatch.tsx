/** One man's match: where he was, what he did with the ball and how he ran, half by half and quarter by quarter. */
import { useMemo, useState } from 'preact/hooks';
import type { JSX } from 'preact';
import { W } from './store.ts';
import { Face, PlayerLink, Rate, Seg } from './kit.tsx';
import { MoveMap, PassMap, Quarters } from './charts.tsx';
import { passing, trackOf, type Pass, type Passing } from '../match/hisday.ts';
import type { Clip } from '../match/highlights.ts';
import type { Passage } from '../match/film.ts';
import { minuteLabel, type Line, type Report } from '../world/report.ts';
import type { Side } from '../engine/types.ts';

/** Something in a match to go back and look at. */
export interface Shot { t: number; side: Side; kind?: Clip['kind']; /** the man to follow, by id */ who?: string }
export interface Whole { whole?: Passage; half: number; passes?: Pass[] }

type View = 'where' | 'passes' | 'run' | 'all';
type Half = 'all' | 'first' | 'second';
const Fact = ({ l, v }: { l: string; v: JSX.Element | string | number }): JSX.Element => <div><div class="tiny haze">{l}</div><b class="num">{v}</b></div>;
const HALF: Record<Half, string> = { all: 'All of it', first: 'First half', second: 'Second half' };

export function HisMatch({ r, film, side, id, pick, names, watch }: { r: Report; /** null when there is no film of it here, undefined while it is being fetched */ film: Whole | null | undefined; side: Side; id: string; pick: (id: string) => void; names: [string, string]; watch: (s: Shot) => void }): JSX.Element {
  const [view, setView] = useState<View>('where'), [half, setHalf] = useState<Half>('all'), l = r.lines.find((x) => x.id === id)!, p = W().players[id], s = l.st, colour = l.side === side ? 'var(--us)' : 'var(--them)';
  const track = useMemo(() => (film?.whole ? trackOf(film.whole, film.half, id) : null), [film, id]), his = useMemo(() => film?.passes?.filter((x) => x.id === id) ?? null, [film, id]);
  const in_ = (t: number): boolean => half === 'all' || (t > film!.half) === (half === 'second'), where = useMemo(() => (track ? half === 'all' ? track.where[0].map((v, i) => v + track.where[1][i]!) : track.where[half === 'first' ? 0 : 1] : []), [track, half]);
  const some = track?.mean.map((m) => m !== null) ?? [], both = some[0] && some[1], ps = his?.filter((x) => in_(x.t)) ?? [], sum = passing(ps);
  const move = both ? Math.round(track!.mean[1]!.x - track!.mean[0]!.x) : 0;
  return (
    <section class="panel" id="his-match">
      <header><h2>One man's match</h2>
        <select class="slim" style="width:auto;max-width:210px" aria-label="Which player" value={id} onChange={(e) => pick(e.currentTarget.value)}>{((side === 1 ? [1, 0] : [0, 1]) as Side[]).map((k) => <optgroup key={k} label={names[k]}>{r.lines.filter((x) => x.side === k && x.mins > 0).map((x) => <option key={x.id} value={x.id}>{x.name}, {x.pos}</option>)}</optgroup>)}</select></header>
      <div class="row wrap between" style="margin-bottom:14px">
        <div class="row">{p && <Face p={p} size={44} />}<div><b>{p ? <PlayerLink p={p} /> : l.name}</b><span style="margin-left:8px"><Rate v={l.rating} /></span><div class="tiny haze">{l.pos}, {Math.round(l.mins)} minutes</div></div></div>
        <Seg label="What to look at" of={[['where', 'Movement'], ['passes', 'Passes'], ['run', 'Running'], ['all', 'Every figure']]} value={view} onPick={setView} />
      </div>
      {view === 'all' ? <Everything r={r} l={l} passes={film?.passes ?? null} /> : !track ? <p class="empty" role="status">{film === undefined ? 'Fetching the film.' : 'This is worked out from the film of the match, and that film is not on this device.'}</p> : <>
        {view !== 'run' && both && <div style="margin-bottom:12px"><Seg label="Which half" of={(['all', 'first', 'second'] as Half[]).map((k) => [k, HALF[k]])} value={half} onPick={setHalf} /></div>}
        {view === 'where' && <><MoveMap where={where} colour={colour} mean={track.mean.flatMap((m, i) => (m && (half === 'all' || (half === 'second') === (i === 1) || !both) ? [{ ...m, label: String(i + 1) }] : []))} />
          <p class="tiny haze" style="margin-top:8px">Attacking left to right, brighter where he spent more time. {both ? `The numbers are his average position in each half. ${Math.abs(move) < 2 ? 'He held the same ground in both.' : `He played ${Math.abs(move)} metres ${move > 0 ? 'further forward' : 'deeper'} in the second.`}` : `The number is his average position in the ${some[0] ? 'first' : 'second'} half, the only one he played in.`}</p></>}
        {view === 'passes' && (his ? <>
          <PassMap passes={ps} colour={colour} minute={(t) => minuteLabel(t, film!.half).label} watch={(x) => watch({ t: x.t, side: l.side, kind: 'flow', who: id })} />
          <div class="facts"><Fact l="Average pass" v={sum.kept ? `${sum.length.toFixed(1)}m` : '-'} /><Fact l="Forward" v={sum.forward} /><Fact l="Square" v={sum.tried - sum.forward - sum.back} /><Fact l="Back" v={sum.back} /><Fact l="30m or more" v={sum.long} /></div>
          <p class="tiny haze" style="margin-top:8px">Press a pass to watch it. Headers are not drawn. A pass that reached its man and bounced off him is drawn as not kept, though it counts as found below. The average is over the ones his side kept.</p>
          <h3 class="small mist" style="font-weight:600;margin-top:14px">Over the whole match</h3><div class="facts"><Fact l="Found his man" v={`${s.passesOk}/${s.passes}`} /><Fact l="Crosses found" v={`${s.crossesOk}/${s.crosses}`} /><Fact l="Chances made" v={s.keyPasses} /><Fact l="Carried it" v={`${Math.round(s.carryDist)}m`} /><Fact l="Lost it" v={s.lost} /></div></> : <p class="empty">The passes were not kept with this film. They will be from your next match on.</p>)}
        {view === 'run' && <>
          <div class="facts" style="margin:0 0 16px"><Fact l="Covered" v={`${(s.dist / 1000).toFixed(1)}km`} /><Fact l="Sprinted" v={`${Math.round(s.sprint)}m`} />{l.legs && <><Fact l="Fastest" v={`${(l.legs.top * 3.6).toFixed(1)}km/h`} /><Fact l="Fresh at the start" v={`${Math.round(l.legs.e0 * 100)}%`} /><Fact l={l.off ? 'When he went off' : 'At the end'} v={`${Math.round(l.legs.e1 * 100)}%`} /></>}</div>
          <div class="cols even"><Quarters label="Metres a minute" colour={colour} of={track.spells.map((x) => ({ label: x.label, v: x.mins < 1 ? null : x.dist / x.mins, say: `${Math.round(x.dist / Math.max(1, x.mins))} metres a minute` }))} /><Quarters label="Metres sprinted" colour={colour} of={track.spells.map((x) => ({ label: x.label, v: x.mins < 1 ? null : x.sprint, say: `${Math.round(x.sprint)} metres sprinted` }))} /></div>
          <p class="tiny haze" style="margin-top:10px">By quarter of an hour. Added time counts in the last one of each half, so sprints there have a little longer to add up. Sprinting is anything over 25km/h.</p></>}
      </>}
    </section>
  );
}

interface Of { l: Line; s: Line['st']; p: Passing | null }
/** what it is called, what it is, how to write it, and whether having less of it is better */
type Figure = [name: string, get: (x: Of) => number | null, show?: (v: number, x: Of) => string, less?: boolean];
const r1 = (v: number): string => v.toFixed(1), r2 = (v: number): string => v.toFixed(2), metres = (v: number): string => `${Math.round(v)}m`, pct = (v: number): string => `${Math.round(v * 100)}%`, rate = (a: number, b: number): number | null => (b ? a / b : null);
const ALL: Array<[string, Figure[]]> = [
  ['Passing', [['Passes', ({ s }) => s.passes], ['Found his man', ({ s }) => rate(s.passesOk, s.passes), pct], ['Average length', ({ p }) => (p?.kept ? p.length : null), (v) => `${r1(v)}m`], ['Forward passes', ({ p }) => p && p.forward], ['Gained 10m or more', ({ s }) => s.progressive], ['30m or more', ({ p }) => p && p.long], ['Through balls', ({ s }) => s.through], ['Switches of play', ({ s }) => s.switches], ['Crosses', ({ s }) => s.crosses], ['Crosses found', ({ s }) => rate(s.crossesOk, s.crosses), pct], ['First time', ({ s }) => s.firstTime]]],
  ['In front of goal', [['Goals', ({ s }) => s.goals], ['Shots', ({ s }) => s.shots], ['On target', ({ s }) => s.onTarget], ['Expected goals', ({ s }) => s.xg, r2], ['Expected goals a shot', ({ s }) => rate(s.xg, s.shots), r2], ['Assists', ({ s }) => s.assists], ['Chances made', ({ s }) => s.keyPasses], ['Expected assists', ({ s }) => s.xa, r2], ['Threat added', ({ s }) => s.threat, r2], ['Offside', ({ s }) => s.offsides, undefined, true]]],
  ['On the ball', [['Touches', ({ s }) => s.touches], ['Carried it', ({ s }) => s.carryDist, metres], ['Took his man on', ({ s }) => s.takeOns], ['Got past him', ({ s }) => rate(s.takeOnsOk, s.takeOns), pct], ['Fouled', ({ s }) => s.fouled], ['Lost it', ({ s }) => s.lost, undefined, true], ['Touches per loss', ({ s }) => rate(s.touches, s.lost), r1]]],
  ['Winning it', [['Tackles tried', ({ s }) => s.tackles], ['Tackles won', ({ s }) => rate(s.tacklesOk, s.tackles), pct], ['Passes cut out', ({ s }) => s.interceptions], ['Won it back', ({ s }) => s.won], ['Shots blocked', ({ s }) => s.blocks], ['Clearances', ({ s }) => s.clearances], ['Headers', ({ s }) => s.aerials], ['Headers won', ({ s }) => rate(s.aerialsOk, s.aerials), pct], ['Fouls', ({ s }) => s.fouls, undefined, true]]],
  ['Running', [['Covered', ({ s }) => s.dist, (v) => `${(v / 1000).toFixed(1)}km`], ['Metres a minute', ({ s, l }) => rate(s.dist, l.mins), (v) => String(Math.round(v))], ['Sprinted', ({ s }) => s.sprint, metres], ['Fastest', ({ l }) => (l.legs ? l.legs.top * 3.6 : null), (v) => `${r1(v)}km/h`], ['Runs up the pitch', ({ l }) => l.legs?.up ?? null], ['Runs back', ({ l }) => l.legs?.back ?? null], ['Freshness used', ({ l }) => (l.legs ? l.legs.e0 - l.legs.e1 : null), pct, true]]],
];
const KEEPING: Figure[] = [['Saves', ({ s }) => s.saves], ['Crosses claimed', ({ s }) => s.claims], ['Conceded', ({ s }) => s.conceded, undefined, true]];

/** Everything that was counted, and where it puts him among all who played. */
function Everything({ r, l, passes }: { r: Report; l: Line; passes: Pass[] | null }): JSX.Element {
  const men = useMemo(() => r.lines.filter((x) => x.mins > 0).map((x): Of => ({ l: x, s: x.st, p: passes && passing(passes.filter((q) => q.id === x.id)) })), [r, passes]), him = men.find((x) => x.l.id === l.id)!;
  const table = (title: string, fs: Figure[], among: Of[]): JSX.Element => <table class="figs" key={title}><thead><tr><th>{title}</th><th class="r" /><th class="r">Place</th></tr></thead><tbody>{fs.map(([n, get, show, less]) => {
    const v = get(him), vs = among.flatMap((x) => { const y = get(x); return y === null ? [] : [y]; }), place = v === null ? 0 : 1 + vs.filter((y) => (less ? y < v - 1e-9 : y > v + 1e-9)).length, level = vs.filter((y) => Math.abs(y - v!) < 1e-9).length > 1;
    return <tr key={n}><td>{n}</td><td class="r"><b>{v === null ? '-' : show ? show(v, him) : v}</b></td><td class="r haze nowrap">{v === null ? '' : `${level ? '=' : ''}${place} of ${vs.length}`}</td></tr>;
  })}</tbody></table>;
  return <><div class="every">{l.pos === 'GK' && table('In goal', KEEPING, men.filter((x) => x.l.pos === 'GK'))}{ALL.map(([t, fs]) => table(t, fs, men))}</div>
    <p class="tiny haze" style="margin-top:12px">Place is where that puts him among everybody who played, both sides, however long they were on. First is the most, except for losing it, fouls, offsides, goals conceded and freshness used, where first is the least. Percentages only rank those who tried. Threat added is how much nearer to a goal his passes and his runs past people brought his side.{passes ? '' : ' Pass lengths and directions need the film.'}</p></>;
}
