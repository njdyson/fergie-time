/** Waiting to start. The old season is being played for real behind this, so there is time to meet people. */
import { useState } from 'preact/hooks';
import type { JSX } from 'preact';
import { agreeTo, decline, playYear, startWork, taking, W, year } from './store.ts';
import { Crest, money, Pips, StaffFace, Tabs } from './kit.tsx';
import { clubOf } from '../world/brains.ts';
import { nationName } from '../world/names.ts';
import { seasonName, table, winnerOf } from '../world/season.ts';
import { ageOf, character, JOB_NAME } from '../world/staff.ts';
import { ordinal } from '../world/week.ts';
import { canAim, chairman, goal, introduces, moneyFor, spare, staffOf, type Aim, type Pot } from '../world/welcome.ts';
import { LEAGUE_NAMES, type Club, type World } from '../world/types.ts';

const wait = (s: number): string => (s < 50 ? 'less than a minute' : s < 90 ? 'about a minute' : `about ${Math.round(s / 60)} minutes`);
/** How far last season has got. */
export function YearBar(): JSX.Element | null {
  const y = year.value, w = W();
  if (!y) return null;
  const name = seasonName(0);
  return (
    <section class="panel lit" role="status">
      <div class="row between wrap"><b>{y.over ? `The ${name} season is over` : `The ${name} season is being played`}</b><span class="small mist num">{y.wrong ? 'Stopped' : y.over ? 'Ready when you are' : `${w.calendar[w.md]?.label ?? 'The last day'}${y.left === null ? '' : `, ${wait(y.left)} to go`}`}</span></div>
      <div class="meter" style="height:8px;margin-top:10px"><i style={{ width: `${(100 * y.done) / y.of}%`, background: y.over ? 'var(--good)' : 'var(--lamp)', transition: 'width .4s' }} /></div>
      {y.wrong ? <div class="row wrap" style="margin-top:10px"><span class="bad small grow" role="alert">The season stopped: {y.wrong}</span><button class="btn small" onClick={() => void playYear()}>Carry on from there</button></div>
        : !y.over && <p class="small mist" style="margin-top:9px">Every match in both divisions is played in full, so you arrive to a season of real figures. Keep this page open.</p>}
    </section>
  );
}

export function Lobby(): JSX.Element {
  const w = W(), t = taking.value!, y = year.value, c = clubOf(w, t.club), [tab, setTab] = useState('staff');
  return (
    <div class="shell" style={{ '--club': c.colours[0], '--club-2': c.colours[1] }}><main class="page" style="max-width:1180px">
      <div class="row between wrap">
        <div class="row" style="gap:16px"><Crest club={c} size={64} /><div><p class="mist small">Your new club</p><h1>{c.name}</h1></div></div>
        <div class="row wrap"><button class="btn quiet" onClick={decline}>Choose another club</button><button class="btn main big" disabled={!y?.over} onClick={startWork}>{y?.over ? 'Start work' : 'Waiting for the season to end'}</button></div>
      </div>
      <YearBar />
      <div class="cols two">
        <div class="stack">
          <Tabs of={[['staff', 'Meet your staff'], ['board', 'Talk to the board']]} value={tab} onPick={setTab} />
          {tab === 'staff' ? <Staff w={w} c={c} /> : <Board w={w} c={c} over={!!y?.over} />}
        </div>
        <Season w={w} c={c} over={!!y?.over} />
      </div>
    </main></div>
  );
}

function Staff({ w, c }: { w: World; c: Club }): JSX.Element {
  return <section class="panel"><ul class="list">{staffOf(w, c.id).map((s) => <li key={s.id} class="row top" style="gap:15px;padding:13px 0"><StaffFace s={s} size={72} club={c} /><div class="grow"><b>{s.first} {s.last}</b><div class="small mist">{JOB_NAME[s.job]}, {ageOf(w, { ...s, since: w.season })}, {nationName(s.nation)}</div><p style="margin-top:6px">“{introduces(w, c, s)}”</p><p class="tiny haze" style="margin-top:5px">{character(s)}</p></div></li>)}</ul></section>;
}

function Board({ w, c, over }: { w: World; c: Club; over: boolean }): JSX.Element {
  const d = taking.value!.deal, left = money(spare(c)), aim: Aim = canAim(w, c, d.aim) ? d.aim : 0, last = w.past[w.past.length - 1];
  const aims: Array<[Aim, string, string]> = ([
    [1, 'I can do better than that', `${goal(w, c, 1).text}, with ${money(moneyFor(c, 1))} more to spend. They will expect it.`],
    [0, 'That sounds fair', `${goal(w, c).text}, with the money as it is.`],
    [-1, 'Give me time', `${goal(w, c, -1).text}, with ${money(-moneyFor(c, -1))} less to spend.`],
  ] as Array<[Aim, string, string]>).filter(([a]) => canAim(w, c, a));
  const pots: Array<[Pot, string, string]> = [['players', 'New players', 'It goes on the transfer money.'], ['coaching', 'Better coaching', 'Players learn faster in training.'], ['youth', 'The academy', 'Better boys come through each summer.'], ['scouting', 'The scouts', 'You get to know players at other clubs sooner.']];
  return (
    <section class="panel col" style="gap:18px">
      <div><b>{chairman(w, c)}</b><span class="small mist">, chairman</span>
        <p style="margin-top:6px">“{over ? last?.up.includes(c.id) ? 'We\'re up, and nobody here wants to go straight back down.' : last?.down.includes(c.id) ? 'We\'ve gone down. I don\'t have to tell you what that costs.' : 'The season\'s done, so let\'s talk about yours.' : 'It isn\'t over yet, so this could still change.'} {over ? 'We want you to' : 'As things stand we\'d want you to'} {goal(w, c).text.toLowerCase()}. What do you say?”</p></div>
      <Choice name="What you promise" of={aims} value={aim} pick={(a) => agreeTo({ aim: a })} />
      <p>“There's {left} put aside as well. You choose what it's for.”</p>
      <Choice name={`Where the ${left} goes`} of={pots} value={d.pot} pick={(p) => agreeTo({ pot: p })} />
      <p class="small mist">You can change your answers until you start work.</p>
    </section>
  );
}
function Choice<T extends string | number>({ name, of, value, pick }: { name: string; of: Array<[T, string, string]>; value: T; pick: (v: T) => void }): JSX.Element {
  return <div class="col" role="radiogroup" aria-label={name} style="gap:8px">{of.map(([k, l, note]) => <label key={k} class="pickone"><input type="radio" name={name} checked={k === value} onChange={() => pick(k)} /><span><b>{l}</b><br /><span class="small mist">{note}</span></span></label>)}</div>;
}

/** The club's old season, as it goes. */
function Season({ w, c, over }: { w: World; c: Club; over: boolean }): JSX.Element {
  // once the summer has come the fixtures are next season's, so what is left is where they finished
  if (over) {
    const h = c.history[c.history.length - 1], s = w.past[w.past.length - 1];
    return <section class="panel"><header><h2>How it finished</h2></header>{h && <p><b>{ordinal(h.pos)}</b> in the {LEAGUE_NAMES[h.div]}, with {h.pts} points.{s?.up.includes(c.id) ? ` They are going up to the ${LEAGUE_NAMES[0]}.` : s?.down.includes(c.id) ? ` They are going down to the ${LEAGUE_NAMES[1]}.` : ''}</p>}
      {s && <ul class="list small" style="margin-top:10px"><li><span class="mist">{LEAGUE_NAMES[0]} champions:</span> {clubOf(w, s.champion).name}</li><li><span class="mist">{LEAGUE_NAMES[1]} champions:</span> {clubOf(w, s.second).name}</li><li><span class="mist">Top scorer:</span> {s.scorer[0]}, {s.scorer[2]} goals</li><li><span class="mist">Player of the season:</span> {s.player[0]}</li></ul>}</section>;
  }
  const t = table(w, c.div), i = t.findIndex((r) => r.id === c.id), from = Math.max(0, Math.min(t.length - 5, i - 2)), games = w.fixtures.filter((f) => f.score && (f.home === c.id || f.away === c.id)).slice(-4).reverse();
  return (
    <section class="panel"><header><h2>Their season</h2><Pips form={c.form} /></header>
      <table><tbody>{t.slice(from, from + 5).map((r, k) => <tr key={r.id} class={r.id === c.id ? 'mine' : ''}><td class="r">{from + k + 1}</td><td><span class="row"><Crest club={clubOf(w, r.id)} size={22} />{clubOf(w, r.id).name}</span></td><td class="r num">{r.gd > 0 ? '+' : ''}{r.gd}</td><td class="r num"><b>{r.pts}</b></td></tr>)}</tbody></table>
      {games.length > 0 && <ul class="list small" style="margin-top:12px">{games.map((f) => { const home = f.home === c.id, o = clubOf(w, home ? f.away : f.home), [a, b] = home ? f.score! : [f.score![1], f.score![0]], won = winnerOf(f); return <li key={f.id} class="row between"><span>{home ? 'Home to' : 'Away to'} {o.name}</span><b class={won === c.id ? 'good num' : won ? 'bad num' : 'num'}>{a} - {b}</b></li>; })}</ul>}
      <p class="tiny haze" style="margin-top:10px">{c.boss.name} is in charge until the summer.</p>
    </section>
  );
}
