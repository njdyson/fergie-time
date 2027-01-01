/** Talking to the assistant: beside the match while it is on, and in a drawer everywhere else. */
import { signal } from '@preact/signals';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { JSX } from 'preact';
import { act, mode, nextFixture, say, sheets, W } from './store.ts';
import { StaffFace } from './kit.tsx';
import { Info } from './hint.tsx';
import { forgetKey, keepKey, key } from './key.ts';
import { clubOf, trade } from '../world/brains.ts';
import { assistantOf } from '../world/staff.ts';
import type { Op } from '../match/live.ts';
import type { Session } from '../match/session.ts';
import { briefFor, deskOf, whereWeAre } from '../talk/assistant.ts';
import { converse } from '../talk/converse.ts';
import { MODEL, Trouble, type Turn, type Why } from '../talk/model.ts';
import { liveFrom, type Now } from '../talk/now.ts';
import { onlyToday, tacticAfter, terms, wrong, type Offer } from '../talk/offer.ts';

interface Put { offer: Offer; terms: string[]; today: boolean; taken: boolean }
interface Line { who: 'me' | 'him'; text: string; when: string; puts: Put[] }
interface Chat {
  /** whose, and for which match: the next match is a new talk */
  at: string; system: string; turns: Turn[]; lines: Line[];
  /** he is thinking, and this much of his answer is in */
  busy: { text: string; stop: AbortController } | null;
  /** the question that got no answer, and why */
  lost: { text: string; why: Why } | null;
  /** what the manager has done since he last spoke */
  news: string[];
}
const chat = signal<Chat | null>(null);
/** The match being watched, if there is one. */
export const atMatch = signal<Session | null>(null);
export const drawer = signal(false);

const here = (): Now => { const w = W(), s = atMatch.value; return { w, f: nextFixture(w), live: s ? liveFrom(s) : null }; };
function current(): Chat {
  const w = W(), at = `${w.seed}.${w.season}.${w.md}.${w.me}.${assistantOf(w).id}`, c = chat.peek();
  return c?.at === at ? c : { at, system: briefFor(w), turns: [], lines: [], busy: null, lost: null, news: [] };
}
const change = (at: string, f: (c: Chat) => Partial<Chat>): void => { const c = chat.peek(); if (c?.at === at) chat.value = { ...c, ...f(c) }; };

async function ask(text: string): Promise<void> {
  const c = current(), stop = new AbortController(), puts: Put[] = [], n = here(), when = n.live ? n.live.label : '';
  if (c.busy || !text.trim()) return;
  const mine: Line = { who: 'me', text: text.trim(), when, puts: [] }, turn: Turn = { who: 'me', text: [`[${whereWeAre(n)}${c.news.map((x) => ` ${x}`).join('')}]`, mine.text].join('\n\n') };
  chat.value = { ...c, lines: [...c.lines, mine], busy: { text: '', stop }, lost: null };
  try {
    const model = await MODEL.open(key.value), desk = deskOf(c.system, here, (offer) => { const now = here(); puts.splice(0, puts.length, { offer, terms: terms(now, offer), today: onlyToday(now, offer), taken: false }); });
    const r = await converse(model, desk, [...c.turns, turn], { signal: stop.signal, text: (x) => change(c.at, (y) => ({ busy: y.busy && { ...y.busy, text: x } })) });
    change(c.at, (y) => ({ turns: [...c.turns, turn, ...r.add], busy: null, news: y.news.slice(c.news.length), lines: [...y.lines, { who: 'him', text: r.text, when: '', puts }] }));
  } catch (e) {
    const why = stop.signal.aborted ? 'stopped' : e instanceof Trouble ? e.why : 'other';
    change(c.at, (y) => ({ busy: null, lines: y.lines.filter((x) => x !== mine), lost: { text: mine.text, why } }));
  }
}

/** Do what he suggested, if it can still be done. */
function take(line: Line, put: Put): void {
  const n = here(), o = put.offer, bad = wrong(n, o), s = atMatch.value;
  if (bad) { say(bad, true); return; }
  const t = tacticAfter(n, o);
  if (s) {
    const ops: Op[] = o.players.map((p) => ({ kind: 'sub', side: s.side, out: p.off, on: p.on }));
    if (t) { ops.push({ kind: 'tactic', side: s.side, tactic: structuredClone(t) }); s.plan = t; }
    s.asked.push(...o.players.map((p) => ({ out: p.off, on: p.on })));
    s.send(ops);
  } else act((w) => {
    const c = clubOf(w, w.me);
    for (const p of o.players) trade(c, p.off, p.on);
    if (t) t.slots.forEach((x, i) => { c.tactic.slots[i]!.role = x.role; });
    if (t && n.f && onlyToday(n, o)) w.forToday = { season: w.season, fixture: n.f.id, name: o.name, tactic: t, usual: structuredClone(c.tactic) };
  });
  say(s ? `${o.name}. The message is on its way.` : `${o.name}. The players have been told.`);
  const c = current();
  change(c.at, (y) => ({ news: [...y.news, `The manager went with your suggestion, "${o.name}".`], lines: y.lines.map((x) => (x === line ? { ...x, puts: x.puts.map((q) => (q === put ? { ...q, taken: true } : q)) } : x)) }));
}

export const SORRY: Record<Why, string> = {
  key: 'Your key was turned down. Check it, or put in a new one.', money: `There is no credit left on your ${MODEL.company} account.`, busy: 'He is being pulled in every direction. Try him again in a moment.',
  line: 'No connection. Try him again when you are back online.', stopped: 'You cut him off.', other: 'He did not catch that. Try him again.',
};

export function Talk(): JSX.Element {
  const w = W(), s = assistantOf(w), c = chat.value?.at === current().at ? chat.value : current(), m = atMatch.value, [text, setText] = useState(''), log = useRef<HTMLDivElement>(null), box = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { const el = log.current; if (el) el.scrollTop = el.scrollHeight; }, [c.lines.length, c.busy?.text, c.lost]);
  if (!key.value) return <div class="talk"><div class="log"><div class="row top" style="gap:12px"><StaffFace s={s} size={52} /><div class="says" style="margin-top:0"><p>{s.first} is happy to talk, before a match and during it. He needs a key of yours first.</p></div></div><KeyForm /></div></div>;
  const send = (x: string): void => { setText(''); void ask(x); if (matchMedia('(pointer: fine)').matches) box.current?.focus(); };
  const lead = m ? m.score()[m.side] - m.score()[1 - m.side]! : 0;
  const starts = !m ? ['How do we beat them?', 'Who would you pick?', 'Who should I worry about?'] : m.stage === 'full' ? ['What went right?', 'What went wrong?'] : ['What are you seeing?', 'Who needs to come off?', lead > 0 ? 'How do we hold on to this?' : lead < 0 ? 'How do we get back into it?' : 'How do we win this?'];
  return (
    <div class="talk">
      <div class="log" ref={log} role="log" aria-label={`Your talk with ${s.first} ${s.last}`}>
        {!c.lines.length && !c.busy && !c.lost && <div class="row top" style="gap:12px"><StaffFace s={s} size={52} /><div class="says" style="margin-top:0"><p>{m ? 'What do you need?' : 'What is on your mind?'}</p></div></div>}
        {c.lines.map((x, i) => x.who === 'me' ? <p key={i} class="mine">{x.when && <span class="tiny haze">{x.when[0]!.toUpperCase() + x.when.slice(1)}</span>}{x.text}</p>
          : <div key={i} class="his"><div class="says">{x.text.split(/\n+/).map((p, k) => <p key={k}>{p}</p>)}</div>{x.puts.map((p) => <Suggested key={p.offer.name} p={p} go={() => take(x, p)} />)}</div>)}
        {c.busy && <div class="his"><div class="says">{c.busy.text ? c.busy.text.split(/\n+/).map((p, k) => <p key={k}>{p}</p>) : <p class="mist">{s.first} is thinking<span class="dots" aria-hidden="true" /></p>}</div></div>}
        {c.lost && <div class="col" style="gap:8px" role="alert"><p class="mine">{c.lost.text}</p><p class="small amber">{SORRY[c.lost.why]}</p>{c.lost.why === 'key' ? <KeyForm /> : <div class="row"><button class="btn small" onClick={() => void ask(c.lost!.text)}>Ask again</button>{c.lost.why === 'money' && <a class="link small" href={MODEL.console} target="_blank" rel="noreferrer">Add credit</a>}</div>}</div>}
      </div>
      {!c.lines.length && !c.busy && !c.lost && <div class="row wrap starts">{starts.map((x) => <button key={x} class="btn small" onClick={() => send(x)}>{x}</button>)}</div>}
      <form onSubmit={(e) => { e.preventDefault(); if (!c.busy && text.trim()) send(text); }}>
        <textarea ref={box} rows={1} maxLength={600} value={text} aria-label={`Say something to ${s.first}`} placeholder={`Ask ${s.first}`} onInput={(e) => setText(e.currentTarget.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); if (!c.busy && text.trim()) send(text); } }} />
        {c.busy ? <button type="button" class="btn" onClick={() => c.busy!.stop.abort()}>Stop</button> : <button class="btn main" disabled={!text.trim()}>Ask</button>}
      </form>
    </div>
  );
}

function Suggested({ p, go }: { p: Put; go: () => void }): JSX.Element {
  return (
    <div class="put"><b>{p.offer.name}</b><ul>{p.terms.map((t) => <li key={t}>{t}</li>)}</ul>
      {p.today && <p class="tiny haze">How we play changes for this match only.</p>}
      {p.taken ? <p class="small good">The players know.</p> : <button class="btn main small" onClick={go}>Do it</button>}</div>
  );
}

/** Where the key goes in, wherever it is asked for. It is tried before it is kept. */
export function KeyForm({ done }: { done?: () => void }): JSX.Element {
  const [k, setK] = useState(''), [state, set] = useState<'' | 'trying' | Why>('');
  const go = async (): Promise<void> => {
    const x = k.trim();
    if (!MODEL.looksRight(x)) { set('key'); return; }
    set('trying');
    try { await (await MODEL.open(x)).check(); } catch (e) { const why = e instanceof Trouble ? e.why : 'other'; if (why !== 'money') { set(why); return; } say(SORRY.money, true); }
    const kept = keepKey(x);
    setK(''); set(''); done?.();
    if (!kept) say('The key works, but this browser will not keep it. You will need it again next time.', true);
  };
  return (
    <form class="col" style="gap:10px" onSubmit={(e) => { e.preventDefault(); void go(); }}>
      <label class="field"><span>Your {MODEL.company} key<Info about="the key" text={`Your staff speak through Claude, which is made by ${MODEL.company}. What you use is charged to your own account with them.\nThe key stays on this device. It is not in your saves, and we never see it.\nIt is best to make a key just for this, with a spending limit.`} /></span>
        <input type="password" autocomplete="off" spellcheck={false} value={k} placeholder="sk-ant-" onInput={(e) => { setK(e.currentTarget.value); if (state !== 'trying') set(''); }} /></label>
      {state && state !== 'trying' && <p class="small amber" role="alert">{state === 'key' ? 'That key does not work. Check that you have copied all of it.' : state === 'line' ? 'No connection, so the key could not be tried.' : 'The key could not be tried just now. Give it a moment.'}</p>}
      <div class="row wrap"><button class="btn main" disabled={!k.trim() || state === 'trying'}>{state === 'trying' ? 'Trying it' : 'Try it and keep it'}</button><a class="link small" href={MODEL.console} target="_blank" rel="noreferrer">Get a key</a></div>
    </form>
  );
}

/** In the office, with the other settings. */
export function KeyPanel(): JSX.Element {
  const [open, setOpen] = useState(false), [state, set] = useState<'' | 'trying' | 'good' | Why>(''), k = key.value, s = assistantOf(W());
  const test = async (): Promise<void> => { set('trying'); try { await (await MODEL.open(k)).check(); set('good'); } catch (e) { set(e instanceof Trouble ? e.why : 'other'); } };
  return (
    <section class="panel col"><header><h2>Talking to your staff</h2></header>
      {!k ? <><p class="small mist">With a key of your own you can talk to {s.first} {s.last} before and during a match, and tell your scouts in your own words who we need.</p><KeyForm /></> : open ? <><KeyForm done={() => { setOpen(false); set('good'); }} /><div><button class="btn quiet small" onClick={() => setOpen(false)}>Keep the old one</button></div></> : <>
        <p class="small" role="status">{state === 'good' ? <span class="good">Your key works.</span> : state && state !== 'trying' ? <span class="amber">{state === 'busy' || state === 'other' ? 'The key could not be tried just now. Give it a moment.' : state === 'line' ? 'No connection, so the key could not be tried.' : SORRY[state]}</span> : <>Your key ends in <b>{k.slice(-4)}</b>, and is kept on this device.</>}</p>
        <div class="row wrap"><button class="btn small" disabled={state === 'trying'} onClick={() => void test()}>{state === 'trying' ? 'Trying it' : 'Test it'}</button><button class="btn small" onClick={() => { set(''); setOpen(true); }}>Change it</button><button class="btn small quiet" onClick={() => { forgetKey(); set(''); }}>Forget it</button></div>
      </>}
    </section>
  );
}

/** Away from the match he has a drawer of his own. Nothing behind it is blocked, so you can look things up while you talk. */
export function Drawer(): JSX.Element | null {
  const on = drawer.value && !atMatch.value && (mode.value === 'game' || mode.value === 'match');
  useEffect(() => {
    if (!on) return undefined;
    const k = (e: KeyboardEvent): void => { if (e.key === 'Escape' && !sheets.value.length) drawer.value = false; };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [on]);
  if (!on) return null;
  const s = assistantOf(W());
  return <aside class="drawer" aria-label={`${s.first} ${s.last}, your assistant`}><header><div><b>{s.first} {s.last}</b><div class="tiny mist">Your assistant</div></div><button class="btn quiet small" onClick={() => { drawer.value = false; }}>Close</button></header><Talk /></aside>;
}
