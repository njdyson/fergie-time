import { useState } from 'preact/hooks';
import type { JSX } from 'preact';
import { me, tab, W } from './store.ts';
import { ClubLink, Crest, DAY, Face, Pips, PlayerLink, Seg, Tabs } from './kit.tsx';
import { clubOf } from '../world/brains.ts';
import { clubOfPlayer } from '../world/market.ts';
import { cupRound, dateOf, early, roundOn, table, winnerOf } from '../world/season.ts';
import { seasonTotal } from '../world/week.ts';
import { cupName, leagues, type Fixture } from '../world/types.ts';
import type { SeasonLine } from '../world/player.ts';
import { Archive, WatchIcon } from './film.tsx';
import { phone } from './screen.ts';

export function League(): JSX.Element {
  const t = tab.value.league ?? 'table', set = (k: string): void => { tab.value = { ...tab.value, league: k }; }, [div, setDiv] = useState<0 | 1>(me().div);
  return (
    <>
      <h1>{t === 'cup' ? cupName(W()) : t === 'film' ? 'Goals and chances' : t === 'past' ? 'Roll of honour' : leagues(W())[div]}</h1>
      <Tabs of={phone.value ? [['table', 'Table'], ['games', 'Fixtures'], ['numbers', 'Players'], ['cup', 'Cup'], ['film', 'Goals'], ['past', 'Honours']] : [['table', 'Table'], ['games', 'Fixtures and results'], ['numbers', 'Leading players'], ['cup', cupName(W())], ['film', 'Goals and chances'], ['past', 'Roll of honour']]} value={t} onPick={set} />
      {t !== 'cup' && t !== 'film' && t !== 'past' && <Seg label="Division" of={[['0', leagues(W())[0]], ['1', leagues(W())[1]]]} value={String(div) as '0' | '1'} onPick={(k) => setDiv(Number(k) as 0 | 1)} />}
      {t === 'table' && <Table div={div} />}{t === 'games' && <Games div={div} />}{t === 'numbers' && <Numbers div={div} />}{t === 'cup' && <Cup />}{t === 'film' && <Archive />}{t === 'past' && <Past />}
    </>
  );
}

function Table({ div }: { div: 0 | 1 }): JSX.Element {
  const w = W(), t = table(w, div);
  return (
    <section class="panel flush"><div class="scroll"><table>
      <thead><tr><th class="r">#</th><th>Club</th><th class="r">P</th><th class="r hide-xs">W</th><th class="r hide-xs">D</th><th class="r hide-xs">L</th><th class="r hide-s">For</th><th class="r hide-s">Agst</th><th class="r">GD</th><th class="r">Pts</th><th class="hide-s">Form</th></tr></thead>
      <tbody>{t.map((r, i) => { const c = clubOf(w, r.id); return <tr key={r.id} class={`${r.id === w.me ? 'mine' : ''} ${div === 1 && i === 2 ? 'line' : ''} ${div === 0 && i === t.length - 4 ? 'dangerline' : ''}`}><td class="r">{i + 1}</td><td><span class="row"><Crest club={c} size={24} /><ClubLink c={c} /></span></td><td class="r">{r.p}</td><td class="r hide-xs">{r.w}</td><td class="r hide-xs">{r.d}</td><td class="r hide-xs">{r.l}</td><td class="r hide-s">{r.f}</td><td class="r hide-s">{r.a}</td><td class="r">{r.gd > 0 ? `+${r.gd}` : r.gd}</td><td class="r"><b>{r.pts}</b></td><td class="hide-s"><Pips form={c.form} /></td></tr>; })}</tbody>
    </table></div><p class="tiny haze" style="padding:10px 20px 14px">{div === 0 ? 'The bottom three go down.' : 'The top three go up.'}</p></section>
  );
}

export function Result({ f, all }: { f: Fixture; all?: boolean }): JSX.Element {
  const w = W(), h = clubOf(w, f.home), a = clubOf(w, f.away), mine = f.home === w.me || f.away === w.me, won = f.score ? winnerOf(f) ?? '' : '';
  return (
    <div style={{ position: 'relative', display: 'grid', gridTemplateColumns: 'minmax(0,1fr) auto minmax(0,1fr)', gap: '10px', alignItems: 'center', padding: '7px 8px', borderRadius: '4px', background: mine ? 'color-mix(in oklab, var(--club) 24%, transparent)' : undefined }}>
      <span class="row end" style={{ opacity: won && won !== h.id ? 0.7 : 1 }}><span class="clip"><ClubLink c={h} /></span><Crest club={h} size={22} /></span>
      <b class="num nowrap" style="min-width:52px;text-align:center">{f.score ? `${f.score[0]} - ${f.score[1]}` : <span class="haze" style="font-weight:500">v</span>}</b>
      <span class="row" style={{ opacity: won && won !== a.id ? 0.7 : 1 }}><Crest club={a} size={22} /><span class="clip"><ClubLink c={a} /></span>{mine && f.score && <WatchIcon match={`${w.season}-${f.id}`} />}</span>
      {f.pens && <span class="tiny mist" style="grid-column:1/-1;text-align:center">{clubOf(w, winnerOf(f)!).name} win {Math.max(...f.pens)}-{Math.min(...f.pens)} on penalties</span>}
      {all && f.goals.length > 0 && <><span class="tiny mist" style="text-align:right">{who(f, 0)}</span><span /><span class="tiny mist">{who(f, 1)}</span></>}
    </div>
  );
}
function who(f: Fixture, s: 0 | 1): string { const w = W(); return f.goals.filter((g) => g[0] === s).map((g) => `${w.players[g[2]]?.last ?? 'Unknown'} ${g[1]}${g[3] ? ' (og)' : ''}`).join(', '); }

function Games({ div }: { div: 0 | 1 }): JSX.Element {
  const w = W(), days = w.calendar.filter((d) => roundOn(d, div) !== null), now = Math.max(0, days.findIndex((d) => d.md >= w.md)), [i, set] = useState(Math.max(0, now < 0 ? days.length - 1 : now)), [mine, setMine] = useState(false);
  const d = days[Math.min(i, days.length - 1)]!, fs = w.fixtures.filter((f) => f.md === d.md && f.comp === `l${div}`);
  const my = w.fixtures.filter((f) => f.home === w.me || f.away === w.me).sort((a, b) => a.md - b.md);
  return (
    <section class="panel">
      <header><Seg label="Which matches" of={[['all', 'Round by round'], ['mine', 'Mine']]} value={mine ? 'mine' : 'all'} onPick={(k) => setMine(k === 'mine')} />
        {!mine && <div class="row"><button class="btn small" disabled={i === 0} onClick={() => set(i - 1)}>Earlier</button><button class="btn small" disabled={i >= days.length - 1} onClick={() => set(i + 1)}>Later</button></div>}</header>
      {mine ? <div class="col" style="gap:2px">{my.map((f) => <div key={f.id} class="row dated"><span class="tiny haze">{f.comp === 'cup' ? cupRound(f.round) : DAY.format(dateOf(w.season, w.calendar[f.md]!.day))}</span><div class="grow"><Result f={f} /></div></div>)}</div>
        : <><h3 style="margin-bottom:10px">Round {roundOn(d, div)! + 1} <span class="mist small" style="font-weight:500">{DAY.format(dateOf(w.season, d.day))}</span></h3><div class="cols even" style="gap:4px 24px">{fs.map((f) => <Result key={f.id} f={f} all />)}</div></>}
    </section>
  );
}

function Numbers({ div }: { div: 0 | 1 }): JSX.Element {
  const w = W(), all = Object.values(w.players).map((p) => ({ p, t: seasonTotal(p, w.season), c: clubOfPlayer(w, p.id) })).filter((x) => x.c?.div === div && x.t.apps > 0);
  const games = Math.max(...all.map((x) => x.t.apps), 0), board = (name: string, k: (t: SeasonLine) => number, show = (v: number) => String(v), min = 0): JSX.Element => {
    const xs = all.filter((x) => x.t.apps >= min && k(x.t) > 0).sort((a, b) => k(b.t) - k(a.t) || a.t.mins - b.t.mins).slice(0, 8);
    return <section class="panel flush"><header><h3>{name}</h3></header><table><tbody>{xs.map((x) => <tr key={x.p.id} class={x.c!.id === w.me ? 'mine' : ''}><td><span class="row"><Face p={x.p} size={36} /><span class="grow"><PlayerLink p={x.p} full /><div class="tiny haze">{x.c!.name}</div></span></span></td><td class="r"><b>{show(k(x.t))}</b></td></tr>)}{!xs.length && <tr><td class="empty">Nobody yet.</td></tr>}</tbody></table></section>;
  };
  return <div class="cols three">{board('Goals', (t) => t.goals)}{board('Assists', (t) => t.assists)}{board('Average rating', (t) => t.rating, (v) => v.toFixed(2), Math.ceil(games * 0.5))}{board('Chances created', (t) => t.keyPasses)}{board('Men beaten', (t) => t.takeOnsOk)}{board('Tackles won', (t) => t.tackles)}</div>;
}

function Cup(): JSX.Element {
  const w = W(), rounds = w.calendar.filter((d) => d.kind === 'cup').map(({ round: r }) => ({ n: cupRound(r), r, fs: w.fixtures.filter((f) => f.comp === 'cup' && f.round === r) })).filter((x) => x.fs.length).reverse();
  if (!rounds.length) return <section class="panel"><p class="empty">{early(w.clubs).length ? `All forty-four clubs enter. The ${leagues(w)[1]} play a preliminary round first, and the ${leagues(w)[0]} join the winners after it.` : 'All thirty-two clubs enter. The first round is drawn after round four of the league.'}</p></section>;
  return <div class="stack">{rounds.map((x) => <section key={x.r} class="panel"><header><h2>{x.n}</h2></header><div class="cols even" style="gap:4px 24px">{x.fs.map((f) => <Result key={f.id} f={f} />)}</div></section>)}</div>;
}

/** Who won what, latest season first. */
function Past(): JSX.Element {
  const w = W(), won = (id: string): JSX.Element | null => { const c = w.clubs.find((x) => x.id === id); return c ? <span class="row nowrap"><Crest club={c} size={24} /><ClubLink c={c} /></span> : null; };
  if (!w.past.length) return <section class="panel"><p class="empty">Nothing has been won yet. The first names go up at the end of the season.</p></section>;
  return (
    <section class="panel flush"><div class="scroll"><table>
      <thead><tr><th>Season</th><th>{leagues(w)[0]}</th><th>{leagues(w)[1]}</th><th>{cupName(w)}</th><th>Top scorer</th><th>Best player</th></tr></thead>
      <tbody>{[...w.past].reverse().map((s) => <tr key={s.season}><td class="num">{`${2025 + s.season}/${String(26 + s.season).slice(-2)}`}</td><td>{won(s.champion)}</td><td>{won(s.second)}</td><td>{won(s.cup)}</td><td class="nowrap">{s.scorer[0]}, {s.scorer[2]}</td><td class="nowrap">{s.player[0]}</td></tr>)}</tbody>
    </table></div></section>
  );
}
