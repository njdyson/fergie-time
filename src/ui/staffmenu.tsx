/** Your staff, from the top bar: who they are, and the way to each of them. */
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { JSX } from 'preact';
import { go, tab, W } from './store.ts';
import { StaffFace } from './kit.tsx';
import { drawer } from './talk.tsx';
import { JOB_NAME, type Job } from '../world/staff.ts';

const scouts = (): void => { tab.value = { ...tab.value, market: 'scouts' }; go('market'); };
/** The assistant can be talked to. The others are found where they work. */
const WAY: Record<Job, [string, () => void]> = {
  assistant: ['Talk to him', () => { drawer.value = true; }],
  coach: ['See the training', () => go('training')],
  scout: ['See the scouting', scouts],
};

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
    <div class="staffmenu" ref={box}>
      <button ref={button} class="btn quiet" aria-expanded={open} onClick={() => setOpen(!open)}>Staff</button>
      {open && <ul aria-label="Your staff">{(W().staff ?? []).map((s) => {
        const [what, run] = WAY[s.job];
        return <li key={s.id}><button onClick={() => { setOpen(false); run(); }}><StaffFace s={s} size={64} plain /><span><b>{s.first} {s.last}</b><span class="small mist">{JOB_NAME[s.job]}</span><span class="small does">{what}</span></span></button></li>;
      })}</ul>}
    </div>
  );
}
