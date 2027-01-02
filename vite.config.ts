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
/** Which files the sign-in page needs. They are all the server gives to somebody who has not signed in, so the page must not import the game. */
const door: Plugin = {
  name: 'door',
  generateBundle: { order: 'post', handler(_, bundle) {
    const files = new Set<string>(), add = (name: string): void => {
      const c = bundle[name]; if (files.has(name) || c?.type !== 'chunk') return;
      files.add(name);
      for (const f of [...c.viteMetadata?.importedCss ?? [], ...c.viteMetadata?.importedAssets ?? []]) files.add(f);
      for (const m of Object.keys(c.modules)) if (/\/src\/(engine|world|match|talk)\//.test(m)) this.error(`The sign-in page would give away ${m}`);
      c.imports.forEach(add);
    };
    for (const c of Object.values(bundle)) if (c.type === 'chunk' && c.facadeModuleId?.endsWith('/door.html')) add(c.fileName);
    if (!files.size) this.error('The sign-in page is missing');
    for (const f of [...files]) { const a = bundle[f]; if (f.endsWith('.css') && a?.type === 'asset') for (const [, u] of String(a.source).matchAll(/url\(["']?\/(assets\/[^"')]+)/g)) files.add(u!); }
    this.emitFile({ type: 'asset', fileName: 'door.json', source: JSON.stringify([...files].map((f) => `/${f}`)) });
  } },
};

export default defineConfig({
  define: { __VERSION__: JSON.stringify(version) },
  plugins: [versionFile, offline, door],
  build: {
    target: 'es2022',
    rollupOptions: { input: ['index.html', 'door.html'] },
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
