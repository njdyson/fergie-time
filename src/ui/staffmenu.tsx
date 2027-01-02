/** Your staff, from the top bar: who they are, and what each scout is on. Press one to talk to him. */
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { JSX } from 'preact';
import { W } from './store.ts';
import { StaffFace } from './kit.tsx';
import { talkTo } from './talk.tsx';
import { jobOf } from '../talk/scout.ts';
import { titleOf } from '../world/staff.ts';

const Bubble = (): JSX.Element => (
  <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">
    <path d="M5.5 4h13A2.5 2.5 0 0 1 21 6.5v8a2.5 2.5 0 0 1-2.5 2.5H12l-4.5 4v-4h-2A2.5 2.5 0 0 1 3 14.5v-8A2.5 2.5 0 0 1 5.5 4Z" /><path d="M8 10.5h.01M12 10.5h.01M16 10.5h.01" stroke-width="2.4" />
  </svg>
);

export function StaffMenu(): JSX.Element {
  const [open, setOpen] = useState(false), box = useRef<HTMLDivElement>(null), button = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    if (!open) return undefined;
    const away = (e: Event): void => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const k = (e: KeyboardEvent): void => { if (e.key === 'Escape') { setOpen(false); button.current?.focus(); } };
    document.addEventListener('pointerdown', away); document.addEventListener('focusin', away); window.addEventListener('keydown', k);
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('focusin', away); window.removeEventListener('keydown', k); };
  }, [open]);
  return (
    <div class="staffmenu hide-s" ref={box}>
      <button ref={button} class="cog" aria-label="Talk to your staff" aria-expanded={open} data-tip={open ? undefined : 'Talk to your staff'} onClick={() => setOpen(!open)}><Bubble /></button>
      {open && <ul aria-label="Your staff">{(W().staff ?? []).map((s) => {
        const job = s.job === 'scout' ? jobOf(W(), (W().staff ?? []).filter((x) => x.job === 'scout').indexOf(s)) : null;
        return <li key={s.id}><button onClick={() => { setOpen(false); talkTo(s.id); }}><StaffFace s={s} size={64} plain /><span><b>{s.first} {s.last}</b><span class="small mist">{titleOf(W(), s)}{job ? `, ${job}` : ''}</span>{s.inner?.warned && <span class="small amber">Thinking of leaving</span>}<span class="small does">Talk to him</span></span></button></li>;
      })}</ul>}
    </div>
  );
}
