import { useMemo, useRef, useState } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import clsx from 'clsx';
import { Badge, Button, IconButton, RadioGroup } from '../../ui';
import styles from './HexViewer.module.css';

export interface HexViewerProps {
  title: string;
  bytes: readonly number[];
  baseOffset?: number;
  totalBytes?: number;
  onPageChange?: (nextOffset: number) => void;
  onClose: () => void;
}

function toAscii(chunk: readonly number[]): string {
  return chunk
    .map((b) => (b >= 32 && b <= 126 ? String.fromCharCode(b) : '.'))
    .join('');
}

function decodeInspectorValues(bytes: readonly number[], offset: number, littleEndian: boolean) {
  const b0 = bytes[offset];
  if (b0 === undefined) return null;

  const slice = new Uint8Array(8);
  const avail = Math.min(8, bytes.length - offset);
  for (let i = 0; i < avail; i += 1) {
    slice[i] = bytes[offset + i] ?? 0;
  }
  const view = new DataView(slice.buffer);
  const u8 = view.getUint8(0);
  const i8 = view.getInt8(0);

  let utf8Char = '·';
  try {
    const rawUtf8 = new Uint8Array(bytes.slice(offset, offset + 4));
    const decoded = new TextDecoder('utf-8', { fatal: false }).decode(rawUtf8);
    const first = Array.from(decoded)[0];
    if (first && first.charCodeAt(0) >= 32 && first !== '\uFFFD') {
      utf8Char = first;
    }
  } catch {
    // keep fallback
  }

  return {
    binary: u8.toString(2).padStart(8, '0'),
    i8: String(i8),
    u8: String(u8),
    i16: avail >= 2 ? String(view.getInt16(0, littleEndian)) : '—',
    u16: avail >= 2 ? String(view.getUint16(0, littleEndian)) : '—',
    i32: avail >= 4 ? String(view.getInt32(0, littleEndian)) : '—',
    u32: avail >= 4 ? String(view.getUint32(0, littleEndian)) : '—',
    i64: avail >= 8 ? String(view.getBigInt64(0, littleEndian)) : '—',
    u64: avail >= 8 ? String(view.getBigUint64(0, littleEndian)) : '—',
    f32: avail >= 4 ? Number(view.getFloat32(0, littleEndian)).toPrecision(6) : '—',
    f64: avail >= 8 ? Number(view.getFloat64(0, littleEndian)).toPrecision(8) : '—',
    ascii: b0 >= 32 && b0 <= 126 ? String.fromCharCode(b0) : '.',
    utf8: utf8Char,
  };
}

/** Virtualized 16-byte-per-row Hex & ASCII viewer with live Data Inspector sidebar. */
export function HexViewer({
  title,
  bytes,
  baseOffset = 0,
  totalBytes,
  onPageChange,
  onClose,
}: HexViewerProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [selectedOffset, setSelectedOffset] = useState(0);
  const [endianness, setEndianness] = useState<'le' | 'be'>('le');
  const rowCount = Math.max(1, Math.ceil(bytes.length / 16));
  const safeSelected = bytes.length > 0 ? Math.min(selectedOffset, bytes.length - 1) : 0;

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

  const decoded = useMemo(
    () => decodeInspectorValues(bytes, safeSelected, endianness === 'le'),
    [bytes, safeSelected, endianness],
  );

  const effectiveTotal = totalBytes ?? bytes.length;
  const pageSize = 64 * 1024;
  const canPrevPage = Boolean(onPageChange && baseOffset > 0);
  const canNextPage = Boolean(onPageChange && baseOffset + bytes.length < effectiveTotal);

  return (
    <section className={styles.container} aria-label="Hex viewer">
      <div className={styles.header}>
        <div className={styles.metaGroup}>
          <Badge tone="accent">Hex</Badge>
          <span>{title}</span>
          <Badge>{effectiveTotal.toLocaleString()} bytes</Badge>
          {onPageChange && effectiveTotal > bytes.length ? (
            <div className={styles.pagingGroup}>
              <Button
                size="sm"
                isDisabled={!canPrevPage}
                onPress={() => onPageChange(Math.max(0, baseOffset - pageSize))}
              >
                Prev 64 KB
              </Button>
              <Button
                size="sm"
                isDisabled={!canNextPage}
                onPress={() => onPageChange(baseOffset + pageSize)}
              >
                Next 64 KB
              </Button>
            </div>
          ) : null}
        </div>
        <IconButton icon="close" size="sm" label="Close hex viewer" onPress={onClose} />
      </div>

      <div className={styles.splitBody}>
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
                      const absIndex = sliceStart + i;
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
                          data-null-byte={byte === 0 ? 'true' : undefined}
                          className={clsx(
                            styles.byteCell,
                            styles.byteClickable,
                            byte === 0 && styles.byteNull,
                            absIndex === safeSelected && styles.byteSelected,
                          )}
                          onClick={() => setSelectedOffset(absIndex)}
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

        <aside className={styles.inspector} aria-label="Data inspector">
          <div className={styles.inspectorHeader}>
            <span className={styles.inspectorTitle}>Data inspector</span>
            <span className={styles.inspectorOffset}>
              0x{(baseOffset + safeSelected).toString(16).toUpperCase().padStart(8, '0')}
            </span>
          </div>

          <RadioGroup
            label="Endianness"
            variant="segmented"
            value={endianness}
            onChange={(val) => setEndianness(val as 'le' | 'be')}
            options={[
              { value: 'le', label: 'Little Endian' },
              { value: 'be', label: 'Big Endian' },
            ]}
          />

          {decoded ? (
            <div className={styles.inspectorTable}>
              <div className={styles.inspectorRow}>
                <span className={styles.inspectorKey}>Offset</span>
                <span className={styles.inspectorVal}>
                  {baseOffset + safeSelected} (0x{(baseOffset + safeSelected).toString(16).toUpperCase()})
                </span>
              </div>
              <div className={styles.inspectorRow}>
                <span className={styles.inspectorKey}>Binary</span>
                <span className={styles.inspectorVal}>{decoded.binary}</span>
              </div>
              <div className={styles.inspectorRow}>
                <span className={styles.inspectorKey}>Int8 / UInt8</span>
                <span className={styles.inspectorVal}>{decoded.i8} / {decoded.u8}</span>
              </div>
              <div className={styles.inspectorRow}>
                <span className={styles.inspectorKey}>Int16 / UInt16</span>
                <span className={styles.inspectorVal}>{decoded.i16} / {decoded.u16}</span>
              </div>
              <div className={styles.inspectorRow}>
                <span className={styles.inspectorKey}>Int32 / UInt32</span>
                <span className={styles.inspectorVal}>{decoded.i32} / {decoded.u32}</span>
              </div>
              <div className={styles.inspectorRow}>
                <span className={styles.inspectorKey}>Int64</span>
                <span className={styles.inspectorVal}>{decoded.i64}</span>
              </div>
              <div className={styles.inspectorRow}>
                <span className={styles.inspectorKey}>UInt64</span>
                <span className={styles.inspectorVal}>{decoded.u64}</span>
              </div>
              <div className={styles.inspectorRow}>
                <span className={styles.inspectorKey}>Float32</span>
                <span className={styles.inspectorVal}>{decoded.f32}</span>
              </div>
              <div className={styles.inspectorRow}>
                <span className={styles.inspectorKey}>Float64</span>
                <span className={styles.inspectorVal}>{decoded.f64}</span>
              </div>
              <div className={styles.inspectorRow}>
                <span className={styles.inspectorKey}>ASCII / UTF-8</span>
                <span className={styles.inspectorVal}>{decoded.ascii} / {decoded.utf8}</span>
              </div>
            </div>
          ) : (
            <div className={styles.inspectorEmpty}>No bytes in view</div>
          )}
        </aside>
      </div>
    </section>
  );
}
