import { useEffect } from 'preact/hooks';
import type { JSX } from 'preact';
import { closeSheet, go, hasWorld, me, mode, nextUp, page, sheets, sitOut, toast, trained, W, working, type Page } from './store.ts';
import { saveState } from './saves.ts';
import { Crest, DAY } from './kit.tsx';
import { Hints } from './hint.tsx';
import { dateOf, seasonName } from '../world/season.ts';
import { Title } from './title.tsx';
import { Start } from './start.tsx';
import { Lobby } from './lobby.tsx';
import { Home } from './home.tsx';
import { waiting } from './inbox.tsx';
import { Team } from './team.tsx';
import { Training } from './training.tsx';
import { League } from './league.tsx';
import { Room } from './room.tsx';
import { Market } from './market.tsx';
import { Office } from './office.tsx';
import { Cog, Settings } from './settings.tsx';
import { PlayerSheet } from './player.tsx';
import { ClubSheet } from './clubsheet.tsx';
import { Match } from './match.tsx';
import { Film, showing } from './film.tsx';
import { Sacked, Summer } from './summer.tsx';
import { Newer } from './version.tsx';
import { Drawer } from './talk.tsx';
import { StaffMenu } from './staffmenu.tsx';
import { Menu, MenuButton } from './menu.tsx';
import { small } from './screen.ts';

const PAGES: Array<[Page, string]> = [['home', 'Home'], ['team', 'Team'], ['training', 'Training'], ['league', 'League'], ['room', 'Analysis'], ['market', 'Market'], ['club', 'Club']];

export function App(): JSX.Element {
  const m = mode.value;
  return (
    <>
      {(m === 'title' || m === 'game' || m === 'summer' || m === 'sacked') && <Newer />}
      {m === 'title' || !hasWorld() ? <Title /> : m === 'start' ? <Start /> : m === 'lobby' ? <Lobby /> : m === 'match' ? <Match /> : m === 'summer' ? <Summer /> : m === 'sacked' ? <Sacked /> : <Shell />}
      {m !== 'title' && hasWorld() && <Drawer />}
      {m !== 'title' && hasWorld() && <Sheets />}
      {showing.value && hasWorld() && <Film s={showing.value} />}
      {working.value && <div class="busy" role="status"><h2>{working.value.text}</h2><div class="meter" style="width:260px"><i style={{ width: `${(100 * working.value.done) / Math.max(1, working.value.of)}%`, background: 'var(--lamp)', transition: 'width .2s' }} /></div><span class="mist num">{working.value.done} of {working.value.of} {working.value.what ?? 'matches'}</span></div>}
      <Hints />
      {toast.value && <div class={`toast ${toast.value.bad ? 'bad' : ''}`} role="status">{toast.value.text}</div>}
    </>
  );
}

/** The one button that moves time forward. */
export async function goOn(): Promise<void> {
  await trained();
  const w = W();
  if (w.state !== 'playing') { mode.value = w.state === 'sacked' ? 'sacked' : 'summer'; return; }
  if (nextUp(w).match) { sheets.value = []; mode.value = 'match'; } else void sitOut();
}

function Shell(): JSX.Element {
  const w = W(), c = me(), p = page.value, post = waiting();
  const body: Record<Page, () => JSX.Element> = { home: Home, team: Team, training: Training, league: League, room: Room, market: Market, club: Office, settings: Settings };
  const Body = body[p], day = w.calendar[w.md];
  const date = day ? DAY.format(dateOf(w.season, day.day)) : 'End of season';
  const badge = (k: Page): JSX.Element | null => { const n = k === 'home' ? post.now : k === 'market' ? w.offers.length : 0; return n ? <span class="dot">{n}</span> : k === 'home' && post.other ? <span class="dot new" role="img" aria-label="New messages" /> : null; };
  return (
    <div class="shell" style={{ '--club': c.colours[0], '--club-2': c.colours[1] }}>
      <header class="topbar">
        <MenuButton title={p === 'home' ? c.name : p === 'settings' ? 'Settings' : PAGES.find(([k]) => k === p)![1]} under={date} badge={post.now + w.offers.length ? <span class="dot">{post.now + w.offers.length}</span> : badge('home')} />
        {!small.value && <button class="who" onClick={() => go('home')} aria-label="Home">
          <Crest club={c} size={38} />
          <span class="col" style="gap:1px;min-width:0"><b class="clip">{c.name}</b><span class="small mist clip">{date}, {seasonName(w.season)}</span></span>
        </button>}
        <nav class="nav" aria-label="Main">{PAGES.map(([k, l]) => <button key={k} aria-current={k === p ? 'page' : undefined} onClick={() => go(k)}>{l}{badge(k)}</button>)}</nav>
        <span class="grow" />
        <SaveNote />
        <StaffMenu />
        <button class="cog hide-s" aria-label="Settings and exit" aria-current={p === 'settings' ? 'page' : undefined} data-tip="Settings and exit" onClick={() => go('settings')}><Cog /></button>
        <button class="btn main" onClick={goOn}>{nextUp(w).label}</button>
      </header>
      <main class="page"><Body /></main>
      <Menu of={PAGES.map(([k, l]) => ({ page: k, name: l, badge: badge(k) }))} />
    </div>
  );
}

export function SaveNote(): JSX.Element | null {
  const s = saveState.value;
  if (s.kind === 'failed') return <span class="tag bad" style="white-space:normal;max-width:340px" role="alert">{s.why}</span>;
  if (s.kind === 'saving') return <span class="tiny haze hide-s">Saving</span>;
  if (s.kind === 'saved') return <span class="tiny haze hide-s">{s.cloud ? 'Saved here and on the server' : 'Saved'}</span>;
  return null;
}

function Sheets(): JSX.Element | null {
  const s = sheets.value[sheets.value.length - 1], n = sheets.value.length;
  useEffect(() => {
    if (!s) return undefined;
    const k = (e: KeyboardEvent): void => { if (e.key === 'Escape') closeSheet(); };
    window.addEventListener('keydown', k); document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', k); document.body.style.overflow = ''; };
  }, [s]);
  if (!s) return null;
  return (
    <>
      <div class="veil" onClick={() => { sheets.value = []; }} />
      <div class="sheet" role="dialog" aria-modal="true" key={`${n}${s.id}`}>
        <div class="bar"><button class="btn quiet small" onClick={closeSheet}>{n > 1 ? 'Back' : 'Close'}</button></div>
        {s.kind === 'player' ? <PlayerSheet id={s.id} /> : <ClubSheet id={s.id} />}
      </div>
    </>
  );
}

