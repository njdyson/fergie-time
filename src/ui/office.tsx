import type { JSX } from 'preact';
import { act, exportCareer, me, quit, W } from './store.ts';
import { money, StaffFace } from './kit.tsx';
import { Info } from './hint.tsx';
import { ageOf, assistantOf, character, JOB_NAME } from '../world/staff.ts';
import { nationName } from '../world/names.ts';
import { ordinal as ordinalOf } from '../world/week.ts';
import { mood } from './home.tsx';
import { KeyPanel } from './talk.tsx';
import { Running } from './version.tsx';
import { wageBill, windowNote } from '../world/market.ts';
import { place, seasonName } from '../world/season.ts';
import { LEAGUE_NAMES } from '../world/types.ts';

export function Office(): JSX.Element {
  const w = W(), c = me(), b = c.books, k = w.career;
  const rows: Array<[string, number]> = [['Gate receipts', b.gate], ['Television', b.tv], ['Prize money', b.prize], ['Players sold', b.sold], ['Players bought', -b.bought], ['Wages', -b.wages], ['Other', b.other]];
  const most = Math.max(1, ...rows.map((r) => Math.abs(r[1])));
  return (
    <>
      <div class="row between wrap"><h1>{c.name}</h1><span class="mist">{c.ground}, {c.seats.toLocaleString('en-GB')} seats</span></div>
      <div class="cols trio">
        <div class="stack">
          <section class="panel lit"><header><h2>What the board think<Info about="how the board judge you" text="They judge each result by who you were playing. Losing to a better side costs little. Losing at home to a worse one does not go unnoticed." /></h2><b class="num">{Math.round(w.board.confidence)}%</b></header>
            <div class="meter" style="height:10px"><i style={{ width: `${w.board.confidence}%`, background: w.board.confidence > 45 ? 'var(--good)' : w.board.confidence > 22 ? 'var(--amber)' : 'var(--bad)' }} /></div>
            <p style="margin-top:12px"><b>{mood(w.board.confidence)}.</b> <span class="mist">They asked you to {w.board.text.toLowerCase()}. You are {ordinalOf(place(w, c.id))} in the {LEAGUE_NAMES[c.div]}.</span></p>
          </section>
          <section class="panel"><header><h2>Money this season</h2><b class="num">{money(c.cash)} in the bank</b></header>
            <div class="col" style="gap:8px">{rows.map(([n, v]) => <div key={n} style="display:grid;grid-template-columns:120px 1fr 76px;gap:12px;align-items:center" class="num"><span class="mist">{n}</span><span style="height:10px;position:relative"><i style={{ position: 'absolute', left: 0, top: 0, bottom: 0, borderRadius: '0 4px 4px 0', width: `${(100 * Math.abs(v)) / most}%`, background: v >= 0 ? 'var(--us)' : 'var(--them)' }} /></span><b style="text-align:right">{money(v)}</b></div>)}</div>
            <p class="small mist" style="margin-top:12px">Wages are {money(wageBill(w, c))} a week. {windowNote(w)}.</p>
          </section>
          <section class="panel flush"><header><h2>Club history</h2></header><table><thead><tr><th>Season</th><th>Division</th><th class="r">Finished</th><th class="r">Points</th></tr></thead><tbody>{[...c.history].reverse().map((h) => <tr key={h.season}><td>{seasonName(h.season)}</td><td>{LEAGUE_NAMES[h.div]}</td><td class="r">{ordinalOf(h.pos)}</td><td class="r">{h.pts}</td></tr>)}{!c.history.length && <tr><td colSpan={4} class="empty">This is your first season. Write something worth reading.</td></tr>}</tbody></table>{c.honours.length > 0 && <p style="padding:12px 20px"><b>Honours:</b> <span class="mist">{c.honours.join(', ')}</span></p>}</section>
        </div>
        <div class="stack">
          <section class="panel"><header><h2>Your staff</h2></header>
            <ul class="list">{(w.staff ?? []).map((s) => <li key={s.id} class="row top" style="gap:13px"><StaffFace s={s} size={54} /><div class="grow"><b>{s.first} {s.last}</b><div class="small mist">{JOB_NAME[s.job]}, {ageOf(w, s)}, {nationName(s.nation)}</div><p class="small" style="margin-top:3px">{character(s)}</p></div></li>)}</ul>
          </section>
        </div>
        <div class="stack">
          <section class="panel"><header><h2>{w.manager}</h2></header>
            <div class="row between"><Stat n={k.p} l="Matches" /><Stat n={k.w} l="Won" /><Stat n={k.d} l="Drawn" /><Stat n={k.l} l="Lost" /></div>
            <p class="mist small" style="margin-top:14px">{k.p ? `You win ${Math.round((100 * k.w) / k.p)}% of your matches.` : 'No matches yet.'} {k.honours.length ? `Honours: ${k.honours.join(', ')}.` : ''}</p>
          </section>
          <section class="panel col"><header><h2>Your way of working</h2></header>
            <div class="row" style="gap:0"><label class="check"><input type="checkbox" checked={w.settings.autoSubs} onChange={(e) => { const v = e.currentTarget.checked; act((x) => { x.settings.autoSubs = v; }); }} /><span>Let {assistantOf(w).first} make substitutions</span></label><Info about="his substitutions" text="He reacts to tired legs, injuries and the score, as rival managers do." /></div>
          </section>
          <KeyPanel />
          <section class="panel col"><header><h2>This career<Info about="saving" text="It is saved on this device after every match and every change. A copy takes the goals on this device with it." /></h2></header><div class="row wrap"><button class="btn" onClick={() => void exportCareer()}>Download a copy</button><button class="btn quiet" onClick={quit}>Leave to title</button></div><Running /></section>
        </div>
      </div>
    </>
  );
}
const Stat = ({ n, l }: { n: number; l: string }): JSX.Element => <div><div class="big num">{n}</div><div class="small mist">{l}</div></div>;
