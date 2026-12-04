import React from 'react';
import clsx from 'clsx';
import styles from './Kbd.module.css';

export interface KbdProps {
  children: React.ReactNode;
  size?: 'sm' | 'md';
  className?: string;
}

/** Keyboard shortcut badge styled after Palette.dc.html .kb. */
export function Kbd({ children, size = 'md', className }: KbdProps) {
  return <span className={clsx(styles.kbd, size === 'sm' && styles.sm, className)}>{children}</span>;
}
