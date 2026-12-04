import React, { useEffect, useId, useRef } from 'react';
import {
  FloatingPortal,
  FloatingFocusManager,
  useFloating,
  useDismiss,
  useInteractions,
  useMergeRefs,
} from '@floating-ui/react';
import { motion } from 'motion/react';
import clsx from 'clsx';
import { Presence, useMotionSettings } from '../motion';
import { MOTION_TOKENS } from '../tokens';
import styles from './Modal.module.css';

export interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  width?: number;
  className?: string;
}

/** Accessible animated modal dialog matching Dialog.dc.html with zero native <dialog>. */
export function Modal({
  isOpen,
  onClose,
  title,
  children,
  footer,
  width = 440,
  className,
}: ModalProps) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const { scale, duration } = useMotionSettings();

  const { refs, context } = useFloating({
    open: isOpen,
    onOpenChange: (next) => {
      if (!next) onClose();
    },
  });

  const mergedDialogRef = useMergeRefs([dialogRef, refs.setFloating]);

  const dismiss = useDismiss(context, { outsidePressEvent: 'mousedown' });
  useInteractions([dismiss]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  return (
    <FloatingPortal>
      <Presence present={isOpen} variant="fade" duration="base">
        <div
          className={styles.backdrop}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
        >
          <FloatingFocusManager context={context} modal={true} initialFocus={dialogRef}>
            <motion.div
              ref={mergedDialogRef}
              role="dialog"
              aria-modal="true"
              aria-labelledby={titleId}
              tabIndex={-1}
              initial={
                scale === 0
                  ? { opacity: 1, scale: 1, y: 0 }
                  : { opacity: 0, scale: MOTION_TOKENS.scales.enter, y: MOTION_TOKENS.distances.modalY }
              }
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={
                scale === 0
                  ? { opacity: 0 }
                  : { opacity: 0, scale: MOTION_TOKENS.scales.enter, y: MOTION_TOKENS.distances.modalY }
              }
              transition={{ duration: duration('base'), ease: MOTION_TOKENS.easings.standard }}
              className={clsx(styles.dialog, className)}
              style={{ width }}
            >
              <div className={styles.header}>
                <h2 id={titleId} className={styles.title}>
                  {title}
                </h2>
              </div>
              <div className={styles.body}>{children}</div>
              {footer ? <div className={styles.footer}>{footer}</div> : null}
            </motion.div>
          </FloatingFocusManager>
        </div>
      </Presence>
    </FloatingPortal>
  );
}
