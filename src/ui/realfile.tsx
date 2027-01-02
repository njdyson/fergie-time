/** Getting the real clubs and players, and for the owner, putting them on the server. They are never in the game's own files: see docs/REAL.md. */
import { useState } from 'preact/hooks';
import type { JSX } from 'preact';
import { account, call } from './account.ts';
import { Dialog } from './kit.tsx';

export const realReady = async (): Promise<boolean> => (account.value ? (await call<{ ready: boolean }>('/api/real').catch(() => null))?.ready ?? false : false);

/** The world such a career begins in, packed like a save. */
export async function fetchReal(): Promise<Uint8Array> {
  const r = await fetch('/api/real/world').catch(() => null);
  if (!r?.ok) throw new Error(r?.status === 401 ? 'Sign in first.' : 'The real teams could not be fetched. Try again in a minute.');
  return new Uint8Array(await r.arrayBuffer());
}

/** The file is parts, one after another, each with its length in front. The server takes them one at a time. */
function partsOf(b: Uint8Array): Uint8Array[] {
  const view = new DataView(b.buffer, b.byteOffset, b.byteLength), out: Uint8Array[] = [];
  let at = 0;
  while (at + 4 <= b.length) { const n = view.getUint32(at); if (!n || at + 4 + n > b.length) break; out.push(b.subarray(at + 4, at + 4 + n)); at += 4 + n; }
  if (!out.length || at !== b.length) throw new Error('That is not a real teams file, or it is damaged.');
  return out;
}
async function put(file: File, tell: (share: number) => void): Promise<void> {
  const parts = partsOf(new Uint8Array(await file.arrayBuffer()));
  for (const [i, p] of parts.entries()) {
    tell(i / parts.length);
    const r = await fetch('/api/real', { method: 'PUT', headers: { 'Content-Type': 'application/octet-stream' }, body: new Blob([p as Uint8Array<ArrayBuffer>]) }).catch(() => null);
    if (!r?.ok) throw new Error((await r?.json().catch(() => null) as { error?: string } | null)?.error ?? 'The server did not answer. Try again in a minute.');
  }
  tell(1);
}

/** `done` is told whether there are real teams to play with now. */
export function RealFile({ ready, close, done }: { ready: boolean; close: () => void; done: (on: boolean) => void }): JSX.Element {
  const [err, setErr] = useState(''), [far, setFar] = useState<number | null>(null);
  const run = (f: () => Promise<boolean>): void => { setErr(''); f().then(done).catch((e: Error) => { setErr(e.message); setFar(null); }); };
  return (
    <Dialog title="Real teams" onClose={close}>
      <p class="note">{ready ? 'The real clubs and players are on the server. Choose a newer file to replace them, or take them away. Careers under way are not touched, but players lose their portraits if you take them away.' : 'Choose the file with the real clubs and players in it. It is kept on the server, and only people with an account can use it.'}</p>
      {far !== null && <div class="meter" role="progressbar" aria-label="Sending the file" aria-valuenow={Math.round(far * 100)} style="height:8px"><i style={{ width: `${far * 100}%`, background: 'var(--lamp)', transition: 'width .3s' }} /></div>}
      {err && <p class="bad small" role="alert">{err}</p>}
      <div class="row end wrap">
        {ready && <button class="btn warn" disabled={far !== null} onClick={() => run(async () => { await call('/api/real', undefined, 'DELETE'); return false; })}>Take them away</button>}
        <button class="btn quiet" onClick={close}>Close</button>
        <label class="btn main" tabIndex={0}>{far === null ? 'Choose the file' : 'Sending'}<input type="file" accept=".teams" disabled={far !== null} style="display:none" onChange={(e) => { const f = e.currentTarget.files?.[0]; if (f) { setFar(0); run(async () => { await put(f, setFar); return true; }); } }} /></label>
      </div>
    </Dialog>
  );
}
