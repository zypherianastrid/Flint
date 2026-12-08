import React, { useId, useRef } from 'react';
import {
  DndContext,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  horizontalListSortingStrategy,
  useSortable,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { motion } from 'motion/react';
import clsx from 'clsx';
import { IconButton } from '../IconButton/IconButton';
import { FileIcon } from '../FileIcon/FileIcon';
import { MOTION_TOKENS } from '../tokens';
import { useMotionSettings } from '../motion';
import styles from './Tabs.module.css';

export interface TabItem {
  key: string;
  title: string;
  isDirty?: boolean;
  isPinned?: boolean;
}

export interface TabsProps {
  items: readonly TabItem[];
  activeKey: string;
  onSelect: (key: string) => void;
  onClose?: (key: string) => void;
  onReorder?: (fromIndex: number, toIndex: number) => void;
  onAddTab?: () => void;
  ariaLabel?: string;
  className?: string;
}

interface SortableTabProps {
  tabId: string;
  item: TabItem;
  isActive: boolean;
  indicatorGroup: string;
  registerRef: (node: HTMLDivElement | null) => void;
  onSelect: () => void;
  onClose?: () => void;
  onArrowNav: (delta: -1 | 1 | 'home' | 'end') => void;
}

function SortableTab({
  tabId,
  item,
  isActive,
  indicatorGroup,
  registerRef,
  onSelect,
  onClose,
  onArrowNav,
}: SortableTabProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: item.key,
  });
  const { scale, duration } = useMotionSettings();

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      aria-roledescription={attributes['aria-roledescription']}
      aria-describedby={attributes['aria-describedby']}
      {...listeners}
      className={clsx(styles.tab, isActive && styles.tabActive, isDragging && styles.tabDragging)}
      onClick={onSelect}
      // [OPTIMASI-#6] Middle-click closes unpinned tab per Windows editor convention.
      onAuxClick={(e) => {
        if (e.button === 1 && onClose && !item.isPinned) {
          e.preventDefault();
          onClose();
        }
      }}
    >
      <div
        ref={registerRef}
        id={tabId}
        role="tab"
        aria-selected={isActive}
        tabIndex={isActive ? 0 : -1}
        className={styles.tabTrigger}
        // [OPTIMASI-#6] Full WAI-ARIA tablist keyboard navigation (ArrowLeft/Right/Home/End/Delete).
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onSelect();
          } else if (e.key === 'ArrowRight') {
            e.preventDefault();
            onArrowNav(1);
          } else if (e.key === 'ArrowLeft') {
            e.preventDefault();
            onArrowNav(-1);
          } else if (e.key === 'Home') {
            e.preventDefault();
            onArrowNav('home');
          } else if (e.key === 'End') {
            e.preventDefault();
            onArrowNav('end');
          } else if (e.key === 'Delete' && onClose && !item.isPinned) {
            e.preventDefault();
            onClose();
          }
        }}
      >
        {item.isPinned ? (
          <span className={styles.pinGlyph} aria-hidden="true">
            ◆
          </span>
        ) : null}
        <FileIcon filename={item.title} size={14} />
        <span>{item.title}</span>
        {item.isDirty ? <span className={styles.dirtyDot} aria-label="Unsaved changes" /> : null}
      </div>
      {onClose && !item.isPinned ? (
        <span
          className={styles.closeWrap}
          onPointerDown={(e) => {
            e.stopPropagation();
          }}
          onClick={(e) => {
            e.stopPropagation();
          }}
        >
          <IconButton icon="close" size="sm" label={`Close ${item.title}`} onPress={onClose} />
        </span>
      ) : null}
      {isActive ? (
        <motion.div
          layoutId={`tab-indicator-${indicatorGroup}`}
          className={styles.activeIndicator}
          transition={
            scale === 0
              ? { duration: 0 }
              : { duration: duration('base'), ease: MOTION_TOKENS.easings.standard }
          }
        />
      ) : null}
    </div>
  );
}

/** Drag-reorderable tab bar with shared-layout active indicator matching Main.dc.html. */
export function Tabs({
  items,
  activeKey,
  onSelect,
  onClose,
  onReorder,
  onAddTab,
  ariaLabel = 'Open tabs',
  className,
}: TabsProps) {
  const indicatorGroup = useId();
  const safePrefix = indicatorGroup.replace(/[^a-zA-Z0-9_-]/g, '');
  const tabDomId = (idx: number) => `np-tab-${safePrefix}-${idx}`;
  const tabRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 6 },
    }),
  );

  const navigateTab = (fromIndex: number, action: -1 | 1 | 'home' | 'end') => {
    if (items.length === 0) return;
    const nextIdx =
      action === 'home'
        ? 0
        : action === 'end'
          ? items.length - 1
          : (fromIndex + action + items.length) % items.length;
    const target = items[nextIdx];
    if (target) {
      onSelect(target.key);
      tabRefs.current[target.key]?.focus();
    }
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id || !onReorder) return;
    const oldIdx = items.findIndex((i) => i.key === String(active.id));
    const newIdx = items.findIndex((i) => i.key === String(over.id));
    if (oldIdx !== -1 && newIdx !== -1) {
      onReorder(oldIdx, newIdx);
    }
  };

  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
      <SortableContext items={items.map((i) => i.key)} strategy={horizontalListSortingStrategy}>
        <div className={clsx(styles.tabBarOuter, className)}>
          <div
            role="tablist"
            aria-label={ariaLabel}
            aria-owns={items.map((_, idx) => tabDomId(idx)).join(' ') || undefined}
            className={styles.srOnlyTablist}
          />
          <div className={styles.tabList}>
            {items.map((item, idx) => (
              <SortableTab
                key={item.key}
                tabId={tabDomId(idx)}
                item={item}
                isActive={item.key === activeKey}
                indicatorGroup={indicatorGroup}
                registerRef={(node) => {
                  tabRefs.current[item.key] = node;
                }}
                onSelect={() => onSelect(item.key)}
                onClose={onClose ? () => onClose(item.key) : undefined}
                onArrowNav={(action) => navigateTab(idx, action)}
              />
            ))}
          </div>
          {onAddTab ? (
            <span className={styles.addBtn}>
              <IconButton icon="plus" size="sm" label="New tab" onPress={onAddTab} />
            </span>
          ) : null}
        </div>
      </SortableContext>
    </DndContext>
  );
}
