/**
 * What the staff write, on the page. With a key it is in their own words. Without one, or when nobody answers, it is the
 * built-in lines. What they wrote is kept on this device, so it reads the same every time and is paid for once. It is
 * not part of the career.
 */
import { signal } from '@preact/signals';
import { useEffect, useRef } from 'preact/hooks';
import type { ComponentChildren, JSX } from 'preact';
import { W } from './store.ts';
import { key } from './key.ts';
import { PlayerLink } from './kit.tsx';
import { MODEL, Trouble } from '../talk/model.ts';
import { whoSpeaks, whoWrites, write, type Piece } from '../talk/words.ts';
import type { Player } from '../world/player.ts';
import type { Staff } from '../world/staff.ts';

/** `by` is who wrote it and what sort of thing it is */
interface Kept { id: string; by: string; of?: string; text: string[] }
const PLACE = 'fergie-words', KEEP = 150;
const read = (): Kept[] => { try { const x: unknown = JSON.parse(localStorage.getItem(PLACE) ?? '[]'); return Array.isArray(x) ? x.filter((k): k is Kept => typeof k?.id === 'string' && Array.isArray(k.text)) : []; } catch { return []; } };
/** the newest last */
const kept = signal<Kept[]>(typeof localStorage === 'undefined' ? [] : read());
const keep = (k: Kept): void => { kept.value = [...kept.peek().filter((x) => x.id !== k.id), k].slice(-KEEP); try { localStorage.setItem(PLACE, JSON.stringify(kept.peek())); } catch { /* it is only written again next time */ } };

/** Two different sums over the same text, which is plenty to tell a hundred or so apart. */
function idOf(s: Staff | Player, x: Piece): string {
  const t = JSON.stringify([s.id, s.last, x.once ? [x.kind, x.once, x.plain] : x]);
  let a = 5381, b = 52711;
  for (let i = 0; i < t.length; i++) { const c = t.charCodeAt(i); a = Math.imul(a, 33) ^ c; b = Math.imul(b, 31) + c | 0; }
  return `${(a >>> 0).toString(36)}${(b >>> 0).toString(36)}`;
}

/** Pieces that came to nothing, which show the built-in lines. If the line was bad they are tried again when they are next looked at. */
const failed = signal<Record<string, 'later' | 'never'>>({});
/** After trouble nobody is asked for a while. The key that did not work is not tried again. */
let rest = 0, bad = '';
const able = (): boolean => !!key.value && key.value !== bad && Date.now() > rest;
const going = new Set<string>();
/** One at a time, so that each can see what was written before it. */
let line: Promise<void> = Promise.resolve();
const SLOW = 20_000;
function want(id: string, s: Staff | Player, x: Piece): void {
  if (going.has(id)) return;
  going.add(id);
  const system = 'job' in s ? whoWrites(W(), s) : whoSpeaks(W(), s), by = `${s.id}.${x.kind}`;
  line = line.then(async () => {
    const stop = new AbortController(), clock = setTimeout(() => stop.abort(), SLOW), k = key.peek();
    try {
      if (!able()) throw new Trouble('stopped');
      const his = kept.peek().filter((y) => y.by === by), last = x.of ? his.filter((y) => y.of === x.of).pop() : undefined;
      keep({ id, by, ...(x.of ? { of: x.of } : {}), text: await write(await MODEL.open(k), system, x, his.filter((y) => y !== last).slice(-5).map((y) => y.text.join(' ')), stop.signal, last?.text.join(' ')) });
    } catch (e) {
      const why = e instanceof Trouble ? e.why : 'other';
      if (why === 'key') bad = k; else if (why !== 'other' && able()) rest = Date.now() + (why === 'money' ? 300_000 : 60_000);
      failed.value = { ...failed.peek(), [id]: why === 'other' ? 'never' : 'later' };
    } finally { clearTimeout(clock); going.delete(id); }
  });
}

/** What he says: his own words, or the built-in ones. `null` while he is writing. */
export function useWords(s: Staff | Player | undefined, x: Piece | null): { text: string[]; own: boolean } | null {
  const id = s && x ? idOf(s, x) : '', got = kept.value.find((k) => k.id === id), no = failed.value[id], ask = !!id && !got && !no && able(), last = useRef<string[] | null>(null);
  useEffect(() => { if (id && failed.peek()[id] === 'later' && able()) { const { [id]: _, ...others } = failed.peek(); failed.value = others; } }, [id]);
  // a moment's grace, for somebody who is still changing things
  useEffect(() => { if (!ask || !s || !x) return undefined; const t = setTimeout(() => want(id, s, x), 400); return () => clearTimeout(t); }, [id, ask]);
  if (got) { last.current = got.text; return { text: got.text, own: true }; }
  if (ask) return last.current ? { text: last.current, own: true } : null;
  return { text: x?.plain ?? [], own: false };
}

/** The same with the names of these players made into links, the first time each comes up. A name two of them share is left alone. */
export function linked(text: string, men: Player[], seen = new Set<string>()): ComponentChildren {
  const one = men.filter((p, i) => men.findIndex((q) => q.id === p.id) === i && !men.some((q) => q.id !== p.id && q.last === p.last)).sort((a, b) => b.last.length - a.last.length);
  if (!one.length) return text;
  const any = new RegExp(`(?<!\\p{L})(${one.map((p) => p.last.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})(?!\\p{L})`, 'u');
  return text.split(any).map((t, i) => { const p = i % 2 ? one.find((q) => q.last === t) : undefined; if (!p || seen.has(p.id)) return t; seen.add(p.id); return <PlayerLink key={i} p={p} />; });
}

/** His words as paragraphs. `plain` is how the built-in lines look when they are more than text, or null to leave them out. */
export function Words({ s, x, men = [], plain }: { s: Staff | Player | undefined; x: Piece; men?: Player[]; plain?: ComponentChildren }): JSX.Element | null {
  const said = useWords(s, x), seen = new Set<string>();
  if (!said) return <p class="mist" role="status">{'job' in s! ? `${s.first} is writing` : `Having a word with ${s!.last}`}<span class="dots" aria-hidden="true" /></p>;
  if (!said.own && plain !== undefined) return plain === null ? null : <>{plain}</>;
  return <>{said.text.map((t, i) => <p key={i}>{linked(t, men, seen)}</p>)}</>;
}
