import express from 'express';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';
import { versionRouter } from './version.js';

const dir = mkdtempSync(join(tmpdir(), 'ft-version-')), file = join(dir, 'version.json');
afterAll(() => { rmSync(dir, { recursive: true }); });
const ask = (app: express.Express) => request(app).get('/api/version');

describe('which version is live', () => {
  it('goes on naming the version it started with until it restarts', async () => {
    writeFileSync(file, '{"id":"one","at":"2026-12-31T12:00:00Z"}');
    const old = express().use(versionRouter(file));
    writeFileSync(file, '{"id":"two","at":"2026-12-31T13:00:00Z"}');
    const first = await ask(old);
    expect(first.body.id).toBe('one'); expect(first.headers['cache-control']).toBe('no-store');
    expect((await ask(express().use(versionRouter(file)))).body.id).toBe('two');
  });
  it('says so when nothing has been built', async () => { expect((await ask(express().use(versionRouter(join(dir, 'none'))))).status).toBe(404); });
});
