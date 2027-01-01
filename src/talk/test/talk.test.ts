import { beforeAll, describe, expect, it } from 'vitest';
import { LiveMatch, type Op } from '../../match/live.ts';
import { Tape } from '../../match/tape.ts';
import type { Session } from '../../match/session.ts';
import { commentate } from '../../match/words.ts';
import { clubOf, selectSide, setupFor, squadOf } from '../../world/brains.ts';
import { createWorld, takeCharge } from '../../world/world.ts';
import type { Fixture, World } from '../../world/types.ts';
import { briefFor, deskOf, readOffer, TOOLS, whereWeAre } from '../assistant.ts';
import { asMessages, claude } from '../claude.ts';
import { converse } from '../converse.ts';
import type { Answer, Ask, Model, Turn } from '../model.ts';
import { liveFrom, type Now } from '../now.ts';
import { tacticAfter, terms, wrong, type Offer } from '../offer.ts';

let w: World, f: Fixture, tape: Tape, full: ReturnType<LiveMatch['play']>, setup: ReturnType<typeof setupFor>;
beforeAll(() => {
  w = createWorld('talk', 'Tester'); takeCharge(w, w.clubs[4]!.id);
  for (const c of w.clubs) selectSide(w, c);
  f = w.fixtures.find((x) => x.home === w.me)!; setup = setupFor(w, f); tape = new Tape();
  full = new LiveMatch(setup, [{ kind: 'auto', side: 0, auto: false } satisfies Op]).play((c) => tape.add(c));
});
const at = (t: number, x: Partial<Session> = {}): Now => ({ w, f, live: liveFrom({ side: 0, stage: 'play', tape, setup, plan: setup.home.tactic, asked: [], words: commentate(tape.events, setup, full.half, full.report.flow, full.report), reached: () => t, half: () => full.half, score: (z = t) => { const s: [number, number] = [0, 0]; for (const e of tape.events) if (e.t <= z && (e.kind === 'goal' || e.kind === 'ownGoal')) s[e.side]++; return s; }, ...x }) });
const office = (): Now => ({ w, f, live: null });
const none = (x: Partial<Offer> = {}): Offer => ({ name: 'x', players: [], dials: {}, roles: [], ...x });
const desk = (n: Now, put: Offer[] = []) => deskOf('', () => n, (o) => put.push(o));
const last = (id: string): string => w.players[id]!.last;

describe('what the assistant can see', () => {
  it('stops at the moment the manager has reached', () => {
    const cut = new Tape(), t = Math.floor(full.half * 0.6), early = at(t);
    // the same match with the future torn off reads the same to him
    for (const k of ['events', 'samples'] as const) (cut[k] as Array<{ t: number }>) = (tape[k] as Array<{ t: number }>).filter((x) => x.t <= t);
    const then = at(t, { tape: cut, words: commentate(tape.events, setup, full.half, full.report.flow, full.report).filter((x) => x.t <= t) });
    for (const name of ['look_at_match', 'our_side', 'opponents']) expect(desk(early).use(name, {})).toBe(desk(then).use(name, {}));
    expect(early.live!.events.every((e) => e.t <= t)).toBe(true); expect(early.live!.words.every((e) => e.t <= t)).toBe(true); expect(early.live!.sample!.t).toBeLessThanOrEqual(t);
  });

  it('goes by nothing but what is on show: true ability makes no difference to a word of it', () => {
    const read = (): string => { const c = clubOf(w, w.me), o = clubOf(w, f.away), n = office(); return [desk(n).use('our_side', {}), desk(n).use('opponents', {}), ...o.xi.map((id) => desk(n).use('player', { name: `${w.players[id]!.first} ${last(id)}` })), ...c.xi.map((id) => desk(at(9000)).use('player', { name: `${w.players[id]!.first} ${last(id)}` })).map((x) => x.replace(/At \w+[^\n]*suits[^\n]*/g, ''))].join('\n'); };
    for (const p of Object.values(w.players)) p.fame ??= 0.5;
    const before = read(), kept = structuredClone(w.players);
    // which jobs suit our own men is the staff's judgement, shown on the instructions page, and is left out above
    for (const p of Object.values(w.players)) { for (const k in p.skills) p.skills[k as 'pace'] = 0.5; for (const k in p.mind) p.mind[k as 'risk'] = 0.5; p.ceiling = 0.5; p.habits = p.habits.map(() => 0); }
    expect(read()).toBe(before);
    Object.assign(w.players, kept);
  });

  it('always knows the time and the score', () => {
    expect(whereWeAre(office())).toMatch(/^Before the match/); expect(whereWeAre(at(9000))).toMatch(/Minute 16, (level|we)/);
    expect(whereWeAre(at(full.ticks, { stage: 'full' }))).toContain(full.report.score[0] === full.report.score[1] ? 'level' : 'Full-time');
  });

  it('reads cleanly, with no gaps', () => {
    for (const n of [office(), at(1), at(9000), at(full.half, { stage: 'half' }), at(full.ticks, { stage: 'full' })]) for (const t of ['look_at_match', 'our_side', 'opponents']) { const x = desk(n).use(t, {}); expect(x).not.toMatch(/undefined|NaN|\[object|null/); expect(x.length).toBeLessThan(9000); }
    expect(briefFor(w)).not.toMatch(/undefined|—/);
  });

  it('says so when it cannot find somebody', () => {
    expect(() => desk(office()).use('player', { name: 'Nobody Atall' })).toThrow(/Nobody called/); expect(() => desk(office()).use('player', null)).toThrow(); expect(() => desk(office()).use('sims', {})).toThrow();
  });
});

describe('what he suggests', () => {
  it('is put to the manager and changes nothing by itself', () => {
    const n = at(30000), put: Offer[] = [], l = n.live!, was = JSON.stringify([w, l.plan]), off = l.sample!.men[9]!.id, on = setup.home.bench.find((q) => !q.pos.includes('GK'))!.id;
    const said = desk(n, put).use('suggest_change', { name: 'Fresh legs', players: [{ off: last(off), on: last(on) }], how_we_play: { press: 82 } });
    expect(put).toHaveLength(1); expect(put[0]).toMatchObject({ players: [{ off, on }], dials: { press: 0.8 } }); expect(said).toContain(`${last(on)} on for ${last(off)}`);
    expect(JSON.stringify([w, l.plan])).toBe(was);
    expect(tacticAfter(n, put[0]!)).toEqual({ ...l.plan, press: 0.8 });
  });

  it('cannot be anything the manager could not do', () => {
    const n = at(30000), l = n.live!, [a, b] = [l.sample!.men[9]!.id, l.sample!.men[8]!.id], [x, y] = setup.home.bench.map((q) => q.id) as [string, string];
    expect(wrong(n, none({ players: [{ off: a, on: x }] }))).toBeNull();
    expect(wrong(n, none())).toBeTruthy();
    expect(wrong(n, none({ players: [{ off: a, on: b }] }))).toContain('cannot come on');
    expect(wrong(n, none({ players: [{ off: a, on: x }, { off: b, on: x }] }))).toContain('twice');
    expect(wrong({ ...n, live: { ...l, left: 1 } }, none({ players: [{ off: a, on: x }, { off: b, on: y }] }))).toContain('only make 1');
    expect(wrong({ ...n, live: { ...l, asked: [{ out: a, on: y }] } }, none({ players: [{ off: a, on: x }] }))).toContain('already');
    expect(wrong(at(full.ticks, { stage: 'full' }), none({ dials: { press: 0.8 } }))).toContain('over');
    expect(wrong(n, none({ roles: [{ who: l.sample!.men[0]!.id, role: 'poacher' }] }))).toContain('Nobody can be asked');
    for (const bad of [{ how_we_play: { rating: 99 } }, { how_we_play: { press: 'high' } }, { jobs: [{ player: last(a), job: 'God' }] }, { players: [{}] }, 'nonsense', null]) expect(() => readOffer(n, bad)).toThrow();
  });

  it('before a match swaps men who can play, and knows who will be standing where', () => {
    const n = office(), c = clubOf(w, w.me), i = c.tactic.slots.findIndex((s) => s.pos === 'CB'), off = c.xi[i]!, on = c.bench.find((id) => !w.players[id]!.pos.includes('GK'))!, o = none({ players: [{ off, on }], roles: [{ who: on, role: 'ballPlayer' }] });
    expect(wrong(n, o)).toBeNull(); expect(tacticAfter(n, o)!.slots[i]!.role).toBe('ballPlayer'); expect(terms(n, o)[0]).toContain(`${last(on)} in for ${last(off)}`);
    w.players[on]!.injury = 2; expect(wrong(n, o)).toContain('injured'); w.players[on]!.injury = 0;
    const theirs = squadOf(w, clubOf(w, f.away))[0]!.id; expect(wrong(n, none({ players: [{ off, on: theirs }] }))).toContain('does not play for us');
  });
});

/** somebody who says these things in turn */
const script = (xs: Array<Partial<Answer>>, seen: Ask[] = []): Model => ({ ask: async (a) => { seen.push(structuredClone({ ...a, signal: undefined, onText: undefined })); const x = xs.shift()!; if (x.text) a.onText?.(x.text); return { text: '', calls: [], end: 'done', ...x }; }, check: async () => undefined });
const me = (text: string): Turn => ({ who: 'me', text });

describe('a talk', () => {
  it('looks things up, then answers, and only ever adds to what was said', async () => {
    const seen: Ask[] = [], m = script([{ end: 'calls', calls: [{ id: '1', name: 'our_side', input: {} }, { id: '2', name: 'nope', input: {} }] }, { text: 'Leave it.' }], seen), d = desk(office());
    const r = await converse(m, d, [me('Well?')]);
    expect(r.text).toBe('Leave it.'); expect(r.add.map((t) => t.who)).toEqual(['him', 'found', 'him']);
    expect(r.add[1]).toMatchObject({ results: [{ id: '1' }, { id: '2', bad: true }] });
    expect(seen[1]!.turns.slice(0, 1)).toEqual(seen[0]!.turns);
  });
  it('is not allowed to go round in circles', async () => {
    const seen: Ask[] = [], loop = (): Partial<Answer> => ({ end: 'calls', calls: [{ id: 'x', name: 'our_side', input: {} }] });
    await expect(converse(script(Array.from({ length: 30 }, loop), seen), desk(office()), [me('Well?')])).rejects.toThrow(); expect(seen.length).toBe(8);
  });
  it('owns up when there is no answer', async () => {
    await expect(converse(script([{ end: 'no' }]), desk(office()), [me('?')])).rejects.toMatchObject({ why: 'other' }); await expect(converse(script([{}]), desk(office()), [me('?')])).rejects.toMatchObject({ why: 'other' });
  });
});

describe('Claude', () => {
  const sse = (stop: string, blocks: object[]): string => { const ev = (type: string, x: object): string => `event: ${type}\ndata: ${JSON.stringify({ type, ...x })}\n\n`; return ev('message_start', { message: { id: 'm', type: 'message', role: 'assistant', model: 'claude-haiku-5-5', content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } } }) + blocks.map((b, index) => { const x = b as { type: string; text?: string; input?: object }; return ev('content_block_start', { index, content_block: x.type === 'text' ? { type: 'text', text: '' } : { ...x, input: {} } }) + ev('content_block_delta', { index, delta: x.type === 'text' ? { type: 'text_delta', text: x.text } : { type: 'input_json_delta', partial_json: JSON.stringify(x.input) } }) + ev('content_block_stop', { index }); }).join('') + ev('message_delta', { delta: { stop_reason: stop, stop_sequence: null }, usage: { output_tokens: 5 } }) + ev('message_stop', {}); };
  const net = (...xs: Array<[number, string]>) => { const sent: Array<{ url: string; key: string | null; body: Record<string, unknown> }> = []; return { sent, fetch: (async (url: string, init: RequestInit) => { sent.push({ url: String(url), key: new Headers(init.headers).get('authorization'), body: JSON.parse(String(init.body)) as Record<string, unknown> }); const [status, body] = xs.shift()!; return new Response(body, { status, headers: { 'content-type': status === 200 ? 'text/event-stream' : 'application/json', 'x-should-retry': 'false' } }); }) as unknown as typeof fetch }; };

  it('is asked at home with the key it was given, and hands its calls back', async () => {
    const n = net([200, sse('tool_use', [{ type: 'tool_use', id: 'c1', name: 'player', input: { name: 'Bell' } }])], [200, sse('end_turn', [{ type: 'text', text: 'He is fine.' }])]), m = claude('sk-ant-mine', { fetch: n.fetch }), words: string[] = [];
    const a = await m.ask({ system: 'S', tools: TOOLS, turns: [me('Bell?')] });
    expect(a).toMatchObject({ end: 'calls', calls: [{ id: 'c1', name: 'player', input: { name: 'Bell' } }] });
    const b = await m.ask({ system: 'S', tools: TOOLS, turns: [me('Bell?'), { who: 'him', text: '', calls: a.calls, kept: a.kept }, { who: 'found', results: [{ id: 'c1', text: 'ok' }] }], onText: (x) => words.push(x) });
    expect(b).toMatchObject({ end: 'done', text: 'He is fine.' }); expect(words.join('')).toBe('He is fine.');
    expect(n.sent[0]!.url).toMatch(/^https:\/\/api\.anthropic\.com\/v1\/messages/); expect(n.sent[0]!.key).toBe('Bearer sk-ant-mine'); expect(n.sent[0]!.body).toMatchObject({ model: 'claude-haiku-5-5', stream: true });
    expect(n.sent[1]!.body.messages).toMatchObject([{ role: 'user' }, { role: 'assistant', content: [{ type: 'tool_use', id: 'c1' }] }, { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'c1' }] }]);
  });
  it('tells a bad key from an empty account and a busy day', async () => {
    const err = (message: string): string => JSON.stringify({ type: 'error', error: { type: 'x', message } });
    for (const [status, text, why] of [[401, 'invalid x-api-key', 'key'], [400, 'Your credit balance is too low to access the Anthropic API.', 'money'], [429, 'slow down', 'busy'], [529, 'Overloaded', 'busy'], [400, 'no', 'other']] as const) await expect(claude('k', { fetch: net([status, err(text)]).fetch }).ask({ system: '', tools: [], turns: [me('?')] })).rejects.toMatchObject({ why });
  });
  it('can take over a talk begun by somebody else', () => {
    expect(asMessages([me('a'), { who: 'him', text: 'b', calls: [{ id: '1', name: 'player', input: {} }] }])[1]).toEqual({ role: 'assistant', content: [{ type: 'text', text: 'b' }, { type: 'tool_use', id: '1', name: 'player', input: {} }] });
  });
});
