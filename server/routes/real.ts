import { createHash } from 'node:crypto';
import express, { Router } from 'express';
import type { NextFunction, Request, Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR } from '../db.js';
import { account, who } from '../who.js';

/**
 * Real clubs and players. They come as one file, `real/real.teams`, or one the owner uploads in its place. What was
 * in it is kept beside the database and read only by people who are signed in (docs/REAL.md).
 */
const NAME = /^(world\.bin|faces\/[\w-]{1,40}\.webp)$/;
/** nginx lets through twelve megabytes at a time, so the browser sends the file in parts */
export const MAX_PART = 11 * 1024 * 1024;

/** Writes out the files in one part: the length of a list, the list of [name, size], and then the files, one after another. Throws if it is damaged. */
function unpackPart(b: Buffer, dir: string): void {
  const files: Array<[string, Buffer]> = [], n = b.readUInt32BE(0); let at = 4 + n;
  for (const [name, size] of JSON.parse(b.subarray(4, at).toString('utf8')) as Array<[string, number]>) {
    if (!NAME.test(name) || !Number.isInteger(size) || size < 1 || at + size > b.length) throw new Error('bad part');
    files.push([name, b.subarray(at, at + size)]); at += size;
  }
  if (!files.length || at !== b.length) throw new Error('bad part');
  fs.mkdirSync(path.join(dir, 'faces'), { recursive: true });
  // written beside and then moved, so nobody is ever handed half a file
  for (const [name, data] of files) { const to = path.join(dir, name); fs.writeFileSync(`${to}.new`, data); fs.renameSync(`${to}.new`, to); }
}

/** Puts the teams that come with the game in place, once for each version of the file, so that what the owner chose since is left alone. */
export function bringReal(file: string, dir: string): boolean {
  const note = `${dir}.from`;
  try {
    if (!fs.existsSync(file)) return false;
    const b = fs.readFileSync(file), mark = createHash('sha256').update(b).digest('hex');
    if (fs.existsSync(note) && fs.readFileSync(note, 'utf8') === mark) return false;
    for (let at = 0; at < b.length;) { const n = b.readUInt32BE(at); if (at + 4 + n > b.length) throw new Error('cut short'); unpackPart(b.subarray(at + 4, at + 4 + n), dir); at += 4 + n; }
    fs.writeFileSync(note, mark);
    return true;
  } catch (e) { console.error('The real teams could not be put in place:', e); return false; }
}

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

  r.put('/api/real', owner, express.raw({ type: 'application/octet-stream', limit: MAX_PART }), (req, res) => {
    try { unpackPart(req.body as Buffer, dir); } catch { res.status(400).json({ error: 'That is not a real teams file, or it is damaged.' }); return; }
    res.json({ ok: true });
  });
  r.delete('/api/real', owner, (_req, res) => { fs.rmSync(dir, { recursive: true, force: true }); res.json({ ok: true }); });
  return r;
}
export const realRouter = realRouterWith(path.join(DATA_DIR, 'real'));
