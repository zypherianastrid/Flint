import React from 'react';
import clsx from 'clsx';
import { Icon, type IconName } from '../Icon/Icon';
import styles from './EmptyState.module.css';

export interface EmptyStateProps {
  icon?: IconName;
  title: string;
  description?: string;
  action?: React.ReactNode;
  compact?: boolean;
  className?: string;
  dataTestId?: string;
}

/** Standard empty-state block with icon, clear guidance, and optional primary CTA. */
export function EmptyState({
  icon = 'info',
  title,
  description,
  action,
  compact = false,
  className,
  dataTestId = 'empty-state',
}: EmptyStateProps) {
  return (
    <div
      data-testid={dataTestId}
      className={clsx(styles.emptyState, compact && styles.compact, className)}
    >
      <div className={styles.iconWrap} aria-hidden="true">
        <Icon name={icon} size={18} />
      </div>
      <div className={styles.title}>{title}</div>
      {description ? <div className={styles.description}>{description}</div> : null}
      {action ? <div className={styles.action}>{action}</div> : null}
    </div>
  );
}
