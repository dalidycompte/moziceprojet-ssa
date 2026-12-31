import { describe, expect, it } from 'vitest';
import { buildListingSearchFilter } from './listing-search';

describe('buildListingSearchFilter', () => {
  it('matches listing title, establishment name, location, and category-specific attributes', () => {
    const filter = buildListingSearchFilter('Toyota');

    expect(filter).toContain('title.ilike.*Toyota*');
    expect(filter).toContain('business_name.ilike.*Toyota*');
    expect(filter).toContain('city.ilike.*Toyota*');
    expect(filter).toContain('vehicle_brand.ilike.*Toyota*');
    expect(filter).toContain('vehicle_body_type.ilike.*Toyota*');
    expect(filter).toContain('simple_property_type.ilike.*Toyota*');
    expect(filter).toContain('restaurant_variant.ilike.*Toyota*');
  });

  it('strips PostgREST filter syntax and normalizes punctuation and whitespace', () => {
    expect(buildListingSearchFilter('100% (promo),  SUV')).toContain('title.ilike.*100 promo SUV*');
    expect(buildListingSearchFilter('%,()*')).toBeNull();
  });

  it('preserves Unicode letters in French keywords', () => {
    expect(buildListingSearchFilter('Électricité')).toContain('title.ilike.*Électricité*');
  });

  it('matches category labels when listing titles use different wording', () => {
    expect(buildListingSearchFilter('appartement')).toContain('category.eq.apartment');
    expect(buildListingSearchFilter('HÔTEL')).toContain('category.eq.hotel');
    expect(buildListingSearchFilter('voiture')).toContain('category.eq.car_rental');
    expect(buildListingSearchFilter('location appartement')).not.toContain('category.eq.apartment');
  });
});
