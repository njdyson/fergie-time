import { Router } from 'express';
import { readFileSync } from 'node:fs';

/**
 * Which version is live. Read once as the server starts, not on each request: the
 * files change a little before the server restarts, and nobody should be told to refresh until it has.
 */
export function versionRouter(file: string): Router {
  let live: unknown = null;
  try { live = JSON.parse(readFileSync(file, 'utf8')); } catch { /* nothing has been built here */ }
  const r = Router();
  r.get('/api/version', (_req, res) => {
    res.set('Cache-Control', 'no-store');
    if (live) res.json(live); else res.status(404).json({ error: 'Not known' });
  });
  return r;
}
