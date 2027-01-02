/** A goal in the match being played, shown again in the 3D stadium. The match waits while it is on. */
import { useEffect, useRef, useState } from 'preact/hooks';
import type { JSX } from 'preact';
import { say, sheets } from './store.ts';
import { openStage, pictures, SPEEDO } from './film.tsx';
import { due, early, goalFilm, type GoalFilm } from '../match/goalfilm.ts';
import type { Occasion } from '../match/film.ts';
import type { Session } from '../match/session.ts';
import type { Stage } from '../match/three/stage.ts';

const KEY = 'fergie-goals-3d';
export const wantsGoals = (): boolean => localStorage.getItem(KEY) !== '0';
export const keepGoals = (on: boolean): void => localStorage.setItem(KEY, on ? '1' : '0');
/** how long a match will wait for the stadium, in milliseconds */
const PATIENCE = 8000;

/** `held` is true while the match has to wait. */
export function Goals3D({ s, of, held, off }: { s: Session; of: Occasion; held: { current: boolean }; off: () => void }): JSX.Element {
  const cv = useRef<HTMLCanvasElement>(null), stage = useRef<Stage | null>(null), [on, setOn] = useState<GoalFilm | null>(null), [n, setN] = useState(0), [up, setUp] = useState(false), shut = useRef<() => void>(() => undefined), [speedo, setSpeedo] = useState(() => localStorage.getItem(SPEEDO) === '1');
  useEffect(() => {
    let gone = false, id = 0, was = performance.now(), film: GoalFilm | null = null, shot = 0, t = 0, at = 0, since = 0, warm = false;
    const had = new Set<number>();
    const end = (): void => { film = null; held.current = false; setOn(null); s.beat.value++; };
    shut.current = end;
    const fail = (e?: unknown): void => { if (e) console.error(e); if (gone) return; gone = true; end(); say('Goals could not be shown in 3D on this device.', true); off(); };
    openStage(cv.current!, of).then((st) => { if (gone) { st.close(); return; } stage.current = st; setUp(true); cv.current!.addEventListener('webglcontextlost', () => fail()); }).catch(fail);
    const loop = (now: number): void => {
      if (gone) return;
      const dt = Math.min(0.1, (now - was) / 1000), st = stage.current; was = now;
      try {
        if (!film) {
          const g = due(s, had);
          if (g) { had.add(g); film = goalFilm(s, g); if (film) { shot = 0; t = film.shots[0]!.from; at = s.t; since = now; held.current = true; setN(0); setOn(film); } }
          // one picture ahead of time, out of sight, so that the first goal does not stutter
          else if (st && !warm && s.stage === 'play' && s.t > 20) { warm = true; st.draw(early(s), Math.floor(s.t) - 5, 0, 'auto', -1); }
        } else if (s.t !== at || s.hurrying) end(); // he has gone somewhere else
        else if (!st) { if (now - since > PATIENCE) end(); }
        else {
          const x = film.shots[shot]!;
          if (!sheets.value.length && (s.playing || s.stage !== 'play')) t = Math.min(x.to, t + dt * 10 * x.speed);
          st.draw(film.p, t, dt, x.view, -1);
          if (t >= x.to) { shot++; const y = film.shots[shot]; if (y) { t = y.from; setN(shot); } else end(); }
        }
      } catch (e) { fail(e); return; }
      id = requestAnimationFrame(loop);
    };
    id = requestAnimationFrame(loop);
    const key = (e: KeyboardEvent): void => { if (e.code === 'KeyD' && (e.altKey || e.shiftKey) && !e.ctrlKey && !e.metaKey && !e.repeat && !(e.target as HTMLElement).closest('input,textarea')) { e.preventDefault(); setSpeedo((v) => { localStorage.setItem(SPEEDO, v ? '' : '1'); return !v; }); } };
    window.addEventListener('keydown', key);
    return () => { gone = true; held.current = false; cancelAnimationFrame(id); window.removeEventListener('keydown', key); stage.current?.close(); stage.current = null; };
  }, [s]);
  const g = on?.p.goals[on.p.goals.length - 1];
  return (
    <div class={`goal3d ${on ? 'on' : ''}`} aria-hidden={!on}>
      <canvas ref={cv} aria-label="The goal in 3D" />
      {on && g && <>
        {!up && <div class="shoutout"><span class="dots">Opening the stadium</span></div>}
        {n > 0 && <div key={n} class="sweep" aria-hidden="true" style={{ background: of.kits[g.side].body }} />}
        <div class="again">{n > 0 ? 'Replay' : 'Goal'}</div>
        {speedo && up && stage.current && <div class="speedo num">{pictures(stage.current.state)}</div>}
        {up && <div class="shoutout"><span class="min">{on.p.label}'</span>{on.p.text || g.name}</div>}
        <button class="btn small back3d" onClick={() => shut.current()}>Back to the match</button>
      </>}
    </div>
  );
}
