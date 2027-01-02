import express, { Router } from 'express';
import type { NextFunction, Request, Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR } from '../db.js';
import { account, who } from '../who.js';

/**
 * Real clubs and players. The repository is public, so they are not in it: the owner uploads them as a file,
 * which is kept beside the database and read only by people who are signed in (docs/REAL.md).
 */
const NAME = /^(world\.bin|faces\/[\w-]{1,40}\.webp)$/;
/** nginx lets through twelve megabytes at a time, so the browser sends the file in parts */
export const MAX_PART = 11 * 1024 * 1024;

export function realRouterWith(dir: string): Router {
  const r = Router(), world = path.join(dir, 'world.bin');
  const owner = (req: Request, res: Response, next: NextFunction): void => {
    const w = who(req);
    if (!w) res.status(401).json({ error: 'Sign in first' }); else if (!w.owner) res.status(403).json({ error: 'Only the owner can do that' }); else next();
  };
  const signed = (req: Request, res: Response, next: NextFunction): void => { if (account(req, res) !== null) next(); };

  r.get('/api/real', signed, (_req, res) => { res.set('Cache-Control', 'no-store').json({ ready: fs.existsSync(world) }); });
  r.get('/api/real/world', signed, (_req, res) => {
    if (!fs.existsSync(world)) { res.status(404).json({ error: 'The real teams have not been added yet' }); return; }
    res.set('Cache-Control', 'private, no-cache').type('application/octet-stream').sendFile(world, { dotfiles: 'allow' });
  });
  r.use('/api/real/faces', signed, express.static(path.join(dir, 'faces'), { dotfiles: 'allow', index: false, redirect: false, setHeaders: (res) => { res.setHeader('Cache-Control', 'private, max-age=604800'); } }));

  // a part is the length of a list, the list of [name, size], and then the files themselves, one after another
  r.put('/api/real', owner, express.raw({ type: 'application/octet-stream', limit: MAX_PART }), (req, res) => {
    const b = req.body as Buffer, files: Array<[string, Buffer]> = [];
    try {
      const n = b.readUInt32BE(0); let at = 4 + n;
      for (const [name, size] of JSON.parse(b.subarray(4, at).toString('utf8')) as Array<[string, number]>) {
        if (!NAME.test(name) || !Number.isInteger(size) || size < 1 || at + size > b.length) throw new Error('bad part');
        files.push([name, b.subarray(at, at + size)]); at += size;
      }
      if (!files.length || at !== b.length) throw new Error('bad part');
    } catch { res.status(400).json({ error: 'That is not a real teams file, or it is damaged.' }); return; }
    fs.mkdirSync(path.join(dir, 'faces'), { recursive: true });
    // written beside and then moved, so nobody is ever handed half a file
    for (const [name, data] of files) { const to = path.join(dir, name); fs.writeFileSync(`${to}.new`, data); fs.renameSync(`${to}.new`, to); }
    res.json({ ok: true });
  });
  r.delete('/api/real', owner, (_req, res) => { fs.rmSync(dir, { recursive: true, force: true }); res.json({ ok: true }); });
  return r;
}
export const realRouter = realRouterWith(path.join(DATA_DIR, 'real'));
