/** How the game is set up for you, rather than anything about the club. */
import type { JSX } from 'preact';
import { act, exportCareer, quit, W } from './store.ts';
import { Info } from './hint.tsx';
import { KeyPanel } from './talk.tsx';
import { Running } from './version.tsx';
import { assistantOf } from '../world/staff.ts';

export function Settings(): JSX.Element {
  const w = W();
  return (
    <>
      <h1>Settings</h1>
      <div class="cols three">
        <section class="panel col"><header><h2>Your way of working</h2></header>
          <div class="row" style="gap:0"><label class="check"><input type="checkbox" checked={w.settings.autoSubs} onChange={(e) => { const v = e.currentTarget.checked; act((x) => { x.settings.autoSubs = v; }); }} /><span>Let {assistantOf(w).first} make substitutions</span></label><Info about="his substitutions" text="He reacts to tired legs, injuries and the score, as rival managers do." /></div>
        </section>
        <KeyPanel />
        <section class="panel col"><header><h2>This career<Info about="saving" text="It is saved on this device after every match and every change. A copy takes the goals on this device with it." /></h2></header><div class="row wrap"><button class="btn" onClick={() => void exportCareer()}>Download a copy</button><button class="btn" onClick={quit} data-tip="Your career is saved first">Exit to the title screen</button></div><Running /></section>
      </div>
    </>
  );
}

export const Cog = (): JSX.Element => <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" aria-hidden="true"><circle cx="12" cy="12" r="5.6" stroke-width="3" /><circle cx="12" cy="12" r="8.6" stroke-width="3.2" stroke-dasharray="3.377" /></svg>;
