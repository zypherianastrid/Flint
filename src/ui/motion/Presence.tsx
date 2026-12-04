import React from 'react';
import { AnimatePresence, motion, type HTMLMotionProps } from 'motion/react';
import { MOTION_TOKENS } from '../tokens';
import { useMotionSettings } from './MotionProvider';

export type PresenceVariant = 'fade' | 'fadeScale' | 'slideDown' | 'slideUp' | 'collapse';

export interface PresenceProps {
  present: boolean;
  variant?: PresenceVariant;
  duration?: keyof typeof MOTION_TOKENS.durationsSec;
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
  mode?: 'sync' | 'wait' | 'popLayout';
}

function getVariantMotion(variant: PresenceVariant, scale: number) {
  if (scale === 0) {
    return {
      initial: { opacity: 1 },
      animate: { opacity: 1 },
      exit: { opacity: 0 },
    };
  }
  switch (variant) {
    case 'fade':
      return {
        initial: { opacity: 0 },
        animate: { opacity: 1 },
        exit: { opacity: 0 },
      };
    case 'fadeScale':
      return {
        initial: { opacity: 0, scale: MOTION_TOKENS.scales.enter, y: MOTION_TOKENS.distances.modalY },
        animate: { opacity: 1, scale: 1, y: 0 },
        exit: { opacity: 0, scale: MOTION_TOKENS.scales.enter, y: MOTION_TOKENS.distances.modalY },
      };
    case 'slideDown':
      return {
        initial: { opacity: 0, y: -MOTION_TOKENS.distances.popoverY, scale: 0.98 },
        animate: { opacity: 1, y: 0, scale: 1 },
        exit: { opacity: 0, y: -MOTION_TOKENS.distances.popoverY, scale: 0.98 },
      };
    case 'slideUp':
      return {
        initial: { opacity: 0, y: MOTION_TOKENS.distances.popoverY, scale: 0.98 },
        animate: { opacity: 1, y: 0, scale: 1 },
        exit: { opacity: 0, y: MOTION_TOKENS.distances.popoverY, scale: 0.98 },
      };
    case 'collapse':
      return {
        initial: { opacity: 0, height: 0 },
        animate: { opacity: 1, height: 'auto' },
        exit: { opacity: 0, height: 0 },
      };
  }
}

/** Token-driven AnimatePresence wrapper for enter/exit transitions on overlays and disclosures. */
export function Presence({
  present,
  variant = 'fadeScale',
  duration = 'base',
  children,
  className,
  style,
  mode = 'sync',
}: PresenceProps) {
  const { scale, duration: resolveDuration } = useMotionSettings();
  const variants = getVariantMotion(variant, scale);
  const sec = resolveDuration(duration);

  const motionProps: HTMLMotionProps<'div'> = {
    initial: variants.initial,
    animate: variants.animate,
    exit: variants.exit,
    transition: {
      duration: sec,
      ease: MOTION_TOKENS.easings.standard,
    },
    className,
    style: {
      overflow: variant === 'collapse' ? 'hidden' : undefined,
      ...style,
    },
  };

  return (
    <AnimatePresence mode={mode}>
      {present ? <motion.div {...motionProps}>{children}</motion.div> : null}
    </AnimatePresence>
  );
}
