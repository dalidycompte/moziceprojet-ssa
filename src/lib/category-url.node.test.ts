import { describe, expect, it } from 'vitest';
import { buildCategoryUrl } from './category-url';

describe('buildCategoryUrl', () => {
  it('preserves country, city, and district on a category shortcut', () => {
    expect(
      buildCategoryUrl('/hotels', {
        country: 'SN',
        city: 'Dakar',
        district: 'Plateau Centre',
      }),
    ).toBe('/hotels?country=SN&city=Dakar&district=Plateau+Centre');
  });

  it('omits unset location filters and returns the path without a query when all are empty', () => {
    expect(buildCategoryUrl('/cars', { country: 'SN', city: '', district: undefined })).toBe('/cars?country=SN');
    expect(buildCategoryUrl('/cars', { country: '', city: '', district: '' })).toBe('/cars');
  });
});
