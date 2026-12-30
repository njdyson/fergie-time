/** Runs jobs across CPU cores. A job is a module export called with plain data. */
import { Worker } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';

export async function runAll<A, R>(mod: string, fn: string, args: A[]): Promise<R[]> {
  const out: R[] = new Array(args.length);
  let next = 0;
  const n = Math.min(availableParallelism(), args.length);
  await Promise.all(Array.from({ length: n }, () => new Promise<void>((ok, bad) => {
    const w = new Worker(fileURLToPath(new URL('./worker.ts', import.meta.url)), { workerData: { mod, fn } });
    const feed = (): void => { if (next >= args.length) { void w.terminate(); ok(); return; } const i = next++; w.postMessage({ i, a: args[i] }); };
    w.on('message', (m: { i: number; r: R }) => { out[m.i] = m.r; feed(); });
    w.on('error', bad);
    feed();
  })));
  return out;
}
