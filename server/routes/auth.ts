import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { getDb } from '../db.js';
import { tidy } from '../invites.js';

const Login = z.object({ teamName: z.string().min(1).max(50), password: z.string().min(1).max(100) });
/** Accounts from before invite codes may have shorter passwords, and go on working. */
const Register = z.object({ teamName: z.string().trim().min(1).max(50), password: z.string().min(8).max(100), invite: z.string().max(100).default('') });

/** Wrong passwords in a row, by where they came from and whose account. Forgotten when the server restarts. */
const wrong = new Map<string, { n: number; since: number }>();
export const TRIES = 10;
const WAIT = 15 * 60_000;
function tooMany(key: string): boolean {
  const now = Date.now();
  if (wrong.size > 5000) for (const [k, v] of wrong) if (now - v.since > WAIT) wrong.delete(k);
  const w = wrong.get(key);
  if (w && now - w.since > WAIT) { wrong.delete(key); return false; }
  return (w?.n ?? 0) >= TRIES;
}

export const authRouter = Router();

authRouter.post('/api/auth/register', async (req, res) => {
  const parsed = Register.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: 'Use a name of up to 50 letters and a password of at least 8.' }); return; }
  const { teamName, password } = parsed.data, code = tidy(parsed.data.invite), db = getDb();

  // the code first, so that a stranger learns nothing about who is here
  if (!db.prepare('SELECT 1 FROM invites WHERE code = ? AND used_at IS NULL').get(code)) { res.status(403).json({ error: 'That invite code does not work. Each one can be used once.' }); return; }
  const taken = (): boolean => !!db.prepare('SELECT 1 FROM saves WHERE team_name = ? COLLATE NOCASE').get(teamName);
  if (taken()) { res.status(409).json({ error: 'That name is taken.' }); return; }

  const hash = await bcrypt.hash(password, 10);
  // both at once or neither: two people with one code cannot both get in, and a name that goes meanwhile does not use the code up
  const id = db.transaction((): number | null => {
    if (taken() || !db.prepare('SELECT 1 FROM invites WHERE code = ? AND used_at IS NULL').get(code)) return null;
    const made = Number(db.prepare('INSERT INTO saves (team_name, password_hash, game_state, version) VALUES (?, ?, ?, ?)').run(teamName, hash, '{}', 1).lastInsertRowid);
    db.prepare('UPDATE invites SET used_by = ?, used_at = ? WHERE code = ?').run(made, Date.now(), code);
    return made;
  })();
  if (id === null) { res.status(409).json({ error: 'That name or code has just been used.' }); return; }

  req.session!.saveId = id;
  req.session!.teamName = teamName;
  res.json({ success: true, teamName });
});

authRouter.post('/api/auth/login', async (req, res) => {
  const parsed = Login.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: 'Enter your name and password.' }); return; }
  const { teamName, password } = parsed.data, key = `${req.ip} ${teamName.toLowerCase()}`;
  if (tooMany(key)) { res.status(429).json({ error: 'Too many wrong passwords. Try again in a quarter of an hour.' }); return; }

  // phones like to start a name with a capital: take the nearest if the exact one is not there
  const all = getDb().prepare('SELECT id, team_name, password_hash, blocked FROM saves WHERE team_name = ? COLLATE NOCASE').all(teamName.trim()) as Array<{ id: number; team_name: string; password_hash: string; blocked: number }>;
  const row = all.find((r) => r.team_name === teamName) ?? (all.length === 1 ? all[0] : undefined);
  if (!row || !await bcrypt.compare(password, row.password_hash)) {
    const w = wrong.get(key); wrong.set(key, { n: (w?.n ?? 0) + 1, since: w?.since ?? Date.now() });
    res.status(401).json({ error: 'That name and password do not match.' });
    return;
  }
  wrong.delete(key);
  if (row.blocked) { res.status(403).json({ error: 'This account has been closed.' }); return; }

  req.session!.saveId = row.id;
  req.session!.teamName = row.team_name;
  res.json({ success: true, teamName: row.team_name });
});

authRouter.post('/api/auth/logout', (req, res) => {
  req.session = null;
  res.json({ success: true });
});
