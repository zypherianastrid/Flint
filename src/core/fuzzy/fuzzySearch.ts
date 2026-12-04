import Fuse, { type FuseOptionKey, type RangeTuple } from 'fuse.js';

export interface FuzzyMatchResult<T> {
  item: T;
  score: number;
  indices: readonly RangeTuple[];
}

export interface FuzzyFilterOptions<T> {
  keys: FuseOptionKey<T>[];
  threshold?: number;
}

/** Filters and ranks items using Fuse.js while encapsulating the third-party API. */
export function fuzzyFilter<T>(
  items: readonly T[],
  query: string,
  options: FuzzyFilterOptions<T>,
): FuzzyMatchResult<T>[] {
  const trimmed = query.trim();
  if (!trimmed) {
    return items.map((item) => ({ item, score: 0, indices: [] }));
  }
  const fuse = new Fuse(items, {
    keys: options.keys,
    threshold: options.threshold ?? 0.4,
    includeScore: true,
    includeMatches: true,
    ignoreLocation: true,
  });

  return fuse.search(trimmed).map((res) => {
    const firstMatch = res.matches?.[0];
    return {
      item: res.item,
      score: res.score ?? 0,
      indices: firstMatch?.indices ?? [],
    };
  });
}
