/** Cards, goals and the rest as pictures: along the timeline, beside the score, and across the pitch when somebody is booked. */
import { useEffect, useRef, useState } from 'preact/hooks';
import type { JSX } from 'preact';
import type { Side } from '../engine/types.ts';
import { MARKED, RUN_UP, spread, type Mark, type MarkKind } from '../match/marks.ts';

const last = (n: string): string => n.replace(/^\S+\.\s*/, '');
const BALL = <><circle cx="12" cy="12" r="9" fill="#fff" stroke="#0a0f26" stroke-width="1.4" /><path d="M12 7.6l4.1 3-1.6 4.8h-5L7.9 10.6zM12 3v4.6M20.4 9.4l-4.3 1.2M17.3 19.2l-2.8-3.8M6.7 19.2l2.8-3.8M3.6 9.4l4.3 1.2" fill="#0a0f26" stroke="#0a0f26" stroke-width="1.3" /></>;
const cardAt = (x: number, y: number, fill: string): JSX.Element => <rect x={x} y={y} width="11" height="16" rx="1.8" fill={fill} stroke="#0a0f26" stroke-width="1.2" />;
const PICTURE: Record<MarkKind, JSX.Element> = {
  goal: BALL,
  own: <><circle cx="12" cy="12" r="11.2" fill="var(--red-card)" />{BALL}</>,
  penMiss: <><circle cx="12" cy="12" r="9" fill="#0a0f26" stroke="#fff" stroke-width="2" /><path d="M8.2 8.2l7.6 7.6M15.8 8.2l-7.6 7.6" stroke="var(--bad)" stroke-width="3" stroke-linecap="round" /></>,
  yellow: cardAt(6.5, 4, 'var(--yellow-card)'),
  red: cardAt(6.5, 4, 'var(--red-card)'),
  post: <><path d="M3.5 20V6h17v14" fill="none" stroke="#fff" stroke-width="2.6" stroke-linejoin="round" /><circle cx="12" cy="14.5" r="3.6" fill="#fff" /></>,
  injury: <><rect x="3" y="3" width="18" height="18" rx="4" fill="#fff" /><path d="M12 7v10M7 12h10" stroke="#d3263f" stroke-width="3.6" /></>,
};
export function MarkIcon({ m, size = 20 }: { m: Pick<Mark, 'kind' | 'second'>; size?: number }): JSX.Element {
  return <svg class="markicon" viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">{m.second ? <>{cardAt(3.5, 2.5, 'var(--yellow-card)')}{cardAt(9.5, 5.5, 'var(--red-card)')}</> : PICTURE[m.kind]}</svg>;
}
const called = (m: Mark): string => (m.second ? 'Red card, second booking' : MARKED[m.kind]);

/** Pictures over a bar that runs from tick `a` to tick `b`. With `go` they can be pressed. */
export function Timeline({ marks, a, b, now, clock, colours, go }: { marks: Mark[]; a: number; b: number; now: number; clock: (t: number) => string; colours: readonly [string, string]; go?: (m: Mark) => void }): JSX.Element {
  const row = useRef<HTMLDivElement>(null), [wide, setWide] = useState(0);
  useEffect(() => { const el = row.current!, see = new ResizeObserver(() => setWide(el.clientWidth)); see.observe(el); return () => see.disconnect(); }, []);
  const at = (t: number): number => (wide * (t - a)) / Math.max(1, b - a), xs = spread(marks.map((m) => at(m.t)), 25, wide);
  return (
    <div class="timeline" ref={row}>{wide > 0 && marks.map((m, i) => {
      const tip = `${called(m)}: ${last(m.name)}, ${clock(m.t)}'`, style = { left: `${xs[i]}px`, '--of': colours[m.side] }, on = now >= m.t - RUN_UP && now < m.t + 30;
      return go ? <button key={`${m.t}${m.kind}${m.id}`} style={style} aria-label={tip} data-tip={tip} aria-current={on} onClick={() => go(m)}><MarkIcon m={m} /></button>
        : <span key={`${m.t}${m.kind}${m.id}`} style={style} role="img" aria-label={tip} data-tip={tip}><MarkIcon m={m} size={18} /></span>;
    })}</div>
  );
}

/** Beside a side's score for the rest of the match: one card for each man sent off. */
export const Reds = ({ marks, side, clock }: { marks: Mark[]; side: Side; clock: (t: number) => string }): JSX.Element | null => {
  const off = marks.filter((m) => m.kind === 'red' && m.side === side);
  return off.length ? <span class="reds">{off.map((m) => <i key={m.t} role="img" aria-label={`${last(m.name)}, sent off ${clock(m.t)} minutes`} data-tip={`${last(m.name)}, sent off ${clock(m.t)}'`} />)}</span> : null;
};

/** Somebody is booked or sent off: a card held up over the pitch. */
export function CardFlash({ m, club, mine, left, low }: { m: Mark; club: string; mine: boolean; /** how many they have left, when that is known */ left?: number; /** out of the way, in a corner */ low?: boolean }): JSX.Element {
  const red = m.kind === 'red', men = ['seven', 'eight', 'nine', 'ten'][(left ?? 0) - 7];
  return <div class={`cardflash ${red ? 'red' : ''} ${mine ? 'mine' : ''} ${low ? 'low' : ''}`}><span class="held" aria-hidden="true">{m.second && <i class="first" />}<i /></span><div><b>{red ? 'Red card' : 'Yellow card'}</b><span>{last(m.name)}, {club}{m.second ? '. A second booking' : ''}{red && men ? `. Down to ${men} men` : ''}</span></div></div>;
}

/** how long a card stays up, in real time: the clock may be running on, and then it would be gone before anybody saw it */
const UP = { yellow: 3000, red: 4200 };
export interface Shown { m: Mark; at: number; left?: number }
export function Cards({ of, side, clubs }: { of: readonly Shown[]; side: Side; clubs: [string, string] }): JSX.Element {
  const [, again] = useState(0), now = performance.now(), ends = (x: Shown): number => x.at + UP[x.m.kind === 'red' ? 'red' : 'yellow'], up = of.filter((x) => ends(x) > now).slice(-3), next = Math.min(...up.map(ends));
  useEffect(() => { if (!Number.isFinite(next)) return undefined; const id = setTimeout(() => again((n) => n + 1), next - performance.now() + 10); return () => clearTimeout(id); }, [next]);
  return <div class="cardflashes" role="status">{up.map((x) => <CardFlash key={x.at + x.m.id} m={x.m} club={clubs[x.m.side]} mine={x.m.side === side} left={x.left} />)}</div>;
}
