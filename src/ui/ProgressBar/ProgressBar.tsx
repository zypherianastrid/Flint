import { useProgressBar } from 'react-aria';
import { motion } from 'motion/react';
import clsx from 'clsx';
import { MOTION_TOKENS } from '../tokens';
import { useMotionSettings } from '../motion';
import styles from './ProgressBar.module.css';

export interface ProgressBarProps {
  value?: number;
  minValue?: number;
  maxValue?: number;
  isIndeterminate?: boolean;
  label: string;
  className?: string;
}

/** Determinate and indeterminate ARIA progressbar built on React Aria useProgressBar. */
export function ProgressBar({
  value = 0,
  minValue = 0,
  maxValue = 100,
  isIndeterminate = false,
  label,
  className,
}: ProgressBarProps) {
  const { duration } = useMotionSettings();
  const { progressBarProps } = useProgressBar({
    value,
    minValue,
    maxValue,
    isIndeterminate,
    'aria-label': label,
  });

  const percentage = Math.max(0, Math.min(100, ((value - minValue) / Math.max(1, maxValue - minValue)) * 100));

  return (
    <div {...progressBarProps} className={clsx(styles.track, className)}>
      {isIndeterminate ? (
        <div className={styles.indeterminate} />
      ) : (
        <motion.div
          className={styles.fill}
          initial={false}
          animate={{ width: `${percentage}%` }}
          transition={{ duration: duration('base'), ease: MOTION_TOKENS.easings.standard }}
        />
      )}
    </div>
  );
}
