/**
 * Messages. What wants an answer has a place of its own at the top of the home page and stays there until it is dealt with.
 * The rest is for information: our own news, and what other clubs are up to, which is kept apart.
 */
import type { ComponentChildren, JSX } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { onMessage } from '../talk/words.ts';
import { clubName } from '../world/elsewhere.ts';
import { answer, timeLeft } from '../world/market.ts';
import { sorted } from '../world/news.ts';
import { staffById, titleOf } from '../world/staff.ts';
import type { Msg } from '../world/types.ts';
import { Crest, Dialog, Face, money, StaffFace, Tabs } from './kit.tsx';
import { act, go, looked, me, noteSeen, openPlayer, say, tab, W } from './store.ts';
import { talkTo } from './talk.tsx';
import { Words } from './words.tsx';

/** How many want something, and whether there is anything else he has not seen. */
export function waiting(): { now: number; other: boolean } {
  void looked.value;
  const p = sorted(W());
  return { now: p.now.length, other: p.fresh.flat().some((m) => !m.read) };
}

function Picture({ m, size }: { m: Msg; size: number }): JSX.Element {
  const w = W(), s = staffById(w, m.from), p = m.player ? w.players[m.player] : undefined, c = m.club ? w.clubs.find((x) => x.id === m.club) : undefined;
  return <span class="who-from" style={{ width: `${size}px` }}>{s ? <StaffFace s={s} size={size} /> : p ? <Face p={p} size={size} /> : <Crest club={c ?? me()} size={size} />}</span>;
}
const when = (m: Msg): string => (m.season === W().season ? `Matchday ${m.md + 1}` : 'Last season');
/** The heading, which opens the player it is about. */
function Title({ m }: { m: Msg }): JSX.Element {
  return m.player && !m.at && W().players[m.player] ? <button class="link" onClick={() => openPlayer(m.player!)}>{m.title}</button> : <>{m.title}</>;
}
/** Staff have their own way of putting it, except when they only say that a report is in. */
function Body({ m }: { m: Msg }): JSX.Element | null {
  const w = W(), s = staffById(w, m.from), by = s && <span class="haze">{s.first} {s.last}, {titleOf(w, s).toLowerCase()}</span>;
  if (!s || m.at) return <>{m.body && <div class="small mist">{m.body}</div>}{by && <div class="small">{by}</div>}</>;
  return <><div class="small mist"><Words s={s} x={onMessage(w, m)} /></div><div class="small">{by}</div></>;
}
function readIt(m: Msg): void {
  if (m.at === 'scouts') go('market', 'scouts');
  else { tab.value = { ...tab.value, player: 'look' }; openPlayer(m.player!); }
}

/** What needs the manager. Nothing is drawn when nothing does. */
export function Pressing(): JSX.Element | null {
  const now = sorted(W()).now;
  if (!now.length) return null;
  return (
    <section class="panel pressing" aria-label="Needs you"><header><h2>Needs you<span class="dot">{now.length}</span></h2></header>
      <ul class="list">{now.map((m) => <Ask key={m.id} m={m} />)}</ul></section>
  );
}
function Ask({ m }: { m: Msg }): JSX.Element {
  const w = W(), o = w.offers.find((x) => x.id === m.offer), p = m.player ? w.players[m.player] : undefined, s = p ? undefined : staffById(w, m.from), last = o && timeLeft(w, o) === 0, done = (): void => act((x) => { const y = x.inbox.find((z) => z.id === m.id); if (y) y.read = true; });
  return (
    <li class="row wrap"><Picture m={m} size={50} />
      <div class="grow"><div class="row wrap" style="gap:4px 9px"><span class={`tag ${o && !last ? 'warn' : 'bad'}`}>{o ? last ? 'Offer, last chance' : 'Offer' : m.kind === 'board' ? 'The board' : s ? 'Your staff' : 'Unhappy'}</span><b>{m.title}</b></div>
        <div class="small mist" style="margin-top:3px">{s ? <Words s={s} x={onMessage(w, m)} /> : m.body}{o && p && ` We think he is worth about ${money(p.value)}. ${last ? 'They want an answer before the next match.' : `They will wait until matchday ${o.until + 2}.`}`}</div></div>
      <div class="row wrap does-it">{o ? <><OfferButtons id={o.id} />{p && <button class="btn quiet small" onClick={() => openPlayer(p.id)}>See {p.last}</button>}</>
        : <>{p ? <button class="btn small" onClick={() => openPlayer(p.id)}>See {p.last}</button> : s ? <button class="btn small" onClick={() => talkTo(s.id)}>Talk to him</button> : m.kind === 'board' && <button class="btn small" onClick={() => go('club', 'club')}>See the board</button>}<button class="btn quiet small" onClick={done}>Got it</button></>}</div></li>
  );
}

export function Inbox(): JSX.Element {
  void looked.value;
  const w = W(), { fresh, older, league } = sorted(w), [at, setAt] = useState('ours');
  // they are all in front of him, so there is nothing to open
  useEffect(() => { if (at === 'ours') noteSeen((x) => { let any = false; for (const m of sorted(x).fresh.flat()) if (!m.read) m.read = any = true; return any; }); });
  return (
    <section class="panel"><header><h2>Messages</h2></header>
      <Tabs of={[['ours', 'For you'], ['league', 'Other clubs']]} value={at} onPick={setAt} />
      {at === 'league' ? <More key="league" of={league} first={8} none="Nothing to report from other clubs yet.">{(m) => <li key={m.id} class="row"><Picture m={m} size={30} /><div class="grow"><Title m={m} />{m.body && <div class="small mist">{m.body}</div>}</div><span class="tiny haze nowrap">{when(m)}</span></li>}</More> : <>
        {fresh.length ? <ul class="list">{fresh.map((ms) => <New key={ms[0]!.id} ms={ms} />)}</ul> : <p class="empty">{older.length ? 'Nothing new since your last match.' : 'Nothing yet. Reports, injuries and news from the club will turn up here.'}</p>}
        {older.length > 0 && <div class="before"><h3>Earlier</h3><More key="ours" of={older.flat()} first={5}>{(m) => <Old key={m.id} m={m} />}</More></div>}</>}
    </section>
  );
}
/** One message, or the day's team news together. */
function New({ ms }: { ms: Msg[] }): JSX.Element {
  const [m] = ms as [Msg];
  if (ms.length > 1) return <li><b>{m.desk === 'left' ? 'Who has left' : 'Team news'}</b><ul class="told">{ms.map((x) => <li key={x.id} class="row"><Picture m={x} size={30} /><div class="grow"><Title m={x} /><div class="small mist">{x.body}</div></div></li>)}</ul></li>;
  return <li class="row"><Picture m={m} size={40} /><div class="grow"><b><Title m={m} /></b><Body m={m} /></div>{m.at && <button class="btn small" onClick={() => readIt(m)}>Read the report</button>}</li>;
}
function Old({ m }: { m: Msg }): JSX.Element {
  const [open, setOpen] = useState(false);
  return <li><button class="row" style="width:100%" aria-expanded={open} onClick={() => setOpen(!open)}><span class="grow mist">{m.title}</span><span class="tiny haze nowrap">{when(m)}</span></button>
    {open && <div class="row top" style="padding:8px 0 4px"><Picture m={m} size={40} /><div class="grow"><Body m={m} /><div class="row" style="margin-top:6px">{m.at ? <button class="btn small" onClick={() => readIt(m)}>Read the report</button> : m.player && W().players[m.player] && <button class="btn small" onClick={() => openPlayer(m.player!)}>See {W().players[m.player]!.last}</button>}</div></div></div>}</li>;
}
function More({ of, first, none, children }: { of: Msg[]; first: number; none?: string; children: (m: Msg) => ComponentChildren }): JSX.Element {
  const [all, setAll] = useState(false);
  if (!of.length) return <p class="empty">{none}</p>;
  return <><ul class="list">{(all ? of : of.slice(0, first)).map(children)}</ul>{of.length > first && <button class="btn quiet small" onClick={() => setAll(!all)}>{all ? 'Show fewer' : 'Show older'}</button>}</>;
}

export function OfferButtons({ id }: { id: number }): JSX.Element | null {
  const w = W(), o = w.offers.find((x) => x.id === id), [sure, setSure] = useState(false);
  if (!o) return <span class="small haze">This offer is closed.</span>;
  const p = w.players[o.player]!;
  return <><button class="btn small" onClick={() => setSure(true)}>Accept {money(o.fee)}</button><button class="btn small quiet" onClick={() => say(act((x) => answer(x, id, false)))}>Turn it down</button>
    {sure && <Dialog title={`Sell ${p.last}?`} onClose={() => setSure(false)}><p class="note">{clubName(w, o.from)} will pay {money(o.fee)}. We think he is worth about {money(p.value)}. He goes straight away.</p><div class="row end"><button class="btn quiet" onClick={() => setSure(false)}>Not yet</button><button class="btn main" onClick={() => { setSure(false); say(act((x) => answer(x, id, true))); }}>Sell him</button></div></Dialog>}</>;
}
