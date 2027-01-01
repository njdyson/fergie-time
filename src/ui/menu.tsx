/** On a small screen every page is behind one button, so that the page itself has the room. */
import { signal } from '@preact/signals';
import { useEffect, useRef } from 'preact/hooks';
import type { JSX } from 'preact';
import { go, me, page, W, type Page } from './store.ts';
import { Crest, StaffFace } from './kit.tsx';
import { small } from './screen.ts';
import { Cog } from './settings.tsx';
import { talkTo } from './talk.tsx';
import { place } from '../world/season.ts';
import { titleOf } from '../world/staff.ts';
import { ordinal } from '../world/week.ts';
import { LEAGUE_NAMES } from '../world/types.ts';

export interface Entry { page: Page; name: string; badge: JSX.Element | null }

const open = signal(false);
/** In the bar at the top: where you are, and the way to everywhere else. */
export function MenuButton({ title, under, badge }: { /** where you are */ title: string; under: string; /** something behind the button wants looking at */ badge: JSX.Element | null }): JSX.Element {
  return (
    <button class="burger hide-l" aria-label={`Menu. You are on ${title}`} aria-expanded={open.value} onClick={() => { open.value = true; }}>
      <span class="bars"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M3.5 6.5h17M3.5 12h17M3.5 17.5h17" /></svg>{badge}</span>
      <span class="at"><b class="clip">{title}</b><span class="tiny mist clip">{under}</span></span>
    </button>
  );
}

const shut = (): void => { open.value = false; document.querySelector<HTMLElement>('.burger')?.focus({ preventScroll: true }); };
/** Drawn outside the bar, whose blur would otherwise hold it in. */
export function Menu({ of }: { of: Entry[] }): JSX.Element | null {
  return open.value && small.value ? <Panel of={of} /> : null;
}
function Panel({ of }: { of: Entry[] }): JSX.Element {
  const box = useRef<HTMLDivElement>(null), w = W(), c = me(), to = (p: Page): void => { open.value = false; go(p); };
  useEffect(() => {
    box.current?.querySelector<HTMLElement>('[aria-current], button')?.focus({ preventScroll: true });
    const k = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') { shut(); return; }
      if (e.key !== 'Tab') return;
      const all = [...box.current!.querySelectorAll<HTMLElement>('button')], on = document.activeElement, end = e.shiftKey ? all[0] : all[all.length - 1];
      if (on === end || !box.current!.contains(on)) { e.preventDefault(); (e.shiftKey ? all[all.length - 1] : all[0])!.focus(); }
    };
    const flow = document.body.style.overflow;
    window.addEventListener('keydown', k); document.body.style.overflow = 'hidden';
    return () => { open.value = false; window.removeEventListener('keydown', k); document.body.style.overflow = flow; };
  }, []);
  return (
    <>
      <div class="veil" onClick={shut} />
      <div class="menu" ref={box} role="dialog" aria-modal="true" aria-label="Menu">
        <header><Crest club={c} size={40} /><div class="grow"><b class="clip">{c.name}</b><div class="tiny mist">{ordinal(place(w, c.id))} in the {LEAGUE_NAMES[c.div]}</div></div><button class="shut" aria-label="Close the menu" onClick={shut}><Cross /></button></header>
        <nav aria-label="Main"><ul>{of.map((x) => <li key={x.page}><button aria-current={x.page === page.value ? 'page' : undefined} onClick={() => to(x.page)}>{x.name}{x.badge}</button></li>)}</ul></nav>
        <h2>Talk to your staff</h2>
        <ul class="people">{(w.staff ?? []).map((s) => <li key={s.id}><button onClick={() => { open.value = false; talkTo(s.id); }}><StaffFace s={s} size={34} plain /><span class="grow"><b>{s.first} {s.last}</b><span class="tiny mist">{titleOf(w, s)}</span>{s.inner?.warned && <span class="tiny amber">Thinking of leaving</span>}</span></button></li>)}</ul>
        <ul><li><button aria-current={page.value === 'settings' ? 'page' : undefined} onClick={() => to('settings')}><Cog />Settings and exit</button></li></ul>
      </div>
    </>
  );
}

export const Cross = (): JSX.Element => <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>;
const svg = (d: string, fill = false): JSX.Element => <svg viewBox="0 0 24 24" width="24" height="24" fill={fill ? 'currentColor' : 'none'} stroke={fill ? 'none' : 'currentColor'} stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d={d} /></svg>;
/** For the row of buttons under a match or a film. */
export const ICON = {
  play: svg('M7 4.5v15l12.5-7.5z', true), pause: svg('M6 4.5h4v15H6zM14 4.5h4v15h-4z', true), next: svg('M4.5 5v14l10-7zM16 5h3.5v14H16z', true),
  team: svg('M8.5 4 4 6.5 2.8 11l3.2.8V20h12v-8.2l3.2-.8L20 6.5 15.5 4a3.5 3.5 0 0 1-7 0z'), plan: svg('M4 4h16v16H4zM4 12h16M12 14.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM9 4v2.5h6V4M9 20v-2.5h6V20'), more: <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="2" /><circle cx="12" cy="12" r="2" /><circle cx="19" cy="12" r="2" /></svg>,
  back: svg('M19.5 5v14l-10-7zM4.5 5H8v14H4.5z', true), again: svg('M4 12a8 8 0 1 0 2.6-5.9M4 4v5h5'), clips: svg('M8.5 6H20M8.5 12H20M8.5 18H20M4 6h.01M4 12h.01M4 18h.01'),
};
