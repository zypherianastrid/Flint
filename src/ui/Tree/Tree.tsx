import React, { useMemo, useRef, useState } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import clsx from 'clsx';
import { Icon } from '../Icon/Icon';
import { FileIcon } from '../FileIcon/FileIcon';
import styles from './Tree.module.css';

export interface TreeNode {
  id: string;
  name: string;
  kind: 'folder' | 'file';
  accentDot?: string;
  children?: readonly TreeNode[];
}

interface FlatTreeRow {
  node: TreeNode;
  depth: number;
  isExpanded: boolean;
}

export interface TreeProps {
  ariaLabel: string;
  nodes: readonly TreeNode[];
  selectedId?: string;
  defaultExpandedIds?: readonly string[];
  expandedIds?: readonly string[];
  onExpandedChange?: (ids: string[]) => void;
  onSelect?: (id: string) => void;
  height?: number;
  className?: string;
}

function flattenNodes(
  nodes: readonly TreeNode[],
  expanded: Set<string>,
  depth = 0,
  out: FlatTreeRow[] = [],
): FlatTreeRow[] {
  for (const node of nodes) {
    const isExpanded = node.kind === 'folder' && expanded.has(node.id);
    out.push({ node, depth, isExpanded });
    if (isExpanded && node.children) {
      flattenNodes(node.children, expanded, depth + 1, out);
    }
  }
  return out;
}

/** Virtualized hierarchical file tree backed by @tanstack/react-virtual matching Main.dc.html. */
export function Tree({
  ariaLabel,
  nodes,
  selectedId,
  defaultExpandedIds = [],
  expandedIds: controlledExpanded,
  onExpandedChange,
  onSelect,
  height = 360,
  className,
}: TreeProps) {
  const parentRef = useRef<HTMLDivElement>(null);
  const [uncontrolledExpanded, setUncontrolledExpanded] = useState<string[]>([...defaultExpandedIds]);
  const expandedList = controlledExpanded ?? uncontrolledExpanded;
  const expandedSet = useMemo(() => new Set(expandedList), [expandedList]);

  const rows = useMemo(() => flattenNodes(nodes, expandedSet), [nodes, expandedSet]);

  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 28,
    overscan: 10,
    initialRect: { width: 248, height },
  });

  const toggleExpand = (id: string) => {
    const next = expandedSet.has(id)
      ? expandedList.filter((item) => item !== id)
      : [...expandedList, id];
    if (controlledExpanded === undefined) {
      setUncontrolledExpanded(next);
    }
    onExpandedChange?.(next);
  };

  const handleRowActivate = (row: FlatTreeRow) => {
    if (row.node.kind === 'folder') {
      toggleExpand(row.node.id);
    } else {
      onSelect?.(row.node.id);
    }
  };

  const virtualItems = virtualizer.getVirtualItems();
  const fallbackItems =
    virtualItems.length === 0 && rows.length > 0
      ? rows.slice(0, Math.ceil(height / 28) + 10).map((_, index) => ({
          index,
          start: index * 28,
        }))
      : virtualItems;

  return (
    <div
      ref={parentRef}
      role="tree"
      aria-label={ariaLabel}
      className={clsx(styles.tree, className)}
      style={{ height }}
    >
      <div style={{ height: virtualizer.getTotalSize(), position: 'relative', width: '100%' }}>
        {fallbackItems.map((vRow) => {
          const row = rows[vRow.index];
          if (!row) return null;
          const isSelected = row.node.id === selectedId;
          return (
            <div
              key={row.node.id}
              role="treeitem"
              aria-level={row.depth + 1}
              aria-expanded={row.node.kind === 'folder' ? row.isExpanded : undefined}
              aria-selected={isSelected}
              tabIndex={isSelected || vRow.index === 0 ? 0 : -1}
              className={clsx(styles.row, isSelected && styles.rowSelected)}
              style={{
                paddingLeft: 8 + row.depth * 16,
                transform: `translateY(${vRow.start}px)`,
              }}
              onClick={() => handleRowActivate(row)}
              onKeyDown={(e: React.KeyboardEvent<HTMLDivElement>) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  handleRowActivate(row);
                } else if (e.key === 'ArrowRight' && row.node.kind === 'folder' && !row.isExpanded) {
                  e.preventDefault();
                  toggleExpand(row.node.id);
                } else if (e.key === 'ArrowLeft' && row.node.kind === 'folder' && row.isExpanded) {
                  e.preventDefault();
                  toggleExpand(row.node.id);
                }
              }}
            >
              {row.node.kind === 'folder' ? (
                <>
                  <span className={clsx(styles.chevron, row.isExpanded && styles.chevronOpen)}>
                    <Icon name="chevron-right" size={12} />
                  </span>
                  <span className={styles.fileIconWrap}>
                    <Icon name={row.isExpanded ? 'folder-open' : 'folder'} size={14} />
                  </span>
                </>
              ) : (
                <span className={styles.fileIconWrap}>
                  <FileIcon filename={row.node.name} size={14} />
                </span>
              )}
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 }}>
                {row.node.name}
              </span>
              {row.node.kind === 'file' && row.node.accentDot ? (
                <span
                  className={styles.dot}
                  style={{ background: row.node.accentDot }}
                  aria-hidden="true"
                />
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}
