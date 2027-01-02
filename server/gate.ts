import express, { Router } from 'express';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { who } from './who.js';

/** What a browser or a phone asks for without saying who it is, and what the sign-in page is drawn with. None of it is the game. */
const OPEN = ['/icon.svg', '/manifest.webmanifest', '/stadium.webp', '/sw.js', ...['any-192', 'any-512', 'full-192', 'full-512', 'apple-180'].map((n) => `/icons/${n}.png`)];

/** The files behind the sign-in page, as the build listed them. Read each time, because the files change a little before the server restarts. */
function doorFiles(dist: string): string[] {
  try { return JSON.parse(readFileSync(path.join(dist, 'door.json'), 'utf8')) as string[]; } catch { return []; }
}

/**
 * The built game, for people who are signed in. Everybody else gets the sign-in page and the few files it
 * needs. It works from a list of what is open, so a file nobody thought about is shut.
 */
export function gate(dist: string): Router {
  const r = Router(), files = express.static(dist, { index: false });
  const page = (name: string) => (_req: express.Request, res: express.Response): void => { res.set('Cache-Control', 'no-store').sendFile(path.join(dist, name)); };
  r.use((req, res, next) => {
    const w = who(req);
    if (w) {
      const day = Math.floor(Date.now() / 86_400_000);
      if (req.session!.day !== day) req.session!.day = day;
      next(); return;
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.status(401).json({ error: 'Sign in first' }); return; }
    if (OPEN.includes(req.path) || doorFiles(dist).includes(req.path)) { files(req, res, next); return; }
    // a page is being opened: show them the door. Anything else is a file they may not have
    if (!path.extname(req.path) || req.path.endsWith('.html')) { page('door.html')(req, res); return; }
    res.status(401).set('Cache-Control', 'no-store').json({ error: 'Sign in first' });
  });
  // a portrait never changes once it is in the library
  r.use('/faces', express.static(path.join(dist, 'faces'), { fallthrough: false, setHeaders: (res) => { res.setHeader('Cache-Control', 'private, max-age=5184000, immutable'); } }));
  r.get(['/', '/index.html'], page('index.html'));
  r.use(files);
  r.get('/{*splat}', page('index.html'));
  return r;
}
