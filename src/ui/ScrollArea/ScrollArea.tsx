import React from 'react';
import { OverlayScrollbarsComponent } from 'overlayscrollbars-react';
import 'overlayscrollbars/overlayscrollbars.css';
import clsx from 'clsx';

export interface ScrollAreaProps {
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
}

/** Custom fading scrollbar wrapper backed by OverlayScrollbars. */
export function ScrollArea({ children, className, style }: ScrollAreaProps) {
  return (
    <OverlayScrollbarsComponent
      defer
      options={{
        scrollbars: {
          theme: 'os-theme-notepadpeak',
          autoHide: 'leave',
          autoHideDelay: 350,
        },
      }}
      className={clsx(className)}
      style={style}
    >
      {children}
    </OverlayScrollbarsComponent>
  );
}
