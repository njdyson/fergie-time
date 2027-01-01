/** Which version is running, whether a newer one is live, and moving to it without losing anything. */
import type { JSX } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { signal } from '@preact/signals';
import { mode, say, wrapUp } from './store.ts';

interface Version { id: string; at: string }
declare const __VERSION__: Version;
const mine: Version = __VERSION__;
/** what the server last said is live; null when it has not answered */
const live = signal<Version | null>(null);
const newer = (): boolean => live.value !== null && live.value.id !== mine.id;

async function ask(): Promise<Version | null> {
  try {
    const r = await fetch('/api/version', { cache: 'no-store', signal: AbortSignal.timeout(8000) }), v = r.ok ? await r.json() as Partial<Version> : null;
    return v?.id && v.at ? { id: v.id, at: v.at } : null;
  } catch { return null; }
}
let asked = 0;
async function check(gap = 60_000): Promise<void> {
  if (import.meta.env.DEV || document.visibilityState !== 'visible' || Date.now() - asked < gap) return;
  asked = Date.now();
  live.value = await ask();
}
void check(0);
window.setInterval(() => void check(), 5 * 60_000);
document.addEventListener('visibilitychange', () => void check());

/** Put everything away, make sure the server is there to give us the new version, then fetch it. */
async function refresh(): Promise<void> {
  const why = await wrapUp();
  if (why) { say(`Not refreshed, because your career could not be saved. ${why}`, true); return; }
  if (!await ask()) { say('Everything is saved, but the server is not answering. Try again in a minute.', true); return; }
  location.reload();
}

function Refresh(): JSX.Element {
  const [busy, setBusy] = useState(false);
  return <button class="btn main small" disabled={busy} onClick={() => { setBusy(true); void refresh().finally(() => setBusy(false)); }}>{busy ? 'Saving first' : 'Refresh'}</button>;
}

/** Along the top, between matches only: a match being played is not in the save. */
export function Newer(): JSX.Element | null {
  if (!newer()) return null;
  return <div class="newer" role="status"><span><b>A new version of the game is out.</b>{mode.value !== 'title' && <span class="mist"> Your career is saved before it refreshes.</span>}</span><Refresh /></div>;
}

const WHEN = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });
/** The small print: what this is, and whether it is the latest. */
export function Running(): JSX.Element {
  useEffect(() => void check(), []);
  return <p class="small mist" data-tip={mine.id}>Version of {WHEN.format(new Date(mine.at))}. {newer() ? 'A newer one is out.' : live.value ? 'This is the latest.' : ''}</p>;
}
