import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { coachSays } from './training.tsx';
import { myWeek } from '../world/plan.ts';
import { act, go, me, mode, nextFixture, openPlayer, say, theNorms, W } from './store.ts';
import { ClubLink, Crest, Dialog, Face, list, money, Pips, PlayerLink, Rate, StaffFace, status } from './kit.tsx';
import { assistantOf, JOB_NAME, coachOf, staffById } from '../world/staff.ts';
import { clubOf, available, schoolOf, squadOf } from '../world/brains.ts';
import { compName, place, table } from '../world/season.ts';
import { answer } from '../world/market.ts';
import { ordinal } from '../world/week.ts';
import { opinion, type Player } from '../world/player.ts';
import { title } from '../world/style.ts';
import type { Taught } from '../world/learning.ts';
import type { Report } from '../world/report.ts';
import { watchCard } from './film.tsx';
import { ours } from './cupboard.ts';
import { CUP_NAME, type Club, type Fixture, type Msg, type World } from '../world/types.ts';

export function Home(): JSX.Element {
  const w = W(), f = nextFixture(w);
  return (
    <>
      <div class="cols trio">
        <div class="stack">{f ? <Next f={f} /> : <NoGame />}<LastTime /></div>
        <div class="stack"><Inbox /></div>
        <div class="stack"><Around /><Board /><Week /></div>
      </div>
    </>
  );
}

/** My last match this season, with everything that was noted about it. */
export function lastPlayed(w: World): { f: Fixture; report: Report; taught: Taught | null } | null {
  const r = w.reports[w.reports.length - 1], f = r && r.season === w.season ? w.fixtures.find((x) => x.id === r.fixture) : undefined;
  return r && f?.score && (f.home === w.me || f.away === w.me) ? { f, report: r.report, taught: r.taught ?? null } : null;
}
function LastTime(): JSX.Element | null {
  const w = W(), l = lastPlayed(w);
  if (!l) return null;
  const key = `${w.season}-${l.f.id}`, h = clubOf(w, l.f.home), a = clubOf(w, l.f.away);
  return (
    <section class="panel row between wrap" style="align-content:flex-start"><div class="row"><Crest club={h} size={34} /><div><b>{h.name} <span class="num">{l.f.score![0]} - {l.f.score![1]}</span> {a.name}</b><div class="small mist">Your last match. {compName(l.f)}</div></div><Crest club={a} size={34} /></div>
      <div class="row">{ours().some((c) => c.match === key) && <button class="btn" onClick={() => void watchCard(key)}>Watch it back</button>}<button class="btn quiet" onClick={() => { mode.value = 'review'; }}>The figures</button></div></section>
  );
}

/** Players on both sides who have not forgotten each other. Of mine, only those who could play. */
export function oldScores(w: World, mine: Club, them: Club): Array<{ p: Player; q: Player; v: number }> {
  const out: Array<{ p: Player; q: Player; v: number }> = [];
  for (const p of squadOf(w, mine).filter((x) => available(x) && (mine.xi.includes(x.id) || mine.bench.includes(x.id)))) for (const [id, v] of Object.entries(p.foes ?? {})) { const q = w.players[id]; if (q && them.xi.includes(id) && available(q) && Math.abs(v) > 0.34) out.push({ p, q, v }); }
  return out.sort((a, b) => Math.abs(b.v) - Math.abs(a.v));
}
/** The assistant brings them up before we meet again, which is the only time they matter. */
export function OldScores({ rows }: { rows: ReturnType<typeof oldScores> }): JSX.Element {
  return <>{rows.map((r) => <p key={r.p.id + r.q.id}>{r.v > 0 ? <><PlayerLink p={r.p} /> had a hard time against <PlayerLink p={r.q} /> last time. Keep an eye on that one.</> : <><PlayerLink p={r.p} /> had the better of <PlayerLink p={r.q} /> last time. I would let him have another go.</>}</p>)}</>;
}
export const dangerMan = (w: World, c: Club): Player => c.xi.map((id) => w.players[id]!).filter((p) => p && available(p)).sort((a, b) => threatOf(b) - threatOf(a))[0] ?? squadOf(w, c)[0]!;
const threatOf = (p: Player): number => opinion(p) + (['ST', 'LW', 'RW', 'AM'].includes(p.pos[0]!) ? 0.05 : p.pos[0] === 'CM' ? 0.02 : -0.04) + (p.form.length ? (p.form.reduce((a, b) => a + b, 0) / p.form.length - 6.7) * 0.03 : 0);

function Next({ f }: { f: Fixture }): JSX.Element {
  const w = W(), c = me(), home = f.home === w.me, o = clubOf(w, home ? f.away : f.home), d = dangerMan(w, o), rows = oldScores(w, c, o).slice(0, 2), nm = theNorms(), aide = assistantOf(w);
  const team = (x: Club): JSX.Element => <div class="col" style="align-items:center;text-align:center;gap:8px;min-width:0"><Crest club={x} size={72} /><h2 style="font-size:1.35rem">{x.id === w.me ? x.name : <ClubLink c={x} />}</h2><span class="small mist">{x.form ? ordinal(place(w, x.id)) : schoolOf(x).name}{x.div !== c.div ? ` in the ${x.div === 0 ? 'First' : 'Second'}` : ''}</span><Pips form={x.form} /></div>;
  return (
    <section class="panel lit">
      <header><h3 class="mist">{compName(f)}</h3><span class="small mist">{f.comp === 'cup' && f.round === 4 ? 'National stadium' : clubOf(w, f.home).ground}</span></header>
      <div style="display:grid;grid-template-columns:1fr auto 1fr;gap:14px;align-items:center">{team(clubOf(w, f.home))}<span class="haze wide">v</span>{team(clubOf(w, f.away))}</div>
      <ul class="list" style="margin-top:14px">
        <li><b>{o.boss.name}</b> <span class="mist">sets up a side that {schoolOf(o).say}. Usually {o.tactic.name}.</span>{w.numbers?.now.games.length ? <> <button class="link" onClick={() => go('room', 'study')}>Study them</button></> : null}</li>
        <li class="row"><button onClick={() => openPlayer(d.id)}><Face p={d} size={56} /></button><div><span class="mist">Watch out for</span> <PlayerLink p={d} full /><div class="small mist">{title(d, nm)}, {d.pos[0]}</div></div></li>
        {rows.length > 0 && <li class="row top"><StaffFace s={aide} size={56} /><div><span class="small mist">{aide.first} {aide.last}, your assistant</span><OldScores rows={rows} /></div></li>}
      </ul>
    </section>
  );
}
function NoGame(): JSX.Element {
  const w = W(), d = w.calendar[w.md];
  return <section class="panel lit"><h2>No match for you this time</h2><p class="note" style="margin-top:8px">{d?.kind === 'cup' ? `It is the ${d.label.toLowerCase()} of the ${CUP_NAME} and you are out of it. Your players get a rest.` : 'The season is over.'}</p></section>;
}

function Inbox(): JSX.Element {
  const w = W(), [open, setOpen] = useState<number | null>(null), [all, setAll] = useState(false);
  const ms = w.inbox.slice(0, all ? 80 : 9);
  const read = (m: Msg): void => { setOpen(open === m.id ? null : m.id); if (!m.read) act(() => { m.read = true; }); };
  return (
    <section class="panel">
      <header><h2>Messages</h2>{w.inbox.some((m) => !m.read) && <button class="btn quiet small" onClick={() => act((x) => { x.inbox.forEach((m) => { m.read = true; }); })}>Mark all read</button>}</header>
      {ms.length === 0 && <p class="empty">Nothing yet. News, offers and problems will turn up here.</p>}
      <ul class="list">{ms.map((m) => <li key={m.id}>
        <button style="width:100%" aria-expanded={open === m.id} onClick={() => read(m)}><span class="row"><i style={{ width: '8px', height: '8px', borderRadius: '4px', flex: 'none', background: m.read ? 'transparent' : 'var(--trail)' }} /><b class="grow" style={m.read ? 'font-weight:560;color:var(--mist)' : ''}>{m.title}</b><span class="tiny haze nowrap">{m.season === w.season ? `Matchday ${m.md + 1}` : 'Last season'}</span></span></button>
        {(open === m.id || (m.offer && w.offers.some((o) => o.id === m.offer))) && <div class="col" style="padding:6px 0 4px 18px"><Letter m={m} /><div class="row wrap">{m.player && w.players[m.player] && <button class="btn small" onClick={() => openPlayer(m.player!)}>See {w.players[m.player]!.last}</button>}{m.offer && <OfferButtons id={m.offer} />}</div></div>}
      </li>)}</ul>
      {w.inbox.length > 9 && <button class="btn quiet small" onClick={() => setAll(!all)}>{all ? 'Show fewer' : 'Show older messages'}</button>}
    </section>
  );
}
function Letter({ m }: { m: Msg }): JSX.Element {
  const s = staffById(W(), m.from);
  return s ? <div class="row top"><StaffFace s={s} size={40} /><div><p class="note">{m.body}</p><p class="small haze">{s.first} {s.last}, {JOB_NAME[s.job].toLowerCase()}</p></div></div> : <p class="note">{m.body}</p>;
}
export function OfferButtons({ id }: { id: number }): JSX.Element | null {
  const w = W(), o = w.offers.find((x) => x.id === id), [sure, setSure] = useState(false);
  if (!o) return <span class="small haze">This offer is closed.</span>;
  const p = w.players[o.player]!;
  return <><button class="btn small" onClick={() => setSure(true)}>Accept {money(o.fee)}</button><button class="btn small quiet" onClick={() => say(act((x) => answer(x, id, false)))}>Turn it down</button>
    {sure && <Dialog title={`Sell ${p.last}?`} onClose={() => setSure(false)}><p class="note">{clubOf(w, o.from).name} will pay {money(o.fee)}. We think he is worth about {money(p.value)}. He goes straight away.</p><div class="row end"><button class="btn quiet" onClick={() => setSure(false)}>Not yet</button><button class="btn main" onClick={() => { setSure(false); say(act((x) => answer(x, id, true))); }}>Sell him</button></div></Dialog>}</>;
}

function Around(): JSX.Element {
  const w = W(), c = me(), t = table(w, c.div), i = t.findIndex((r) => r.id === c.id), a = Math.max(0, Math.min(t.length - 5, i - 2));
  return (
    <section class="panel flush"><header><h2>{c.div === 0 ? 'First' : 'Second'} Division</h2><button class="btn quiet small" onClick={() => go('league', 'table')}>Full table</button></header>
      <table><tbody>{t.slice(a, a + 5).map((r, k) => { const x = clubOf(w, r.id); return <tr key={r.id} class={r.id === c.id ? 'mine' : ''}><td class="r" style="width:34px">{a + k + 1}</td><td><span class="row"><Crest club={x} size={22} /><ClubLink c={x} /></span></td><td class="r">{r.p}</td><td class="r">{r.gd > 0 ? `+${r.gd}` : r.gd}</td><td class="r"><b>{r.pts}</b></td></tr>; })}</tbody></table>
    </section>
  );
}

export const mood = (v: number): string => (v > 80 ? 'They would follow you anywhere' : v > 62 ? 'Delighted with you' : v > 45 ? 'Satisfied' : v > 30 ? 'Asking questions' : v > 15 ? 'Losing patience' : 'One more bad result');
function Board(): JSX.Element {
  const w = W(), c = me(), last = [...w.fixtures].reverse().find((f) => f.score && (f.home === c.id || f.away === c.id));
  return (
    <section class="panel"><header><h2>The board</h2><button class="btn quiet small" onClick={() => go('club')}>Details</button></header>
      <p><b>{w.board.text}</b></p><div class="meter" style="margin:10px 0 6px;height:8px"><i style={{ width: `${w.board.confidence}%`, background: w.board.confidence > 45 ? 'var(--good)' : w.board.confidence > 22 ? 'var(--amber)' : 'var(--bad)' }} /></div><p class="small mist">{mood(w.board.confidence)}.{last ? ` Last time out you ${sayResult(w, last, c)}` : ''}</p>
    </section>
  );
}
function sayResult(w: World, f: Fixture, c: Club): string {
  const o = clubOf(w, f.home === c.id ? f.away : f.home), a = f.home === c.id ? f.score![0] : f.score![1], b = f.home === c.id ? f.score![1] : f.score![0];
  return `${a > b ? 'beat ' : a === b ? 'drew with ' : 'lost to '}${o.name} ${a}-${b}${f.pens ? ' and it went to penalties' : ''}.`;
}

function Week(): JSX.Element {
  const w = W(), plan = myWeek(w), sq = squadOf(w, me()), out = sq.filter((p) => !available(p)), tired = sq.filter((p) => available(p) && p.energy < 0.72), low = sq.filter((p) => p.unhappy), ends = sq.filter((p) => p.contract <= 1), hot = [...sq].filter((p) => p.form.length > 2).sort((a, b) => avg(b) - avg(a))[0];
  return (
    <section class="panel"><header><h2>This week</h2></header>
      {plan && <div style="margin-bottom:8px"><p class="small"><b>{coachOf(w).first} on training:</b> {coachSays(w, plan).slice(0, 2).join(' ')}</p><button class="btn small" style="margin-top:8px" onClick={() => go('training', 'week')}>See the week</button></div>}
      <ul class="list small">
        {out.map((p) => <li key={p.id} class="row between"><PlayerLink p={p} /><span class="tag bad">{status(p)!.text}</span></li>)}
        {tired.length > 0 && <li><span class="mist">Heavy legs:</span> {list(tired.slice(0, 5).map((p) => p.last))}{tired.length > 5 ? ` and ${tired.length - 5} more` : ''}</li>}
        {low.length > 0 && <li><span class="mist">Unhappy:</span> {list(low.map((p) => p.last))}</li>}
        {ends.length > 0 && w.md > 12 && <li><span class="mist">Contracts ending this summer:</span> {ends.slice(0, 6).map((p, i) => <span key={p.id}>{i ? ', ' : ''}<PlayerLink p={p} /></span>)}</li>}
        {hot && <li class="row between"><span><span class="mist">In form:</span> <PlayerLink p={hot} /></span><Rate v={avg(hot)} /></li>}
        {!out.length && !tired.length && !low.length && !hot && <li class="mist">Everybody is fit and fresh.</li>}
      </ul>
    </section>
  );
}
const avg = (p: Player): number => p.form.reduce((a, b) => a + b, 0) / Math.max(1, p.form.length);
