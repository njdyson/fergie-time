/** The small pieces every screen is made of. */
import { useEffect, useRef, useState } from 'preact/hooks';
import type { ComponentChildren, JSX } from 'preact';
import type { Pos, RoleId, SkillKey } from '../engine/types.ts';
import type { Club } from '../world/types.ts';
import type { Player } from '../world/player.ts';
import { rate } from '../world/player.ts';
import { clubOfPlayer, money } from '../world/market.ts';
import { ROLES } from '../engine/roles.ts';
import { inkOn } from '../match/pitchview.ts';
import { portrait } from '../world/faces.ts';
import { character, type Staff } from '../world/staff.ts';
import { openClub, openPlayer, W } from './store.ts';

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
export function Face({ p, size = 34, big }: { p: Player; size?: number; big?: boolean }): JSX.Element {
  const src = portrait(p), shirt = clubOfPlayer(W(), p.id)?.colours[0] ?? '#5a6796', cls = big ? 'face big' : 'face', h = Math.round(size * 1.2);
  if (!src) return <svg class={cls} width={size} height={h} viewBox="0 0 50 60" aria-hidden="true"><path d="M4 60c1-12 9-16 21-16s20 4 21 16z" fill={shirt} /><path d="M25 10c8 0 12 6 12 14s-5 17-12 17-12-9-12-17 4-14 12-14z" fill="#8796c9" /></svg>;
  return <img class={cls} key={src} src={src} style={{ backgroundColor: shirt }} width={size} height={h} alt="" loading="lazy" decoding="async" />;
}

/** Somebody on the staff. He wears a dark training top with a hint of the club in it, so nobody takes him for a player. */
export function StaffFace({ s, size = 44 }: { s: Staff; size?: number }): JSX.Element {
  const src = portrait({ face: s.face, age: 60 }), top = `color-mix(in oklab, ${W().clubs.find((c) => c.id === W().me)?.colours[0] ?? '#5a6796'} 30%, #0d1430)`, h = Math.round(size * 1.2);
  if (!src) return <svg class="face" width={size} height={h} viewBox="0 0 50 60" aria-hidden="true"><path d="M4 60c1-12 9-16 21-16s20 4 21 16z" fill={top} /><path d="M25 10c8 0 12 6 12 14s-5 17-12 17-12-9-12-17 4-14 12-14z" fill="#8796c9" /></svg>;
  return <img class="face" key={src} src={src} style={{ backgroundColor: top }} width={size} height={h} alt="" title={character(s)} decoding="async" />;
}

export const PosTag = ({ pos, off }: { pos: Pos; off?: boolean }): JSX.Element => <span class={`pos ${off ? 'off' : ''}`}>{pos}</span>;
export function Pips({ form }: { form: string }): JSX.Element {
  if (!form) return <span class="haze small">No games yet</span>;
  return <span class="pips" aria-label={`Form ${form.slice(-5)}`}>{[...form.slice(-5)].map((x, i) => <i key={i} class={`pip ${x}`} style="font-style:normal">{x}</i>)}</span>;
}
export const Rate = ({ v }: { v: number }): JSX.Element => !v ? <span class="haze">-</span> : <span class={`rate ${v >= 8 ? 'top' : v >= 7.2 ? 'hi' : v < 6 ? 'lo' : ''}`}>{v.toFixed(1)}</span>;
export function Meter({ v, colour, label }: { v: number; colour?: string; label: string }): JSX.Element {
  const c = colour ?? (v > 0.66 ? 'var(--good)' : v > 0.4 ? 'var(--amber)' : 'var(--bad)');
  return <div class="meter" role="img" aria-label={`${label} ${Math.round(v * 100)} percent`} title={`${label} ${Math.round(v * 100)}%`}><i style={{ width: `${Math.round(v * 100)}%`, background: c }} /></div>;
}
export const PlayerLink = ({ p, full }: { p: Player; full?: boolean }): JSX.Element => <button class="link" onClick={(e) => { e.stopPropagation(); openPlayer(p.id); }}>{full ? `${p.first} ${p.last}` : p.last}</button>;
export const ClubLink = ({ c }: { c: Club }): JSX.Element => <button class="link" onClick={(e) => { e.stopPropagation(); openClub(c.id); }}>{c.name}</button>;

export function Tabs({ of, value, onPick }: { of: Array<[string, string, number?]>; value: string; onPick: (k: string) => void }): JSX.Element {
  return <div class="subnav" role="tablist">{of.map(([k, l, n]) => <button key={k} role="tab" aria-selected={k === value} onClick={() => onPick(k)}>{l}{n ? <span class="dot">{n}</span> : null}</button>)}</div>;
}
export function Seg<T extends string>({ of, value, onPick, label }: { of: Array<[T, string]>; value: T; onPick: (k: T) => void; label: string }): JSX.Element {
  return <div class="seg" role="group" aria-label={label}>{of.map(([k, l]) => <button key={k} aria-pressed={k === value} onClick={() => onPick(k)}>{l}</button>)}</div>;
}
export function Dialog({ title, children, onClose }: { title: string; children: ComponentChildren; onClose: () => void }): JSX.Element {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const was = document.activeElement as HTMLElement | null;
    ref.current?.querySelector<HTMLElement>('input, button.main, button')?.focus();
    const k = (e: KeyboardEvent): void => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } };
    window.addEventListener('keydown', k, true);
    return () => { window.removeEventListener('keydown', k, true); was?.focus?.(); };
  }, []);
  return <><div class="veil" style="z-index:50" onClick={onClose} /><div class="dialog col" role="dialog" aria-modal="true" aria-label={title} ref={ref}><h2>{title}</h2>{children}</div></>;
}

export type Sorter<T> = { key: string; label: string; r?: boolean; hide?: boolean; get: (x: T) => number | string };
/** Column sorting shared by the big tables. */
export function useSort<T>(rows: T[], cols: Sorter<T>[], first: string, down = true): { rows: T[]; head: (c: Sorter<T>) => JSX.Element } {
  const [s, set] = useState({ k: first, down });
  const c = cols.find((x) => x.key === s.k) ?? cols[0]!;
  const out = [...rows].sort((a, b) => { const x = c.get(a), y = c.get(b), v = typeof x === 'string' ? x.localeCompare(y as string) : x - (y as number); return s.down ? -v : v; });
  return { rows: out, head: (x) => <th key={x.key} class={`${x.r ? 'r' : ''} ${x.hide ? 'hide-s' : ''}`} aria-sort={s.k === x.key ? (s.down ? 'descending' : 'ascending') : undefined}><button onClick={() => set({ k: x.key, down: s.k === x.key ? !s.down : typeof x.get(rows[0] ?? ({} as T)) !== 'string' })}>{x.label}{s.k === x.key ? (s.down ? ' ▾' : ' ▴') : ''}</button></th> };
}

// ── Knowing a player ────────────────────────────────────────────────────────

/** What we think a number is. The less we know him, the wider and the less centred the guess. */
export function guess(p: Player, k: SkillKey | 'level' | 'ceiling'): { lo: number; hi: number; mid: number } {
  const v = k === 'level' ? rate(p) : k === 'ceiling' ? p.ceiling : p.skills[k];
  const w = Math.max(0, 1 - p.known / 0.95) * (k === 'level' ? 0.1 : k === 'ceiling' ? 0.17 : 0.24) + (k === 'ceiling' && p.age < 24 ? 0.03 : 0);
  if (w < 0.012) return { lo: v, hi: v, mid: v };
  const lean = ((hash(p.id + k) % 1000) / 1000 - 0.5) * 0.8;
  const mid = Math.min(0.99, Math.max(0.01, v + lean * w));
  return { lo: Math.max(0.01, mid - w * 0.6), hi: Math.min(0.99, mid + w * 0.6), mid };
}
export function Level({ p }: { p: Player }): JSX.Element {
  W(); // redraw when the world changes: the player object itself stays the same
  const g = guess(p, 'level'), a = Math.round(g.lo * 100), b = Math.round(g.hi * 100);
  return <span class="num nowrap">{b - a < 2 ? <b>{Math.round(g.mid * 100)}</b> : <span class="mist" title="We have not seen enough of him to be sure">{a} to {b}</span>}</span>;
}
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
export const SKILL_NAME: Record<SkillKey, string> = {
  pace: 'Top speed', accel: 'Quickness', agility: 'Agility', strength: 'Strength', stamina: 'Stamina', jumping: 'Leap', passing: 'Passing', technique: 'Touch', dribbling: 'Dribbling', finishing: 'Finishing', longShots: 'Long shots', crossing: 'Crossing', heading: 'Heading', tackling: 'Tackling', marking: 'Marking',
  vision: 'Vision', anticipation: 'Reading the game', positioning: 'Positioning', concentration: 'Concentration', reflexes: 'Reflexes', handling: 'Handling', command: 'Command of the box', oneOnOne: 'One on ones', kicking: 'Kicking',
};
export const chip = (c: Club): { background: string; color: string } => ({ background: c.colours[0], color: inkOn(c.colours[0]) });
export const plural = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;
export const list = (xs: string[]): string => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
export const DAY = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });

/** Is he up to it today? One word and why. */
export function status(p: Player): { text: string; tone: 'bad' | 'warn' | 'good' | '' } | null {
  if (p.injury > 0) return { text: `Injured, ${plural(Math.ceil(p.injury), 'week')}`, tone: 'bad' };
  if (p.ban > 0) return { text: `Banned, ${plural(p.ban, 'match', 'matches')}`, tone: 'bad' };
  if (p.unhappy) return { text: 'Unhappy', tone: 'warn' };
  if (p.energy < 0.72) return { text: 'Tired', tone: 'warn' };
  return null;
}
