/**
 * Picking the side. Pressing a player only ever shows him. Changing the side
 * takes a drag, or the swap button and then the man he changes places with.
 * The instructions belong to the positions, so changing the men leaves them alone.
 */
import { useEffect, useRef, useState } from 'preact/hooks';
import type { JSX } from 'preact';
import { act, me, openPlayer, say, W } from './store.ts';
import { Bars, Face, Meter, PosTag, Seg, status } from './kit.tsx';
import { Info } from './hint.tsx';
import { Board, Jobs, Levers, moveSlot } from './tactics.tsx';
import { available, bestRole, pickBench, pickEleven, squadOf, trade, useIn } from '../world/brains.ts';
import { assistantOf, trustOf } from '../world/staff.ts';
import { atHome, FORMATIONS, makeTactic } from '../engine/roles.ts';
import { SCHOOLS } from '../world/clubs.ts';
import type { Player } from '../world/player.ts';
import { asJudged } from '../world/repute.ts';
import type { Pos, Tactic } from '../engine/types.ts';

const trouble = (p: Player, pos: Pos): string | null => (!available(p) ? status(p)!.text : p.energy < 0.6 ? 'Very tired' : atHome(p, pos) < 0.5 ? 'Out of position' : null);
const change = (f: (t: Tactic) => void): void => { act((w) => { f(w.clubs.find((k) => k.id === w.me)!.tactic); }); };
/** The player drawn at this point of the screen. */
const manAt = (x: number, y: number): string | null => { for (const el of document.elementsFromPoint(x, y)) { const id = el.closest<HTMLElement>('[data-man]')?.dataset.man; if (id) return id; } return null; };
const DRAG = 6;

interface Carry { id: string; x: number; y: number; over: string | null }

export function Selection(): JSX.Element {
  const w = W(), c = me(), t = c.tactic, [ball, setBall] = useState(true), [open, setOpen] = useState(-1), [moving, setMoving] = useState<string | null>(null), [carry, setCarry] = useState<Carry | null>(null), dragged = useRef(false), stop = useRef<() => void>(() => undefined), pitch = useRef<HTMLElement>(null);
  const men = c.xi.map((id) => w.players[id] ?? null), mover = moving ? w.players[moving] ?? null : null, from = moving ? c.xi.indexOf(moving) : -1;
  const bench = c.bench.map((id) => w.players[id]!).filter(Boolean), rest = squadOf(w, c).filter((p) => !c.xi.includes(p.id) && !c.bench.includes(p.id)).sort((a, b) => useIn(asJudged(w, b), b.pos[0]!) - useIn(asJudged(w, a), a.pos[0]!));
  useEffect(() => () => stop.current(), []);
  useEffect(() => {
    if (!moving) return undefined;
    const k = (e: KeyboardEvent): void => { if (e.key === 'Escape') setMoving(null); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [moving]);

  const out = (id: string): boolean => !c.xi.includes(id) && !c.bench.includes(id);
  const canSwap = (a: string, b: string | null): b is string => !!b && a !== b && !(out(a) && out(b));
  const swap = (a: string, b: string): void => { act(() => trade(c, a, b)); setMoving(null); };
  const press = (id: string): void => {
    if (!moving) { openPlayer(id); return; }
    if (canSwap(moving, id)) swap(moving, id);
    else if (id === moving) setMoving(null);
    else say('Both of them are left out. Choose somebody on the pitch or the bench.', true);
  };
  const start = (id: string): void => {
    if (moving) { press(id); return; }
    setMoving(id);
    // on a phone the pitch is a long way above the bench
    if (pitch.current && pitch.current.getBoundingClientRect().top < 0) pitch.current.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  };

  /** Pick a row up. A finger on the row itself scrolls the page, so it has to start on the button. */
  const lift = (e: PointerEvent, id: string): void => {
    dragged.current = false;
    if (e.button !== 0 || (e.pointerType === 'touch' && !(e.target as HTMLElement).closest('.swap'))) return;
    const x0 = e.clientX, y0 = e.clientY, over = (v: PointerEvent): string | null => { const q = manAt(v.clientX, v.clientY); return canSwap(id, q) ? q : null; };
    const move = (v: PointerEvent): void => { if (v.pointerId !== e.pointerId || (!dragged.current && Math.hypot(v.clientX - x0, v.clientY - y0) < DRAG)) return; dragged.current = true; setCarry({ id, x: v.clientX, y: v.clientY, over: over(v) }); };
    const end = (v: PointerEvent): void => { if (v.pointerId !== e.pointerId) return; stop.current(); if (!dragged.current || v.type === 'pointercancel') return; const q = over(v); if (q) swap(id, q); };
    stop.current();
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', end); window.addEventListener('pointercancel', end);
    stop.current = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', end); window.removeEventListener('pointercancel', end); setCarry(null); stop.current = () => undefined; };
  };
  /** A man dragged off the pitch, perhaps on to somebody on the bench. */
  const off = (at: { id: string; x: number; y: number; end: boolean } | null): void => {
    if (!at) { setCarry(null); return; }
    const q = manAt(at.x, at.y), over = canSwap(at.id, q) && !c.xi.includes(q) ? q : null;
    setCarry(at.end ? null : { id: at.id, x: at.x, y: at.y, over });
    if (at.end && over) swap(at.id, over);
  };

  const form = (f: string): void => act(() => { const { name: _n, slots: _s, ...style } = c.tactic; c.tactic = { ...makeTactic(f), ...style }; w.standIns = null; const ids = pickEleven(c.xi.map((id) => w.players[id]!).filter(Boolean).map((p) => asJudged(w, p)), c.tactic.slots); c.xi = ids.length === 11 ? ids : c.xi; c.tactic.slots.forEach((s, i) => { const p = w.players[c.xi[i]!]; if (p) s.role = bestRole(asJudged(w, p), s.pos); }); });
  const auto = (): void => { act(() => { const sq = squadOf(w, c).map((p) => asJudged(w, p, trustOf(assistantOf(w)))); c.xi = pickEleven(sq, c.tactic.slots); c.bench = pickBench(sq, c.xi); w.standIns = null; }); setMoving(null); say(`${assistantOf(w).name} has picked the strongest side available. Your instructions are as you left them.`); };
  const row = (p: Player): JSX.Element => {
    const s = status(p);
    return <li key={p.id} data-man={p.id} class={`squaddie ${moving === p.id ? 'sel' : ''} ${carry?.over === p.id ? 'hot' : ''}`} onPointerDown={(e) => lift(e, p.id)} onDragStart={(e) => e.preventDefault()} onClickCapture={(e) => { if (dragged.current) { dragged.current = false; e.stopPropagation(); e.preventDefault(); } }}>
      <button class="row" onClick={() => press(p.id)}><span class="no mist">{p.num}</span><Face p={p} size={36} /><PosTag pos={p.pos[0]!} off={from >= 0 && atHome(p, t.slots[from]!.pos) < 0.6} /><span class="grow named" style="min-width:0"><b style="font-weight:620">{p.last}</b>{s && <span class={`tiny ${s.tone}`}>{s.text}</span>}</span><span class="energy" style="width:38px"><Meter v={p.energy} label="Energy" /></span><Bars p={p} /></button>
      <button class="swap" aria-label={`Swap ${p.last}`} data-tip="Swap: press, then choose who he changes places with, or drag" aria-pressed={moving === p.id} onClick={() => start(p.id)}><svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 16V4M3 7l3-3 3 3M14 4v12M11 13l3 3 3-3" /></svg></button></li>;
  };
  return (
    <div class="cols side">
      <section class="panel lit col" ref={pitch} style="scroll-margin-top:70px">
        <div class="row between wrap shape"><label class="row"><span class="mist small">Shape</span><select class="slim" aria-label="Shape" value={FORMATIONS[t.name] ? t.name : ''} onChange={(e) => { if (e.currentTarget.value) form(e.currentTarget.value); }}>{!FORMATIONS[t.name] && <option value="">{t.name}, your own</option>}{Object.keys(FORMATIONS).map((f) => <option key={f}>{f}</option>)}</select></label>
          <Seg label="Show the shape" of={[['on', 'With the ball'], ['off', 'Without it']]} value={ball ? 'on' : 'off'} onPick={(k) => setBall(k === 'on')} /><Info about="the pitch" text={'Press a player for his profile.\nDrag him to change the shape, or on to somebody else to swap them.\nWhite lines join players who know each other\'s game.'} /></div>
        {mover && <div class="swapping" role="status"><span>Who changes places with <b>{mover.last}</b>?</span><button class="btn small" onClick={() => setMoving(null)}>Cancel</button></div>}
        <Board t={t} men={men} club={c} ball={ball} sel={moving ?? men[open]?.id ?? null} onPick={press} bad={(p, i) => trouble(p, t.slots[i]!.pos)} hot={carry?.over} onOut={off}
          fixed={!!moving} onMove={(i, x, y) => { const err = act(() => moveSlot(c.tactic, i, x, y, men[i] ?? undefined)); if (err) say(err, true); }} onSwap={(a, b) => { if (men[a] && men[b]) swap(men[a]!.id, men[b]!.id); }} />
      </section>
      <section class="panel">
        <header><h2>Bench<Info about="swapping players" text="To swap a player, drag him, or press his arrows and then the man he changes places with." /></h2><button class="btn small" onClick={auto}>Assistant Picks</button></header>
        <ul class="list" style="--pad:4px">{bench.map(row)}</ul>
        {rest.length > 0 && <><h3 class="mist" style="margin:14px 0 2px">Left out</h3><ul class="list">{rest.map(row)}</ul></>}
      </section>
      <section class="panel">
        <header><h2>Instructions<Info about="instructions" text="These belong to the position. Whoever plays there follows them, until you change them here." /></h2></header>
        <Jobs t={t} men={men} open={open} onOpen={setOpen} set={(i, r) => change((x) => { x.slots[i]!.role = r; })} />
      </section>
      {carry && <div class="ghost" style={{ left: `${carry.x}px`, top: `${carry.y}px` }}>{w.players[carry.id]?.last}</div>}
    </div>
  );
}

const PLAIN: Partial<Tactic> = { mentality: 0.5, line: 0.5, press: 0.5, counterPress: 0.5, width: 0.5, tempo: 0.5, direct: 0.5, compact: 0.5, marking: 0.5, focus: 'mixed' };
/** How we play, whoever is picked. */
export function Style(): JSX.Element {
  return (
    <div class="stack">
      <section class="panel"><label class="field" style="max-width:420px"><span>Start from a style</span><select value="" onChange={(e) => { const s = SCHOOLS[e.currentTarget.value]; if (s) { change((x) => { Object.assign(x, PLAIN, s.t); }); say(`${s.name}: a side that ${s.say}.`); } e.currentTarget.value = ''; }}><option value="">Choose one, then make it yours</option>{Object.entries(SCHOOLS).map(([k, s]) => <option key={k} value={k}>{s.name}</option>)}</select></label></section>
      <Levers t={me().tactic} set={change} page />
    </div>
  );
}
