import { runAll } from './pool.ts';
import { ols } from './guard.ts';
import { Act } from '../src/engine/types.ts';
const N = Number(process.argv[2]), T: any[] = (await runAll<number, any[]>(new URL('./guard.ts', import.meta.url).href, 'go', Array.from({ length: N }, (_, i) => i))).flat();
const ms = (v: number[]) => { const m = v.reduce((a, b) => a + b, 0) / v.length; return [m, Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / v.length / v.length)]; };
for (const [name, act] of [['press', Act.PRESS], ['cover', Act.COVER], ['mark', Act.MARK]] as const) {
  const Q = T.flatMap((t) => { const k = t.on.findIndex((o: any) => o[0] === act); return k >= 0 && (t.did === k || t.did < 0) ? [{ t, g: t.on[k][2][0], h: t.on[k][3], w: t.did === k ? 0.5 : -0.5 }] : []; });
  const X = Q.map(({ t, g, h, w }) => [w, w * g, -w * h, 1, t.now, t.x / 100, g, h]), [b, e] = ols(X, Q.map(({ t }) => t.gave - t.took));
  console.log(name, 'const, gain, hole', b.slice(0, 3).map((v, i) => v.toFixed(4) + '±' + e[i]!.toFixed(4)).join('  '));
  for (const [nm, f] of [['gain', (q: any) => q.g], ['hole', (q: any) => q.h], ['x', (q: any) => q.t.x]] as const) {
    const s = [...Q].sort((a, b) => f(a) - f(b)), k = 6, row: string[] = [];
    for (let i = 0; i < k; i++) { const c = s.slice(Math.floor(i * s.length / k), Math.floor((i + 1) * s.length / k)), v = (u: any) => u.t.gave - u.t.took, a = ms(c.filter((u) => u.w > 0).map(v)), z = ms(c.filter((u) => u.w < 0).map(v)); row.push(`${f(c[c.length >> 1]).toFixed(4)}:${((a[0]! - z[0]!) * 1000).toFixed(1)}±${(Math.hypot(a[1]!, z[1]!) * 1000).toFixed(1)}`); }
    console.log('  by', nm, row.join('  '));
  }
}
