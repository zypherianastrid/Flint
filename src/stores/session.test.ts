import { describe, expect, it, beforeEach } from 'vitest';
import { useEditorStore } from './editorStore';
import { loadSessionSnapshot, saveSessionSnapshot } from '../core/config/sessionService';

describe('Split View, Clone Tab & Hot Exit Session Restore', () => {
  beforeEach(() => {
    useEditorStore.getState().reset();
  });

  it('supports splitting right/down and cloning the active buffer', () => {
    const id1 = useEditorStore.getState().newTab({ title: 'search.ts', content: 'const a = 1;' });
    const id2 = useEditorStore.getState().newTab({ title: 'editor.tsx', content: 'export const x = 2;' });
    useEditorStore.getState().setActiveTab(id1);

    useEditorStore.getState().setSplitMode('horizontal', id2);
    expect(useEditorStore.getState().splitMode).toBe('horizontal');
    expect(useEditorStore.getState().secondaryTabId).toBe(id2);

    useEditorStore.getState().cloneActiveToSplit('horizontal');
    expect(useEditorStore.getState().secondaryTabId).toBe(id1);

    useEditorStore.getState().updateContent(id1, 'const a = 99;');
    const tab = useEditorStore.getState().tabs.find((t) => t.id === id1);
    expect(tab?.content).toBe('const a = 99;');

    useEditorStore.getState().setSplitMode('none');
    expect(useEditorStore.getState().splitMode).toBe('none');
  });

  it('saves and restores unsaved buffers via hot-exit session snapshot', async () => {
    const id = useEditorStore.getState().newTab({ title: 'notes.md', content: '# Original' });
    useEditorStore.getState().updateContent(id, '# Unsaved edit');
    useEditorStore.getState().setSplitMode('horizontal', id);

    const snapshot = useEditorStore.getState().exportSessionSnapshot();
    await saveSessionSnapshot(snapshot);

    useEditorStore.getState().reset();
    expect(useEditorStore.getState().tabs.length).toBe(0);

    const restored = await loadSessionSnapshot();
    expect(restored).not.toBeNull();
    if (restored) {
      useEditorStore.getState().hydrateSessionSnapshot(restored);
    }

    const state = useEditorStore.getState();
    expect(state.tabs.length).toBe(1);
    expect(state.tabs[0]?.title).toBe('notes.md');
    expect(state.tabs[0]?.content).toBe('# Unsaved edit');
    expect(state.tabs[0]?.isDirty).toBe(true);
    expect(state.splitMode).toBe('horizontal');
  });
});
