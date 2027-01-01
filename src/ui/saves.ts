/**
 * Keeping a career safe. Everything is written to this device first; if you are
 * signed in it goes to the server as well. Any failure is reported, never swallowed.
 */
import { firstGoes } from '../world/growing.ts';
import { firstWord } from '../world/repute.ts';
import { signal } from '@preact/signals';
import type { World } from '../world/types.ts';
import { dealFaces } from '../world/faces.ts';
import { fillStaff } from '../world/staff.ts';
import { openBackroom } from '../world/backroom.ts';
import { oldPrices } from '../world/market.ts';
import { clubOf } from '../world/brains.ts';
import { place, seasonName } from '../world/season.ts';
import type { Tin } from './cupboard.ts';
import { dateOf } from '../world/season.ts';
import { furthest, lineOf, mayReplace, type Line } from './copies.ts';

export interface Slot { id: string; manager: string; club: string; colours: [string, string]; short: string; season: string; line: string; savedAt: number }
/** a career on this device, with what it knows of the server's copy */
export type Kept = Slot & Line;
type Row = Kept & { data: Uint8Array };

export type SaveState = { kind: 'idle' } | { kind: 'saving' } | { kind: 'saved'; at: number; cloud: boolean } | { kind: 'failed'; why: string };
export const saveState = signal<SaveState>({ kind: 'idle' });
export const account = signal<string | null>(localStorage.getItem('ft-account'));

// ── Packing ─────────────────────────────────────────────────────────────────

export async function squeeze(data: Uint8Array<ArrayBuffer>, how: 'zip' | 'unzip'): Promise<Uint8Array<ArrayBuffer>> {
  const s = how === 'zip' ? new CompressionStream('gzip') : new DecompressionStream('gzip');
  return new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(s)).arrayBuffer());
}
/** A save file also carries the film; the copies kept here and on the server do not, because film is kept beside them. */
export async function pack(w: World, film?: Tin[]): Promise<Uint8Array<ArrayBuffer>> { return squeeze(new TextEncoder().encode(JSON.stringify({ app: 'fergie-time', format: 2, world: w, film: film?.map((t) => ({ card: t.card, data: text(t.data) })) })), 'zip'); }
const text = (b: Uint8Array): string => { let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(s); };
const bytes = (s: string): Uint8Array<ArrayBuffer> => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
export async function unpack(data: Uint8Array): Promise<World> { return (await unpackFile(data)).world; }
export async function unpackFile(data: Uint8Array): Promise<{ world: World; film: Tin[] }> {
  const copy = new Uint8Array(data.byteLength); copy.set(data);
  let o: { app?: string; format?: number; world?: World; film?: Array<{ card: Tin['card']; data: string }> };
  try { o = JSON.parse(new TextDecoder().decode(await squeeze(copy, 'unzip'))) as typeof o; } catch { throw new Error('This is not a Fergie Time save, or the file is damaged.'); }
  if (o.app !== 'fergie-time' || !o.world) throw new Error('This is not a Fergie Time save.');
  if (o.format !== 2) throw new Error(`This save is from another version of the game (format ${o.format}).`);
  dealFaces(o.world);
  fillStaff(o.world);
  openBackroom(o.world);
  oldPrices(o.world);
  if (Object.values(o.world.players).some((p) => p.fame === undefined)) firstWord(o.world);
  firstGoes(o.world);
  for (const b of o.world.briefs ?? []) b.tests ??= {};
  return { world: o.world, film: (o.film ?? []).map((t) => ({ card: t.card, data: bytes(t.data) })) };
}

// ── This device ─────────────────────────────────────────────────────────────

let dbp: Promise<IDBDatabase> | null = null;
const db = (): Promise<IDBDatabase> => (dbp ??= new Promise((ok, bad) => {
  const r = indexedDB.open('fergie-time', 1);
  r.onupgradeneeded = () => { r.result.createObjectStore('careers', { keyPath: 'id' }); };
  r.onsuccess = () => ok(r.result);
  r.onerror = () => { dbp = null; bad(r.error ?? new Error('This browser will not let the game store anything.')); };
}));
async function tx<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const d = await db();
  return new Promise((ok, bad) => { const t = d.transaction('careers', mode), q = f(t.objectStore('careers')); t.oncomplete = () => ok(q.result); t.onerror = () => bad(t.error ?? new Error('Storage error')); t.onabort = () => bad(t.error ?? new Error('Storage is full')); });
}
export async function listSlots(): Promise<Kept[]> {
  const rows = await tx('readonly', (s) => s.getAll() as IDBRequest<Row[]>);
  return rows.map(({ data: _d, ...s }) => s).sort((a, b) => b.savedAt - a.savedAt);
}
const rowOf = (id: string): Promise<Row | undefined> => tx('readonly', (s) => s.get(id) as IDBRequest<Row | undefined>);
export async function loadSlot(id: string): Promise<World> {
  const r = await rowOf(id);
  if (!r) throw new Error('That career is no longer on this device.');
  const w = await unpack(r.data);
  lines.set(id, lineOf(r));
  return w;
}
export async function dropSlot(id: string): Promise<void> { await tx('readwrite', (s) => s.delete(id)); }

function describe(id: string, w: World): Slot {
  const c = clubOf(w, w.me);
  return { id, manager: w.manager, club: c.name, short: c.short, colours: c.colours, season: seasonName(w.season), line: `${['First', 'Second'][c.div]} Division, ${place(w, c.id)}${['th', 'st', 'nd', 'rd'][place(w, c.id) % 100 > 10 && place(w, c.id) % 100 < 14 ? 0 : place(w, c.id) % 10] ?? 'th'}`, savedAt: Date.now() };
}

/** how each career opened since the page loaded stands against the server */
const lines = new Map<string, Line>();

let busy = false, again: (() => void) | null = null, kept = true, waiting: Array<() => void> = [];
/** Whether the latest career handed to save() is on this device. */
export const isKept = (): boolean => kept && !again;
/** Wait for any saving to finish. Says whether the career is on this device. */
export async function settled(): Promise<boolean> { if (busy) await new Promise<void>((ok) => { waiting.push(ok); }); return isKept(); }
/** Write the career. Calls that arrive while one is running are folded into the next. */
export async function save(id: string, w: World): Promise<void> {
  if (busy) { again = () => { void save(id, w); }; return; }
  busy = true; kept = false;
  saveState.value = { kind: 'saving' };
  try {
    const data = await pack(w), slot = describe(id, w);
    const old = lines.get(id), line: Line = { ...old, savedAt: slot.savedAt, base: old ? old.base : null, tried: [...(old?.tried ?? []), slot.savedAt].slice(-500) };
    await tx('readwrite', (s) => s.put({ ...slot, ...line, data }));
    lines.set(id, line);
    kept = true;
    let cloud = false;
    if (account.value) {
      // the server takes it only if what it has is what this was carried on from
      const send = (): Promise<Response | null> => fetch(`/api/careers/${id}`, { method: 'PUT', headers: { 'Content-Type': 'application/octet-stream', 'X-Career': encodeURIComponent(JSON.stringify({ ...slot, base: line.base ?? null })) }, body: data }).catch(() => null);
      let res = await send();
      if (res?.status === 412) {
        const has = (await res.json().catch(() => ({})) as { savedAt?: number }).savedAt;
        if (has !== undefined && mayReplace(line, has)) { line.base = has; res = await send(); }
      }
      if (res?.status === 412) throw new Error('Saved on this device only, because this career has also been carried on somewhere else. Exit to the title screen to choose which one to keep.');
      if (res?.status === 401) { setAccount(null); throw new Error('Saved on this device, but you have been signed out, so the server copy is out of date. Sign in again from the title screen.'); }
      if (res?.status === 409) throw new Error('Saved on this device. The server already keeps as many careers as it can for you. Delete one from the title screen.');
      if (res?.status === 413) throw new Error('Saved on this device, but the server refuses files this large.');
      if (!res?.ok) throw new Error('Saved on this device, but the server copy failed. It will be tried again at the next save.');
      cloud = true;
      await settle(id, slot.savedAt);
    }
    saveState.value = { kind: 'saved', at: Date.now(), cloud };
  } catch (e) {
    saveState.value = { kind: 'failed', why: e instanceof Error ? e.message : String(e) };
  } finally {
    busy = false;
    const n = again; again = null; n?.();
    if (!busy) { const xs = waiting; waiting = []; xs.forEach((f) => f()); }
  }
}

/** The server has this very save. If this cannot be noted, the worst that follows is being asked to choose between two copies. */
export async function settle(id: string, savedAt: number): Promise<void> {
  const same: Line = { savedAt, base: savedAt, tried: [], before: undefined };
  if (lines.get(id)?.savedAt === savedAt) lines.set(id, same);
  const r = await rowOf(id).catch(() => undefined);
  if (r?.savedAt === savedAt) await tx('readwrite', (s) => s.put({ ...r, ...same })).catch(() => undefined);
}

// ── The server ──────────────────────────────────────────────────────────────

function setAccount(name: string | null): void { account.value = name; if (name) localStorage.setItem('ft-account', name); else localStorage.removeItem('ft-account'); }
async function call(path: string, body: unknown): Promise<{ teamName?: string }> {
  const r = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).catch(() => null);
  if (!r) throw new Error('The server did not answer. You can still play on this device.');
  const j = await r.json().catch(() => ({})) as { error?: string; teamName?: string };
  if (!r.ok) throw new Error(r.status === 400 ? 'Use a name of up to 50 letters and a password of at least 4.' : r.status === 409 ? 'That name is taken.' : r.status === 401 ? 'That name and password do not match.' : j.error ?? 'The server refused. You can still play on this device.');
  return j;
}
export async function signIn(name: string, password: string, fresh: boolean): Promise<void> {
  await call(fresh ? '/api/auth/register' : '/api/auth/login', { teamName: name, password });
  setAccount(name);
}
export async function signOut(): Promise<void> { setAccount(null); await fetch('/api/auth/logout', { method: 'POST' }).catch(() => null); }
/** The careers kept on the server, or null if it cannot be asked. */
export async function cloudSlots(): Promise<Slot[] | null> {
  if (!account.value) return null;
  const r = await fetch('/api/careers', { cache: 'no-store', signal: AbortSignal.timeout(8000) }).catch(() => null);
  if (r?.status === 401) { setAccount(null); return null; }
  if (!r?.ok) return null;
  return (await r.json().catch(() => null) as { slots: Slot[] } | null)?.slots ?? null;
}
export interface Fetched { slot: Slot; world: World; data: Uint8Array }
/** Read the server's copy, leaving this device's alone. */
export async function fetchCloud(id: string): Promise<Fetched> {
  const r = await fetch(`/api/careers/${id}`, { cache: 'no-store' }).catch(() => null), about = r?.headers.get('X-Career');
  if (!r?.ok || !about) throw new Error('The server copy could not be read.');
  const data = new Uint8Array(await r.arrayBuffer());
  return { slot: JSON.parse(decodeURIComponent(about)) as Slot, world: await unpack(data), data };
}
/** Make the server's copy the one on this device. What is saved next carries on from it. */
export function takeCloud({ slot, data }: Fetched): void {
  const line: Line = { savedAt: slot.savedAt, base: slot.savedAt, tried: [] };
  lines.set(slot.id, line);
  void tx('readwrite', (s) => s.put({ ...slot, ...line, data })).catch(() => undefined);
}
/** Carry on from this device's copy, even though the server's went another way. */
export function overrule(id: string, server: number): void { const l = lines.get(id); if (l) lines.set(id, { ...l, base: server }); }
/** Where an open career has got to, and whether the server lacks the latest of it. */
export function standing(id: string, cloud: Slot[]): { at: 'here' | 'there' | 'both'; behind: boolean; server?: number } {
  const server = cloud.find((c) => c.id === id)?.savedAt, l = lines.get(id);
  return { at: l ? furthest(l, server) : 'here', behind: server !== l?.savedAt, server };
}
/** How far on a copy is, to help choose between two. */
export async function howFar(id: string, where: 'here' | 'there'): Promise<string> {
  const w = where === 'there' ? (await fetchCloud(id)).world : await unpack((await rowOf(id))!.data), day = w.calendar[w.md], n = w.fixtures.filter((f) => f.score && (f.home === w.me || f.away === w.me)).length;
  return `${n} ${n === 1 ? 'match' : 'matches'} played, ${day ? `${day.label} next, ${new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long' }).format(dateOf(w.season, day.day))}` : 'season over'}`;
}
export async function dropCloud(id: string): Promise<void> { const r = await fetch(`/api/careers/${id}`, { method: 'DELETE' }).catch(() => null); if (!r?.ok) throw new Error('The server copy could not be deleted.'); }

export async function exportFile(w: World, film: Tin[] = []): Promise<void> {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([await pack(w, film)]));
  a.download = `${clubOf(w, w.me).short.toLowerCase()}-${seasonName(w.season).replace('/', '-')}-md${w.md + 1}.fergie`;
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
