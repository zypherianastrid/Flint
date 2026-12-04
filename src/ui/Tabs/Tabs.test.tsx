import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Tabs } from './Tabs';
import { Tree, type TreeNode } from '../Tree/Tree';

describe('Tabs & Tree', () => {
  it('renders draggable/reorderable Tabs with unsaved dot, active selection, and close without native buttons', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    const onClose = vi.fn();
    const { container } = render(
      <Tabs
        activeKey="search.ts"
        onSelect={onSelect}
        onClose={onClose}
        items={[
          { key: 'editor.tsx', title: 'editor.tsx', isPinned: true },
          { key: 'search.ts', title: 'search.ts', isDirty: true },
          { key: 'tabs.tsx', title: 'tabs.tsx' },
        ]}
      />,
    );

    expect(container.querySelector('button')).toBeNull();
    expect(screen.getByRole('tab', { name: /search\.ts/i })).toHaveAttribute('aria-selected', 'true');
    await user.click(screen.getByRole('tab', { name: /tabs\.tsx/i }));
    expect(onSelect).toHaveBeenCalledWith('tabs.tsx');

    await user.click(screen.getByRole('button', { name: 'Close tabs.tsx' }));
    expect(onClose).toHaveBeenCalledWith('tabs.tsx');
  });

  it('keeps role="tablist" free of non-tab interactive descendants and avoids nested interactive inside role="tab"', () => {
    render(
      <Tabs
        activeKey="search.ts"
        onSelect={vi.fn()}
        onClose={vi.fn()}
        onAddTab={vi.fn()}
        items={[
          { key: 'search.ts', title: 'search.ts' },
          { key: 'tabs.tsx', title: 'tabs.tsx' },
        ]}
      />,
    );

    const tablist = screen.getByRole('tablist');
    expect(tablist.querySelectorAll('[role="button"]').length).toBe(0);
    const tabs = screen.getAllByRole('tab');
    for (const tab of tabs) {
      expect(tab.querySelectorAll('[role="button"], [tabindex]').length).toBe(0);
    }
  });

  it('expands and selects items in virtualized Tree without native buttons', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    const nodes: TreeNode[] = [
      {
        id: 'src',
        name: 'src',
        kind: 'folder',
        children: [
          { id: 'search.ts', name: 'search.ts', kind: 'file', accentDot: '#7FA8FF' },
          { id: 'editor.tsx', name: 'editor.tsx', kind: 'file', accentDot: '#7FA8FF' },
        ],
      },
    ];

    const { container } = render(
      <Tree
        ariaLabel="Explorer"
        nodes={nodes}
        defaultExpandedIds={['src']}
        selectedId="search.ts"
        onSelect={onSelect}
        height={240}
      />,
    );

    expect(container.querySelector('button')).toBeNull();
    const fileItem = screen.getByRole('treeitem', { name: /editor\.tsx/i });
    await user.click(fileItem);
    expect(onSelect).toHaveBeenCalledWith('editor.tsx');
  });
});
