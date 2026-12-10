import React, { useState } from 'react';
import {
  autoUpdate,
  flip,
  offset,
  shift,
  useDismiss,
  useFloating,
  useFocus,
  useHover,
  useInteractions,
  useRole,
  FloatingPortal,
  type Placement,
} from '@floating-ui/react';
import { Presence } from '../motion';
import { Kbd } from '../Kbd/Kbd';
import styles from './Tooltip.module.css';

export interface TooltipProps {
  content: React.ReactNode;
  shortcut?: string;
  placement?: Placement;
  children: React.ReactNode;
}

/** Accessible hover/focus tooltip replacing native title attributes. */
export function Tooltip({ content, shortcut, placement = 'bottom', children }: TooltipProps) {
  const [open, setOpen] = useState(false);

  const { refs, floatingStyles, context } = useFloating({
    open,
    onOpenChange: setOpen,
    placement,
    whileElementsMounted: autoUpdate,
    middleware: [offset(10), flip(), shift({ padding: 8 })],
  });

  const hover = useHover(context, { delay: { open: 300, close: 60 } });
  const focus = useFocus(context, { visibleOnly: true });
  const dismiss = useDismiss(context);
  const role = useRole(context, { role: 'tooltip' });
  const { getReferenceProps, getFloatingProps } = useInteractions([hover, focus, dismiss, role]);

  return (
    <>
      <span
        ref={refs.setReference}
        style={{ display: 'inline-flex' }}
        {...getReferenceProps({
          onPointerDown: () => setOpen(false),
        })}
      >
        {children}
      </span>
      <FloatingPortal>
        {open ? (
          <div ref={refs.setFloating} style={{ ...floatingStyles, zIndex: 140 }} {...getFloatingProps()}>
            <Presence present={open} variant="fadeScale" duration="instant">
              <div className={styles.tooltip}>
                <span>{content}</span>
                {shortcut ? <Kbd size="sm">{shortcut}</Kbd> : null}
              </div>
            </Presence>
          </div>
        ) : null}
      </FloatingPortal>
    </>
  );
}
