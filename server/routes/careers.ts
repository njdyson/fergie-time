import express, { Router } from 'express';
import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { getDb } from '../db.js';

/** A career is a gzip file the game made. The server keeps it and hands it back; it never looks inside. */
const Slot = z.object({
  id: z.string().min(1).max(40).regex(/^[\w-]+$/), manager: z.string().max(60), club: z.string().max(60), short: z.string().max(6), colours: z.tuple([z.string().max(9), z.string().max(9)]),
  season: z.string().max(12), line: z.string().max(80), savedAt: z.number(),
  /** the save this was carried on from; games from before this was noted leave it out */
  base: z.number().nullable().optional(),
});
export const MAX_SIZE = 12 * 1024 * 1024;
export const MAX_CAREERS = 8;

export const careersRouter = Router();

export function account(req: Request, res: Response): number | null {
  const id = req.session?.saveId;
  if (!id || !getDb().prepare('SELECT 1 FROM saves WHERE id = ?').get(id)) { res.status(401).json({ error: 'Sign in first' }); return null; }
  return id;
}

careersRouter.get('/api/careers', (req, res) => {
  const who = account(req, res); if (who === null) return;
  const rows = getDb().prepare('SELECT slot FROM careers WHERE account = ? ORDER BY saved_at DESC').all(who) as Array<{ slot: string }>;
  res.json({ slots: rows.map((r) => JSON.parse(r.slot) as unknown) });
});

careersRouter.get('/api/careers/:id', (req, res) => {
  const who = account(req, res); if (who === null) return;
  const row = getDb().prepare('SELECT slot, data FROM careers WHERE account = ? AND id = ?').get(who, req.params.id) as { slot: string; data: Buffer } | undefined;
  if (!row) { res.status(404).json({ error: 'No such career' }); return; }
  res.set('X-Career', encodeURIComponent(row.slot)).type('application/octet-stream').send(row.data);
});

// who you are is checked before the body is read
careersRouter.put('/api/careers/:id', (req: Request, res: Response, next: NextFunction) => { if (account(req, res) !== null) next(); }, express.raw({ type: 'application/octet-stream', limit: MAX_SIZE }), (req, res) => {
  const who = req.session!.saveId!, id = String(req.params.id);
  let slot;
  try { slot = Slot.safeParse(JSON.parse(decodeURIComponent(String(req.headers['x-career'] ?? '')))); } catch { slot = null; }
  if (!slot?.success || slot.data.id !== id) { res.status(400).json({ error: 'Bad career description' }); return; }
  const data = req.body as Buffer;
  if (!Buffer.isBuffer(data) || data.length < 20 || data[0] !== 0x1f || data[1] !== 0x8b) { res.status(400).json({ error: 'Not a career file' }); return; }
  const db = getDb();
  // another device may have carried it on since: only the save this one came from may be written over
  const has = db.prepare('SELECT slot, saved_at FROM careers WHERE account = ? AND id = ?').get(who, id) as { slot: string; saved_at: number } | undefined, { base, savedAt } = slot.data;
  if (has && has.saved_at !== savedAt && (base === undefined ? (JSON.parse(has.slot) as { base?: number | null }).base !== undefined : base !== has.saved_at)) { res.status(412).json({ error: 'This career has been carried on somewhere else', savedAt: has.saved_at }); return; }
  const mine = db.prepare('SELECT count(*) AS n FROM careers WHERE account = ? AND id <> ?').get(who, id) as { n: number };
  if (mine.n >= MAX_CAREERS) { res.status(409).json({ error: `The server keeps ${MAX_CAREERS} careers for you. Delete one first.` }); return; }
  db.prepare('INSERT INTO careers (account, id, slot, data, saved_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(account, id) DO UPDATE SET slot = excluded.slot, data = excluded.data, saved_at = excluded.saved_at').run(who, id, JSON.stringify(slot.data), data, slot.data.savedAt);
  res.json({ ok: true });
});

careersRouter.delete('/api/careers/:id', (req, res) => {
  const who = account(req, res); if (who === null) return;
  getDb().prepare('DELETE FROM careers WHERE account = ? AND id = ?').run(who, String(req.params.id));
  res.json({ ok: true });
});
