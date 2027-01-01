import { expect, it } from 'vitest';
import { fresh } from '../heart.ts';

it('calls the same energy the same thing everywhere: fresh, tired, running on empty', () => {
  expect([1, 0.7, 0.69, 0.5, 0.49].map(fresh)).toEqual(['good', 'good', 'amber', 'amber', 'bad']);
});
