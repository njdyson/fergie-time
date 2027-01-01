/** Charts. One axis each, hover on everything, and a table or labels behind every picture. */
import { useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { ComponentChildren, JSX } from 'preact';
import type { Report, ShotNote } from '../world/report.ts';
import { minuteLabel } from '../world/report.ts';
import type { Side } from '../engine/types.ts';
import { placeLabels } from './labels.ts';
import { COLS, lengthOf, ROWS, type Pass } from '../match/hisday.ts';

export const Key = ({ of }: { of: Array<[string, string]> }): JSX.Element => <div class="row wrap small mist" style="gap:16px">{of.map(([c, l]) => <span key={l} class="row" style="gap:6px"><i style={{ width: '10px', height: '10px', borderRadius: '3px', background: c }} />{l}</span>)}</div>;

export function useTip(): { tip: JSX.Element | null; show: (e: MouseEvent | FocusEvent, c: ComponentChildren) => void; hide: () => void; box: { current: HTMLDivElement | null } } {
  const box = useRef<HTMLDivElement>(null);
  const [t, set] = useState<{ x: number; y: number; c: ComponentChildren } | null>(null);
  return {
    box, hide: () => set(null),
    show: (e, c) => { const r = box.current!.getBoundingClientRect(); const m = e.target as Element, b = m.getBoundingClientRect(); const x = 'clientX' in e ? e.clientX - r.left : b.left + b.width / 2 - r.left, y = 'clientY' in e ? e.clientY - r.top : b.top - r.top; set({ x: Math.min(Math.max(x, 70), r.width - 70), y, c }); },
    tip: t ? <div class="charttip" style={{ left: `${t.x}px`, top: `${t.y - 10}px` }}>{t.c}</div> : null,
  };
}

export const Marks = ({ x0 = 0, x1 = 105 }: { x0?: number; x1?: number }): JSX.Element => (
  <g fill="none" stroke="var(--seat-2)" stroke-width="0.35">
    <rect x={x0} y="0" width={x1 - x0} height="68" />{x0 < 52 && <path d="M52.5 0V68" />}{x0 < 44 && <circle cx="52.5" cy="34" r="9.15" />}
    {x0 < 1 && <path d="M0 13.84h16.5v40.32H0M0 24.84h5.5v18.32H0" />}<path d="M105 13.84H88.5v40.32H105M105 24.84h-5.5v18.32h5.5" /><path d="M88.5 26.7a9.15 9.15 0 0 0 0 14.6" /><circle cx="94" cy="34" r="0.4" fill="var(--seat-2)" />
  </g>
);
export const OUT: Record<ShotNote['out'], string> = { goal: 'Goal', save: 'Saved', miss: 'Off target', block: 'Blocked', post: 'Woodwork' };

/** Both teams on one pitch: yours attack to the right, theirs to the left. */
export function ShotMap({ r, us, names, watch }: { r: Report; us: Side; names: [string, string]; /** press a shot to see it again */ watch?: (s: ShotNote) => void }): JSX.Element {
  const { tip, show, hide, box } = useTip();
  return (
    <div class="col" style="gap:8px">
      <Key of={[['var(--us)', names[us]!], ['var(--them)', names[1 - us]!]]} />
      <div ref={box} class="fit" style="position:relative">
        <svg viewBox="-2 -2 109 72" width="100%" role="img" aria-label="Every shot in the match, larger for better chances">
          <Marks />
          {[...r.shots].sort((a, b) => Number(a.out === 'goal') - Number(b.out === 'goal') || b.xg - a.xg).map((s, i) => {
            const mine = s.side === us, x = mine ? s.x : 105 - s.x, y = mine ? s.y : 68 - s.y, rad = 0.9 + Math.sqrt(s.xg) * 3.1, c = mine ? 'var(--us)' : 'var(--them)', g = s.out === 'goal';
            const say = `${s.min}' ${s.name}. ${OUT[s.out]}, ${Math.round(s.xg * 100)}% chance`;
            return <g key={i} tabindex={0} onMouseMove={(e) => show(e, say)} onFocus={(e) => show(e, say)} onMouseLeave={hide} onBlur={hide} {...(watch ? { role: 'button', 'aria-label': `Watch: ${say}`, style: 'cursor:pointer', onClick: () => watch(s), onKeyDown: (e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); watch(s); } } } : {})}><circle cx={x} cy={y} r={Math.max(rad + 0.8, 2.4)} fill="transparent" /><circle cx={x} cy={y} r={rad} fill={g ? c : 'color-mix(in oklab, ' + c + ' 28%, var(--stand))'} stroke={g ? '#fff' : c} stroke-width={g ? 0.6 : 0.4} />{g && <path d={`M${x - rad * 0.4} ${y}h${rad * 0.8}M${x} ${y - rad * 0.4}v${rad * 0.8}`} stroke="#fff" stroke-width="0.5" />}</g>;
          })}
        </svg>
        {tip}
      </div>
    </div>
  );
}

/** Who was on top, minute by minute. Above the line is you. */
export function FlowChart({ r, us, names }: { r: Report; us: Side; names: [string, string] }): JSX.Element {
  const { tip, show, hide, box } = useTip();
  const f = r.flow.map((_, i) => { const w = r.flow.slice(Math.max(0, i - 1), i + 2); return (w.reduce((a, b) => a + b, 0) / w.length) * (us === 0 ? 1 : -1); });
  const n = f.length, top = Math.max(0.25, ...f.map(Math.abs)), bw = 100 / n;
  return (
    <div class="col" style="gap:8px">
      <Key of={[['var(--us)', `${names[us]} on top`], ['var(--them)', `${names[1 - us]} on top`]]} />
      <div ref={box} style="position:relative">
        <svg viewBox="0 0 100 34" width="100%" preserveAspectRatio="none" height="130" role="img" aria-label="Balance of threat through the match">
          {f.map((v, i) => { const h = (Math.abs(v) / top) * 14.5; return <g key={i} onMouseMove={(e) => show(e, `Minute ${i + 1}: ${Math.abs(v) < 0.03 ? 'even' : `${names[v > 0 ? us : 1 - us]} on top`}`)} onMouseLeave={hide}><rect x={i * bw} y="0" width={bw} height="34" fill="transparent" /><rect x={i * bw + bw * 0.12} y={v > 0 ? 17 - h : 17} width={bw * 0.76} height={Math.max(0.15, h)} fill={v > 0 ? 'var(--us)' : 'var(--them)'} /></g>; })}
          <path d="M0 17H100" stroke="var(--haze)" stroke-width="0.8" vector-effect="non-scaling-stroke" />
        </svg>
        {r.goals.map((g, i) => <span key={i} data-tip={`${g.label}' ${g.name}`} style={{ position: 'absolute', left: `${(Math.min(g.t, r.ticks) / 600 / n) * 100}%`, top: g.side === us ? '-2px' : 'auto', bottom: g.side === us ? 'auto' : '-2px', transform: 'translateX(-50%)', width: '11px', height: '11px', borderRadius: '50%', background: '#fff', border: '2px solid var(--stand)' }} />)}
        {tip}
      </div>
      <p class="tiny haze">White dots are goals.</p>
    </div>
  );
}

/** Markers and names that stay a readable size however big the pitch is drawn, in metres of pitch. */
function useSizes(box: { current: HTMLDivElement | null }): { r: number; size: number } {
  const [wide, set] = useState(700);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return undefined;
    const see = new ResizeObserver(() => set(el.clientWidth || 700));
    set(el.clientWidth || 700); see.observe(el);
    return () => see.disconnect();
  }, []);
  const px = 109 / wide;
  return { r: Math.min(2.7, 15 * px), size: Math.min(3.1, 14 * px) };
}
/** Names are drawn last, with an edge of the pitch's own colour so that a line behind them does not cut them up. */
const Name = ({ at, size, text, faint }: { at: { x: number; y: number }; size: number; text: string; faint?: boolean }): JSX.Element => <text x={at.x} y={at.y + size * 0.35} text-anchor="middle" font-size={size} font-weight="600" fill="var(--ink)" stroke="var(--stand)" stroke-width={size * 0.28} stroke-linejoin="round" paint-order="stroke" opacity={faint ? 0.4 : 1} pointer-events="none">{text}</text>;

/** Where they stood on average and who found whom. */
export function PassNet({ r, side, colour, least, one, pick }: { r: Report; side: Side; colour: string; /** fewest passes between two men worth a line */ least: number; /** only this man's, or everybody's when empty */ one: string; pick: (id: string) => void }): JSX.Element {
  const { tip, show, hide, box } = useTip();
  const men = r.lines.filter((l) => l.side === side && l.started && l.st.nPos > 0).map((l) => ({ l, x: l.st.sumX / l.st.nPos, y: l.st.sumY / l.st.nPos }));
  const { r: rad, size } = useSizes(box), names = placeLabels(men.map((m) => ({ x: m.x, y: m.y, text: m.l.name.replace(/^\S+\s/, '') })), rad, size);
  const at = new Map(men.map((m) => [m.l.id, m])), links = r.links.filter((k) => at.has(k.a) && at.has(k.b)), most = Math.max(6, ...links.map((k) => k.n));
  const drawn = links.filter((k) => k.n >= least && (!one || k.a === one || k.b === one)), faint = (id: string): boolean => !!one && id !== one && !drawn.some((k) => k.a === id || k.b === id);
  return (
    <div ref={box} class="fit" style="position:relative">
      <svg viewBox="-2 -2 109 72" width="100%" role="group" aria-label="Average positions and passing links">
        <Marks />
        {drawn.map((k) => { const a = at.get(k.a)!, b = at.get(k.b)!; return <g key={k.a + k.b} onMouseMove={(e) => show(e, `${a.l.name} and ${b.l.name}: ${k.n} passes`)} onMouseLeave={hide}><path d={`M${a.x} ${a.y}L${b.x} ${b.y}`} stroke="transparent" stroke-width="3" /><path d={`M${a.x} ${a.y}L${b.x} ${b.y}`} stroke={colour} stroke-opacity={0.25 + 0.6 * (k.n / most)} stroke-width={0.3 + 2 * (k.n / most)} stroke-linecap="round" /></g>; })}
        {men.map((m) => <g key={m.l.id} class="spot-man" role="button" tabindex={0} aria-pressed={one === m.l.id} aria-label={`Only ${m.l.name}`} style="cursor:pointer" opacity={faint(m.l.id) ? 0.4 : 1} onClick={() => pick(m.l.id)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(m.l.id); } }} onMouseMove={(e) => show(e, `${m.l.name}: ${m.l.st.touches} touches, ${m.l.st.passesOk} of ${m.l.st.passes} passes`)} onMouseLeave={hide}><circle cx={m.x} cy={m.y} r={rad} fill={colour} stroke={one === m.l.id ? '#fff' : 'var(--stand)'} stroke-width={rad * 0.26} /><text x={m.x} y={m.y + rad * 0.36} text-anchor="middle" font-size={rad} font-weight="750" fill="#fff">{m.l.num}</text></g>)}
        {men.map((m, i) => <Name key={m.l.id} at={names[i]!} size={size} text={m.l.name.replace(/^\S+\s/, '')} faint={faint(m.l.id)} />)}
      </svg>
      {tip}
    </div>
  );
}

/** Where a player gets the ball. Attacking left to right. */
export function HeatMap({ heat, colour = 'var(--us)', label = 'Where he receives the ball' }: { heat: number[]; colour?: string; label?: string }): JSX.Element {
  const top = Math.max(1, ...heat);
  return (
    <svg class="fit" viewBox="-1 -1 107 70" width="100%" role="img" aria-label={label}>
      {heat.map((v, i) => (v ? <rect key={i} x={Math.floor(i / 8) * 8.75 + 0.2} y={(i % 8) * 8.5 + 0.2} width="8.35" height="8.1" rx="0.8" fill={colour} opacity={0.1 + 0.85 * Math.sqrt(v / top)} data-tip={`${v} ${v === 1 ? 'touch' : 'touches'}`} /> : null))}
      <Marks />
    </svg>
  );
}

/** What he does on the ball against others in his position. The centre line is the norm. */
export function Fingerprint({ of }: { of: Array<{ key: string; label: string; v: number }> }): JSX.Element {
  return (
    <div class="col" style="gap:7px" role="img" aria-label="How often he does each thing compared with others in his position">
      {of.map((x) => (
        <div key={x.key} style="display:grid;grid-template-columns:128px 1fr;gap:12px;align-items:center" data-tip={`${x.label}: ${x.v > 0.62 ? 'much more than most' : x.v > 0.54 ? 'more than most' : x.v < 0.38 ? 'much less than most' : x.v < 0.46 ? 'less than most' : 'about the norm'}`}>
          <span class="small mist">{x.label}</span>
          <div style="position:relative;height:14px"><i style="position:absolute;left:0;right:0;top:6px;height:2px;background:var(--seat);border-radius:1px" /><i style="position:absolute;left:50%;top:0;bottom:0;width:1px;background:var(--haze)" /><i style={{ position: 'absolute', top: '4px', height: '6px', borderRadius: '3px', background: x.v >= 0.5 ? 'var(--us)' : 'var(--third)', left: `${Math.min(x.v, 0.5) * 100}%`, width: `${Math.abs(x.v - 0.5) * 100}%` }} /><i style={{ position: 'absolute', top: '2px', width: '10px', height: '10px', marginLeft: '-5px', borderRadius: '5px', left: `${x.v * 100}%`, background: x.v >= 0.5 ? 'var(--us)' : 'var(--third)', border: '2px solid var(--stand)', boxSizing: 'content-box', marginTop: '-2px' }} /></div>
        </div>
      ))}
      <div style="display:grid;grid-template-columns:128px 1fr;gap:12px" class="tiny haze"><span /><span class="row between"><span>Less than most</span><span>More than most</span></span></div>
    </div>
  );
}

/** Two numbers, back to back. */
export function Versus({ a, b, label, show }: { a: number; b: number; label: string; show?: (v: number) => string }): JSX.Element {
  const t = a + b || 1, s = show ?? ((v: number) => String(v));
  return <div class="versus num"><b class="r">{s(a)}</b><div class="lab"><span>{label}</span><div class="bars" aria-hidden="true"><i style={{ width: `${(100 * a) / t}%` }} /><i style={{ width: `${(100 * b) / t}%` }} /></div></div><b>{s(b)}</b></div>;
}
export { minuteLabel };

/** Everywhere he went. Hover for how long he was around there. */
export function MoveMap({ where, mean, colour, team }: { /** a whole side's time added together */ team?: boolean; /** seconds in each square, column by column */ where: number[]; mean: Array<{ x: number; y: number; label: string }>; colour: string }): JSX.Element {
  const { tip, show, hide, box } = useTip(), { r: mark } = useSizes(box), w = 105 / COLS, h = 68 / ROWS, at = (c: number, r: number): number => (c < 0 || r < 0 || c >= COLS || r >= ROWS ? 0 : where[c * ROWS + r]!);
  /** squares within a couple of paces count too, the nearer the more */
  const soft = useMemo(() => where.map((_, i) => { const c = Math.floor(i / ROWS), r = i % ROWS; let v = 0; for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) v += at(c + a, r + b) * Math.exp(-(a * a + b * b) / 2.4); return v; }), [where]);
  const top = Math.max(0.1, ...soft), near = (e: MouseEvent): void => {
    const b = (e.currentTarget as Element).getBoundingClientRect(), x = ((e.clientX - b.left) / b.width) * 109 - 2, y = ((e.clientY - b.top) / b.height) * 72 - 2;
    let s = 0; where.forEach((v, i) => { if (Math.hypot((Math.floor(i / ROWS) + 0.5) * w - x, ((i % ROWS) + 0.5) * h - y) < 8) s += v; });
    show(e, s < 1 ? (team ? 'Nobody was ever around here' : 'He was never around here') : `${team ? 'Between them, ' : ''}${s < 60 ? `${Math.round(s)} seconds` : `${Math.floor(s / 60)} min ${Math.round(s % 60)} s`} around here`);
  };
  return (
    <div ref={box} class="fit" style="position:relative">
      <svg viewBox="-2 -2 109 72" width="100%" role="img" aria-label={`Where ${team ? 'they were' : 'he was'} while the ball was in play, attacking left to right`} onMouseMove={near} onMouseLeave={hide}>
        <defs><filter id="soften" x="-5%" y="-5%" width="110%" height="110%"><feGaussianBlur stdDeviation="1.5" /></filter><clipPath id="grass"><rect width="105" height="68" /></clipPath></defs>
        <rect width="105" height="68" fill="transparent" />
        <g clip-path="url(#grass)"><g filter="url(#soften)">{soft.map((v, i) => (v > top * 0.015 ? <rect key={i} x={Math.floor(i / ROWS) * w} y={(i % ROWS) * h} width={w + 0.05} height={h + 0.05} fill={colour} opacity={Math.min(1, 0.06 + 0.94 * (v / top) ** 0.7)} /> : null))}</g></g>
        <Marks />
        {mean.map((m) => <g key={m.label}><circle cx={m.x} cy={m.y} r={mark} fill="#fff" stroke="var(--stand)" stroke-width={mark * 0.26} /><text x={m.x} y={m.y + mark * 0.38} text-anchor="middle" font-size={mark * 1.1} font-weight="750" fill="#0a1028">{m.label}</text></g>)}
      </svg>
      {tip}
    </div>
  );
}

/** Where each man was on average, first half to second. */
export function Shape({ men, colour }: { men: Array<{ id: string; num: number; name: string; at: Array<{ x: number; y: number } | null> }>; colour: string }): JSX.Element {
  const { tip, show, hide, box } = useTip(), { r, size } = useSizes(box);
  // the name goes with where he ended up, and keeps off where he began
  const named = men.flatMap((m) => { const q = m.at[1] ?? m.at[0]; return q ? [{ ...q, text: m.name }] : []; }), names = placeLabels(named, r, size, men.flatMap((m) => (m.at[1] && m.at[0] ? [m.at[0]] : [])));
  return (
    <div ref={box} class="fit" style="position:relative">
      <svg viewBox="-2 -2 109 72" width="100%" role="img" aria-label="Average positions in each half, attacking left to right">
        <Marks />
        {men.map(({ id, at: [a, b] }) => (a && b ? <path key={id} d={`M${a.x} ${a.y}L${b.x} ${b.y}`} stroke={colour} stroke-width="0.6" stroke-opacity="0.8" /> : null))}
        {men.flatMap((m) => m.at.map((q, i) => q && <g key={m.id + i} onMouseMove={(e) => show(e, `${m.name}, ${i ? 'second' : 'first'} half: ${Math.round(q.x)} metres up`)} onMouseLeave={hide}><circle cx={q.x} cy={q.y} r={i ? r : r * 0.85} fill={i ? colour : 'var(--stand)'} stroke={i ? 'var(--stand)' : colour} stroke-width={r * 0.22} /><text x={q.x} y={q.y + r * 0.34} text-anchor="middle" font-size={i ? r : r * 0.85} font-weight="750" fill={i ? '#fff' : 'var(--mist)'}>{m.num}</text></g>))}
        {named.map((m, i) => <Name key={i} at={names[i]!} size={size} text={m.text} />)}
      </svg>
      {tip}
    </div>
  );
}

/** Every pass he hit. The dot is where it ended up. */
export function PassMap({ passes, colour, minute, watch, who }: { /** for a whole side's: who hit it */ who?: (id: string) => string; passes: Pass[]; colour: string; minute: (t: number) => string; watch: (p: Pass) => void }): JSX.Element {
  const { tip, show, hide, box } = useTip();
  return (
    <div class="col" style="gap:8px">
      <Key of={[[colour, who ? 'They kept it' : 'His side kept it'], ['var(--haze)', who ? 'They lost it' : 'They did not']]} />
      <div ref={box} class="fit" style="position:relative">
        <svg viewBox="-2 -2 109 72" width="100%" role="group" aria-label={`Every pass ${who ? 'of this kind' : 'he hit'}, attacking left to right`}>
          <Marks />
          {[...passes].sort((a, b) => Number(a.ok) - Number(b.ok)).map((p) => {
            const c = p.ok ? colour : 'var(--haze)', say = `${who ? `${who(p.id)}, ` : ''}${minute(p.t)}' ${Math.round(lengthOf(p))} metres, ${p.ok ? 'kept' : 'not kept'}`;
            return <g key={p.id + p.t} class="pass" tabindex={0} role="button" aria-label={`Watch: ${say}`} style="cursor:pointer" onClick={() => watch(p)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); watch(p); } }} onMouseMove={(e) => show(e, say)} onFocus={(e) => show(e, say)} onMouseLeave={hide} onBlur={hide}>
              <path d={`M${p.x} ${p.y}L${p.x2} ${p.y2}`} stroke="transparent" stroke-width="2.6" /><path d={`M${p.x} ${p.y}L${p.x2} ${p.y2}`} stroke={c} stroke-width="0.45" stroke-opacity={p.ok ? 0.85 : 0.75} stroke-dasharray={p.ok ? undefined : '1.4 1'} /><circle cx={p.x2} cy={p.y2} r="1" fill={p.ok ? c : 'var(--stand)'} stroke={c} stroke-width="0.4" />
            </g>;
          })}
        </svg>
        {tip}
      </div>
    </div>
  );
}

/** One measure for each quarter of an hour. Nothing is drawn for time he was not on. */
export function Quarters({ of, colour, label }: { of: Array<{ label: string; v: number | null; say: string }>; colour: string; label: string }): JSX.Element {
  const { tip, show, hide, box } = useTip(), top = Math.max(1, ...of.map((x) => x.v ?? 0));
  return (
    <div ref={box} style="position:relative" role="img" aria-label={`${label}. ${of.filter((x) => x.v !== null).map((x) => `${x.label}: ${x.say}`).join('. ')}`}>
      <h3 class="small mist" style="font-weight:600;margin-bottom:6px">{label}</h3>
      <div class="quarters num">{of.map((x) => <div key={x.label} onMouseMove={(e) => show(e, `${x.label}: ${x.v === null ? 'not on' : x.say}`)} onMouseLeave={hide}><span class="tiny">{x.v === null ? '' : Math.round(x.v)}</span><i style={{ height: `${x.v === null ? 0 : Math.max(2, (84 * x.v) / top)}px`, background: colour }} /><span class="tiny haze">{x.label}</span></div>)}</div>
      {tip}
    </div>
  );
}
