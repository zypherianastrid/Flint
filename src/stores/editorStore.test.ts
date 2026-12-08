import { beforeEach, describe, expect, it } from 'vitest';
import { useEditorStore } from '../stores/editorStore';
import { detectLanguageId } from '../features/editor/languages';

describe('editorStore & language detection', () => {
  beforeEach(() => {
    useEditorStore.getState().reset();
  });

  it('detects languages from file extension and shebang', () => {
    expect(detectLanguageId('search.ts', '')).toBe('typescript');
    expect(detectLanguageId('main.rs', '')).toBe('rust');
    expect(detectLanguageId('README.md', '')).toBe('markdown');
    expect(detectLanguageId('script', '#!/usr/bin/env python3\nprint(1)')).toBe('python');
    expect(detectLanguageId('run', '#!/bin/bash\necho hi')).toBe('shell');
  });

  it('creates, updates dirty state, pins, reorders, and closes tabs safely', () => {
    const store = useEditorStore.getState();
    const id1 = store.newTab({ title: 'one.ts', content: 'const a = 1;' });
    const id2 = store.newTab({ title: 'two.ts', content: 'const b = 2;' });
    const id3 = store.newTab({ title: 'three.ts', content: 'const c = 3;' });

    expect(useEditorStore.getState().tabs.map((t) => t.id)).toEqual([id1, id2, id3]);
    expect(useEditorStore.getState().activeTabId).toBe(id3);

    useEditorStore.getState().updateContent(id2, 'const b = 22;');
    expect(useEditorStore.getState().tabs.find((t) => t.id === id2)?.isDirty).toBe(true);

    useEditorStore.getState().togglePin(id1);
    expect(useEditorStore.getState().tabs.find((t) => t.id === id1)?.isPinned).toBe(true);

    useEditorStore.getState().closeSavedTabs();
    // Pinned id1 and dirty id2 remain; clean unpinned id3 is closed
    expect(useEditorStore.getState().tabs.map((t) => t.id)).toEqual([id1, id2]);
  });

  it('updates file extension automatically when changing tab language', () => {
    const store = useEditorStore.getState();
    const id = store.newTab({ title: 'untitled-2.txt', content: '' });

    store.setTabLanguage(id, 'sass');
    let tab = useEditorStore.getState().tabs.find((t) => t.id === id);
    expect(tab?.language).toBe('sass');
    expect(tab?.title).toBe('untitled-2.sass');

    store.setTabLanguage(id, 'python');
    tab = useEditorStore.getState().tabs.find((t) => t.id === id);
    expect(tab?.language).toBe('python');
    expect(tab?.title).toBe('untitled-2.py');

    store.setTabLanguage(id, 'typescript');
    tab = useEditorStore.getState().tabs.find((t) => t.id === id);
    expect(tab?.language).toBe('typescript');
    expect(tab?.title).toBe('untitled-2.ts');

    store.setTabLanguage(id, 'plaintext');
    tab = useEditorStore.getState().tabs.find((t) => t.id === id);
    expect(tab?.language).toBe('plaintext');
    expect(tab?.title).toBe('untitled-2.txt');
  });
});
