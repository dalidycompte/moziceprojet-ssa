export interface CategoryLocationFilters {
  country?: string;
  city?: string;
  district?: string;
}

export function buildCategoryUrl(path: string, filters: CategoryLocationFilters): string {
  const params = new URLSearchParams();

  for (const key of ['country', 'city', 'district'] as const) {
    const value = filters[key];
    if (value) params.set(key, value);
  }

  const query = params.toString();
  return query ? `${path}?${query}` : path;
}
