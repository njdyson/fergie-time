/** For the owner: letting people in, and shutting them out again. */
import { useEffect, useState } from 'preact/hooks';
import type { JSX } from 'preact';
import { call } from './account.ts';
import { Dialog } from './kit.tsx';
import { Info } from './hint.tsx';

interface Code { code: string; note: string; made: number }
interface Person { id: number; name: string; joined: number; owner: boolean; blocked: boolean; careers: number; played: number | null; note: string | null }
const DAY = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const linkTo = (code: string): string => `${location.origin}/#invite=${code}`;

export function Invites({ close }: { close: () => void }): JSX.Element {
  const [all, setAll] = useState<{ codes: Code[]; people: Person[] } | null>(null), [note, setNote] = useState(''), [err, setErr] = useState(''), [copied, setCopied] = useState('');
  const look = async (): Promise<void> => { setAll(await call('/api/invites')); };
  const run = (f: () => Promise<unknown>): void => { setErr(''); f().then(look).catch((e: Error) => setErr(e.message)); };
  useEffect(() => run(async () => undefined), []);
  const copy = (code: string): void => { navigator.clipboard.writeText(linkTo(code)).then(() => setCopied(code)).catch(() => setErr(`This browser will not copy it. The code is ${code}.`)); };
  return (
    <Dialog title="Invite people" onClose={close}>
      <form class="row" style="align-items:flex-end" onSubmit={(e) => { e.preventDefault(); run(async () => { await call('/api/invites', { note }); setNote(''); }); }}>
        <label class="field grow"><span>Who is it for?</span><input type="text" value={note} onInput={(e) => setNote(e.currentTarget.value)} maxLength={60} autocomplete="off" style="width:100%" /></label>
        <button class="btn main">New code</button>
      </form>
      {err && <p class="bad small" role="alert">{err}</p>}
      {all && <>
        <section><h3>Codes not used yet<Info about="invite codes" text="Each code makes one account, and then it is finished. The link opens the game with the code filled in." /></h3>
          {all.codes.length ? <ul class="list">{all.codes.map((c) => <li key={c.code} class="row between wrap"><span><b class="num">{c.code}</b><div class="small mist">{c.note || 'Nobody in particular'}, {DAY.format(c.made)}</div></span><span class="row"><button class="btn small" onClick={() => copy(c.code)}>{copied === c.code ? 'Copied' : 'Copy link'}</button><button class="btn quiet small" aria-label={`Cancel ${c.code}`} onClick={() => run(() => call(`/api/invites/${c.code}`, undefined, 'DELETE'))}>Cancel</button></span></li>)}</ul> : <p class="small mist">None. Make one for each person you want to let in.</p>}
        </section>
        <section><h3>Who can play<Info about="shutting somebody out" text="Somebody who is shut out cannot sign in or reach the careers kept on the server. Nothing of theirs is deleted, and you can let them back in." /></h3>
          <ul class="list">{all.people.map((p) => <li key={p.id} class="row between"><span style="min-width:0"><b class="clip" style="display:block">{p.name}</b><div class="small mist">{p.note ? `${p.note}. ` : ''}Joined {DAY.format(p.joined)}, {p.played ? `last saved ${DAY.format(p.played)}` : 'no careers kept'}</div></span>{p.owner ? <span class="small mist">You</span> : <button class={`btn small ${p.blocked ? '' : 'quiet'}`} onClick={() => run(() => call(`/api/people/${p.id}`, { blocked: !p.blocked }))}>{p.blocked ? 'Let back in' : 'Shut out'}</button>}</li>)}</ul>
        </section>
      </>}
      <div class="row end"><button class="btn quiet" onClick={close}>Close</button></div>
    </Dialog>
  );
}
