import clsx from 'clsx';
import styles from './Divider.module.css';

export interface DividerProps {
  orientation?: 'horizontal' | 'vertical';
  className?: string;
}

/** 1px hairline separator for menus, toolbars, and panels. */
export function Divider({ orientation = 'horizontal', className }: DividerProps) {
  return (
    <div
      role="separator"
      aria-orientation={orientation}
      className={clsx(orientation === 'vertical' ? styles.vertical : styles.horizontal, className)}
    />
  );
}
