/** The clips a scout kept of one man. */
import type { JSX } from 'preact';
import { say, W } from './store.ts';
import { cards, fetchReel } from './cupboard.ts';
import { about, cardTitle, showing } from './film.tsx';
import { plural } from './kit.tsx';
import { Info } from './hint.tsx';
import type { Card } from '../match/film.ts';

const filmOn = (id: string): Card[] => cards.value.filter((c) => c.part === 'scouted' && c.who === id).sort((a, b) => b.season - a.season || b.md - a.md);

/** Everything kept of him, latest match first, starting with one passage. */
async function watch(id: string, match?: string, n = 0): Promise<void> {
  try {
    const got = await Promise.all(filmOn(id).map(async (c) => { const reel = await fetchReel(c), of = about(c, reel); return { c, of, passages: reel.passages.map((p) => ({ ...p, of })) }; }));
    const from = got.find((x) => x.c.match === match) ?? got[0];
    if (!from) throw new Error('There is no film of him.');
    const p = W().players[id];
    showing.value = { ...from.of, title: p ? `${p.first} ${p.last}` : from.of.title, passages: got.flatMap((x) => x.passages), first: from.passages[n] ?? from.passages[0]! };
  } catch (e) { say((e as Error).message, true); }
}

/** One button, for a list of men. */
export function FilmButton({ id }: { id: string }): JSX.Element | null {
  const n = filmOn(id).reduce((s, c) => s + c.scenes.length, 0);
  return n ? <button class="btn small" onClick={() => void watch(id)}>Watch {plural(n, 'clip')}</button> : null;
}
/** All of it laid out, for his own page. */
export function ScoutFilm({ id }: { id: string }): JSX.Element | null {
  const xs = filmOn(id);
  if (!xs.length) return null;
  return (
    <section class="panel"><header><h2>What the scout filmed<Info about="what is kept" text="His last three matches with a scout there. Film of players we stop following goes at the end of the season." /></h2><button class="btn small" onClick={() => void watch(id)}>Watch it all</button></header>
      <ul class="list">{xs.map((c) => <li key={c.match}><div class="row between wrap small"><b>{c.home.name} <span class="num">{c.score[0]} - {c.score[1]}</span> {c.away.name}</b><span class="haze">{cardTitle(c)}</span></div>
        <div class="col" style="gap:5px;margin-top:7px">{c.scenes.map((x, n) => <button key={n} class="row small" style="gap:8px;text-align:left" onClick={() => void watch(id, c.match, n)}><span class={`tag ${x.good ? 'good' : 'bad'}`}>{x.good ? 'Good' : 'Bad'}</span><span class="amber num">{x.label}'</span><span class="grow">{x.caption}</span></button>)}</div></li>)}</ul>
    </section>
  );
}
