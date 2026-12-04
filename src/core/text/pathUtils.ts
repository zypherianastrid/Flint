/** Truncates long filesystem paths in the middle while keeping drive/root prefix and tail filename intact. */
export function middleTruncatePath(filePath: string, maxLength = 44): string {
  const clean = filePath.trim();
  if (!clean || clean.length <= maxLength) return clean;
  if (maxLength <= 8) return `${clean.slice(0, Math.max(1, maxLength - 1))}…`;

  const sep = clean.includes('\\') && !clean.includes('/') ? '\\' : '/';
  const parts = clean.split(/[\\/]/).filter((p, idx) => p.length > 0 || idx === 0);
  if (parts.length <= 2) {
    const headLen = Math.ceil((maxLength - 1) * 0.5);
    const tailLen = maxLength - 1 - headLen;
    return `${clean.slice(0, headLen)}…${clean.slice(clean.length - tailLen)}`;
  }

  const fileName = parts[parts.length - 1] ?? '';
  let head = parts[0] ?? '';
  if (head === '' && clean.startsWith('/')) {
    head = `/${parts[1] ?? ''}`;
  } else if (parts[1]) {
    const candidateHead = `${head}${sep}${parts[1]}${sep}`;
    if (candidateHead.length + fileName.length + 2 <= maxLength) {
      head = candidateHead;
    } else {
      head = `${head}${sep}`;
    }
  } else {
    head = `${head}${sep}`;
  }

  const tail = fileName;
  const available = maxLength - head.length - 1;
  if (available <= 0) {
    const fallbackTail = Math.max(6, Math.floor((maxLength - 1) / 2));
    return `${clean.slice(0, maxLength - 1 - fallbackTail)}…${clean.slice(clean.length - fallbackTail)}`;
  }
  if (tail.length > available) {
    return `${head}…${tail.slice(tail.length - Math.max(4, available - 1))}`;
  }
  return `${head}…${sep}${tail}`.length <= maxLength
    ? `${head}…${sep}${tail}`
    : `${head}…${tail}`;
}

/** Splits a filesystem path into breadcrumb display segments relative to an optional workspace root. */
export function getRelativePathSegments(filePath: string | null, workspaceRoot: string | null): string[] {
  if (!filePath) return [];
  const normFile = filePath.replace(/\\/g, '/');
  if (workspaceRoot) {
    const normRoot = workspaceRoot.replace(/\\/g, '/').replace(/\/+$/, '');
    if (normFile.toLowerCase().startsWith(`${normRoot.toLowerCase()}/`)) {
      return normFile.slice(normRoot.length + 1).split('/').filter(Boolean);
    }
  }
  const parts = normFile.split('/').filter(Boolean);
  return parts.length > 4 ? ['…', ...parts.slice(-3)] : parts;
}

/** Returns the design-system syntax color token for a filename extension. */
export function getFileAccentToken(filename: string): string {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.rs')) return 'var(--syn-n)';
  if (lower.endsWith('.json')) return 'var(--syn-s)';
  return 'var(--syn-f)';
}
