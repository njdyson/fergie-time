/** What the assistant made of it, in his own words, with what it rests on a press away. */
import type { ComponentChildren, JSX } from 'preact';
import { me, W } from './store.ts';
import { PlayerLink, StaffFace } from './kit.tsx';
import { Words } from './words.tsx';
import { onMatch } from '../talk/words.ts';
import { clubOf } from '../world/brains.ts';
import { Info } from './hint.tsx';
import { notice, put } from '../match/review.ts';
import { assistantOf } from '../world/staff.ts';
import type { Taught } from '../world/learning.ts';
import type { Report } from '../world/report.ts';
import type { Side } from '../engine/types.ts';

export function Comments({ r, side, taught, turn }: { r: Report; side: Side; taught: Taught | null; turn: number }): JSX.Element {
  const w = W(), s = assistantOf(w), said = put(notice(r, side, taught), s, turn), f = w.fixtures.find((x) => x.id === turn), them = f ? clubOf(w, side === 0 ? f.away : f.home).name : 'them';
  const nameOf = (id: string): string => w.players[id]?.last ?? r.lines.find((l) => l.id === id)?.name.replace(/^\S+\.\s*/, '') ?? 'somebody', men = r.lines.flatMap((l) => w.players[l.id] ?? []);
  /** players by name, pressable if they are still about */
  const named = (t: string): ComponentChildren => t.split(/\{([^}]+)\}/).map((x, i) => { if (i % 2 === 0) return x; const p = w.players[x]; return p ? <PlayerLink key={i} p={p} /> : r.lines.find((l) => l.id === x)?.name.replace(/^\S+\.\s*/, '') ?? 'somebody'; });
  return (
    <section class="panel first">
      <div class="row top" style="gap:14px"><StaffFace s={s} size={64} /><div class="grow"><h2>Assistant's comments</h2><p class="small mist">{s.first} {s.last}, {me().name}</p></div></div>
      <div class="says" style="gap:10px"><Words s={s} x={onMatch(r, side, said, them, nameOf)} men={men} plain={said.map((p, i) => <p key={i}>{p.map((x, k) => <span key={k}>{k ? ' ' : ''}{named(x.text)}</span>)}</p>)} /></div>
      <details class="more"><summary>See the figures</summary>
        <table class="figs"><tbody>{said.flat().map((x, i) => <tr key={i}><td><b>{named(x.about)}</b></td><td>{named(x.figure[0]!.toUpperCase() + x.figure.slice(1))}</td></tr>)}</tbody></table>
        <p class="tiny haze">What chances are worth<Info about="what chances are worth" text="This is expected goals: how many an ordinary finisher would have scored from them." /></p>
      </details>
    </section>
  );
}
