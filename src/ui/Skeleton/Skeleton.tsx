import clsx from 'clsx';
import styles from './Skeleton.module.css';

export interface SkeletonProps {
  width?: number | string;
  height?: number | string;
  borderRadius?: number | string;
  className?: string;
}

/** Animated shimmer placeholder for deferred loading states. */
export function Skeleton({ width = '100%', height = 14, borderRadius, className }: SkeletonProps) {
  return (
    <div
      aria-hidden="true"
      className={clsx(styles.skeleton, className)}
      style={{ width, height, borderRadius }}
    />
  );
}
