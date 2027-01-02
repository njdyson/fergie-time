/** How much room there is. The same widths as in styles.css, for when a small screen needs something different and not only smaller. */
import { signal, type ReadonlySignal } from '@preact/signals';

function fits(q: string): ReadonlySignal<boolean> {
  const m = typeof matchMedia === 'function' ? matchMedia(q) : null, s = signal(m?.matches ?? false);
  m?.addEventListener('change', () => { s.value = m.matches; });
  return s;
}
/** a phone held upright. On its side it has room for everything */
export const phone = fits('(max-width: 600px)');
/** a phone either way up, or a small tablet: one column, and the menu behind a button */
export const small = fits('(max-width: 960px)');
/** a phone on its side: as wide as a small tablet, but very little height */
export const sideways = fits('(max-width: 960px) and (orientation: landscape) and (max-height: 520px)');
/** taller than it is wide */
export const upright = fits('(orientation: portrait)');
