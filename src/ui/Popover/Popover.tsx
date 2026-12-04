import React, { useState } from 'react';
import {
  autoUpdate,
  flip,
  offset,
  shift,
  useClick,
  useDismiss,
  useFloating,
  useInteractions,
  useRole,
  FloatingPortal,
  type Placement,
} from '@floating-ui/react';
import clsx from 'clsx';
import { Presence } from '../motion';
import { PopoverCloseContext } from './PopoverContext';
import styles from './Popover.module.css';

export interface PopoverProps {
  trigger: React.ReactElement;
  content: React.ReactNode;
  placement?: Placement;
  isOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  className?: string;
}

/** Positioned animated popover built on @floating-ui/react + Presence. */
export function Popover({
  trigger,
  content,
  placement = 'bottom-start',
  isOpen: controlledOpen,
  onOpenChange,
  className,
}: PopoverProps) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
  const open = controlledOpen !== undefined ? controlledOpen : uncontrolledOpen;
  const setOpen = (next: boolean) => {
    if (controlledOpen === undefined) setUncontrolledOpen(next);
    onOpenChange?.(next);
  };

  const { refs, floatingStyles, context } = useFloating({
    open,
    onOpenChange: setOpen,
    placement,
    whileElementsMounted: autoUpdate,
    middleware: [offset(8), flip({ padding: 8 }), shift({ padding: 8 })],
  });

  const click = useClick(context);
  const dismiss = useDismiss(context);
  const role = useRole(context);
  const { getReferenceProps, getFloatingProps } = useInteractions([click, dismiss, role]);

  const refProps = getReferenceProps();
  const isHostElement = typeof trigger.type === 'string';
  const triggerProps = trigger.props as {
    onPress?: () => void;
    onClick?: (e: React.MouseEvent) => void;
    onKeyDown?: (e: React.KeyboardEvent) => void;
  };
  const sharedAria = {
    'aria-expanded': open,
    'aria-haspopup': 'dialog' as const,
  };
  const enhancedTrigger = React.cloneElement(
    trigger,
    isHostElement
      ? {
          ...sharedAria,
          onClick: (e: React.MouseEvent) => {
            triggerProps.onClick?.(e);
            setOpen(!open);
          },
          onKeyDown: (e: React.KeyboardEvent) => {
            triggerProps.onKeyDown?.(e);
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              setOpen(!open);
            }
          },
        }
      : {
          ...sharedAria,
          onPress: () => {
            triggerProps.onPress?.();
            setOpen(!open);
          },
        },
  );

  return (
    <>
      <span
        ref={refs.setReference}
        className={styles.triggerWrap}
        onKeyDown={refProps.onKeyDown as React.KeyboardEventHandler<HTMLSpanElement> | undefined}
      >
        {enhancedTrigger}
      </span>
      <FloatingPortal>
        {open ? (
          <div
            ref={refs.setFloating}
            className={styles.floating}
            style={floatingStyles}
            {...getFloatingProps()}
          >
            <Presence present={open} variant="slideDown" duration="fast">
              <PopoverCloseContext.Provider value={() => setOpen(false)}>
                <div className={clsx(styles.popover, className)}>{content}</div>
              </PopoverCloseContext.Provider>
            </Presence>
          </div>
        ) : null}
      </FloatingPortal>
    </>
  );
}
