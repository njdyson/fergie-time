import { trying } from './worth.ts';
trying(1); const L = (globalThis as any).LOG; console.log(L.slice(0, 70).map((r: any) => r.map((v: any) => typeof v === 'number' && v % 1 ? v.toFixed(3) : v).join(' ')).join('\n'));
