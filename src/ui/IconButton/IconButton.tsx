import { useRef } from 'react';
import { useButton, useFocusRing, mergeProps } from 'react-aria';
import { motion } from 'motion/react';
import clsx from 'clsx';
import { Icon, type IconName } from '../Icon/Icon';
import { MOTION_TOKENS } from '../tokens';
import { useMotionSettings } from '../motion';
import styles from './IconButton.module.css';

export interface IconButtonProps {
  icon: IconName;
  label: string;
  size?: 'sm' | 'md';
  iconSize?: number;
  isActive?: boolean;
  isDisabled?: boolean;
  tone?: 'default' | 'danger';
  onPress?: () => void;
  className?: string;
  dataTestId?: string;
}

/** Square toolbar/titlebar icon button using React Aria useButton on a div. */
export function IconButton({
  icon,
  label,
  size = 'md',
  iconSize,
  isActive,
  isDisabled = false,
  tone = 'default',
  onPress,
  className,
  dataTestId,
}: IconButtonProps) {
  const ref = useRef<HTMLDivElement>(null);
  const { scale, duration } = useMotionSettings();

  const { buttonProps, isPressed } = useButton(
    {
      elementType: 'div',
      isDisabled,
      onPress,
      'aria-label': label,
    },
    ref,
  );
  const { focusProps, isFocusVisible } = useFocusRing();
  const merged = mergeProps(buttonProps, focusProps);

  return (
    <motion.div
      ref={ref}
      data-testid={dataTestId}
      data-focus-visible={isFocusVisible ? 'true' : undefined}
      animate={{ scale: isPressed && !isDisabled && scale > 0 ? MOTION_TOKENS.scales.press : 1 }}
      transition={{ duration: duration('instant'), ease: MOTION_TOKENS.easings.standard }}
      className={clsx(
        styles.iconButton,
        size === 'sm' && styles.sm,
        isActive && styles.active,
        tone === 'danger' && styles.danger,
        isDisabled && styles.disabled,
        className,
      )}
      role={merged.role}
      tabIndex={isDisabled ? 0 : merged.tabIndex}
      aria-disabled={isDisabled ? 'true' : undefined}
      aria-pressed={isActive !== undefined ? isActive : undefined}
      aria-label={label}
      onClick={merged.onClick}
      onKeyDown={merged.onKeyDown}
      onKeyUp={merged.onKeyUp}
      onPointerDown={merged.onPointerDown}
      onPointerUp={merged.onPointerUp}
      onMouseDown={merged.onMouseDown}
      onBlur={merged.onBlur}
      onFocus={merged.onFocus}
    >
      <Icon name={icon} size={iconSize ?? (size === 'sm' ? 13 : 16)} />
    </motion.div>
  );
}
