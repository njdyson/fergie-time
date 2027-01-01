import { useEffect, useRef, useState } from 'preact/hooks';
import type { JSX } from 'preact';
import { account, cloudSlots, dropCloud, dropSlot, howFar, listSlots, saveState, signIn, signOut, type Kept, type Slot } from './saves.ts';
import { furthest, lineOf } from './copies.ts';
import { bring, importCareer, mode, resume, say } from './store.ts';
import { dropFilm } from './cupboard.ts';
import { Crest, Dialog } from './kit.tsx';
import { Running } from './version.tsx';
import { Install } from './install.tsx';

const ago = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
const when = (t: number): string => { const m = (t - Date.now()) / 60000; return Math.abs(m) < 60 ? ago.format(Math.round(m), 'minute') : Math.abs(m) < 1440 ? ago.format(Math.round(m / 60), 'hour') : ago.format(Math.round(m / 1440), 'day'); };

export function Title(): JSX.Element {
  const [slots, set] = useState<Kept[] | null>(null), [cloud, setCloud] = useState<Slot[]>([]), [ask, setAsk] = useState<'sign' | null>(null), [kill, setKill] = useState<{ s: Slot; here: boolean; there: boolean } | null>(null), [pick, setPick] = useState<{ s: Slot; other: Slot; side: 'here' | 'there' } | null>(null), [busy, setBusy] = useState(false), turn = useRef(0);
  const look = (): void => { const n = ++turn.current; listSlots().then((xs) => { if (n === turn.current) set(xs); }).catch((e: Error) => { set([]); say(`${e.message} Your career will not be kept on this device.`, true); }); void cloudSlots().then((xs) => { if (n === turn.current) setCloud(xs ?? []); }); };
  useEffect(look, [account.value, saveState.value]);
  useEffect(() => { const f = (): void => { if (document.visibilityState === 'visible') look(); }; document.addEventListener('visibilitychange', f); window.addEventListener('focus', f); return () => { document.removeEventListener('visibilitychange', f); window.removeEventListener('focus', f); }; }, []);
  const open = async (f: () => Promise<void>): Promise<void> => { setBusy(true); try { await f(); } catch (e) { say((e as Error).message, true); look(); } setBusy(false); };
  const readFile = async (e: Event): Promise<void> => { const f = (e.target as HTMLInputElement).files?.[0]; if (f) await open(async () => importCareer(new Uint8Array(await f.arrayBuffer()))); };
  // a career is listed once, as it stands wherever it has got furthest, unless it went on separately in two places
  const list = [
    ...cloud.filter((c) => slots && !slots.some((s) => s.id === c.id)).map((c) => ({ s: c as Slot, there: c, at: 'away' as const })),
    ...(slots ?? []).map((s) => { const there = cloud.find((c) => c.id === s.id), at = furthest(lineOf(s), there?.savedAt); return { s: at === 'there' ? there! : s as Slot, there, at }; }),
  ].sort((a, b) => b.s.savedAt - a.s.savedAt);
  return (
    <main class="title">
      <div class="in">
        <h1>Fergie<br /><em>Time</em></h1>
        <p class="note" style="font-size:1.06rem">Twenty-two players who think for themselves, and one manager trying to get eleven of them to agree.</p>
        <div class="col" style="max-height:44vh;overflow-y:auto">
          {list.map(({ s, there, at }) => at === 'both'
            ? <div class="col" key={s.id} role="group" aria-label={`Two copies of ${s.club}`}>
                <p class="small" style="margin:0"><b>{s.club} has been carried on in two places.</b> Choose which one to keep.</p>
                <Career s={s} note={`On this device, ${when(s.savedAt)}`} side="here" go={() => setPick({ s, other: there!, side: 'here' })} busy={busy} />
                <Career s={there!} note={`On the server, ${when(there!.savedAt)}`} side="there" go={() => setPick({ s: there!, other: s, side: 'there' })} busy={busy} />
              </div>
            : <Career key={s.id} s={s} note={at === 'here' ? when(s.savedAt) : `On the server, ${when(s.savedAt)}`} go={() => open(() => (at === 'away' ? bring(s.id) : resume(s.id)))} busy={busy} kill={() => setKill({ s, here: at !== 'away', there: at !== 'here' })} />)}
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
      {kill && <Dialog title={`Delete ${kill.s.club}?`} onClose={() => setKill(null)}><p class="note">{kill.s.manager}'s career will be removed from {kill.here && kill.there ? 'this device and the server' : kill.there ? 'the server' : 'this device'}. This cannot be undone.</p><div class="row end"><button class="btn quiet" onClick={() => setKill(null)}>Keep it</button><button class="btn warn" onClick={() => { const k = kill; setKill(null); void open(async () => { if (k.there) await dropCloud(k.s.id); if (k.here) { await dropSlot(k.s.id); await dropFilm(k.s.id).catch(() => undefined); } look(); }); }}>Delete career</button></div></Dialog>}
      {pick && <Dialog title="Keep this one?" onClose={() => setPick(null)}><p class="note">You carry on from the copy {pick.side === 'here' ? 'on this device' : 'on the server'}, saved {when(pick.s.savedAt)}. The one {pick.side === 'here' ? 'on the server' : 'on this device'}, saved {when(pick.other.savedAt)}, is replaced. This cannot be undone.</p><div class="row end"><button class="btn quiet" onClick={() => setPick(null)}>Go back</button><button class="btn main" onClick={() => { const p = pick; setPick(null); void open(() => resume(p.s.id, p.side)); }}>Keep this one</button></div></Dialog>}
    </main>
  );
}
let startFresh = (): void => undefined;
export const onFresh = (f: () => void): void => { startFresh = f; };

/** `side` is given when there are two copies to choose between: it then says how far on this one is. */
function Career({ s, note, go, busy, kill, side }: { s: Slot; note: string; go: () => void; busy: boolean; kill?: () => void; side?: 'here' | 'there' }): JSX.Element {
  const [far, setFar] = useState('');
  useEffect(() => { if (side) howFar(s.id, side).then(setFar).catch(() => setFar('')); }, [s.id, s.savedAt, side]);
  return (
    <div class="row panel" style="padding:11px 14px;background:rgba(16,24,52,.92)">
      <Crest club={{ id: s.club, short: s.short, colours: s.colours }} size={42} />
      <div class="grow"><b class="wide">{s.club}</b><div class="small mist clip">{s.manager}, {s.season}, {s.line}</div>{far && <div class="small">{far}</div>}<div class="tiny haze">{note}</div></div>
      {kill && <button class="btn quiet small" onClick={kill} aria-label={`Delete ${s.club} career`}>Delete</button>}
      <button class="btn main" disabled={busy} onClick={go}>{side ? 'Keep' : 'Continue'}</button>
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
