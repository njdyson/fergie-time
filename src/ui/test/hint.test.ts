import { describe, expect, it } from 'vitest';
import { place } from '../hint.tsx';

const phone = { width: 360, height: 700 }, tip = { width: 300, height: 120 }, i = (left: number, top: number) => ({ left, top, width: 20, height: 20 });
describe('where an explanation opens', () => {
  it('goes above, pointing at what it explains', () => { const p = place(i(170, 400), tip, phone); expect(p).toMatchObject({ above: true, top: 270, left: 30, arrow: 150 }); });
  it('goes below when there is no room above', () => { const p = place(i(170, 60), tip, phone); expect(p).toMatchObject({ above: false, top: 90 }); });
  it('stays on the screen at either side, still pointing the right way', () => {
    const l = place(i(4, 400), tip, phone), r = place(i(336, 400), tip, phone);
    expect(l).toMatchObject({ left: 10, arrow: 14 }); expect(r).toMatchObject({ left: 50, arrow: 286 });
  });
  it('stays on the screen when there is little room either way', () => { const p = place(i(170, 300), { width: 300, height: 500 }, phone); expect(p.top).toBeGreaterThanOrEqual(10); expect(p.top + 500).toBeLessThanOrEqual(690); });
});
