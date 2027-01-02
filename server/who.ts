import type { Request, Response } from 'express';
import { getDb } from './db.js';

export interface Who { id: number; name: string; owner: boolean }

/** Who is asking, or null for a stranger and for anybody who has been shut out. Asked afresh every time, so shutting somebody out works at once. */
export function who(req: Request): Who | null {
  const id = req.session?.saveId;
  const r = id ? getDb().prepare('SELECT team_name, owner FROM saves WHERE id = ? AND blocked = 0').get(id) as { team_name: string; owner: number } | undefined : undefined;
  return r ? { id: id!, name: r.team_name, owner: r.owner === 1 } : null;
}

/** The account asking, or null once a stranger has been told to sign in. */
export function account(req: Request, res: Response): number | null {
  const w = who(req);
  if (!w) { res.status(401).json({ error: 'Sign in first' }); return null; }
  return w.id;
}
