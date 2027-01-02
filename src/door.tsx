/** What somebody sees before they are signed in. The server gives out this page and nothing else, so it must not import the game. */
import { render } from 'preact';
import { useState } from 'preact/hooks';
import type { JSX } from 'preact';
import '@fontsource-variable/archivo/wdth.css';
import './ui/styles.css';
import { SignIn } from './ui/signin.tsx';

const invited = /^#invite=([\w-]+)$/.exec(location.hash)?.[1];
/** The owner's link is for the title screen, so it goes along. */
const enter = (): void => { const keep = location.hash.startsWith('#owner=') ? location.hash : ''; history.replaceState(null, '', `/${keep}`); location.reload(); };

function Door(): JSX.Element {
  const [fresh, setFresh] = useState(invited !== undefined);
  return (
    <main class="title">
      <div class="in">
        <h1>Fergie<br /><em>Time</em></h1>
        <p class="note" style="font-size:1.06rem">Twenty-two players who think for themselves, and one manager trying to get eleven of them to agree.</p>
        <section class="panel col" style="background:rgba(16,24,52,.92)">
          <h2>{fresh ? 'Create an account' : 'Sign in to play'}</h2>
          <SignIn key={String(fresh)} done={enter} invite={fresh ? invited ?? '' : undefined} />
        </section>
        <div class="row wrap"><button class="btn quiet" onClick={() => setFresh(!fresh)}>{fresh ? 'I already have an account' : 'I have an invite code'}</button></div>
      </div>
    </main>
  );
}
render(<Door />, document.getElementById('app')!);
