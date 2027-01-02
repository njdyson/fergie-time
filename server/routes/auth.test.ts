import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import { app } from '../index.js';
import { getDb, closeDb } from '../db.js';
import { makeInvite } from '../invites.js';
import { TRIES } from './auth.js';

const wipe = (): void => { getDb().exec("DELETE FROM saves WHERE team_name LIKE 'tauth-%'"); };
beforeEach(wipe);
afterAll(() => { wipe(); closeDb(); });
const register = (teamName: string, password = 'secret123', invite: string | undefined = makeInvite()) => request(app).post('/api/auth/register').send({ teamName, password, invite });
const login = (teamName: string, password: string) => request(app).post('/api/auth/login').send({ teamName, password });
/** an account from before there were invite codes */
const old = (name: string, password: string): void => { getDb().prepare('INSERT INTO saves (team_name, password_hash, game_state) VALUES (?, ?, ?)').run(name, bcrypt.hashSync(password, 4), '{}'); };

describe('making an account', () => {
  it('takes a code, hashes the password and signs in', async () => {
    const res = await register('tauth-united');
    expect(res.status).toBe(200); expect(res.body).toEqual({ success: true, teamName: 'tauth-united' });
    const row = getDb().prepare('SELECT password_hash FROM saves WHERE team_name = ?').get('tauth-united') as { password_hash: string };
    expect(await bcrypt.compare('secret123', row.password_hash)).toBe(true);
  });
  it('is refused without a code, with a wrong one, and with one already used', async () => {
    const code = makeInvite();
    expect((await request(app).post('/api/auth/register').send({ teamName: 'tauth-a', password: 'secret123' })).status).toBe(403);
    expect((await register('tauth-a', 'secret123', 'AAAAA-AAAAA')).status).toBe(403);
    expect((await register('tauth-a', 'secret123', ` ${code.toLowerCase().replace('-', ' ')} `)).status).toBe(200);
    expect((await register('tauth-b', 'secret123', code)).status).toBe(403);
    expect(getDb().prepare("SELECT count(*) AS n FROM saves WHERE team_name LIKE 'tauth-%'").get()).toEqual({ n: 1 });
  });
  it('lets one in when two use the same code at once', async () => {
    const code = makeInvite(), got = await Promise.all(['tauth-c', 'tauth-d', 'tauth-e'].map((n) => register(n, 'secret123', code)));
    expect(got.filter((r) => r.status === 200)).toHaveLength(1);
  });
  it('does not use the code up when the name is taken or the password is too short', async () => {
    const code = makeInvite(); await register('tauth-dupe');
    expect((await register('Tauth-Dupe', 'secret123', code)).status).toBe(409);
    expect((await register('tauth-short', 'seven77', code)).status).toBe(400);
    expect((await register('', 'secret123', code)).status).toBe(400);
    expect((await register('tauth-fine', 'secret123', code)).status).toBe(200);
  });
});

describe('signing in', () => {
  it('works for an account from before invite codes, short password and all', async () => {
    old('tauth-Old', 'abcd');
    expect((await login('tauth-Old', 'abcd')).body).toEqual({ success: true, teamName: 'tauth-Old' });
  });
  it('forgives a capital letter, unless that could mean somebody else', async () => {
    old('tauth-x', 'the first'); expect((await login('Tauth-X', 'the first')).body.teamName).toBe('tauth-x');
    old('TAUTH-x', 'the other'); expect((await login('Tauth-x', 'the first')).status).toBe(401);
    expect((await login('TAUTH-x', 'the other')).body.teamName).toBe('TAUTH-x');
  });
  it('says the same of a wrong password and an unknown name', async () => {
    await register('tauth-wrongpw');
    const a = await login('tauth-wrongpw', 'nope'), b = await login('tauth-nobody', 'nope');
    expect([a.status, b.status]).toEqual([401, 401]); expect(a.body).toEqual(b.body);
  });
  it('stops somebody guessing, without stopping anybody else', async () => {
    await register('tauth-guess'); await register('tauth-other');
    for (let i = 0; i < TRIES; i++) expect((await login('tauth-guess', `guess ${i}`)).status).toBe(401);
    expect((await login('tauth-guess', 'secret123')).status).toBe(429);
    expect((await request(app).post('/api/auth/login').set('X-Forwarded-For', '203.0.113.9').send({ teamName: 'tauth-guess', password: 'secret123' })).status).toBe(200);
    expect((await login('tauth-other', 'secret123')).status).toBe(200);
  });
});
