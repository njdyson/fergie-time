import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

/**
 * The key that signs login cookies. Without one of its own the server would
 * share a key printed in a public repository, and anybody could sign in as
 * anybody. So it makes one the first time it runs and keeps it with the data.
 */
export function sessionKey(dir: string): string {
  if (process.env.SESSION_SECRET) return process.env.SESSION_SECRET;
  const file = path.join(dir, 'session.key');
  try { const k = fs.readFileSync(file, 'utf8').trim(); if (k.length >= 32) return k; } catch { /* first run */ }
  const k = crypto.randomBytes(32).toString('hex');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(file, k, { mode: 0o600 });
  return k;
}
