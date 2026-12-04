import React from 'react';
import clsx from 'clsx';
import styles from './StatusBar.module.css';

export interface StatusBarProps {
  left?: React.ReactNode;
  right?: React.ReactNode;
  className?: string;
}

/** Accent-tinted bottom status bar matching Main.dc.html and Light.dc.html. */
export function StatusBar({ left, right, className }: StatusBarProps) {
  return (
    <footer role="contentinfo" className={clsx(styles.statusBar, className)}>
      <div className={styles.side}>{left}</div>
      <div className={styles.side}>{right}</div>
    </footer>
  );
}
