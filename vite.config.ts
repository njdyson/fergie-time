import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';

/** Which version this is: the commit it was built from and when that was made. */
function build(): { id: string; at: string } {
  try {
    const [id, at] = execSync('git log -1 --format=%h/%cI', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim().split('/');
    if (id && at) return { id, at };
  } catch { /* not a git checkout: the time of the build has to do */ }
  const at = new Date().toISOString();
  return { id: at, at };
}
const version = build();
/** Leaves the same answer beside the game, for the server to give to anyone who asks what is live. */
const versionFile: Plugin = { name: 'version-file', generateBundle() { this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify(version) }); } };
/** The service worker, told which files make up this version so that it can keep them for when there is no connection. */
const offline: Plugin = {
  name: 'offline',
  generateBundle(_, bundle) {
    const files = ['/', '/manifest.webmanifest', '/icon.svg', '/stadium.webp', ...Object.keys(bundle).filter((f) => f.startsWith('assets/')).map((f) => `/${f}`)];
    this.emitFile({ type: 'asset', fileName: 'sw.js', source: readFileSync(new URL('./src/sw.js', import.meta.url), 'utf8').replace('__ID__', version.id).replace('__FILES__', () => JSON.stringify(files)) });
  },
};

export default defineConfig({
  define: { __VERSION__: JSON.stringify(version) },
  plugins: [versionFile, offline],
  build: {
    target: 'es2022',
    // somebody in the middle of a season still has the last version open, and it fetches its match engine as it goes
    emptyOutDir: false,
  },
  server: {
    proxy: {
      '/api': {
        target: 'http://localhost:3001',
        changeOrigin: true,
      },
    },
  },
});
