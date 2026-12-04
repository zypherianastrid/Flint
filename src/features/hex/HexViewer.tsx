import { useMemo, useRef } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import clsx from 'clsx';
import { Badge, IconButton } from '../../ui';
import styles from './HexViewer.module.css';

export interface HexViewerProps {
  title: string;
  bytes: readonly number[];
  baseOffset?: number;
  totalBytes?: number;
  onClose: () => void;
}

function toAscii(chunk: readonly number[]): string {
  return chunk
    .map((b) => (b >= 32 && b <= 126 ? String.fromCharCode(b) : '.'))
    .join('');
}

/** Virtualized 16-byte-per-row Hex & ASCII viewer powered by @tanstack/react-virtual. */
export function HexViewer({
  title,
  bytes,
  baseOffset = 0,
  totalBytes,
  onClose,
}: HexViewerProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const rowCount = Math.max(1, Math.ceil(bytes.length / 16));

  const virtualizer = useVirtualizer({
    count: rowCount,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => 24,
    overscan: 12,
    initialRect: { width: 720, height: 420 },
  });

  const rows = useMemo(() => {
    const virtual = virtualizer.getVirtualItems();
    if (virtual.length > 0) return virtual;
    return Array.from({ length: Math.min(rowCount, 24) }, (_, index) => ({
      index,
      start: index * 24,
    }));
  }, [virtualizer, rowCount]);

  return (
    <section className={styles.container} aria-label="Hex viewer">
      <div className={styles.header}>
        <div className={styles.metaGroup}>
          <Badge tone="accent">HEX</Badge>
          <span>{title}</span>
          <Badge>{totalBytes ?? bytes.length} bytes</Badge>
        </div>
        <IconButton icon="close" size="sm" label="Close hex viewer" onPress={onClose} />
      </div>

      <div ref={scrollRef} className={styles.viewport}>
        <div style={{ height: virtualizer.getTotalSize() || rowCount * 24, position: 'relative' }}>
          {rows.map((vRow) => {
            const sliceStart = vRow.index * 16;
            const chunk = bytes.slice(sliceStart, sliceStart + 16);
            const offsetHex = (baseOffset + sliceStart).toString(16).toUpperCase().padStart(8, '0');
            return (
              <div
                key={vRow.index}
                className={styles.row}
                style={{ transform: `translateY(${vRow.start}px)` }}
              >
                <span className={styles.offset}>{offsetHex}</span>
                <span className={styles.bytes}>
                  {Array.from({ length: 16 }, (_, i) => {
                    const byte = chunk[i];
                    if (byte === undefined) {
                      return (
                        <span key={i} className={styles.byteCell}>
                          {'  '}
                        </span>
                      );
                    }
                    return (
                      <span
                        key={i}
                        className={clsx(styles.byteCell, byte === 0 && styles.byteNull)}
                      >
                        {byte.toString(16).toUpperCase().padStart(2, '0')}
                      </span>
                    );
                  })}
                </span>
                <span className={styles.ascii}>{toAscii(chunk)}</span>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
