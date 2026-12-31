const LISTING_SEARCH_COLUMNS = [
  'title',
  'description',
  'business_name',
  'city',
  'district',
  'street',
  'address',
  'vehicle_brand',
  'vehicle_model',
  'vehicle_body_type',
  'fuel_type',
  'transmission',
  'apartment_variant',
  'simple_property_type',
  'restaurant_variant',
] as const;

/** Build a PostgREST OR expression from user-entered text without exposing its filter grammar. */
export function buildListingSearchFilter(input: string): string | null {
  // PostgREST's .or() accepts a filter expression. Remove expression delimiters and
  // wildcard syntax from user input; keep Unicode letters, numbers, and spaces.
  const term = input
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .replace(/\s+/g, ' ');

  if (!term) return null;

  const pattern = `*${term}*`;
  return LISTING_SEARCH_COLUMNS.map((column) => `${column}.ilike.${pattern}`).join(',');
}
