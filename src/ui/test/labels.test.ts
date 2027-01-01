import { describe, expect, it } from 'vitest';
import { placeLabels } from '../labels.ts';

describe('names on a pitch', () => {
  it('go under the marker when there is room', () => { const [a] = placeLabels([{ x: 50, y: 30, text: 'Osborne' }], 2, 2); expect(a!.x).toBe(50); expect(a!.y).toBeGreaterThan(32); });
  it('move out of the way of somebody standing just below', () => { const [a] = placeLabels([{ x: 50, y: 30, text: 'Osborne' }, { x: 50, y: 34, text: 'Hobbs' }], 2, 2); expect(a!.y).toBeLessThanOrEqual(30); });
  it('stay on the pitch', () => { const [a] = placeLabels([{ x: 50, y: 67, text: 'Osborne' }], 2, 2); expect(a!.y).toBeLessThan(67); });
  it('keep two men side by side apart', () => { const at = placeLabels([{ x: 50, y: 30, text: 'Ramsbottom' }, { x: 55, y: 30, text: 'Butterworth' }], 2, 2); expect(Math.abs(at[0]!.y - at[1]!.y)).toBeGreaterThan(2); });
});
