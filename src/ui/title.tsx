import { useEffect, useState } from 'preact/hooks';
import type { JSX } from 'preact';
import { account, cloudSlots, dropCloud, dropSlot, listSlots, loadCloud, saveState, signIn, signOut, type Slot } from './saves.ts';
import { adopt, importCareer, mode, resume, say } from './store.ts';
import { dropFilm } from './cupboard.ts';
import { Crest, Dialog } from './kit.tsx';
import { Running } from './version.tsx';
import { Install } from './install.tsx';

const ago = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
const when = (t: number): string => { const m = (t - Date.now()) / 60000; return Math.abs(m) < 60 ? ago.format(Math.round(m), 'minute') : Math.abs(m) < 1440 ? ago.format(Math.round(m / 60), 'hour') : ago.format(Math.round(m / 1440), 'day'); };

export function Title(): JSX.Element {
  const [slots, set] = useState<Slot[] | null>(null), [cloud, setCloud] = useState<Slot[]>([]), [ask, setAsk] = useState<'sign' | null>(null), [kill, setKill] = useState<{ s: Slot; cloud: boolean } | null>(null), [busy, setBusy] = useState(false);
  const look = (): void => { listSlots().then(set).catch((e: Error) => { set([]); say(`${e.message} Your career will not be kept on this device.`, true); }); void cloudSlots().then(setCloud); };
  useEffect(look, [account.value, saveState.value]);
  const open = async (f: () => Promise<void>): Promise<void> => { setBusy(true); try { await f(); } catch (e) { say((e as Error).message, true); } setBusy(false); };
  const readFile = async (e: Event): Promise<void> => { const f = (e.target as HTMLInputElement).files?.[0]; if (f) await open(async () => importCareer(new Uint8Array(await f.arrayBuffer()))); };
  // server copies worth showing: ones this device does not have, or has an older version of
  const away = cloud.filter((c) => !slots?.some((s) => s.id === c.id && s.savedAt >= c.savedAt - 1000));
  return (
    <main class="title">
      <div class="in">
        <h1>Fergie<br /><em>Time</em></h1>
        <p class="note" style="font-size:1.06rem">Twenty-two players who think for themselves, and one manager trying to get eleven of them to agree.</p>
        <div class="col" style="max-height:44vh;overflow-y:auto">
          {away.map((s) => <Career key={`c${s.id}`} s={s} note={`On the server, ${when(s.savedAt)}`} go={() => open(async () => adopt(await loadCloud(s.id), s.id))} busy={busy} kill={() => setKill({ s, cloud: true })} />)}
          {slots?.map((s) => <Career key={s.id} s={s} note={when(s.savedAt)} go={() => open(() => resume(s.id))} busy={busy} kill={() => setKill({ s, cloud: false })} />)}
        </div>
        <div class="row wrap">
          <button class={`btn big ${slots?.length ? '' : 'main'}`} onClick={() => { mode.value = 'start'; startFresh(); }}>New career</button>
          <label class="btn quiet" tabIndex={0}>Open a save file<input type="file" accept=".fergie" style="display:none" onChange={readFile} /></label>
          {account.value ? <button class="btn quiet" onClick={() => { void signOut(); }}>Sign out {account.value}</button> : <button class="btn quiet" onClick={() => setAsk('sign')}>Sign in</button>}
          <Install away={!!account.value} />
        </div>
        <Running />
      </div>
      {ask === 'sign' && <SignIn close={() => setAsk(null)} />}
      {kill && <Dialog title={`Delete ${kill.s.club}?`} onClose={() => setKill(null)}><p class="note">{kill.s.manager}'s career will be removed from {kill.cloud ? 'the server' : 'this device'}. This cannot be undone.</p><div class="row end"><button class="btn quiet" onClick={() => setKill(null)}>Keep it</button><button class="btn warn" onClick={() => { const k = kill; setKill(null); void open(async () => { await (k.cloud ? dropCloud(k.s.id) : dropSlot(k.s.id)); if (!k.cloud) await dropFilm(k.s.id).catch(() => undefined); look(); }); }}>Delete career</button></div></Dialog>}
    </main>
  );
}
let startFresh = (): void => undefined;
export const onFresh = (f: () => void): void => { startFresh = f; };

function Career({ s, note, go, busy, kill }: { s: Slot; note: string; go: () => void; busy: boolean; kill?: () => void }): JSX.Element {
  return (
    <div class="row panel" style="padding:11px 14px;background:rgba(16,24,52,.92)">
      <Crest club={{ id: s.club, short: s.short, colours: s.colours }} size={42} />
      <div class="grow"><b class="wide">{s.club}</b><div class="small mist clip">{s.manager}, {s.season}, {s.line}</div><div class="tiny haze">{note}</div></div>
      {kill && <button class="btn quiet small" onClick={kill} aria-label={`Delete ${s.club} career`}>Delete</button>}
      <button class="btn main" disabled={busy} onClick={go}>Continue</button>
    </div>
  );
}

function SignIn({ close }: { close: () => void }): JSX.Element {
  const [name, setName] = useState(''), [pw, setPw] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const go = async (fresh: boolean): Promise<void> => { setBusy(true); setErr(''); try { await signIn(name.trim(), pw, fresh); say(`Signed in as ${name.trim()}`); close(); } catch (e) { setErr((e as Error).message); } setBusy(false); };
  return (
    <Dialog title="Sign in" onClose={close}>
      <p class="note small">Careers are always kept on this device. Signing in also keeps a copy on the server, so you can carry on somewhere else.</p>
      <form class="col" onSubmit={(e) => { e.preventDefault(); void go(false); }}>
        <label class="field"><span>Name</span><input type="text" autocomplete="username" value={name} onInput={(e) => setName(e.currentTarget.value)} maxLength={50} /></label>
        <label class="field"><span>Password</span><input type="password" autocomplete="current-password" value={pw} onInput={(e) => setPw(e.currentTarget.value)} /></label>
        {err && <p class="bad small" role="alert">{err}</p>}
        <div class="row end wrap"><button type="button" class="btn quiet" onClick={close}>Cancel</button><button type="button" class="btn" disabled={busy || !name || !pw} onClick={() => void go(true)}>Create account</button><button class="btn main" disabled={busy || !name || !pw}>Sign in</button></div>
      </form>
    </Dialog>
  );
}
