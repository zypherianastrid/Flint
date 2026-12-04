import { describe, expect, it } from 'vitest';
import { fuzzyFilter } from './fuzzySearch';

describe('fuzzyFilter', () => {
  const items = [
    { id: 'sort-asc', title: 'Sort Lines Ascending', group: 'LINE OPERATIONS' },
    { id: 'sort-desc', title: 'Sort Lines Descending', group: 'LINE OPERATIONS' },
    { id: 'case-snake', title: 'Convert Case: snake_case', group: 'TEXT TOOLS' },
    { id: 'open-settings', title: 'Preferences: Open Settings', group: 'SETTINGS' },
  ];

  it('matches fuzzy subsequences and ranks exact/closer matches first', () => {
    const results = fuzzyFilter(items, 'sort desc', {
      keys: ['title', 'group'],
    });
    expect(results.length).toBeGreaterThan(0);
    expect(results[0]?.item.id).toBe('sort-desc');
  });

  it('returns all items with empty indices when query is blank', () => {
    const results = fuzzyFilter(items, '   ', {
      keys: ['title', 'group'],
    });
    expect(results.map((r) => r.item.id)).toEqual(items.map((i) => i.id));
  });
});
