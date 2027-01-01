/**
 * Where a career keeps its film. It lives beside the save rather than in it:
 * the save is written after every change you make, film once a match. It has a
 * database of its own, so nothing that goes wrong here can touch a career.
 * If you are signed in it goes to the server too, and comes back when asked for.
 */
import { signal } from '@preact/signals';
import { cardKey, openReel, packReel, type Card, type Reel } from '../match/film.ts';
import { account, squeeze } from './saves.ts';

/** every reel this career has, wherever it is kept, newest first */
export const cards = signal<Card[]>([]);
interface Row { id: string; career: string; card: Card }
/** a reel as it travels: the card, then the zipped film */
export interface Tin { card: Card; data: Uint8Array<ArrayBuffer> }

let open = '', fresh = new Set<string>(), gone = new Set<string>(), synced = false;

let dbp: Promise<IDBDatabase> | null = null;
const db = (): Promise<IDBDatabase> => (dbp ??= new Promise((ok, bad) => {
  const r = indexedDB.open('fergie-time-film', 1);
  // the cards are apart from the film so that listing them is quick
  r.onupgradeneeded = () => { r.result.createObjectStore('cards', { keyPath: 'id' }).createIndex('career', 'career'); r.result.createObjectStore('film'); };
  r.onsuccess = () => ok(r.result);
  r.onerror = () => { dbp = null; bad(r.error ?? new Error('This browser will not let the game store anything.')); };
}));
async function tx<T>(mode: IDBTransactionMode, f: (cards: IDBObjectStore, film: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const d = await db();
  return new Promise((ok, bad) => { const t = d.transaction(['cards', 'film'], mode), q = f(t.objectStore('cards'), t.objectStore('film')); t.oncomplete = () => ok(q.result); t.onerror = () => bad(t.error ?? new Error('Storage error')); t.onabort = () => bad(t.error ?? new Error('Storage is full')); });
}
const idOf = (career: string, c: Card): string => `${career}/${cardKey(c)}`;
const rowsOf = (career: string): Promise<Row[]> => tx('readonly', (c) => c.index('career').getAll(career) as IDBRequest<Row[]>);
const put = (career: string, t: Tin): Promise<unknown> => tx('readwrite', (c, f) => { c.put({ id: idOf(career, t.card), career, card: t.card } satisfies Row); return f.put(t.data, idOf(career, t.card)); });
const drop = (career: string, c: Card): Promise<unknown> => tx('readwrite', (k, f) => { k.delete(idOf(career, c)); return f.delete(idOf(career, c)); });
const dataOf = (career: string, c: Card): Promise<Uint8Array<ArrayBuffer> | undefined> => tx('readonly', (_, f) => f.get(idOf(career, c)) as IDBRequest<Uint8Array<ArrayBuffer> | undefined>);

const sorted = (xs: Card[]): Card[] => [...xs].sort((a, b) => b.season - a.season || b.md - a.md || (a.part === 'goals' ? -1 : 1));
/** Chances are only kept while the season lasts, and a match in full until there is a newer one. */
const stale = (c: Card, season: number, all: Card[]): boolean => (c.part === 'chances' && c.season < season) || (c.part === 'match' && all.some((x) => x.part === 'match' && (x.season - c.season || x.md - c.md) > 0));

/** Turn to this career's film. */
export async function openCupboard(career: string): Promise<void> {
  if (career !== open) { open = career; fresh = new Set(); gone = new Set(); synced = false; cards.value = []; }
  // another device may have added to it since
  synced = false;
  try { const rows = await rowsOf(career); if (open === career) cards.value = sorted([...cards.value.filter((c) => !rows.some((r) => cardKey(r.card) === cardKey(c))), ...rows.map((r) => r.card)]); } catch { /* no storage here: the save itself has already said so */ }
}

/** Every reel from my own matches. Scouted film is listed with the player it is about. */
export const ours = (): Card[] => cards.value.filter((c) => c.part !== 'scouted');
/** Throw reels out, here and on the server. */
export async function discard(career: string, xs: Card[]): Promise<void> {
  for (const c of xs) { await drop(career, c); if (open === career) { fresh.delete(cardKey(c)); gone.add(cardKey(c)); synced = false; } }
  if (open === career) cards.value = cards.value.filter((c) => !gone.has(cardKey(c)));
}
/** Put away what a match left. */
export async function keep(career: string, season: number, reels: Array<{ card: Card; reel: Reel }>): Promise<void> {
  for (const { card, reel } of reels) {
    await put(career, { card, data: await squeeze(packReel(reel), 'zip') });
    if (open === career) { fresh.add(cardKey(card)); gone.delete(cardKey(card)); cards.value = sorted([...cards.value.filter((c) => cardKey(c) !== cardKey(card)), card]); }
  }
  const rows = await rowsOf(career), all = rows.map((r) => r.card);
  for (const r of rows) if (stale(r.card, season, all)) await drop(career, r.card);
  if (open === career) { synced = false; cards.value = cards.value.filter((c, _, xs) => !stale(c, season, xs)); }
}

/** Take a reel out and thread it up. */
export async function fetchReel(card: Card): Promise<Reel> {
  const career = open;
  let data = await dataOf(career, card).catch(() => undefined);
  if (!data) {
    const r = account.value ? await fetch(`${at(career)}/${cardKey(card)}`).catch(() => null) : null;
    if (!r?.ok) throw new Error(account.value ? 'The server did not send that film. Try again in a moment.' : 'That film is on the server. Sign in from the title screen to watch it.');
    const t = fromTin(new Uint8Array(await r.arrayBuffer()));
    data = t.data;
    await put(career, t).catch(() => undefined);
  }
  return openReel(await squeeze(data, 'unzip'));
}

export async function dropFilm(career: string): Promise<void> { for (const r of await rowsOf(career)) await drop(career, r.card); if (open === career) cards.value = []; }
/** All the film on this device, for a save file; and back again. */
export async function takeAll(career: string): Promise<Tin[]> { const out: Tin[] = []; for (const r of await rowsOf(career)) { const data = await dataOf(career, r.card); if (data) out.push({ card: r.card, data }); } return out; }
export async function putAll(career: string, tins: Tin[]): Promise<void> { for (const t of tins) await put(career, t); }

// ── The server ──────────────────────────────────────────────────────────────

const at = (career: string): string => `/api/careers/${career}/film`;
/** Four bytes of length, the card, the film. The server reads the card and leaves the film alone. */
function toTin(t: Tin): Uint8Array<ArrayBuffer> { const c = new TextEncoder().encode(JSON.stringify(t.card)), out = new Uint8Array(4 + c.length + t.data.length); new DataView(out.buffer).setUint32(0, c.length); out.set(c, 4); out.set(t.data, 4 + c.length); return out; }
function fromTin(b: Uint8Array<ArrayBuffer>): Tin { const n = new DataView(b.buffer, b.byteOffset).getUint32(0); return { card: JSON.parse(new TextDecoder().decode(b.subarray(4, 4 + n))) as Card, data: b.slice(4 + n) }; }

let busy = false, again = false;
/**
 * Bring the server into line with this device. Called each time the career
 * itself has reached the server, and when new film has been put away; anything that fails is tried again then.
 */
export async function syncFilm(career: string, season: number): Promise<void> {
  if (career !== open || !account.value || (synced && !fresh.size)) return;
  // a reel may have been put away while the last round was going on
  if (busy) { again = true; return; }
  busy = true;
  try {
    const r = await fetch(at(career));
    if (!r.ok) return;
    const there = (await r.json() as { cards: Card[] }).cards, keys = new Set(there.map(cardKey));
    if (open !== career) return;
    const have = new Set(cards.value.map(cardKey));
    const every = [...cards.value, ...there];
    cards.value = sorted([...cards.value, ...there.filter((c) => !have.has(cardKey(c)) && !gone.has(cardKey(c)))].filter((c) => !stale(c, season, every)));
    let all = true;
    for (const c of there) if (stale(c, season, every) || gone.has(cardKey(c))) { const res = await fetch(`${at(career)}/${cardKey(c)}`, { method: 'DELETE' }); if (!res.ok) all = false; }
    for (const { card } of await rowsOf(career)) {
      const k = cardKey(card);
      if (stale(card, season, every) || (keys.has(k) && !fresh.has(k))) continue;
      const data = await dataOf(career, card); if (!data) continue;
      const res = await fetch(`${at(career)}/${k}`, { method: 'PUT', headers: { 'Content-Type': 'application/octet-stream' }, body: toTin({ card, data }) });
      if (res.ok) fresh.delete(k); else all = false;
      if (open !== career) return;
    }
    synced = all;
  } catch { /* no connection: the next save tries again */ } finally { busy = false; if (again) { again = false; void syncFilm(career, season); } }
}
