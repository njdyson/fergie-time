/**
 * Explanations, kept out of the way until somebody wants one. `<Info>` is the small "i" beside a heading,
 * and anything else can carry a line of its own with `data-tip`. They all open in the one box drawn by `<Hints>`.
 * A mouse opens them by resting there, a finger by tapping, and the keyboard by reaching them. Escape closes.
 */
import { signal } from '@preact/signals';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { JSX } from 'preact';

interface Open { el: Element; text: string; /** opened by a press, so it stays until something else is pressed */ held: boolean }
const open = signal<Open | null>(null);

/** A new line in `text` starts a new paragraph, and "Word | what it means" puts the word in bold. */
export function Info({ about, text }: { /** what is explained, for somebody who cannot see where the button is */ about: string; text: string }): JSX.Element {
  return <button type="button" class="info" aria-label={`About ${about}`} data-tip={text} onClick={(e) => {
    // it sits in rows, labels and headings that do something of their own when pressed
    e.preventDefault(); e.stopPropagation();
    const el = e.currentTarget;
    open.value = open.value?.el === el && open.value.held ? null : { el, text, held: true };
  }}>i</button>;
}

interface Box { left: number; top: number; width: number; height: number }
const EDGE = 10, GAP = 10;
/** Above what it explains if there is room, so that it covers as little as it can of what comes next. Never off the screen. */
export function place(at: Box, tip: { width: number; height: number }, screen: { width: number; height: number }): { left: number; top: number; arrow: number; above: boolean } {
  const mid = at.left + at.width / 2, left = Math.max(EDGE, Math.min(mid - tip.width / 2, screen.width - tip.width - EDGE));
  const up = at.top - GAP - tip.height, down = at.top + at.height + GAP, above = up >= EDGE || at.top > screen.height - at.top - at.height;
  return { left, top: Math.max(EDGE, Math.min(above ? up : down, screen.height - tip.height - EDGE)), arrow: Math.max(14, Math.min(mid - left, tip.width - 14)), above };
}

const tipped = (x: EventTarget | null): Element | null => (x instanceof Element ? x.closest('[data-tip]') : null);
const inBox = (x: EventTarget | null): boolean => x instanceof Element && !!x.closest('.hint');
const show = (el: Element, held = false): void => { const text = el.getAttribute('data-tip'); if (text) open.value = { el, text, held }; };

/** The one box. It is drawn last and over everything, so no panel or table can cut it off. */
export function Hints(): JSX.Element | null {
  const o = open.value, box = useRef<HTMLDivElement>(null), spot = useRef<DOMRect | null>(null), [at, setAt] = useState<ReturnType<typeof place> | null>(null);
  useEffect(() => {
    let wait = 0;
    const later = (f: () => void, ms: number): void => { clearTimeout(wait); wait = window.setTimeout(f, ms); }, close = (): void => { clearTimeout(wait); open.value = null; };
    const over = (e: PointerEvent): void => {
      if (e.pointerType !== 'mouse') return;
      const el = tipped(e.target);
      if (inBox(e.target) || (el && el === open.value?.el)) clearTimeout(wait);
      else if (open.value?.held) return;
      else if (el) later(() => { if (el.isConnected) show(el); }, el.classList.contains('info') ? 90 : 350);
      else if (open.value) later(close, 160); // long enough to move on to the box itself
      else clearTimeout(wait);
    };
    const out = (e: PointerEvent): void => { if (!e.relatedTarget && !open.value?.held) close(); };
    const focus = (e: FocusEvent): void => { const el = tipped(e.target); if (el && el === e.target && el.matches(':focus-visible')) show(el); };
    const blur = (e: FocusEvent): void => { if (open.value?.el === e.target) close(); };
    const click = (e: MouseEvent): void => {
      const el = tipped(e.target);
      if (inBox(e.target) || el?.classList.contains('info')) { clearTimeout(wait); return; }
      close();
      // a finger cannot rest on a figure, so a tap does it, unless the tap already does something else
      if (el && (e as PointerEvent).pointerType === 'touch' && !(e.target as Element).closest('button, a, label, input, select, summary, .press, [role="button"]')) show(el, true);
    };
    const key = (e: KeyboardEvent): void => { if (e.key === 'Escape' && open.value) { e.preventDefault(); e.stopImmediatePropagation(); close(); } };
    // scrolling takes what it points at away, so it goes too. A scroll somewhere else leaves it alone.
    const moved = (): void => { const b = open.value?.el.getBoundingClientRect(), was = spot.current; if (b && was && Math.hypot(b.left - was.left, b.top - was.top) > 6) close(); };
    document.addEventListener('pointerover', over); document.addEventListener('pointerout', out); document.addEventListener('focusin', focus); document.addEventListener('focusout', blur);
    document.addEventListener('click', click, true); window.addEventListener('keydown', key, true); window.addEventListener('scroll', moved, true); window.addEventListener('resize', close);
    return () => {
      close();
      document.removeEventListener('pointerover', over); document.removeEventListener('pointerout', out); document.removeEventListener('focusin', focus); document.removeEventListener('focusout', blur);
      document.removeEventListener('click', click, true); window.removeEventListener('keydown', key, true); window.removeEventListener('scroll', moved, true); window.removeEventListener('resize', close);
    };
  }, []);
  useLayoutEffect(() => {
    if (!o || !box.current) { setAt(null); return undefined; }
    const { width, height } = box.current.getBoundingClientRect();
    spot.current = o.el.getBoundingClientRect();
    setAt(place(spot.current, { width, height }, { width: document.documentElement.clientWidth, height: window.innerHeight }));
    o.el.setAttribute('aria-describedby', 'hint');
    return () => o.el.removeAttribute('aria-describedby');
  }, [o?.el, o?.text]);
  if (!o) return null;
  return (
    <div class="hint" id="hint" role="tooltip" ref={box} data-above={at?.above ? '' : undefined} style={at ? { left: `${at.left}px`, top: `${at.top}px`, '--arrow': `${at.arrow}px` } : { left: 0, top: 0, visibility: 'hidden' }}>
      {o.text.split('\n').map((x, i) => { const [word, rest] = x.split(' | '); return <p key={i}>{rest ? <><b>{word}:</b> {rest}</> : x}</p>; })}
    </div>
  );
}
