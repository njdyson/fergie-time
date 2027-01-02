import crypto from 'node:crypto';
import { getDb } from './db.js';

/** no letters or figures that are easily taken for one another */
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
/** As it is kept, however it was typed. */
export const tidy = (code: string): string => code.toUpperCase().replace(/[^A-Z0-9]/g, '');
/** As it is read out. */
export const spaced = (code: string): string => `${code.slice(0, 5)}-${code.slice(5)}`;

/** A code that lets one person make one account. Ten letters of this alphabet are far too many to guess. */
export function makeInvite(note = ''): string {
  const code = Array.from({ length: 10 }, () => LETTERS[crypto.randomInt(LETTERS.length)]).join('');
  getDb().prepare('INSERT INTO invites (code, note, made_at) VALUES (?, ?, ?)').run(code, note, Date.now());
  return spaced(code);
}
