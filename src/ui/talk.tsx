/** Talking to the staff: the assistant beside the match while it is on, and any of them in a drawer everywhere else. */
import { signal } from '@preact/signals';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { JSX } from 'preact';
import { act, lookAt, mode, nextFixture, say, sheets, W, workScouts } from './store.ts';
import { StaffFace } from './kit.tsx';
import { Info } from './hint.tsx';
import { PlainBrief, Ready } from './brief.tsx';
import { forgetKey, keepKey, key } from './key.ts';
import { clubOf, trade } from '../world/brains.ts';
import type { Reading } from '../world/brief.ts';
import { changeBrief, endBrief, follow, giveBrief, onJob, rankFinds } from '../world/scouting.ts';
import { putOn } from '../world/backroom.ts';
import { goesWith, suggests } from '../world/aides.ts';
import { assistantOf, staffById, titleOf, type Staff } from '../world/staff.ts';
import type { World } from '../world/types.ts';
import type { Op } from '../match/live.ts';
import type { Session } from '../match/session.ts';
import { briefFor, deskOf, whereWeAre } from '../talk/assistant.ts';
import { coachBrief, coachDesk, coachKnows, setTraining, trainingTerms, wontTrain } from '../talk/coach.ts';
import { converse, type Desk } from '../talk/converse.ts';
import { MODEL, Trouble, type Turn, type Why } from '../talk/model.ts';
import { liveFrom, type Now } from '../talk/now.ts';
import { onlyToday, tacticAfter, terms, wrong, type Offer } from '../talk/offer.ts';
import { jobOf, onNow, scoutDesk, scoutKnows, scoutNow } from '../talk/scout.ts';

/** Something he suggests, with a button. `take` does it, or says why it cannot be done any more. */
interface Put { name: string; terms: string[]; note?: string; done: string; take: () => string | null; taken: boolean }
interface Line { who: 'me' | 'him'; text: string; when: string; puts: Put[] }
interface Chat {
  /** whose, and for which match: the next match is a new talk */
  at: string; turns: Turn[]; lines: Line[];
  /** he is thinking, and this much of his answer is in */
  busy: { text: string; stop: AbortController } | null;
  /** the question that got no answer, and why */
  lost: { text: string; why: Why } | null;
  /** what the manager has done since he last spoke */
  news: string[];
  /** for a scout: who he has been told to look for, and everything that was said about it */
  brief: Reading | null; asked: string[];
}
const chats = signal<Record<string, Chat>>({});
/** The match being watched, if there is one. */
export const atMatch = signal<Session | null>(null);
/** Who is in the drawer, by staff id. */
export const drawer = signal<string | null>(null);
/** Open the drawer on one of the staff. */
export function talkTo(id: string): void { drawer.value = id; }

const here = (): Now => { const w = W(), s = atMatch.value; return { w, f: nextFixture(w), live: s ? liveFrom(s) : null }; };
const nowOf = (s: Staff): string => { const w = W(); return `${w.seed}.${w.season}.${w.md}.${w.me}.${s.id}`; };
const blank = (at: string): Chat => ({ at, turns: [], lines: [], busy: null, lost: null, news: [], brief: null, asked: [] });
const chatOf = (s: Staff, all = chats.peek()): Chat => { const at = nowOf(s), c = all[s.id]; return c?.at === at ? c : blank(at); };
const put = (s: Staff, c: Chat): void => { chats.value = { ...chats.peek(), [s.id]: c }; };
const change = (s: Staff, at: string, f: (c: Chat) => Partial<Chat>): void => { const c = chats.peek()[s.id]; if (c?.at === at) put(s, { ...c, ...f(c) }); };
/** Which of the scouts he is. */
const number = (w: World, s: Staff): number => (w.staff ?? []).filter((x) => x.job === 'scout').findIndex((x) => x.id === s.id);

/** Off he goes with a brief, if he is free. */
function sendOff(s: Staff, r: Reading): boolean {
  const n = number(W(), s);
  const b = act((w) => {
    const on = w.briefs?.find((x) => x.scout === n);
    if (on) return changeBrief(w, on.id, r);
    // whatever else he was on, he has been told to leave it
    w.scouts = w.scouts.filter((x, i) => (x.scout ?? i) !== n); putOn(w, s.id, 'talent');
    const x = giveBrief(w, r); if (x) { x.scout = n; rankFinds(w, x); } return x;
  });
  if (!b) { say('He needs to know which position you mean.', true); return false; }
  workScouts(); say(`${s.first} ${s.last} is on it.`);
  change(s, nowOf(s), (c) => ({ brief: null, asked: [], news: [...c.news, 'You have been sent to look for the player you wrote down.'] }));
  return true;
}
function goAndWatch(s: Staff, id: string): void { const n = number(W(), s); act((w) => { if (follow(w, id)) w.scouts.at(-1)!.scout = n; }); }

interface Heard { brief?: Reading; off?: boolean }
/** What he knows before he hears the question, and what he can look up. */
function seat(s: Staff, c: Chat, text: string, puts: Put[], heard: Heard): { knows: string; desk: Desk } {
  const w = W(), same = (): void => { if (W() !== w) throw new Error('He has gone.'); }, offer = (p: Omit<Put, 'taken'>): void => { puts.splice(0, puts.length, { ...p, taken: false }); };
  if (s.job === 'coach') return {
    knows: coachKnows(w),
    desk: coachDesk(w, coachBrief(w, s), {
      offer: (o) => offer({ name: o.name, terms: trainingTerms(w, o), done: 'That is how we will do it.', take: () => { const bad = wontTrain(W(), o); if (!bad) act((x) => setTraining(x, o)); return bad; } }),
      look: (id) => { same(); lookAt(id); },
    }),
  };
  if (s.job === 'scout') return {
    knows: `${scoutNow(w, number(w, s))} ${scoutKnows(w, c.brief ?? onNow(w, number(w, s))).replace(/^\[|\]$/g, '')}`,
    desk: scoutDesk(w, s, [...c.asked, text].join(', ').slice(0, 400), { r: c.brief, heard: (r) => { heard.brief = r; }, off: () => { heard.off = true; }, back: () => { same(); act((x) => { const b = x.briefs?.find((y) => y.scout === number(x, s)); if (b) endBrief(x, b.id); }); }, watch: (id) => { same(); goAndWatch(s, id); } }),
  };
  return { knows: whereWeAre(here()), desk: deskOf(briefFor(w), here, (o) => { const n = here(); offer({ name: o.name, terms: terms(n, o), ...(onlyToday(n, o) ? { note: 'How we play changes for this match only.' } : {}), done: 'The players know.', take: () => takeChange(o) }); }) };
}

/** How far ahead we are, which is what a suggestion during a match is measured from. */
const lead = (): number => { const m = atMatch.value; return m ? m.score()[m.side] - m.score()[1 - m.side]! : 0; };

async function ask(s: Staff, said: string): Promise<void> {
  const c = chatOf(s), stop = new AbortController(), puts: Put[] = [], heard: Heard = {}, text = said.trim(), live = here().live;
  if (c.busy || !text) return;
  const { knows, desk } = seat(s, c, text, puts, heard), mine: Line = { who: 'me', text, when: live ? live.label : '', puts: [] }, turn: Turn = { who: 'me', text: `[${knows}${c.news.map((x) => ` ${x}`).join('')}]\n\n${text}` };
  put(s, { ...c, lines: [...c.lines, mine], busy: { text: '', stop }, lost: null });
  // he may have been on his way out when the line dropped
  const settle = (): void => {
    const r = heard.brief ?? c.brief;
    if (heard.brief) change(s, c.at, () => ({ brief: heard.brief!, asked: [...c.asked, text] }));
    if (heard.off && r && chats.peek()[s.id]?.at === c.at && nowOf(s) === c.at) sendOff(s, r);
  };
  try {
    const r = await converse(await MODEL.open(key.value), desk, [...c.turns, turn], { signal: stop.signal, text: (x) => change(s, c.at, (y) => ({ busy: y.busy && { ...y.busy, text: x } })) });
    change(s, c.at, (y) => ({ turns: [...c.turns, turn, ...r.add], busy: null, news: y.news.slice(c.news.length), lines: [...y.lines, { who: 'him', text: r.text, when: '', puts }] }));
    if (puts.length && W().staff?.some((x) => x.id === s.id)) act((w) => suggests(w, staffById(w, s.id) ?? s, puts[0]!.name, lead()));
    settle();
  } catch (e) {
    const why = stop.signal.aborted ? 'stopped' : e instanceof Trouble ? e.why : 'other';
    change(s, c.at, (y) => ({ busy: null, lines: y.lines.filter((x) => x !== mine), lost: { text, why } }));
    if (heard.off && why !== 'stopped') { change(s, c.at, () => ({ lost: null })); settle(); }
  }
}

/** Do what the assistant suggested, if it can still be done. */
function takeChange(o: Offer): string | null {
  const n = here(), bad = wrong(n, o), s = atMatch.value;
  if (bad) return bad;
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
  return null;
}
function take(s: Staff, p: Put): void {
  const at = chatOf(s).at, bad = p.take();
  if (bad) { say(bad, true); return; }
  act((w) => goesWith(w, staffById(w, s.id) ?? s, p.name, lead()));
  change(s, at, (y) => ({ news: [...y.news, `The manager went with your suggestion, "${p.name}".`], lines: y.lines.map((x) => (x.puts.includes(p) ? { ...x, puts: x.puts.map((q) => (q === p ? { ...q, taken: true } : q)) } : x)) }));
}

export const SORRY: Record<Why, string> = {
  key: 'Your key was turned down. Check it, or put in a new one.', money: `There is no credit left on your ${MODEL.company} account.`, busy: 'He is being pulled in every direction. Try him again in a moment.',
  line: 'No connection. Try him again when you are back online.', stopped: 'You cut him off.', other: 'He did not catch that. Try him again.',
};

/** Ways to begin, for somebody who does not know what to ask. */
function starters(s: Staff, m: Session | null): string[] {
  const w = W();
  if (s.duty === 'youth') return ['Who is there in the academy?', 'Which of our young players is coming on?', 'Who needs a rest?'];
  if (s.duty === 'rivals' && !onJob(w, number(w, s))) return ['How do they play?', 'Who should I worry about?', 'Where can we hurt them?'];
  if (s.job === 'coach') return ['How did training go?', w.ground ? 'What is the plan this week?' : 'Who is looking sharp?', 'Who needs a rest?'];
  if (s.job === 'scout') return jobOf(w, number(w, s)) ? ['How are you getting on?', 'Who should we sign?', 'Make it somebody younger'] : ['We need a striker who takes his chances', 'A left back or a left winger, whoever is best', 'Any good young players about?'];
  if (!m) return ['How do we beat them?', 'Who would you pick?', 'Who should I worry about?'];
  const lead = m.score()[m.side] - m.score()[1 - m.side]!;
  return m.stage === 'full' ? ['What went right?', 'What went wrong?'] : ['What are you seeing?', 'Who needs to come off?', lead > 0 ? 'How do we hold on to this?' : lead < 0 ? 'How do we get back into it?' : 'How do we win this?'];
}
const HAPPY: Record<Staff['job'], string> = { assistant: 'is happy to talk, before a match and during it.', coach: 'is happy to talk about training, and about any of our players.', scout: 'is happy to talk about players, and who we need.' };

export function Talk({ s = assistantOf(W()) }: { s?: Staff }): JSX.Element {
  const w = W(), c = chatOf(s, chats.value), m = atMatch.value, [text, setText] = useState(''), log = useRef<HTMLDivElement>(null), box = useRef<HTMLTextAreaElement>(null), scout = s.job === 'scout', job = scout ? jobOf(w, number(w, s)) : null;
  useEffect(() => { const el = log.current; if (el) el.scrollTop = el.scrollHeight; }, [c.lines.length, c.busy?.text, c.lost]);
  if (!key.value) return <div class="talk"><div class="log"><div class="row top" style="gap:12px"><StaffFace s={s} size={52} /><div class="says" style="margin-top:0"><p>{job ? `I am ${job}.` : `${s.first} ${HAPPY[s.job]}`} {scout ? 'To talk to him properly you need a key of your own.' : 'He needs a key of yours first.'}</p></div></div>{scout && !job && <PlainBrief send={(r) => sendOff(s, r)} />}<KeyForm /></div></div>;
  const send = (x: string): void => { setText(''); void ask(s, x); if (matchMedia('(pointer: fine)').matches) box.current?.focus(); }, fresh = !c.lines.length && !c.busy && !c.lost;
  return (
    <div class="talk">
      <div class="log" ref={log} role="log" aria-label={`Your talk with ${s.first} ${s.last}`}>
        {fresh && <div class="row top" style="gap:12px"><StaffFace s={s} size={52} /><div class="says" style="margin-top:0"><p>{m ? 'What do you need?' : job ? `I am ${job}.` : scout ? 'Who do we need?' : 'What is on your mind?'}</p></div></div>}
        {c.lines.map((x, i) => x.who === 'me' ? <p key={i} class="mine">{x.when && <span class="tiny haze">{x.when[0]!.toUpperCase() + x.when.slice(1)}</span>}{x.text}</p>
          : <div key={i} class="his"><div class="says">{x.text.split(/\n+/).map((p, k) => <p key={k}>{p}</p>)}</div>{x.puts.map((p) => <Suggested key={p.name} p={p} go={() => take(s, p)} />)}</div>)}
        {c.busy && <div class="his"><div class="says">{c.busy.text ? c.busy.text.split(/\n+/).map((p, k) => <p key={k}>{p}</p>) : <p class="mist">{s.first} is thinking<span class="dots" aria-hidden="true" /></p>}</div></div>}
        {c.lost && <div class="col" style="gap:8px" role="alert"><p class="mine">{c.lost.text}</p><p class="small amber">{SORRY[c.lost.why]}</p>{c.lost.why === 'key' ? <KeyForm /> : <div class="row"><button class="btn small" onClick={() => void ask(s, c.lost!.text)}>Ask again</button>{c.lost.why === 'money' && <a class="link small" href={MODEL.console} target="_blank" rel="noreferrer">Add credit</a>}</div>}</div>}
        {scout && (!job || onJob(w, number(w, s))) && c.brief && !c.busy && <Ready r={c.brief} told out={!!w.briefs?.some((b) => b.scout === number(w, s))} busy={false} send={() => sendOff(s, c.brief!)} />}
      </div>
      {fresh && <div class="row wrap starts">{starters(s, m).map((x) => <button key={x} class="btn small" onClick={() => send(x)}>{x}</button>)}</div>}
      <form onSubmit={(e) => { e.preventDefault(); if (!c.busy && text.trim()) send(text); }}>
        <textarea ref={box} rows={1} maxLength={600} value={text} aria-label={`Say something to ${s.first}`} placeholder={`Ask ${s.first}`} onInput={(e) => setText(e.currentTarget.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); if (!c.busy && text.trim()) send(text); } }} />
        {c.busy ? <button type="button" class="btn" onClick={() => c.busy!.stop.abort()}>Stop</button> : <button class="btn main" disabled={!text.trim()}>Ask</button>}
      </form>
    </div>
  );
}

function Suggested({ p, go }: { p: Put; go: () => void }): JSX.Element {
  return (
    <div class="put"><b>{p.name}</b><ul>{p.terms.map((t) => <li key={t}>{t}</li>)}</ul>
      {p.note && <p class="tiny haze">{p.note}</p>}
      {p.taken ? <p class="small good">{p.done}</p> : <button class="btn main small" onClick={go}>Do it</button>}</div>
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
      <label class="field"><span>Your {MODEL.company} key<Info about="the key" text={`Your staff speak through Claude, which is made by ${MODEL.company}. What you use is charged to your own account with them.\nThe key stays on this device. It is not in your saves, and we never see it.\nIt is best to make a key just for this, with a spending limit.\nIt pays for talking to them, and for the reports, comments and messages they write. Each of those is written once.`} /></span>
        <input type="password" autocomplete="off" spellcheck={false} value={k} placeholder="sk-ant-" onInput={(e) => { setK(e.currentTarget.value); if (state !== 'trying') set(''); }} /></label>
      {state && state !== 'trying' && <p class="small amber" role="alert">{state === 'key' ? 'That key does not work. Check that you have copied all of it.' : state === 'line' ? 'No connection, so the key could not be tried.' : 'The key could not be tried just now. Give it a moment.'}</p>}
      <div class="row wrap"><button class="btn main" disabled={!k.trim() || state === 'trying'}>{state === 'trying' ? 'Trying it' : 'Try it and keep it'}</button><a class="link small" href={MODEL.console} target="_blank" rel="noreferrer">Get a key</a></div>
    </form>
  );
}

/** On the Settings page. */
export function KeyPanel(): JSX.Element {
  const [open, setOpen] = useState(false), [state, set] = useState<'' | 'trying' | 'good' | Why>(''), k = key.value, s = assistantOf(W());
  const test = async (): Promise<void> => { set('trying'); try { await (await MODEL.open(k)).check(); set('good'); } catch (e) { set(e instanceof Trouble ? e.why : 'other'); } };
  return (
    <section class="panel col"><header><h2>Talking to your staff</h2></header>
      {!k ? <><p class="small mist">With a key of your own you can talk to {s.first} {s.last} before and during a match, and to your coach and scouts. What they write to you, such as reports and comments, will be in their own words too.</p><KeyForm /></> : open ? <><KeyForm done={() => { setOpen(false); set('good'); }} /><div><button class="btn quiet small" onClick={() => setOpen(false)}>Keep the old one</button></div></> : <>
        <p class="small" role="status">{state === 'good' ? <span class="good">Your key works.</span> : state && state !== 'trying' ? <span class="amber">{state === 'busy' || state === 'other' ? 'The key could not be tried just now. Give it a moment.' : state === 'line' ? 'No connection, so the key could not be tried.' : SORRY[state]}</span> : <>Your key ends in <b>{k.slice(-4)}</b>, and is kept on this device.</>}</p>
        <div class="row wrap"><button class="btn small" disabled={state === 'trying'} onClick={() => void test()}>{state === 'trying' ? 'Trying it' : 'Test it'}</button><button class="btn small" onClick={() => { set(''); setOpen(true); }}>Change it</button><button class="btn small quiet" onClick={() => { forgetKey(); set(''); }}>Forget it</button></div>
      </>}
    </section>
  );
}

/** Away from the match they have a drawer. Nothing behind it is blocked, so you can look things up while you talk. */
export function Drawer(): JSX.Element | null {
  const on = drawer.value !== null && !atMatch.value && (mode.value === 'game' || mode.value === 'match');
  useEffect(() => {
    if (!on) return undefined;
    const k = (e: KeyboardEvent): void => { if (e.key === 'Escape' && !sheets.value.length) drawer.value = null; };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [on]);
  if (!on) return null;
  // new staff come with a new club, so whoever was in here may have gone
  const w = W(), s = staffById(w, drawer.value!) ?? assistantOf(w);
  return (
    <aside class="drawer" aria-label={`${s.first} ${s.last}, ${titleOf(w, s).toLowerCase()}`}>
      <header><div><b>{s.first} {s.last}</b><div class="tiny mist">{titleOf(w, s)}</div></div><button class="btn quiet small" onClick={() => { drawer.value = null; }}>Close</button></header>
      <div class="faces" role="group" aria-label="Talk to somebody else">{(w.staff ?? []).map((x) => <button key={x.id} aria-pressed={x.id === s.id} aria-label={`${x.first} ${x.last}, ${titleOf(w, x).toLowerCase()}`} data-tip={`${x.first} ${x.last} | ${titleOf(w, x)}`} onClick={() => talkTo(x.id)}><StaffFace s={x} size={38} plain /></button>)}</div>
      <Talk key={s.id} s={s} />
    </aside>
  );
}
