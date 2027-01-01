/** The board: where they stand, what they are asked to do, and how the side plays. Used all week and during the match. */
import { useRef, useState } from 'preact/hooks';
import type { JSX } from 'preact';
import type { CornerPlan, Focus, Pos, RoleId, Slot, Tactic } from '../engine/types.ts';
import { fitFor, FORMATIONS, ROLES, ROLES_FOR } from '../engine/roles.ts';
import { roleFit } from '../world/style.ts';
import { bestRole } from '../world/brains.ts';
import type { Player } from '../world/player.ts';
import { W } from './store.ts';
import { asJudged } from '../world/repute.ts';
import type { Club } from '../world/types.ts';
import { inkOn } from '../match/pitchview.ts';
import { PosTag, Seg } from './kit.tsx';
import { Info } from './hint.tsx';

/** Which job a spot on the board amounts to. */
export function posAt(x: number, y: number): Pos {
  const l = y < 0.24, r = y > 0.76;
  if (l || r) return x < 0.52 ? (l ? 'LB' : 'RB') : x < 0.645 ? (l ? 'LM' : 'RM') : l ? 'LW' : 'RW';
  return x < 0.36 ? 'CB' : x < 0.465 ? 'DM' : x < 0.585 ? 'CM' : x < 0.685 ? 'AM' : 'ST';
}
const OUT: Record<Pos, number> = { GK: 0, CB: 0, LB: 0.03, RB: 0.03, DM: 0.3, CM: 0.44, AM: 0.7, LM: 0.48, RM: 0.48, LW: 0.68, RW: 0.68, ST: 1 };

/** Move one slot, keeping the side something you could call a team. */
export function moveSlot(t: Tactic, i: number, x: number, y: number, p: Player | undefined): string | null {
  const s = t.slots[i]!;
  if (s.pos === 'GK') return 'The keeper stays in goal.';
  x = Math.min(0.78, Math.max(0.25, x)); y = Math.min(0.94, Math.max(0.06, y));
  const pos = posAt(x, y), was = s.pos;
  if (pos !== was) {
    const back = t.slots.filter((q, k) => ['CB', 'LB', 'RB'].includes(k === i ? pos : q.pos)).length;
    if (back < 3) return 'You need at least three at the back.';
    if (back > 5) return 'Five at the back is as many as you can have.';
    const front = t.slots.filter((q, k) => (k === i ? pos : q.pos) === 'ST').length;
    if (front > 3) return 'Three strikers is plenty.';
    s.pos = pos;
    if (!ROLES_FOR[pos].includes(s.role)) s.role = p ? bestRole(asJudged(W(), p), pos) : ROLES_FOR[pos][0]!;
    s.ox = OUT[pos];
  }
  s.x = x; s.y = y; s.oy = ['LB', 'LM', 'LW'].includes(pos) ? Math.max(y, 0.1) : ['RB', 'RM', 'RW'].includes(pos) ? Math.min(y, 0.9) : y;
  t.name = shapeName(t.slots);
  return null;
}
export function shapeName(slots: Slot[]): string {
  for (const [n, f] of Object.entries(FORMATIONS)) if (f.every((s, i) => slots[i]!.pos === s.pos)) return n;
  const c = (xs: Pos[]): number => slots.filter((s) => xs.includes(s.pos)).length;
  return [c(['CB', 'LB', 'RB']), c(['DM']), c(['CM', 'LM', 'RM']), c(['AM', 'LW', 'RW']), c(['ST'])].filter((n) => n > 0).join('-');
}

const spot = (s: Slot, ball: boolean, line: number): { left: string; top: string } => {
  const x = ball ? s.x : s.pos === 'GK' ? 0.06 : 0.17 + 0.13 * line + s.ox * 0.34;
  return { left: `${7 + (ball ? s.y : 0.5 + (s.oy - 0.5) * 0.86) * 86}%`, top: `${88 - ((x - 0.06) / 0.72) * 79}%` };
};

export interface BoardProps {
  t: Tactic; men: Array<Player | null>; club: Club; ball: boolean;
  sel: string | null; onPick: (id: string, i: number) => void;
  onMove?: (i: number, x: number, y: number) => void; onSwap?: (a: number, b: number) => void;
  bad?: (p: Player, i: number) => string | null;
  energy?: (id: string) => number;
  /** he has been dragged off the pitch. Null once he is back on it or has been let go without an answer */
  onOut?: (at: { id: string; x: number; y: number; end: boolean } | null) => void;
  /** somebody being dragged from elsewhere is over this man */
  hot?: string | null;
}
export function Board({ t, men, club, ball, sel, onPick, onMove, onSwap, bad, energy, onOut, hot }: BoardProps): JSX.Element {
  const box = useRef<HTMLDivElement>(null), [drag, setDrag] = useState<{ i: number; x: number; y: number; over: number } | null>(null), from = useRef<{ i: number; x: number; y: number; dx: number; dy: number; moved: boolean } | null>(null), dragged = useRef(false);
  const pt = (e: PointerEvent): { x: number; y: number } => { const r = box.current!.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height }; };
  /** well clear of the pitch, and not just a finger over the edge */
  const outside = (e: PointerEvent): boolean => { const r = box.current!.getBoundingClientRect(), m = 20; return !!onOut && (e.clientX < r.left - m || e.clientX > r.right + m || e.clientY < r.top - m || e.clientY > r.bottom + m); };
  const near = (x: number, y: number, i: number): number => {
    let b = -1, d = Math.max(0.055, 25 / box.current!.offsetWidth);
    t.slots.forEach((s, k) => { if (k === i) return; const q = spot(s, ball, t.line), dd = Math.hypot(parseFloat(q.left) / 100 - x, (parseFloat(q.top) / 100 - y) * 1.15); if (dd < d) { d = dd; b = k; } });
    return b;
  };
  const links: JSX.Element[] = [];
  for (let i = 0; i < 11; i++) for (let k = i + 1; k < 11; k++) {
    const a = men[i], b = men[k]; if (!a || !b) continue;
    const v = ((a.bonds[b.id] ?? 0) + (b.bonds[a.id] ?? 0)) / 2, p = spot(t.slots[i]!, ball, t.line), q = spot(t.slots[k]!, ball, t.line), x1 = parseFloat(p.left), y1 = parseFloat(p.top), x2 = parseFloat(q.left), y2 = parseFloat(q.top);
    if (v < 0.2 || Math.hypot(x1 - x2, y1 - y2) > 42) continue;
    links.push(<path key={a.id + b.id} d={`M${x1} ${y1}L${x2} ${y2}`} stroke="#fff" stroke-opacity={Math.min(0.85, v * 0.9)} stroke-width={1 + v * 4} vector-effect="non-scaling-stroke" stroke-linecap="round" />);
  }
  return (
    <div class="board" ref={box}>
      <svg class="marks" viewBox="0 0 100 100" preserveAspectRatio="none" fill="none" aria-hidden="true">
        <g stroke="rgba(255,255,255,.55)" stroke-width="1.5"><path d="M0 34H100M26 100V84H74V100M40 100V94.5H60V100" vector-effect="non-scaling-stroke" /><ellipse cx="50" cy="34" rx="13" ry="11" vector-effect="non-scaling-stroke" /></g>
        {links}
      </svg>
      {t.slots.map((s, i) => {
        const p = men[i] ?? null, at = drag?.i === i ? { left: `${drag.x * 100}%`, top: `${drag.y * 100}%` } : spot(s, ball, t.line), why = p && bad ? bad(p, i) : null, e = p && energy ? energy(p.id) : p?.energy ?? 1;
        return (
          <button key={i} data-man={p?.id} class={`man ${p && p.id === sel ? 'sel' : ''} ${drag?.over === i || (p && hot === p.id) ? 'drop' : ''} ${why || !p ? 'warn' : ''} ${drag?.i === i ? 'drag' : ''}`} style={at} data-tip={why ?? undefined} aria-label={`${s.pos}, ${p ? `${p.first} ${p.last}` : 'nobody'}, ${ROLES[s.role].name}${why ? `. ${why}` : ''}`}
            onPointerDown={(ev) => { if (!onMove && !onSwap) return; const q = pt(ev), h = spot(s, ball, t.line); dragged.current = false; from.current = { i, ...q, dx: parseFloat(h.left) / 100 - q.x, dy: parseFloat(h.top) / 100 - q.y, moved: false }; ev.currentTarget.setPointerCapture(ev.pointerId); }}
            onPointerMove={(ev) => { const f = from.current; if (!f) return; const q = pt(ev); if (!f.moved && Math.hypot(q.x - f.x, q.y - f.y) * box.current!.offsetWidth < 6) return; f.moved = dragged.current = true; const x = q.x + f.dx, y = q.y + f.dy, off = outside(ev); if (p) onOut?.(off ? { id: p.id, x: ev.clientX, y: ev.clientY, end: false } : null); setDrag({ i: f.i, x, y, over: onSwap && !off ? near(x, y, f.i) : -1 }); }}
            onPointerUp={(ev) => { const f = from.current, d = drag; from.current = null; setDrag(null); if (!f?.moved || !d) return; if (outside(ev)) { if (p) onOut?.({ id: p.id, x: ev.clientX, y: ev.clientY, end: true }); } else if (d.over >= 0) onSwap?.(f.i, d.over); else if (ball) onMove?.(f.i, 0.06 + ((0.88 - d.y) / 0.79) * 0.72, (d.x - 0.07) / 0.86); }}
            onPointerCancel={() => { from.current = null; dragged.current = false; setDrag(null); onOut?.(null); }}
            onClick={() => { if (dragged.current) { dragged.current = false; return; } if (p) onPick(p.id, i); }}>
            <span class="shirt" style={{ background: s.pos === 'GK' ? '#f4c430' : club.colours[0], color: s.pos === 'GK' ? '#0b1026' : inkOn(club.colours[0]), borderColor: s.pos === 'GK' ? '#0b1026' : club.colours[1] }}>{p ? p.num : '?'}</span>
            <span class="nm">{p ? p.last : 'Empty'}</span>
            <span class="rl">{ROLES[s.role].name}</span>
            {p && <span style={{ width: 'calc(var(--shirt) * 0.9)', height: '4px', borderRadius: '2px', background: 'rgba(8,13,32,.6)', overflow: 'hidden' }}><i style={{ display: 'block', height: '100%', width: `${Math.round(e * 100)}%`, background: e > 0.78 ? 'var(--good)' : e > 0.55 ? 'var(--amber)' : 'var(--bad)' }} /></span>}
          </button>
        );
      })}
    </div>
  );
}

type Dial = 'mentality' | 'line' | 'press' | 'counterPress' | 'width' | 'tempo' | 'direct' | 'compact' | 'marking';
const DIALS: Array<{ k: Dial; name: string; lo: string; hi: string; say: (v: number) => string }> = [
  { k: 'mentality', name: 'Mentality', lo: 'Protect what we have', hi: 'Go for it', say: (v) => (v < 0.35 ? 'Few men forward. Hard to break down, slow to threaten.' : v > 0.65 ? 'Bodies in the box, and gaps behind them.' : 'Men go forward when it is on.') },
  { k: 'line', name: 'Defensive line', lo: 'Deep', hi: 'High', say: (v) => (v < 0.35 ? 'Nothing to run in behind, but they get the ball in your half.' : v > 0.65 ? 'Squeezes the pitch. One good pass and they are through.' : 'Holds a middle line.') },
  { k: 'press', name: 'Pressing', lo: 'Stand off', hi: 'Hunt the ball', say: (v) => (v < 0.35 ? 'Saves legs and keeps the shape.' : v > 0.65 ? 'Wins it high. Costs legs: expect tired players late on.' : 'Presses when the ball is there to be won.') },
  { k: 'counterPress', name: 'When we lose it', lo: 'Get back', hi: 'Win it back at once', say: (v) => (v < 0.35 ? 'Everybody drops into shape.' : v > 0.65 ? 'The nearest men swarm the ball for a few seconds.' : 'The nearest man goes, the rest recover.') },
  { k: 'compact', name: 'Distance between players', lo: 'Spread', hi: 'Tight', say: (v) => (v < 0.35 ? 'Covers the whole width. Gaps open between the lines.' : v > 0.65 ? 'No room inside. The far side is free.' : 'A sensible block.') },
  { k: 'marking', name: 'Marking', lo: 'Zones', hi: 'Man for man', say: (v) => (v < 0.35 ? 'They guard spaces and pass men on.' : v > 0.65 ? 'They follow their man, and a clever run can drag them anywhere.' : 'Zones, picking men up near goal.') },
  { k: 'tempo', name: 'Tempo', lo: 'Slow it down', hi: 'Play it quick', say: (v) => (v < 0.35 ? 'Waits for the opening. Lets them get set.' : v > 0.65 ? 'Fewer touches, more mistakes, less time for them.' : 'Reads the moment.') },
  { k: 'direct', name: 'Passing', lo: 'Through the thirds', hi: 'Long and early', say: (v) => (v < 0.35 ? 'Short and patient. Needs men who can pass.' : v > 0.65 ? 'Forward early. Needs someone to win it.' : 'Mixes it.') },
  { k: 'width', name: 'Width with the ball', lo: 'Narrow', hi: 'Touchline to touchline', say: (v) => (v < 0.35 ? 'Close together for quick passes in the middle.' : v > 0.65 ? 'Stretches them, but longer passes are easier to cut out.' : 'Uses the pitch without stretching.') },
];
const FOCUS: Array<[Focus, string]> = [['mixed', 'Anywhere'], ['left', 'Left'], ['centre', 'Middle'], ['right', 'Right']];
const CORNERS: Array<[CornerPlan, string]> = [['near', 'Near post'], ['far', 'Far post'], ['crowd', 'Crowd the keeper'], ['short', 'Short']];

const WITHOUT: Dial[] = ['line', 'press', 'counterPress', 'compact', 'marking'], WITH: Dial[] = ['mentality', 'tempo', 'direct', 'width'];

/** How the side plays, whoever is in it. Side by side on a page of its own, one under the other beside a match. */
export function Levers({ t, set, page }: { t: Tactic; set: (f: (t: Tactic) => void) => void; page?: boolean }): JSX.Element {
  const dials = (ks: Dial[]): JSX.Element[] => DIALS.filter((d) => ks.includes(d.k)).map((d) => <label key={d.k} class="lever"><span class="row between"><b>{d.name}</b></span>
    <input type="range" min="0" max="100" step="5" value={Math.round(t[d.k] * 100)} aria-valuetext={d.say(t[d.k])} onInput={(e) => { const v = Number(e.currentTarget.value) / 100; set((x) => { x[d.k] = v; }); }} />
    <span class="ends"><span>{d.lo}</span><span>{d.hi}</span></span><span class="small mist">{d.say(t[d.k])}</span></label>);
  const box = page ? 'panel' : '';
  return (
    <div class={page ? 'cols three' : 'col'}>
      <section class={box}><h2>With the ball</h2>{dials(WITH)}</section>
      <section class={box}><h2>Without the ball</h2>{dials(WITHOUT)}</section>
      <section class={box}><h2>Focus and set pieces</h2>
        <div class="lever col" style="gap:7px"><b>Attack down</b><Seg label="Attack down" of={FOCUS} value={t.focus} onPick={(k) => set((x) => { x.focus = k; })} /></div>
        <div class="lever col" style="gap:7px"><b>Corners</b><Seg label="Corners" of={CORNERS} value={t.corners} onPick={(k) => set((x) => { x.corners = k; })} /></div>
        <div class="lever col" style="gap:9px"><div class="row" style="gap:0"><label class="check"><input type="checkbox" checked={t.offsideTrap} onChange={(e) => { const v = e.currentTarget.checked; set((x) => { x.offsideTrap = v; }); }} /><span>Offside trap</span></label><Info about="the offside trap" text="The line steps up together. It only takes one man who is slow to read it." /></div>
          <div class="row" style="gap:0"><label class="check"><input type="checkbox" checked={t.wasteTime} onChange={(e) => { const v = e.currentTarget.checked; set((x) => { x.wasteTime = v; }); }} /><span>Waste time</span></label><Info about="wasting time" text="Every restart takes longer. The referee may add it all on again." /></div></div>
      </section>
    </div>
  );
}

/** What each position is asked to do. It belongs to the position, so it stays put when the man in it changes. */
export function Jobs({ t, men, open, onOpen, set }: { t: Tactic; men: Array<Player | null>; open: number; onOpen: (i: number) => void; set: (i: number, r: RoleId) => void }): JSX.Element {
  return (
    <ul class="list jobs">{t.slots.map((s, i) => {
      const p = men[i] ?? null, seen = p && asJudged(W(), p), best = seen && bestRole(seen, s.pos), odd = seen && best && roleFit(seen, best) - roleFit(seen, s.role) > 0.06;
      return <li key={i}><button class="row" aria-expanded={open === i} onClick={() => onOpen(open === i ? -1 : i)}><PosTag pos={s.pos} /><span class="grow" style="min-width:0"><b class="clip" style="display:block;font-weight:620">{ROLES[s.role].name}</b><span class="tiny haze">{p ? p.last : 'Nobody'}{odd && <span class="amber">, better as {ROLES[best].name.toLowerCase()}</span>}</span></span><span class="haze" aria-hidden="true">{open === i ? '▴' : '▾'}</span></button>
        {open === i && p && <div style="padding:8px 0 10px"><RolePick p={p} slot={s} set={(r) => set(i, r)} /></div>}</li>;
    })}</ul>
  );
}

export function RolePick({ p, slot, set }: { p: Player; slot: Slot; set: (r: RoleId) => void }): JSX.Element {
  const seen = asJudged(W(), p), fits = ROLES_FOR[slot.pos].map((r) => ({ r, v: roleFit(seen, r) })), best = Math.max(...fits.map((f) => f.v)), comfy = fitFor(p.pos, slot.pos);
  return (
    <div class="col" style="gap:7px">
      {comfy < 0.8 && <p class="small amber">{comfy < 0.5 ? 'He is lost in this position.' : 'He can do a job here, but it is not his position.'}</p>}
      {fits.map(({ r, v }) => <button key={r} class="btn" style={`display:grid;grid-template-columns:1fr auto;text-align:left;white-space:normal;padding:8px 12px;${slot.role === r ? 'border-color:var(--lamp)' : ''}`} aria-pressed={slot.role === r} onClick={() => set(r)}><span>{ROLES[r].name}<br /><span class="small mist" style="font-weight:450">{ROLES[r].blurb}</span></span><span class="tiny" style={{ color: v > best - 0.015 ? 'var(--good)' : 'var(--haze)' }}>{v > best - 0.015 ? 'Suits him best' : v > best - 0.06 ? 'Suits him' : ''}</span></button>)}
    </div>
  );
}
