/** The small pieces every screen is made of. */
import { useEffect, useRef, useState } from 'preact/hooks';
import type { ComponentChildren, JSX } from 'preact';
import type { Pos, RoleId } from '../engine/types.ts';
import type { Club } from '../world/types.ts';
import type { Player } from '../world/player.ts';
import { guess } from '../world/player.ts';
import { clubOfPlayer, money } from '../world/market.ts';
import { BROAD, scoresOf, type Broad } from '../world/numbers.ts';
import { ROLES } from '../engine/roles.ts';
import { inkOn } from '../match/pitchview.ts';
import { playsAt, type Side } from '../world/plays.ts';
import type { Group } from '../world/style.ts';
import { portrait, staffPortrait } from '../world/faces.ts';
import { type Staff } from '../world/staff.ts';
import { character } from '../world/manners.ts';
import { openClub, openPlayer, W } from './store.ts';
import { fresh, TIRED } from '../world/fresh.ts';

export { money };

const hash = (s: string): number => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };

/** Badges are cut from a handful of shapes and the club's own colours. */
export function Crest({ club, size = 34 }: { club: Pick<Club, 'id' | 'short' | 'colours'>; size?: number }): JSX.Element {
  const [a, b] = club.colours, h = hash(club.id), shape = h % 4, cut = (h >> 3) % 5;
  const outline = ['M32 3 58 11v21c0 15-11 24-26 29C17 56 6 47 6 32V11z', 'M32 3a29 29 0 1 0 0 58 29 29 0 0 0 0-58z', 'M7 6h50v30c0 13-11 20-25 25C18 56 7 49 7 36z', 'M32 2 59 18v28L32 62 5 46V18z'][shape]!;
  const band = [<rect key="b" x="25" y="0" width="14" height="64" fill={b} />, <path key="b" d="M0 44 64 12v16L0 60z" fill={b} />, <rect key="b" x="0" y="0" width="32" height="64" fill={b} />, <path key="b" d="M0 0h64v22H0z" fill={b} />, <path key="b" d="M10 0h11v64H10zM32 0h11v64H32zM54 0h10v64H54z" fill={b} />][cut]!;
  return (
    <svg class="crest" width={size} height={size} viewBox="0 0 64 64" role="img" aria-label={club.short}>
      <defs><clipPath id={`k${club.id}`}><path d={outline} /></clipPath></defs>
      <g clip-path={`url(#k${club.id})`}><path d={outline} fill={a} />{band}<rect x="0" y="22" width="64" height="21" fill="#0b1026" opacity="0.88" /></g>
      <path d={outline} fill="none" stroke="#f3f6ff" stroke-width="2.4" />
      <text x="32" y="38" text-anchor="middle" font-size="15.5" font-weight="800" fill="#fff" font-family="Archivo Variable" textLength="37" lengthAdjust="spacingAndGlyphs">{club.short}</text>
    </svg>
  );
}

/** His portrait. The shirt in the picture is see-through, so his club's colour behind it is the shirt he wears. */
export function Face({ p, size = 34, big, club }: { p: Player; size?: number; big?: boolean; /** whose shirt, for somebody not on any club's books yet */ club?: Club }): JSX.Element {
  const src = portrait(p), shirt = (club ?? clubOfPlayer(W(), p.id))?.colours[0] ?? '#5a6796', cls = big ? 'face big' : 'face', h = Math.round(size * 1.2);
  if (!src) return <svg class={cls} width={size} height={h} viewBox="0 0 50 60" aria-hidden="true"><path d="M4 60c1-12 9-16 21-16s20 4 21 16z" fill={shirt} /><path d="M25 10c8 0 12 6 12 14s-5 17-12 17-12-9-12-17 4-14 12-14z" fill="#8796c9" /></svg>;
  return <img class={cls} key={src} src={src} style={{ backgroundColor: shirt }} width={size} height={h} alt="" loading="lazy" decoding="async" />;
}

/** Somebody on the staff. He wears a dark training top with a hint of the club in it, so nobody takes him for a player. */
export function StaffFace({ s, size = 44, club, plain }: { s: Staff; size?: number; club?: Club; /** without a word about him */ plain?: boolean }): JSX.Element {
  const top = `color-mix(in oklab, ${(club ?? W().clubs.find((c) => c.id === W().me))?.colours[0] ?? '#5a6796'} 30%, #0d1430)`;
  return <img class="face" key={s.face} src={staffPortrait(s.face)} style={{ backgroundColor: top }} width={size} height={Math.round(size * 1.2)} alt="" data-tip={plain ? undefined : character(s)} decoding="async" />;
}

export const PosTag = ({ pos, off }: { pos: Pos; off?: boolean }): JSX.Element => <span class={`pos ${off ? 'off' : ''}`}>{pos}</span>;
/** His own position, and the one that answers the question when that is another. */
export function PlayTags({ p, g, side }: { p: Player; g: Group | ''; side: Side }): JSX.Element {
  const as = g || side ? playsAt(p, g, side) : undefined;
  return <>{[p.pos[0]!, ...(as && as !== p.pos[0] ? [as] : [])].map((x, i) => <div key={x} style="margin-top:3px"><PosTag pos={x} off={i > 0} /></div>)}</>;
}
/** Opens the rest of the filters where there is no room to have them all on show. */
export const MoreFilters = ({ on, open, set, slim }: { /** how many are in use */ on: number; open: boolean; set: (v: boolean) => void; /** a picture in place of the word */ slim?: boolean }): JSX.Element => <button class="btn" aria-label={slim ? `Filters${on ? `, ${on} in use` : ''}` : undefined} style={slim ? 'padding:0 11px' : undefined} aria-expanded={open} onClick={() => set(!open)}>{slim ? <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M3 6h18M6.5 12h11M10 18h4" /></svg> : 'Filters'}{on ? slim ? <b class="num">{on}</b> : ` (${on})` : ''}</button>;
/** The number on his back. */
export const Num = ({ p }: { p: { num: number } }): JSX.Element => <span class="shirtno" data-tip="Squad number">{p.num}</span>;
export function Pips({ form }: { form: string }): JSX.Element {
  if (!form) return <span class="haze small">No games yet</span>;
  return <span class="pips" aria-label={`Form ${form.slice(-5)}`}>{[...form.slice(-5)].map((x, i) => <i key={i} class={`pip ${x}`} style="font-style:normal">{x}</i>)}</span>;
}
export const Rate = ({ v }: { v: number }): JSX.Element => !v ? <span class="haze">-</span> : <span class={`rate ${v >= 8 ? 'top' : v >= 7.2 ? 'hi' : v < 6 ? 'lo' : ''}`}>{v.toFixed(1)}</span>;
export function Meter({ v, colour, label }: { v: number; colour?: string; label: string }): JSX.Element {
  const c = colour ?? `var(--${fresh(v)})`;
  return <div class="meter" role="img" aria-label={`${label} ${Math.round(v * 100)} percent`} data-tip={`${label} ${Math.round(v * 100)}%`}><i style={{ width: `${Math.round(v * 100)}%`, background: c }} /></div>;
}
export const PlayerLink = ({ p, full }: { p: Player; full?: boolean }): JSX.Element => <button class="link" onClick={(e) => { e.stopPropagation(); openPlayer(p.id); }}>{full ? `${p.first} ${p.last}` : p.last}</button>;
export const ClubLink = ({ c }: { c: Club }): JSX.Element => <button class="link" onClick={(e) => { e.stopPropagation(); openClub(c.id); }}>{c.name}</button>;

export function Tabs({ of, value, onPick, off = [] }: { of: Array<[string, string, number?]>; value: string; onPick: (k: string) => void; /** not open yet */ off?: string[] }): JSX.Element {
  const row = useRef<HTMLDivElement>(null);
  // there may be more of them than a phone can show, so the one you are on is kept in sight
  useEffect(() => { const el = row.current, on = el?.querySelector<HTMLElement>('[aria-selected="true"]'); if (el && on && el.scrollWidth > el.clientWidth) el.scrollLeft = on.offsetLeft - el.offsetLeft - (el.clientWidth - on.offsetWidth) / 2; }, [value, of.length]);
  return <div class="subnav" role="tablist" ref={row}>{of.map(([k, l, n]) => <button key={k} role="tab" aria-selected={k === value} disabled={off.includes(k)} onClick={() => onPick(k)}>{l}{n ? <span class="dot">{n}</span> : null}</button>)}</div>;
}
export function Seg<T extends string>({ of, value, onPick, label }: { of: Array<[T, string]>; value: T; onPick: (k: T) => void; label: string }): JSX.Element {
  return <div class="seg" role="group" aria-label={label}>{of.map(([k, l]) => <button key={k} aria-pressed={k === value} onClick={() => onPick(k)}>{l}</button>)}</div>;
}
export function Dialog({ title, children, onClose, wide }: { title: string; children: ComponentChildren; onClose: () => void; wide?: boolean }): JSX.Element {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const was = document.activeElement as HTMLElement | null;
    ref.current?.querySelector<HTMLElement>('input, button.main, button')?.focus();
    const k = (e: KeyboardEvent): void => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } };
    window.addEventListener('keydown', k, true);
    return () => { window.removeEventListener('keydown', k, true); was?.focus?.(); };
  }, []);
  return <><div class="veil" style="z-index:50" onClick={onClose} /><div class={`dialog col ${wide ? 'wide' : ''}`} role="dialog" aria-modal="true" aria-label={title} ref={ref}><h2>{title}</h2>{children}</div></>;
}

export type Sorter<T> = { key: string; label: string; r?: boolean; hide?: boolean; get: (x: T) => number | string };
const LONG: Record<string, string> = { num: 'Number', pos: 'Position', att: 'Attacking', pas: 'Passing', def: 'Defending', phy: 'Physical' };
/** Column sorting shared by the big tables. */
export function useSort<T>(rows: T[], cols: Sorter<T>[], first: string, down = true): { rows: T[]; head: (c: Sorter<T>) => JSX.Element; by: JSX.Element } {
  const [s, set] = useState({ k: first, down });
  const c = cols.find((x) => x.key === s.k) ?? cols[0]!;
  const out = [...rows].sort((a, b) => { const x = c.get(a), y = c.get(b), v = typeof x === 'string' ? x.localeCompare(y as string) : x - (y as number); return s.down ? -v : v; });
  // a phone hides most of the headings, so there it is a list to choose from
  const by = <label class="field sortby hide-l" style="flex:1 1 150px"><span>Sort by</span><select value={s.k} onChange={(e) => { const k = e.currentTarget.value, x = cols.find((y) => y.key === k)!; set({ k, down: typeof x.get(rows[0] ?? ({} as T)) !== 'string' }); }}>{cols.map((x) => <option key={x.key} value={x.key}>{LONG[x.key] ?? x.label}</option>)}</select></label>;
  return { rows: out, by, head: (x) => <th key={x.key} class={`${x.r ? 'r' : ''} ${x.hide ? 'hide-s' : ''}`} aria-sort={s.k === x.key ? (s.down ? 'descending' : 'ascending') : undefined}><button data-tip={LONG[x.key] === x.label ? undefined : LONG[x.key]} onClick={() => set({ k: x.key, down: s.k === x.key ? !s.down : typeof x.get(rows[0] ?? ({} as T)) !== 'string' })}>{x.label}{s.k === x.key ? (s.down ? ' ▾' : ' ▴') : ''}</button></th> };
}

// ── Knowing a player ────────────────────────────────────────────────────────

/** The scores a man is given, in order. A keeper has two. */
const KINDS: Array<[Broad, string]> = [['att', 'Att'], ['pas', 'Pas'], ['def', 'Def'], ['phy', 'Phy']];
const broadOf = (p: Player): Array<{ k: string; name: string; v: number | undefined }> => { const s = scoresOf(W(), p.id), gk = p.pos[0] === 'GK'; return KINDS.filter(([k]) => !gk || k === 'pas' || k === 'def').map(([k, short]) => ({ k: gk && k === 'def' ? 'Gk' : short, name: BROAD[gk && k === 'def' ? 'gk' : k].name, v: s?.at[gk && k === 'def' ? 'gk' : k] })); };
/** His scores small enough for a line in a list, as words and numbers. */
export function Glance({ p, cls = '' }: { p: Player; cls?: string }): JSX.Element {
  const b = broadOf(p);
  return <span class={`tiny num nowrap ${cls}`}>{b.some((x) => x.v !== undefined) ? b.map((x) => <span key={x.k} style="margin-right:7px" data-tip={x.name}><span class="haze">{x.k}</span> <b>{x.v ?? '-'}</b></span>) : <span class="haze">Not seen enough</span>}</span>;
}
/** And as four small bars, for where there is no room for numbers. */
export function Bars({ p }: { p: Player }): JSX.Element {
  const b = broadOf(p), said = b.every((x) => x.v === undefined) ? 'Not seen enough to say' : b.map((x) => `${x.name} ${x.v ?? 'not known'}`).join(', ');
  return <span role="img" aria-label={said} data-tip={said} style="display:inline-flex;gap:3px;align-items:flex-end;justify-content:flex-end;height:22px;width:33px;flex:none">{b.map((x) => <i key={x.k} style={`width:6px;height:22px;border-radius:2px;background:linear-gradient(0deg, var(--us) ${x.v ?? 0}%, var(--seat) ${x.v ?? 0}%)`} />)}</span>;
}
/** Columns for the big tables. A keeper's goalkeeping goes under Defending. */
export function broadCols<T>(of: (x: T) => Player): Sorter<T>[] {
  return KINDS.map(([k, label]) => ({ key: k, label, r: true, hide: true, get: (x: T) => { const p = of(x), at = scoresOf(W(), p.id)?.at; return (k === 'def' ? at?.gk ?? at?.def : at?.[k]) ?? -1; } }));
}
export function BroadCells({ p }: { p: Player }): JSX.Element {
  const at = scoresOf(W(), p.id)?.at;
  return <>{KINDS.map(([k]) => { const v = k === 'def' ? at?.gk ?? at?.def : at?.[k]; return <td key={k} class="r num hide-s">{v ?? <span class="haze">-</span>}</td>; })}</>;
}
export const BROAD_NOTE = 'Att | attacking\nPas | passing\nDef | defending, or goalkeeping for a goalkeeper\nPhy | physical\nEach is an average of his match figures beside others in his position, where 50 is ordinary.';
/** How a coach would put his future. */
export function promise(p: Player): string {
  const g = guess(p, 'ceiling'), now = guess(p, 'level').mid, gap = g.mid - now;
  if (p.age >= 29) return p.age >= 32 ? 'Making the most of what is left' : 'At his peak';
  if (g.mid > 0.83) return 'Could be one of the very best';
  if (gap > 0.13) return 'A long way to go, and worth the wait';
  if (gap > 0.07) return 'Plenty more to come';
  if (gap > 0.03) return 'A little more to come';
  return 'About as good as he will get';
}

export const ROLE_NAME = (r: RoleId): string => ROLES[r].name;
export const ROLE_SAY = (r: RoleId): string => ROLES[r].blurb;
export { SKILL_NAME } from '../world/player.ts';
export const chip = (c: Club): { background: string; color: string } => ({ background: c.colours[0], color: inkOn(c.colours[0]) });
export const plural = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;
export const list = (xs: string[]): string => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
export const DAY = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });

/** Is he up to it today? One word and why. */
export function status(p: Player): { text: string; tone: 'bad' | 'warn' | 'good' | '' } | null {
  if (p.injury > 0) return { text: `Injured, ${plural(Math.ceil(p.injury), 'week')}`, tone: 'bad' };
  if (p.ban > 0) return { text: `Banned, ${plural(p.ban, 'match', 'matches')}`, tone: 'bad' };
  if (p.unhappy) return { text: 'Unhappy', tone: 'warn' };
  if (p.energy < TIRED) return { text: 'Tired', tone: 'warn' };
  return null;
}
