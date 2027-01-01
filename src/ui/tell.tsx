/** Talking a brief through with one scout. What he takes from it is handed back, and he goes when he is told to. */
import { useEffect, useRef, useState } from 'preact/hooks';
import type { JSX } from 'preact';
import { go, W } from './store.ts';
import { key } from './key.ts';
import { SORRY } from './talk.tsx';
import { converse } from '../talk/converse.ts';
import { MODEL, Trouble, type Turn, type Why } from '../talk/model.ts';
import { scoutDesk, scoutKnows } from '../talk/scout.ts';
import { readBrief, type Reading } from '../world/brief.ts';
import { scoutNo } from '../world/staff.ts';

export const TRY = ['A full back who can get up and down the line quickly all game and not tire', 'A tall centre half who is good in the air, under £2m', 'A young winger who beats his man and makes chances'];
export const Tries = ({ pick }: { pick: (t: string) => void }): JSX.Element => <div class="row wrap">{TRY.map((t) => <button key={t} class="btn small" style="white-space:normal;text-align:left" onClick={() => pick(t)}>{t}</button>)}</div>;

interface Props { /** which scout */ n: number; r: Reading | null; /** `told`: he has said it back in his own words */ setR: (r: Reading | null, told: boolean) => void; setBusy: (b: boolean) => void; /** off he goes, if he can */ send: (r: Reading) => boolean }
export function Tell({ n, r, setR, setBusy, send }: Props): JSX.Element {
  const w = W(), s = scoutNo(w, n), [text, setText] = useState(''), [lines, setLines] = useState<Array<{ mine: boolean; text: string }>>([]), [turns, setTurns] = useState<Turn[]>([]), [now, setNow] = useState<string | null>(null), [lost, setLost] = useState<Why | null>(null);
  const on = useRef<AbortController | null>(null), busy = now !== null;
  const think = (x: string | null): void => { setNow(x); setBusy(x !== null); };
  useEffect(() => () => { on.current?.abort(); on.current = null; setBusy(false); }, []);
  const tell = async (said: string): Promise<void> => {
    const t = said.trim(), mine = new AbortController(), got: { r?: Reading; go?: boolean } = {};
    if (!t || busy) return;
    // everything that was asked for goes at the top of his report
    const all = [...lines.filter((x) => x.mine).map((x) => x.text), t].join(', ').slice(0, 400), turn: Turn = { who: 'me', text: `${scoutKnows(w, r)}\n\n${t}` }, asked = [...lines, { mine: true, text: t }];
    on.current = mine; setText(''); setLost(null); think(''); setLines(asked);
    try {
      const a = await converse(await MODEL.open(key.value), scoutDesk(w, s, all, { r, heard: (x) => { got.r = x; }, off: () => { got.go = true; } }), [...turns, turn], { signal: mine.signal, text: (x) => { if (on.current === mine) think(x); } });
      if (on.current !== mine) return;
      setTurns([...turns, turn, ...a.add]); setLines([...asked, { mine: false, text: a.text }]);
      const take = got.r ?? r;
      // the talk is over once he has gone
      if (got.go && take && send(take)) { on.current = null; return; }
      if (got.r) setR(got.r, true);
    } catch (e) {
      if (on.current !== mine) return;
      // he was on his way out when the line dropped
      if (got.go && !mine.signal.aborted && (got.r ?? r) && send((got.r ?? r)!)) { on.current = null; return; }
      const why = mine.signal.aborted ? 'stopped' : e instanceof Trouble ? e.why : 'other';
      setLines(lines); setText(t); setLost(why);
      // better the words he knows than nothing at all
      if (why !== 'stopped' && !r) setR(readBrief(all), false);
    }
    on.current = null; think(null);
  };
  const again = (): void => { on.current?.abort(); on.current = null; think(null); setLines([]); setTurns([]); setLost(null); setText(''); setR(null, false); };
  return (
    <div class="talk" style="gap:12px">
      {lines.length > 0 && <div class="log" style="padding:0" role="log" aria-label={`Your talk with ${s.first} ${s.last}`}>
        {lines.map((x, i) => (x.mine ? <p key={i} class="mine">{x.text}</p> : <div key={i} class="his"><div class="says">{x.text.split(/\n+/).map((p, k) => <p key={k}>{p}</p>)}</div></div>))}
        {busy && <div class="his"><div class="says">{now ? <p>{now}</p> : <p class="mist">{s.first} is thinking<span class="dots" aria-hidden="true" /></p>}</div></div>}</div>}
      <label class="field"><span>{lines.length ? 'Anything to add or change?' : 'Say it in your own words'}</span>
        <textarea rows={2} maxLength={600} value={text} placeholder={lines.length ? '' : TRY[0]} onInput={(e) => setText(e.currentTarget.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); void tell(text); } }} /></label>
      <div class="row wrap">{busy ? <button class="btn small" onClick={() => on.current?.abort()}>Stop</button> : <button class={`btn small${r ? '' : ' main'}`} disabled={!text.trim()} onClick={() => void tell(text)}>Tell him</button>}{(lines.length > 0 || r) && <button class="btn small quiet" onClick={again}>Start again</button>}</div>
      {lost && <p class="small amber" role="alert">{SORRY[lost]}{r && !lines.length && lost !== 'stopped' ? ' This is only what he picked up.' : ''}{lost === 'key' && <> <button class="link" onClick={() => go('settings')}>Change the key</button></>}</p>}
      {!lines.length && !r && <Tries pick={(t) => void tell(t)} />}
    </div>
  );
}
