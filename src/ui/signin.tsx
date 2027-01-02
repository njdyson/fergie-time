/** Signing in, and making an account with an invite code. Shared with the sign-in page, so it must not import anything of the game. */
import { useState } from 'preact/hooks';
import type { JSX } from 'preact';
import { signIn } from './account.ts';

export function SignIn({ done, invite }: { done: (name: string) => void; /** given when making a new account: the code they came with, or nothing yet */ invite?: string }): JSX.Element {
  const fresh = invite !== undefined, [name, setName] = useState(''), [pw, setPw] = useState(''), [code, setCode] = useState(invite ?? ''), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const go = async (): Promise<void> => {
    if (fresh && pw.length < 8) { setErr('Use a password of at least 8 letters or numbers.'); return; }
    setBusy(true); setErr('');
    try { done(await signIn(name.trim(), pw, fresh ? code : undefined)); } catch (e) { setErr((e as Error).message); setBusy(false); }
  };
  return (
    <form class="col" onSubmit={(e) => { e.preventDefault(); void go(); }}>
      {fresh && <label class="field"><span>Invite code</span><input type="text" name="invite" autocomplete="off" autocapitalize="characters" spellcheck={false} value={code} onInput={(e) => setCode(e.currentTarget.value)} maxLength={40} /></label>}
      <label class="field"><span>Name</span><input type="text" name="username" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck={false} value={name} onInput={(e) => setName(e.currentTarget.value)} maxLength={50} /></label>
      <label class="field"><span>Password</span><input type="password" name="password" autocomplete={fresh ? 'new-password' : 'current-password'} value={pw} onInput={(e) => setPw(e.currentTarget.value)} maxLength={100} /></label>
      {err && <p class="bad small" role="alert">{err}</p>}
      <div class="row end"><button class="btn main" disabled={busy || !name.trim() || !pw || (fresh && !code.trim())}>{fresh ? 'Create account' : 'Sign in'}</button></div>
    </form>
  );
}
