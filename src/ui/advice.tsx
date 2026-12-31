/** The assistant's opinion. The matches he plays in his head stay in his head. */
import { useRef, useState } from 'preact/hooks';
import type { JSX } from 'preact';
import type { Focus, Tactic } from '../engine/types.ts';
import { imagine, judge, speak, type Imagine, type Plan, type Scene, type Speech, type Verdict } from '../match/advice.ts';
import { assistantOf } from '../world/staff.ts';
import { StaffFace } from './kit.tsx';
import { say, W } from './store.ts';

const c01 = (v: number): number => Math.min(0.95, Math.max(0.05, Math.round(v * 100) / 100));
const bend = (t: Tactic, d: Partial<Record<'mentality' | 'line' | 'press' | 'counterPress' | 'width' | 'tempo' | 'direct' | 'compact' | 'marking', number>>, focus?: Focus): Tactic => { const o = structuredClone(t); for (const [k, v] of Object.entries(d)) { const q = k as 'mentality'; o[q] = c01(o[q] + v); } if (focus) o.focus = focus; return o; };
/** Names finish the sentence "We should". */
export const before = (t: Tactic): Plan[] => [
  { key: 'now', name: 'Stay as we are', dir: 0, tactic: null },
  { key: 'deep', name: 'Sit in and break', dir: -0.8, tactic: bend(t, { mentality: -0.2, line: -0.25, compact: 0.2, direct: 0.15 }) },
  { key: 'press', name: 'Go and hunt them', dir: 0.8, tactic: bend(t, { press: 0.3, line: 0.2, counterPress: 0.3, mentality: 0.08 }) },
  { key: 'keep', name: 'Keep the ball', dir: -0.2, tactic: bend(t, { direct: -0.28, tempo: -0.12, press: 0.05 }) },
  { key: 'middle', name: 'Go through the middle', dir: 0.4, tactic: bend(t, { mentality: 0.15, compact: 0.2, width: -0.2, tempo: -0.15, marking: -0.2 }, 'centre') },
];
export const during = (t: Tactic): Plan[] => [
  { key: 'now', name: 'Stay as we are', dir: 0, tactic: null },
  { key: 'go', name: 'Go for it', dir: 1, tactic: bend(t, { mentality: 0.3, line: 0.15, tempo: 0.15, press: 0.15 }) },
  { key: 'shut', name: 'Shut the door', dir: -1, tactic: bend(t, { mentality: -0.3, line: -0.25, compact: 0.2, tempo: -0.15 }) },
];

export interface Question { plans: Plan[]; scene: Scene; turn: number; /** the same question gets the same answer */ key: string; play: () => Promise<Imagine> }
interface Answer { plans: Plan[]; scene: Scene; base: Tactic | null; verdict: Verdict | null; speech: Speech | null; taken: string | null }
let told: { key: string; verdict: Verdict; speech: Speech } | null = null;

export function useAdvice(): { state: Answer | null; ask: (q: Question, base?: Tactic) => void; take: (p: Plan) => void } {
  const [state, set] = useState<Answer | null>(null), turn = useRef(0);
  const ask = (q: Question, base: Tactic | null = null): void => {
    const s = assistantOf(W()), id = ++turn.current, start = { plans: q.plans, scene: q.scene, base, verdict: null, speech: null, taken: null };
    if (told?.key === q.key) { set({ ...start, verdict: told.verdict, speech: told.speech }); return; }
    set(start);
    void q.play().then((play) => imagine(q.plans, play, q.scene, s)).then((seen) => {
      const verdict = judge(q.plans, seen, q.scene, s), speech = speak(verdict, q.plans, q.scene, s, q.turn);
      told = { key: q.key, verdict, speech };
      if (turn.current === id) set({ ...start, verdict, speech });
    }).catch((e: Error) => { if (turn.current !== id) return; set(null); if (e.message !== 'cancelled') say(e.message, true); });
  };
  return { state, ask, take: (p) => set((x) => (x ? { ...x, taken: p.name } : x)) };
}

export function Advice({ a, use, again, old }: { a: ReturnType<typeof useAdvice>; use: (p: Plan) => void; again?: () => void; old?: string }): JSX.Element {
  const w = W(), s = assistantOf(w), x = a.state, sp = x?.speech, pick = x?.verdict ? x.plans[x.verdict.pick]! : null;
  const go = (p: Plan): void => { a.take(p); use(p); }, done = !!x?.taken;
  return (
    <section class="panel">
      <div class="row top" style="gap:14px">
        <StaffFace s={s} size={64} />
        <div class="grow"><h2>{s.first} {s.last}</h2><p class="small mist">Your assistant</p></div>
        {again && sp && !old && <button class="btn quiet small" onClick={again}>Ask again</button>}
      </div>
      <div class="says" role="status">
        {!x ? <p class="mist">He is ready when you are.</p> : !sp ? <p class="mist">{s.first} is thinking it over<span class="dots" aria-hidden="true" /></p> : <><p><b>{sp.say}</b></p><p>{sp.because.join(' ')}</p></>}
      </div>
      {!x && again && <button class="btn" style="margin-top:12px" onClick={again}>Ask him</button>}
      {old && sp && <div class="row wrap between" style="margin-top:12px"><span class="small amber">{old}</span><button class="btn small" onClick={again}>What now?</button></div>}
      {sp && !old && done && <p class="small good" style="margin-top:12px">{x!.taken}. The players know.</p>}
      {sp && !old && !done && <>
        {pick?.tactic && <button class="btn main" style="margin-top:12px" onClick={() => go(pick)}>{pick.name}</button>}
        <details class="more"><summary>What else did you think about?</summary>
          <ul class="list">{sp.others.map((o) => { const p = x!.plans[o.plan]!; return <li key={p.key} class="row between"><div><b>{p.name}</b><div class="small mist">{o.text}</div></div>{p.tactic && <button class="btn small" onClick={() => go(p)}>Do this</button>}</li>; })}</ul>
        </details>
      </>}
    </section>
  );
}
