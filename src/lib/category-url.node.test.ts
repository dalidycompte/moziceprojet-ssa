import { describe, expect, it } from 'vitest';
import { filterListingsByCategory } from './category-results';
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

  it('keeps only listings matching a selected category and leaves global results unchanged', () => {
    const listings = [
      { id: 'hotel-1', category: 'hotel' },
      { id: 'apartment-1', category: 'apartment' },
      { id: 'restaurant-1', category: 'restaurant' },
      { id: 'car-1', category: 'car_rental' },
    ];

    for (const category of ['hotel', 'apartment', 'restaurant', 'car_rental']) {
      const results = filterListingsByCategory(listings, category);
      expect(results).toHaveLength(1);
      expect(results[0].category).toBe(category);
    }
    expect(filterListingsByCategory(listings)).toEqual(listings);
  });
});
