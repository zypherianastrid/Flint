import { beforeEach, describe, expect, it } from 'vitest';
import { useSearchStore } from './searchStore';

describe('searchStore', () => {
  beforeEach(() => {
    useSearchStore.getState().reset();
  });

  it('tracks search history without duplicates and groups streaming hits by file', () => {
    const store = useSearchStore.getState();
    store.pushHistory('query');
    store.pushHistory('invoke');
    store.pushHistory('query');
    expect(useSearchStore.getState().history).toEqual(['query', 'invoke']);

    store.startStream('s-1', 'query');
    store.appendHits([
      {
        search_id: 's-1',
        file_path: 'src/features/search.ts',
        display_name: 'src/features/search.ts',
        line: 11,
        column: 36,
        match_len: 5,
        line_text: 'export function highlight(line: string, query: string) {',
        match_text: 'query',
      },
      {
        search_id: 's-1',
        file_path: 'src/features/search.ts',
        display_name: 'src/features/search.ts',
        line: 12,
        column: 31,
        match_len: 5,
        line_text: '  return line.replace(new RegExp(query, "gi"), ...)',
        match_text: 'query',
      },
    ]);
    store.finishStream({
      search_id: 's-1',
      total_matches: 2,
      files_matched: 1,
      files_scanned: 4,
      elapsed_ms: 12,
      cancelled: false,
    });

    const groups = useSearchStore.getState().groups;
    expect(groups).toHaveLength(1);
    expect(groups[0]?.hits).toHaveLength(2);
    expect(useSearchStore.getState().isSearching).toBe(false);
  });
});
