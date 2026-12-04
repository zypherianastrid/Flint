import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { nanoid } from 'nanoid';
import { Icon, type IconName } from '../Icon/Icon';
import { IconButton } from '../IconButton/IconButton';
import { MOTION_TOKENS } from '../tokens';
import { useMotionSettings } from '../motion';
import styles from './Toast.module.css';

export type ToastTone = 'info' | 'success' | 'warning' | 'danger';

export interface ToastInput {
  title: string;
  description?: string;
  tone?: ToastTone;
  durationMs?: number;
}

interface ToastItem extends ToastInput {
  id: string;
  tone: ToastTone;
  durationMs: number;
}

interface ToastContextValue {
  push: (input: ToastInput) => string;
  dismiss: (id: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

const TONE_ICON: Record<ToastTone, { icon: IconName; color: string }> = {
  info: { icon: 'info', color: 'var(--info)' },
  success: { icon: 'success', color: 'var(--success)' },
  warning: { icon: 'warning', color: 'var(--warning)' },
  danger: { icon: 'alert', color: 'var(--danger)' },
};

/** Toast notification region with enter/exit motion and animated timer bar. */
export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const { scale, duration } = useMotionSettings();

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const push = useCallback(
    (input: ToastInput) => {
      const id = nanoid();
      const durationMs = input.durationMs ?? 4000;
      const item: ToastItem = {
        ...input,
        id,
        tone: input.tone ?? 'info',
        durationMs,
      };
      setToasts((prev) => [...prev, item]);
      if (durationMs > 0) {
        window.setTimeout(() => dismiss(id), durationMs);
      }
      return id;
    },
    [dismiss],
  );

  const value = useMemo(() => ({ push, dismiss }), [push, dismiss]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div role="region" aria-label="Notifications" className={styles.region}>
        <AnimatePresence initial={false}>
          {toasts.map((toast) => {
            const meta = TONE_ICON[toast.tone];
            return (
              <motion.div
                key={toast.id}
                role="status"
                aria-live={toast.tone === 'danger' ? 'assertive' : 'polite'}
                initial={
                  scale === 0
                    ? { opacity: 1 }
                    : { opacity: 0, x: MOTION_TOKENS.distances.toastX, scale: 0.97 }
                }
                animate={{ opacity: 1, x: 0, scale: 1 }}
                exit={scale === 0 ? { opacity: 0 } : { opacity: 0, x: MOTION_TOKENS.distances.toastX }}
                transition={{ duration: duration('base'), ease: MOTION_TOKENS.easings.standard }}
                className={styles.toast}
              >
                <div className={styles.body}>
                  <div className={styles.left}>
                    <Icon name={meta.icon} size={16} style={{ color: meta.color, marginTop: 1 }} />
                    <div>
                      <div className={styles.title}>{toast.title}</div>
                      {toast.description ? (
                        <div className={styles.description}>{toast.description}</div>
                      ) : null}
                    </div>
                  </div>
                  <IconButton
                    icon="close"
                    size="sm"
                    label="Dismiss notification"
                    onPress={() => dismiss(toast.id)}
                  />
                </div>
                {toast.durationMs > 0 ? (
                  <div className={styles.timerTrack}>
                    <motion.div
                      className={styles.timerFill}
                      initial={{ scaleX: 1 }}
                      animate={{ scaleX: 0 }}
                      transition={{ duration: toast.durationMs / 1000, ease: 'linear' }}
                    />
                  </div>
                ) : null}
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast must be used inside ToastProvider');
  }
  return ctx;
}
