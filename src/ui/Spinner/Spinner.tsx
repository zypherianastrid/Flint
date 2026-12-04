import clsx from 'clsx';
import styles from './Spinner.module.css';

export interface SpinnerProps {
  size?: number;
  label?: string;
  className?: string;
}

/** Accessible loading spinner without native progress primitives. */
export function Spinner({ size = 16, label = 'Loading', className }: SpinnerProps) {
  return (
    <span role="status" aria-label={label} className={clsx(styles.spinner, className)}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 16 16"
        fill="none"
        className={styles.svg}
        aria-hidden="true"
      >
        <circle cx="8" cy="8" r="6" stroke="currentColor" strokeOpacity="0.22" strokeWidth="2" />
        <path
          d="M14 8a6 6 0 0 0-6-6"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>
    </span>
  );
}
