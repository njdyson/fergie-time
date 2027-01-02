import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import express from 'express';
import cookieSession from 'cookie-session';
import crypto from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import request from 'supertest';
import { closeDb, getDb } from '../db.js';
import { gate } from '../gate.js';
import { makeInvite } from '../invites.js';
import { authRouter } from './auth.js';
import { careersRouter } from './careers.js';
import { invitesRouterWith } from './invites.js';

// a small built game, and a server in front of it put together as the real one is
const dist = mkdtempSync(join(tmpdir(), 'ft-gate-')), put = (f: string, s: string): void => { writeFileSync(join(dist, f), s); };
for (const d of ['assets', 'faces', 'staff']) mkdirSync(join(dist, d));
put('index.html', 'THE GAME'); put('door.html', 'THE DOOR'); put('door.json', '["/assets/door-1.js"]'); put('version.json', '{}'); put('sw.js', 'worker'); put('icon.svg', '<svg/>');
put('assets/door-1.js', 'door'); put('assets/index-1.js', 'engine'); put('faces/1-17.webp', 'face'); put('staff/0.webp', 'coach');
const CODE = 'OWNERCODEFORTESTS';
const app = express().use(express.json(), cookieSession({ name: 'session', keys: ['k'] }), authRouter, careersRouter, invitesRouterWith(crypto.createHash('sha256').update(CODE).digest('hex')), gate(dist));

const wipe = (): void => { getDb().exec("DELETE FROM saves WHERE team_name LIKE 'tinv-%'; DELETE FROM invites WHERE note LIKE 'tinv%'"); };
beforeEach(wipe);
afterAll(() => { wipe(); closeDb(); rmSync(dist, { recursive: true }); });
const join_ = async (name: string, invite = makeInvite('tinv')) => { const a = request.agent(app); expect((await a.post('/api/auth/register').send({ teamName: name, password: 'pass1234', invite })).status).toBe(200); return a; };
const SHUT = ['/assets/index-1.js', '/faces/1-17.webp', '/staff/0.webp', '/door.json', '/version.json', '/faces/none.webp', '/assets/%69ndex-1.js', '/assets/../faces/1-17.webp', '//faces/1-17.webp', '/assets/door-1.js/../index-1.js'];

describe('the gate', () => {
  it('gives a stranger the sign-in page and what it needs, and nothing else', async () => {
    for (const p of ['/', '/index.html', '/anything', '/faces/', '/faces/1-17']) { const r = await request(app).get(p); expect([p, r.status, r.text]).toEqual([p, 200, 'THE DOOR']); expect(r.headers['cache-control']).toBe('no-store'); }
    for (const p of SHUT) { const r = await request(app).get(p); expect([p, r.status]).toEqual([p, 401]); expect(r.headers['cache-control']).toBe('no-store'); }
    for (const p of ['/assets/door-1.js', '/sw.js', '/icon.svg']) expect((await request(app).get(p)).status).toBe(200);
    expect((await request(app).post('/')).status).toBe(401);
    expect((await request(app).get('/').set('Cookie', 'session=eyJzYXZlSWQiOjF9; session.sig=made-up')).text).toBe('THE DOOR');
  });
  it('gives the whole game to somebody signed in, until they sign out', async () => {
    const a = await join_('tinv-a');
    const home = await a.get('/'); expect(home.text).toBe('THE GAME'); expect(home.headers['cache-control']).toBe('no-store');
    for (const p of ['/assets/index-1.js', '/staff/0.webp', '/faces/1-17.webp']) expect((await a.get(p)).status).toBe(200);
    expect((await a.get('/faces/1-17.webp')).headers['cache-control']).toMatch(/^private/); expect((await a.get('/faces/none.webp')).status).toBe(404);
    await a.post('/api/auth/logout'); expect((await a.get('/')).text).toBe('THE DOOR'); expect((await a.get('/staff/0.webp')).status).toBe(401);
  });
});

describe('the owner', () => {
  it('is whoever first uses the owner\'s code, and nobody after that', async () => {
    const a = await join_('tinv-a'), b = await join_('tinv-b');
    expect((await request(app).post('/api/owner').send({ code: CODE })).status).toBe(401);
    expect((await a.post('/api/owner').send({ code: 'guess' })).status).toBe(403); expect((await a.get('/api/me')).body).toEqual({ name: 'tinv-a', owner: false });
    expect((await a.post('/api/owner').send({ code: CODE.toLowerCase() })).status).toBe(200); expect((await a.get('/api/me')).body.owner).toBe(true);
    expect((await b.post('/api/owner').send({ code: CODE })).status).toBe(403); expect((await b.get('/api/me')).body.owner).toBe(false);
  });
  it('makes codes that work once and can be cancelled, and nobody else can', async () => {
    const a = await join_('tinv-a'), b = await join_('tinv-b'); await a.post('/api/owner').send({ code: CODE });
    for (const r of [await b.get('/api/invites'), await b.post('/api/invites').send({}), await b.post('/api/people/1').send({ blocked: true }), await b.delete('/api/invites/X')]) expect(r.status).toBe(403);
    expect((await request(app).get('/api/invites')).status).toBe(401);
    const one = (await a.post('/api/invites').send({ note: 'tinv Sam' })).body.code as string, two = (await a.post('/api/invites').send({ note: 'tinv Jo' })).body.code as string;
    await join_('tinv-sam', one); await a.delete(`/api/invites/${two}`);
    expect((await request(app).post('/api/auth/register').send({ teamName: 'tinv-jo', password: 'pass1234', invite: two })).status).toBe(403);
    const all = (await a.get('/api/invites')).body as { codes: Array<{ code: string }>; people: Array<{ name: string; note: string }> };
    expect(all.codes.some((c) => c.code === one || c.code === two)).toBe(false);
    expect(all.people.find((p) => p.name === 'tinv-sam')!.note).toBe('tinv Sam'); expect(JSON.stringify(all)).not.toContain('$2');
  });
  it('can shut somebody out at once and let them back in, but not themselves', async () => {
    const a = await join_('tinv-a'), b = await join_('tinv-b'); await a.post('/api/owner').send({ code: CODE });
    const ids = Object.fromEntries(((await a.get('/api/invites')).body.people as Array<{ id: number; name: string }>).map((p) => [p.name, p.id]));
    expect((await a.post(`/api/people/${ids['tinv-a']}`).send({ blocked: true })).status).toBe(400);
    await a.post(`/api/people/${ids['tinv-b']}`).send({ blocked: true });
    expect((await b.get('/')).text).toBe('THE DOOR'); expect((await b.get('/api/careers')).status).toBe(401);
    expect((await b.post('/api/auth/login').send({ teamName: 'tinv-b', password: 'pass1234' })).status).toBe(403);
    await a.post(`/api/people/${ids['tinv-b']}`).send({ blocked: false });
    expect((await b.get('/')).text).toBe('THE GAME');
  });
});
