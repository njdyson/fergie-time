import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { app } from '../index.js';
import { closeDb, getDb } from '../db.js';
import { makeInvite } from '../invites.js';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { bringReal } from './real.js';

const wipe = (): void => { getDb().exec("DELETE FROM saves WHERE team_name LIKE 'treal-%'"); };
beforeEach(wipe);
afterAll(() => { wipe(); closeDb(); });

const signed = async (name: string, owner = false) => { const a = request.agent(app); await a.post('/api/auth/register').send({ teamName: name, password: 'pass1234', invite: makeInvite() }); if (owner) getDb().prepare('UPDATE saves SET owner = 1 WHERE team_name = ?').run(name); return a; };
const part = (...files: Array<[string, string]>): Buffer => { const list = Buffer.from(JSON.stringify(files.map(([n, d]) => [n, Buffer.byteLength(d)]))), n = Buffer.alloc(4); n.writeUInt32BE(list.length); return Buffer.concat([n, list, ...files.map(([, d]) => Buffer.from(d))]); };
const put = (a: ReturnType<typeof request.agent>, body: Buffer) => a.put('/api/real').set('Content-Type', 'application/octet-stream').send(body);

describe('the real teams file', () => {
  it('is added and taken away by the owner, and read by anybody who is signed in', async () => {
    const boss = await signed('treal-a', true), friend = await signed('treal-b'), stranger = request.agent(app);
    await boss.delete('/api/real');
    expect((await friend.get('/api/real')).body).toEqual({ ready: false }); expect((await friend.get('/api/real/world')).status).toBe(404);
    expect((await put(stranger, part(['world.bin', 'x']))).status).toBe(401); expect((await put(friend, part(['world.bin', 'x']))).status).toBe(403);
    expect((await put(boss, part(['faces/12.webp', 'a face'], ['faces/13.webp', 'another']))).status).toBe(200);
    expect((await friend.get('/api/real')).body).toEqual({ ready: false });
    expect((await put(boss, part(['world.bin', 'the world']))).status).toBe(200);
    expect((await friend.get('/api/real')).body).toEqual({ ready: true });
    expect(((await friend.get('/api/real/world').buffer(true)).body as Buffer).toString()).toBe('the world');
    expect(((await friend.get('/api/real/faces/13.webp')).body as Buffer).toString()).toBe('another');
    for (const p of ['', '/world', '/faces/13.webp']) expect((await stranger.get(`/api/real${p}`)).status, p).toBe(401);
    expect((await friend.get('/api/real/faces/99.webp')).status).toBe(404);
    expect((await friend.delete('/api/real')).status).toBe(403); expect((await boss.delete('/api/real')).status).toBe(200);
    expect((await friend.get('/api/real')).body).toEqual({ ready: false });
  });
  it('is put in place once when it comes with the game, and never over what the owner did since', () => {
    const at = fs.mkdtempSync(path.join(os.tmpdir(), 'treal-')), file = path.join(at, 'real.teams'), dir = path.join(at, 'real'), world = path.join(dir, 'world.bin');
    const write = (...ps: Buffer[]): void => fs.writeFileSync(file, Buffer.concat(ps.flatMap((p) => { const n = Buffer.alloc(4); n.writeUInt32BE(p.length); return [n, p]; })));
    expect(bringReal(file, dir)).toBe(false);
    write(part(['faces/1.webp', 'a face']), part(['world.bin', 'first'])); expect(bringReal(file, dir)).toBe(true); expect(fs.readFileSync(world, 'utf8')).toBe('first'); expect(fs.existsSync(path.join(dir, 'faces/1.webp'))).toBe(true);
    fs.rmSync(dir, { recursive: true }); expect(bringReal(file, dir)).toBe(false); expect(fs.existsSync(world)).toBe(false);
    write(part(['world.bin', 'second'])); expect(bringReal(file, dir)).toBe(true); expect(fs.readFileSync(world, 'utf8')).toBe('second');
    fs.rmSync(at, { recursive: true });
  });
  it('writes nothing outside its own folder, and nothing that is cut short', async () => {
    const boss = await signed('treal-c', true);
    for (const n of ['../fergie-time.db', 'faces/../../x.webp', 'faces/a.html', '/etc/x', 'world.bin.new']) expect((await put(boss, part([n, 'bad']))).status, n).toBe(400);
    expect((await put(boss, part(['world.bin', 'the world']).subarray(0, -2))).status).toBe(400);
    expect((await put(boss, Buffer.from('nonsense'))).status).toBe(400);
  });
});
