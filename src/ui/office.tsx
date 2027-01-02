import type { JSX } from 'preact';
import { go, me, tab, W } from './store.ts';
import { StaffFace, Tabs } from './kit.tsx';
import { Accounts, MoneyPanel } from './accounts.tsx';
import { Info } from './hint.tsx';
import { phone } from './screen.ts';
import { ageOf, titleOf } from '../world/staff.ts';
import { character } from '../world/manners.ts';
import { nationName } from '../world/names.ts';
import { ordinal as ordinalOf } from '../world/week.ts';
import { mood } from './home.tsx';
import { place, seasonName } from '../world/season.ts';
import { LEAGUE_NAMES } from '../world/types.ts';

export function Office(): JSX.Element {
  const w = W(), c = me(), k = w.career, t = tab.value.club ?? 'club';
  return (
    <>
      <div class="row between wrap"><h1>{c.name}</h1><span class="mist">{c.ground}, {c.seats.toLocaleString('en-GB')} seats</span></div>
      <Tabs of={[['club', 'The club'], ['money', 'Money']]} value={t} onPick={(x) => { tab.value = { ...tab.value, club: x }; }} />
      {t === 'money' ? <Accounts /> : <div class="cols trio">
        <div class="stack">
          <section class="panel lit"><header><h2>What the board think<Info about="how the board judge you" text="They judge each result by who you were playing. Losing to a better side costs little. Losing at home to a worse one does not go unnoticed." /></h2><b class="num">{Math.round(w.board.confidence)}%</b></header>
            <div class="meter" style="height:10px"><i style={{ width: `${w.board.confidence}%`, background: w.board.confidence > 45 ? 'var(--good)' : w.board.confidence > 22 ? 'var(--amber)' : 'var(--bad)' }} /></div>
            <p style="margin-top:12px"><b>{mood(w.board.confidence)}.</b> <span class="mist">They asked you to {w.board.text.toLowerCase()}. You are {ordinalOf(place(w, c.id))} in the {LEAGUE_NAMES[c.div]}.</span></p>
          </section>
          {!phone.value && <MoneyPanel more={() => go('club', 'money')} />}
        </div>
        <div class="stack">
          <section class="panel"><header><h2>Your staff</h2><button class="btn small" onClick={() => go('market', 'staff')}>Hire or let go</button></header>
            <ul class="list">{(w.staff ?? []).map((s) => <li key={s.id} class="row top" style="gap:13px"><StaffFace s={s} size={54} /><div class="grow"><b>{s.first} {s.last}</b><div class="small mist">{titleOf(w, s)}, {ageOf(w, s)}, {nationName(s.nation)}</div><p class="small" style="margin-top:3px">{character(s)}</p></div></li>)}</ul>
          </section>
        </div>
        <div class="stack">
          <section class="panel"><header><h2>{w.manager}</h2></header>
            <div class="row between"><Stat n={k.p} l="Matches" /><Stat n={k.w} l="Won" /><Stat n={k.d} l="Drawn" /><Stat n={k.l} l="Lost" /></div>
            <p class="mist small" style="margin-top:14px">{k.p ? `You win ${Math.round((100 * k.w) / k.p)}% of your matches.` : 'No matches yet.'} {k.honours.length ? `Honours: ${k.honours.join(', ')}.` : ''}</p>
          </section>
          <section class="panel flush"><header><h2>Club history</h2></header><table><thead><tr><th>Season</th><th>Division</th><th class="r">Finished</th><th class="r">Points</th></tr></thead><tbody>{[...c.history].reverse().map((h) => <tr key={h.season}><td>{seasonName(h.season)}</td><td>{LEAGUE_NAMES[h.div]}</td><td class="r">{ordinalOf(h.pos)}</td><td class="r">{h.pts}</td></tr>)}{!c.history.length && <tr><td colSpan={4} class="empty">This is your first season. Write something worth reading.</td></tr>}</tbody></table>{c.honours.length > 0 && <p style="padding:12px 20px"><b>Honours:</b> <span class="mist">{c.honours.join(', ')}</span></p>}</section>
        </div>
      </div>}
    </>
  );
}
const Stat = ({ n, l }: { n: number; l: string }): JSX.Element => <div><div class="big num">{n}</div><div class="small mist">{l}</div></div>;
