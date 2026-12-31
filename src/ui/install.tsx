/** Putting the game on the home screen, and keeping it able to open without a connection. */
import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { signal } from '@preact/signals';
import { Dialog } from './kit.tsx';

/** Chrome's offer to install, held until it is asked for */
interface Offer extends Event { prompt: () => Promise<unknown> }
const offer = signal<Offer | null>(null);
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); offer.value = e as Offer; });
window.addEventListener('appinstalled', () => { offer.value = null; });
if (import.meta.env.PROD && 'serviceWorker' in navigator) window.addEventListener('load', () => { void navigator.serviceWorker.register('/sw.js').catch(() => undefined); });

const installed = matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
/** iPads say they are Macs, but no Mac has a touch screen */
const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
// a career on the home screen should not be cleared away when the phone runs short of room
if (installed) void navigator.storage?.persist?.().catch(() => undefined);

export function Install({ away }: { away: boolean }): JSX.Element | null {
  const [how, setHow] = useState(false);
  if (installed || (!apple && !offer.value)) return null;
  const go = (): void => { if (apple) { setHow(true); return; } const o = offer.value; offer.value = null; void o?.prompt(); };
  return (
    <>
      <button class="btn quiet" onClick={go}>{apple ? 'Add to home screen' : 'Install the game'}</button>
      {how && <Dialog title="Add to your home screen" onClose={() => setHow(false)}>
        <p>In your browser's menu, press <b>Share</b>, then <b>Add to Home Screen</b>.</p>
        <p class="note">On an iPhone or iPad the home screen game keeps its own careers and cannot see the ones in your browser. To bring a career with you, {away ? '' : 'sign in here, '}open it and press Exit, so the server has the latest copy. Then sign in on the home screen one.</p>
        <div class="row end"><button class="btn main" onClick={() => setHow(false)}>Right</button></div>
      </Dialog>}
    </>
  );
}
