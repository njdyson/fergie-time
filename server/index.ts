import express from 'express';
import cookieSession from 'cookie-session';
import path from 'path';
import { fileURLToPath } from 'url';
import { DATA_DIR, getDb } from './db.js';
import { sessionKey } from './secret.js';
import { healthRouter } from './routes/health.js';
import { authRouter } from './routes/auth.js';
import { careersRouter } from './routes/careers.js';
import { filmRouter } from './routes/film.js';
import { versionRouter } from './routes/version.js';

const app = express();
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const distPath = path.join(__dirname, '..', 'dist');

app.use(express.json({ limit: '50kb' }));

app.use(cookieSession({
  name: 'session',
  keys: [sessionKey(DATA_DIR)],
  maxAge: 60 * 24 * 60 * 60 * 1000,
  sameSite: 'lax',
}));

app.use(healthRouter);
app.use(authRouter);
app.use(careersRouter);
app.use(filmRouter);
app.use(versionRouter(path.join(distPath, 'version.json')));
app.use('/api', (_req, res) => { res.status(404).json({ error: 'No such thing' }); });

// Serve static frontend in production
// a portrait never changes once it is in the library
app.use('/faces', express.static(path.join(distPath, 'faces'), { maxAge: '60d', immutable: true, fallthrough: false }));
app.use(express.static(distPath));
app.get('/{*splat}', (_req, res) => {
  res.sendFile(path.join(distPath, 'index.html'));
});

// anything that went wrong, said plainly
app.use((err: Error & { status?: number }, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  const status = err.status ?? 500;
  if (status >= 500) console.error(err);
  res.status(status).json({ error: status === 413 ? 'Too large' : status < 500 ? 'Bad request' : 'The server had a problem' });
});

// Initialize database on startup
getDb();

const PORT = process.env.PORT ?? 3001;

app.listen(PORT, () => {
  console.log(`Server listening on port ${PORT}`);
});

export { app };
