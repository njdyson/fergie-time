import express, { Router } from 'express';
import type { NextFunction, Request, Response } from 'express';
import { getDb } from '../db.js';
import { account } from './careers.js';

/** Goals and chances kept with a career. Each is a card, which is listed, and a gzip file, which is only handed back. */
/** a full match, which only the latest one is, comes to a megabyte or two */
export const MAX_FILM = 6 * 1024 * 1024;
export const MAX_REELS = 3000;
const KEY = /^[\w-]{1,60}$/;

export const filmRouter = Router();
const signedIn = (req: Request, res: Response, next: NextFunction): void => { if (account(req, res) !== null) next(); };

filmRouter.get('/api/careers/:id/film', signedIn, (req, res) => {
  const rows = getDb().prepare('SELECT card FROM film WHERE account = ? AND career = ?').all(req.session!.saveId!, String(req.params.id)) as Array<{ card: string }>;
  res.json({ cards: rows.map((r) => JSON.parse(r.card) as unknown) });
});

filmRouter.get('/api/careers/:id/film/:key', signedIn, (req, res) => {
  const row = getDb().prepare('SELECT card, data FROM film WHERE account = ? AND career = ? AND key = ?').get(req.session!.saveId!, String(req.params.id), String(req.params.key)) as { card: string; data: Buffer } | undefined;
  if (!row) { res.status(404).json({ error: 'No such film' }); return; }
  const card = Buffer.from(row.card), size = Buffer.alloc(4); size.writeUInt32BE(card.length);
  res.type('application/octet-stream').send(Buffer.concat([size, card, row.data]));
});

filmRouter.put('/api/careers/:id/film/:key', signedIn, express.raw({ type: 'application/octet-stream', limit: MAX_FILM }), (req, res) => {
  const who = req.session!.saveId!, career = String(req.params.id), key = String(req.params.key), body = req.body as Buffer, db = getDb();
  const n = Buffer.isBuffer(body) && body.length > 24 ? body.readUInt32BE(0) : 0, data = n && 4 + n < body.length ? body.subarray(4 + n) : null;
  let card: { match?: unknown; part?: unknown; who?: unknown } | null = null;
  try { if (data) card = JSON.parse(body.toString('utf8', 4, 4 + n)) as typeof card; } catch { card = null; }
  if (!KEY.test(key) || !data || data[0] !== 0x1f || data[1] !== 0x8b || !card || `${card.match}-${card.part}${card.who ? `-${card.who}` : ''}` !== key) { res.status(400).json({ error: 'Not a film' }); return; }
  if (!db.prepare('SELECT 1 FROM careers WHERE account = ? AND id = ?').get(who, career)) { res.status(404).json({ error: 'No such career' }); return; }
  const held = db.prepare('SELECT count(*) AS n FROM film WHERE account = ? AND career = ? AND key <> ?').get(who, career, key) as { n: number };
  if (held.n >= MAX_REELS) { res.status(409).json({ error: 'The server is keeping as much film of this career as it can' }); return; }
  db.prepare('INSERT INTO film (account, career, key, card, data) VALUES (?, ?, ?, ?, ?) ON CONFLICT(account, career, key) DO UPDATE SET card = excluded.card, data = excluded.data').run(who, career, key, JSON.stringify(card), data);
  res.json({ ok: true });
});

filmRouter.delete('/api/careers/:id/film/:key', signedIn, (req, res) => {
  getDb().prepare('DELETE FROM film WHERE account = ? AND career = ? AND key = ?').run(req.session!.saveId!, String(req.params.id), String(req.params.key));
  res.json({ ok: true });
});
