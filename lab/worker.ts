import { parentPort, workerData } from 'node:worker_threads';
const m = await import(workerData.mod) as Record<string, (a: unknown) => unknown>;
parentPort!.on('message', async (msg: { i: number; a: unknown }) => { parentPort!.postMessage({ i: msg.i, r: await m[workerData.fn]!(msg.a) }); });
