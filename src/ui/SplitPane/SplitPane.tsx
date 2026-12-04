import React from 'react';
import { Group, Panel, Separator } from 'react-resizable-panels';
import clsx from 'clsx';
import styles from './SplitPane.module.css';

export interface SplitPaneProps {
  orientation?: 'horizontal' | 'vertical';
  children: React.ReactNode;
  className?: string;
}

export interface SplitPanelProps {
  defaultSize?: number | string;
  minSize?: number | string;
  maxSize?: number | string;
  collapsible?: boolean;
  children: React.ReactNode;
  className?: string;
}

export interface SplitHandleProps {
  orientation?: 'horizontal' | 'vertical';
  className?: string;
}

/** Resizable split pane container wrapping react-resizable-panels. */
export function SplitPane({ orientation = 'horizontal', children, className }: SplitPaneProps) {
  return (
    <Group orientation={orientation} className={clsx(styles.group, className)}>
      {children}
    </Group>
  );
}

export function SplitPanel({
  defaultSize,
  minSize,
  maxSize,
  collapsible,
  children,
  className,
}: SplitPanelProps) {
  return (
    <Panel
      defaultSize={defaultSize}
      minSize={minSize}
      maxSize={maxSize}
      collapsible={collapsible}
      className={className}
    >
      {children}
    </Panel>
  );
}

export function SplitHandle({ orientation = 'horizontal', className }: SplitHandleProps) {
  return (
    <Separator
      className={clsx(
        styles.handle,
        orientation === 'vertical' ? styles.handleVertical : styles.handleHorizontal,
        className,
      )}
    />
  );
}
