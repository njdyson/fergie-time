import { Router } from 'express';
import type { Request, Response } from 'express';
import crypto from 'node:crypto';
import { z } from 'zod';
import { getDb } from '../db.js';
import { makeInvite, spaced, tidy } from '../invites.js';
import { who, type Who } from '../who.js';

/**
 * The fingerprint of a long random code that only the owner was given. The first signed-in account to use the
 * code becomes the owner, and after that it does nothing. The code cannot be worked out from this.
 */
const OWNER_CODE = '7e408930f70f93885778502036db0ce4d9b11cfbff4ed3776e00f8e009e5b003';
/** codes waiting to be used, at most */
export const MAX_WAITING = 50;

export function invitesRouterWith(ownerCode: string): Router {
  const r = Router();
  const owner = (req: Request, res: Response): Who | null => {
    const w = who(req);
    if (!w) { res.status(401).json({ error: 'Sign in first' }); return null; }
    if (!w.owner) { res.status(403).json({ error: 'Only the owner can do that' }); return null; }
    return w;
  };

  r.get('/api/me', (req, res) => {
    const w = who(req); res.set('Cache-Control', 'no-store');
    if (w) res.json({ name: w.name, owner: w.owner }); else res.status(401).json({ error: 'Sign in first' });
  });

  r.post('/api/owner', (req, res) => {
    const w = who(req), b = z.object({ code: z.string().max(100) }).safeParse(req.body);
    if (!w) { res.status(401).json({ error: 'Sign in first' }); return; }
    if (w.owner) { res.json({ ok: true }); return; }
    const given = crypto.createHash('sha256').update(tidy(b.success ? b.data.code : '')).digest('hex');
    const took = given === ownerCode ? getDb().prepare('UPDATE saves SET owner = 1 WHERE id = ? AND NOT EXISTS (SELECT 1 FROM saves WHERE owner = 1)').run(w.id).changes : 0;
    if (took) res.json({ ok: true }); else res.status(403).json({ error: 'That link does not work, or has been used already.' });
  });

  r.get('/api/invites', (req, res) => {
    if (!owner(req, res)) return;
    const db = getDb();
    const codes = db.prepare('SELECT code, note, made_at AS made FROM invites WHERE used_at IS NULL ORDER BY made_at DESC').all() as Array<{ code: string; note: string; made: number }>;
    const people = db.prepare(`SELECT s.id, s.team_name AS name, CAST(strftime('%s', s.created_at) AS INTEGER) * 1000 AS joined, s.owner, s.blocked, count(c.id) AS careers, max(c.saved_at) AS played,
      (SELECT note FROM invites i WHERE i.used_by = s.id) AS note FROM saves s LEFT JOIN careers c ON c.account = s.id GROUP BY s.id ORDER BY s.owner DESC, played DESC, s.id DESC`).all() as Array<Record<string, unknown>>;
    res.set('Cache-Control', 'no-store').json({ codes: codes.map((c) => ({ ...c, code: spaced(c.code) })), people: people.map((p) => ({ ...p, owner: p.owner === 1, blocked: p.blocked === 1 })) });
  });

  r.post('/api/invites', (req, res) => {
    if (!owner(req, res)) return;
    const b = z.object({ note: z.string().trim().max(60).default('') }).safeParse(req.body);
    if (!b.success) { res.status(400).json({ error: 'That name is too long' }); return; }
    const { n } = getDb().prepare('SELECT count(*) AS n FROM invites WHERE used_at IS NULL').get() as { n: number };
    if (n >= MAX_WAITING) { res.status(409).json({ error: `There are ${MAX_WAITING} codes nobody has used yet. Cancel one first.` }); return; }
    res.json({ code: makeInvite(b.data.note) });
  });

  r.delete('/api/invites/:code', (req, res) => {
    if (!owner(req, res)) return;
    getDb().prepare('DELETE FROM invites WHERE code = ? AND used_at IS NULL').run(tidy(String(req.params.code)));
    res.json({ ok: true });
  });

  /** Shut somebody out, or let them back in. Their careers are kept either way. */
  r.post('/api/people/:id', (req, res) => {
    const me = owner(req, res); if (!me) return;
    const b = z.object({ blocked: z.boolean() }).safeParse(req.body), id = Number(req.params.id);
    if (!b.success || id === me.id) { res.status(400).json({ error: 'Bad request' }); return; }
    getDb().prepare('UPDATE saves SET blocked = ? WHERE id = ?').run(b.data.blocked ? 1 : 0, id);
    res.json({ ok: true });
  });
  return r;
}
export const invitesRouter = invitesRouterWith(OWNER_CODE);
