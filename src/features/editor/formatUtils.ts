import type { FileEncoding } from '../../core/ipc/bindings';

export const ENCODING_OPTIONS: Array<{ id: FileEncoding; label: string }> = [
  { id: 'utf8', label: 'UTF-8' },
  { id: 'utf8_bom', label: 'UTF-8 BOM' },
  { id: 'utf16_le', label: 'UTF-16 LE' },
  { id: 'utf16_be', label: 'UTF-16 BE' },
  { id: 'windows1252', label: 'Windows-1252' },
  { id: 'iso88591', label: 'ISO-8859-1' },
  { id: 'shift_jis', label: 'Shift-JIS' },
  { id: 'gbk', label: 'GBK' },
  { id: 'windows1251', label: 'Windows-1251' },
];

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
