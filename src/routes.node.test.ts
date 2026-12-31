import { describe, expect, it } from 'vitest';
import { ACCOUNT_TYPES } from './lib/constants';
import { routes } from './routes';

describe('public listing search routes', () => {
  it('allows anonymous access to global keyword search', () => {
    expect(routes.find((route) => route.path === '/search')?.public).toBe(true);
  });

  it('keeps each category search route public and separately addressable', () => {
    const paths = routes.filter((route) => route.public).map((route) => route.path);
    for (const category of ACCOUNT_TYPES) {
      expect(paths).toContain(category.path);
    }
    expect(new Set(ACCOUNT_TYPES.map((category) => category.path)).size).toBe(ACCOUNT_TYPES.length);
  });
});
