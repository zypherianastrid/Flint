import React, { useRef } from 'react';
import { useButton, useFocusRing, mergeProps } from 'react-aria';
import { motion } from 'motion/react';
import clsx from 'clsx';
import { Icon, type IconName } from '../Icon/Icon';
import { Spinner } from '../Spinner/Spinner';
import { MOTION_TOKENS } from '../tokens';
import { useMotionSettings } from '../motion';
import styles from './Button.module.css';

export type ButtonVariant = 'default' | 'primary' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md';

export interface ButtonProps {
  children: React.ReactNode;
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
  isDisabled?: boolean;
  isLoading?: boolean;
  loadingLabel?: string;
  leftIcon?: IconName;
  rightSlot?: React.ReactNode;
  onPress?: () => void;
  ariaLabel?: string;
  className?: string;
  id?: string;
  dataTestId?: string;
}

/** Accessible button rendered as a styled div via React Aria useButton with press motion and loading state. */
export function Button({
  children,
  variant = 'default',
  size = 'md',
  fullWidth = false,
  isDisabled = false,
  isLoading = false,
  loadingLabel = 'Loading',
  leftIcon,
  rightSlot,
  onPress,
  ariaLabel,
  className,
  id,
  dataTestId,
}: ButtonProps) {
  const ref = useRef<HTMLDivElement>(null);
  const { scale, duration } = useMotionSettings();
  const effectiveDisabled = isDisabled || isLoading;

  const { buttonProps, isPressed } = useButton(
    {
      elementType: 'div',
      isDisabled: effectiveDisabled,
      onPress,
      'aria-label': ariaLabel,
    },
    ref,
  );
  const { focusProps, isFocusVisible } = useFocusRing();
  const merged = mergeProps(buttonProps, focusProps);

  return (
    <motion.div
      ref={ref}
      id={id}
      data-testid={dataTestId}
      data-focus-visible={isFocusVisible ? 'true' : undefined}
      animate={{ scale: isPressed && !effectiveDisabled && scale > 0 ? MOTION_TOKENS.scales.press : 1 }}
      transition={{ duration: duration('instant'), ease: MOTION_TOKENS.easings.standard }}
      className={clsx(
        styles.button,
        variant !== 'default' && styles[variant],
        size === 'sm' && styles.sm,
        fullWidth && styles.fullWidth,
        effectiveDisabled && styles.disabled,
        isLoading && styles.loading,
        className,
      )}
      role={merged.role}
      tabIndex={effectiveDisabled ? 0 : merged.tabIndex}
      aria-disabled={effectiveDisabled ? 'true' : undefined}
      aria-busy={isLoading ? 'true' : undefined}
      aria-label={merged['aria-label']}
      onClick={merged.onClick}
      onKeyDown={merged.onKeyDown}
      onKeyUp={merged.onKeyUp}
      onPointerDown={merged.onPointerDown}
      onPointerUp={merged.onPointerUp}
      onMouseDown={merged.onMouseDown}
      onBlur={merged.onBlur}
      onFocus={merged.onFocus}
    >
      <span className={styles.content}>
        {isLoading ? (
          <Spinner size={size === 'sm' ? 13 : 14} label={loadingLabel} />
        ) : leftIcon ? (
          <Icon name={leftIcon} size={size === 'sm' ? 14 : 15} />
        ) : null}
        <span>{children}</span>
      </span>
      {rightSlot ? <span className={styles.rightSlot}>{rightSlot}</span> : null}
    </motion.div>
  );
}
