import React from 'react';
import clsx from 'clsx';
import styles from './Badge.module.css';

export type BadgeTone = 'default' | 'accent' | 'subtleAccent' | 'success' | 'danger';

export interface BadgeProps {
  children: React.ReactNode;
  tone?: BadgeTone;
  className?: string;
}

/** Compact pill/chip matching NotepadPeak UI-project .chip styling. */
export function Badge({ children, tone = 'default', className }: BadgeProps) {
  return <span className={clsx(styles.badge, tone !== 'default' && styles[tone], className)}>{children}</span>;
}
