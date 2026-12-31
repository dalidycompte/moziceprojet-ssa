export function filterListingsByCategory<T extends { category: string }>(
  listings: T[],
  category?: string,
): T[] {
  return category ? listings.filter((listing) => listing.category === category) : listings;
}
