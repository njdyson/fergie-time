/** Who is signed in on this device. The sign-in page uses this too, so it must not import anything of the game. */
import { signal } from '@preact/signals';

export const account = signal<string | null>(localStorage.getItem('ft-account'));
/** whether this account may invite people */
export const owner = signal(false);
export function setAccount(name: string | null): void { account.value = name; if (name) localStorage.setItem('ft-account', name); else { localStorage.removeItem('ft-account'); owner.value = false; } }

/** Ask the server for something. Whatever it says went wrong is thrown in its own words. */
export async function call<T>(path: string, body?: unknown, method = body === undefined ? 'GET' : 'POST'): Promise<T> {
  const r = await fetch(path, { method, cache: 'no-store', signal: AbortSignal.timeout(15_000), ...(body === undefined ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }) }).catch(() => null);
  if (!r) throw new Error('The server did not answer. Try again in a minute.');
  const j = await r.json().catch(() => ({})) as T & { error?: string };
  if (!r.ok) throw new Error(j.error ?? 'The server had a problem. Try again in a minute.');
  return j;
}
/** With an invite code this makes a new account; without one it signs in to an old one. */
export async function signIn(teamName: string, password: string, invite?: string): Promise<string> {
  const r = await call<{ teamName: string }>(invite === undefined ? '/api/auth/login' : '/api/auth/register', { teamName, password, invite });
  setAccount(r.teamName);
  return r.teamName;
}
/** What the server makes of us. If it does not answer, what this device last knew still stands. */
export async function whoAmI(): Promise<void> {
  const r = await fetch('/api/me', { cache: 'no-store', signal: AbortSignal.timeout(8000) }).catch(() => null);
  if (r?.status === 401) { setAccount(null); return; }
  const me = r?.ok ? await r.json().catch(() => null) as { name: string; owner: boolean } | null : null;
  if (me) { if (me.name !== account.value) setAccount(me.name); owner.value = me.owner; }
}
export const becomeOwner = async (code: string): Promise<void> => { await call('/api/owner', { code }); owner.value = true; };
/** Sign out, and take the copy of the game kept for when there is no connection with us. Careers on this device stay. */
export async function leave(): Promise<void> {
  await call('/api/auth/logout', {});
  setAccount(null);
  await Promise.all([
    navigator.serviceWorker?.getRegistrations().then((rs) => Promise.all(rs.map((r) => r.unregister()))),
    globalThis.caches?.keys().then((ks) => Promise.all(ks.map((k) => caches.delete(k)))),
  ]).catch(() => undefined);
  location.replace('/');
}
