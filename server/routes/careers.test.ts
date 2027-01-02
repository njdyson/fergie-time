import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { gunzipSync, gzipSync } from 'node:zlib';
import { app } from '../index.js';
import { closeDb, getDb } from '../db.js';
import { MAX_CAREERS } from './careers.js';
import { MAX_FILM } from './film.js';
import { makeInvite } from '../invites.js';

const wipe = (): void => { getDb().exec("DELETE FROM saves WHERE team_name LIKE 'tcar-%'"); };
beforeEach(wipe);
afterAll(() => { wipe(); closeDb(); });

const slot = (id: string, savedAt = 5): string => encodeURIComponent(JSON.stringify({ id, manager: 'Zoë', club: 'Foxhollow', short: 'FOX', colours: ['#e8704a', '#ffffff'], season: '2026/27', line: 'Second Division, 4th', savedAt }));
const signed = async (name: string) => { const a = request.agent(app); await a.post('/api/auth/register').send({ teamName: name, password: 'pass1234', invite: makeInvite() }); return a; };
const put = (a: Awaited<ReturnType<typeof signed>>, id: string, body: Buffer) => a.put(`/api/careers/${id}`).set('Content-Type', 'application/octet-stream').set('X-Career', slot(id)).send(body);

describe('careers on the server', () => {
  it('gives back exactly what was sent, even when it is several megabytes', async () => {
    const a = await signed('tcar-a'), noise = Buffer.alloc(3_000_000); for (let i = 0; i < noise.length; i++) noise[i] = (i * 7919 + (i >> 5) * 104729) & 255;
    const file = gzipSync(noise, { level: 0 });
    expect(file.length).toBeGreaterThan(2_900_000);
    expect((await put(a, 'c1', file)).status).toBe(200);
    const list = await a.get('/api/careers'); expect(list.body.slots).toHaveLength(1); expect(list.body.slots[0].manager).toBe('Zoë');
    const got = await a.get('/api/careers/c1').buffer(true).parse((r, cb) => { const xs: Buffer[] = []; r.on('data', (d: Buffer) => xs.push(d)); r.on('end', () => cb(null, Buffer.concat(xs))); });
    expect(gunzipSync(got.body as Buffer).equals(noise)).toBe(true);
  });
  it('keeps careers apart and replaces one in place', async () => {
    const a = await signed('tcar-b'), b = await signed('tcar-c');
    await put(a, 'x', gzipSync('one one one one')); await put(a, 'x', gzipSync('two two two two')); await put(a, 'y', gzipSync('three three three'));
    expect((await a.get('/api/careers')).body.slots).toHaveLength(2);
    expect((await b.get('/api/careers')).body.slots).toHaveLength(0);
    expect((await b.get('/api/careers/x')).status).toBe(404);
    await b.delete('/api/careers/x'); expect((await a.get('/api/careers')).body.slots).toHaveLength(2);
    await a.delete('/api/careers/x'); expect((await a.get('/api/careers')).body.slots).toHaveLength(1);
  });
  it('turns away strangers, rubbish and hoarders', async () => {
    expect((await request(app).get('/api/careers')).status).toBe(401);
    expect((await put(request.agent(app) as Awaited<ReturnType<typeof signed>>, 'x', gzipSync('hello hello hello'))).status).toBe(401);
    const a = await signed('tcar-d');
    expect((await put(a, 'x', Buffer.from('this is not a gzip file at all'))).status).toBe(400);
    expect((await a.put('/api/careers/z').set('Content-Type', 'application/octet-stream').set('X-Career', slot('other')).send(gzipSync('mismatched name'))).status).toBe(400);
    for (let i = 0; i < MAX_CAREERS; i++) expect((await put(a, `n${i}`, gzipSync(`career number ${i} here`))).status).toBe(200);
    expect((await put(a, 'more', gzipSync('one too many here'))).status).toBe(409);
    expect((await put(a, 'n0', gzipSync('but an old one is fine'))).status).toBe(200);
  });
  it('never lets a device write over progress it has not seen', async () => {
    const a = await signed('tcar-g');
    const send = (savedAt: number, base: number | null | undefined, text: string) => a.put('/api/careers/x').set('Content-Type', 'application/octet-stream').set('X-Career', encodeURIComponent(JSON.stringify({ ...JSON.parse(decodeURIComponent(slot('x', savedAt))) as object, base }))).send(gzipSync(text));
    const saved = async (): Promise<number> => ((await a.get('/api/careers')).body as { slots: Array<{ savedAt: number }> }).slots[0]!.savedAt;
    // an old game may replace what an old game left
    expect((await send(10, undefined, 'an old game saves')).status).toBe(200); expect((await send(11, undefined, 'and again')).status).toBe(200);
    expect((await send(20, 11, 'the phone carries on')).status).toBe(200);
    const no = await send(30, 11, 'the desktop never saw that'); expect(no.status).toBe(412); expect(no.body.savedAt).toBe(20);
    expect((await send(31, null, 'nor did this one')).status).toBe(412); expect((await send(32, undefined, 'nor an old game')).status).toBe(412);
    expect(await saved()).toBe(20);
    expect((await send(20, 11, 'the phone sends it twice')).status).toBe(200);
    expect((await send(40, 20, 'the desktop has caught up')).status).toBe(200); expect(await saved()).toBe(40);
    const got = await a.get('/api/careers/x'); expect((JSON.parse(decodeURIComponent(got.headers['x-career'] as string)) as { savedAt: number }).savedAt).toBe(40);
  });
  it('keeps film with its career, hands it back whole, and lets it go when the career goes', async () => {
    const a = await signed('tcar-e'), b = await signed('tcar-f'), film = gzipSync('twenty-two men and a ball');
    const tin = (card: object, data: Buffer): Buffer => { const c = Buffer.from(JSON.stringify(card)), n = Buffer.alloc(4); n.writeUInt32BE(c.length); return Buffer.concat([n, c, data]); };
    const send = (who: typeof a, key: string, body: Buffer) => who.put(`/api/careers/x/film/${key}`).set('Content-Type', 'application/octet-stream').send(body);
    const card = { match: '1-7', part: 'goals', season: 1, home: { name: 'Señor' } }, good = tin(card, film);
    expect((await send(a, '1-7-goals', good)).status).toBe(404);
    await put(a, 'x', gzipSync('the career itself')); await put(b, 'x', gzipSync('somebody else entirely'));
    expect((await request(app).get('/api/careers/x/film')).status).toBe(401);
    expect((await send(a, '1-7-goals', good)).status).toBe(200); expect((await send(a, '1-7-goals', good)).status).toBe(200);
    expect((await send(a, '1-8-goals', good)).status).toBe(400);
    expect((await send(a, '1-7-goals', tin(card, Buffer.from('this is not a gzip file')))).status).toBe(400);
    expect((await send(a, '1-7-goals', Buffer.alloc(MAX_FILM + 1))).status).toBe(413);
    expect((await a.get('/api/careers/x/film')).body.cards).toEqual([card]);
    const got = await a.get('/api/careers/x/film/1-7-goals').buffer(true).parse((r, cb) => { const xs: Buffer[] = []; r.on('data', (d: Buffer) => xs.push(d)); r.on('end', () => cb(null, Buffer.concat(xs))); });
    expect((got.body as Buffer).equals(good)).toBe(true);
    expect((await b.get('/api/careers/x/film')).body.cards).toEqual([]); expect((await b.get('/api/careers/x/film/1-7-goals')).status).toBe(404);
    // saving the career again must not lose it
    await put(a, 'x', gzipSync('the career, a week later')); expect((await a.get('/api/careers/x/film')).body.cards).toHaveLength(1);
    await a.delete('/api/careers/x'); await put(a, 'x', gzipSync('a new start')); expect((await a.get('/api/careers/x/film')).body.cards).toEqual([]);
  });
});
