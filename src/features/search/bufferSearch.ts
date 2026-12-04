export interface BufferSearchQuery {
  query: string;
  regex: boolean;
  matchCase: boolean;
  wholeWord: boolean;
  multiline: boolean;
  extendedEscapes: boolean;
}

export interface BufferMatch {
  from: number;
  to: number;
  line: number;
  column: number;
  text: string;
}

export interface BufferSearchResult {
  matches: BufferMatch[];
  error: string | null;
}

export function decodeExtendedEscapes(input: string): string {
  let out = '';
  for (let i = 0; i < input.length; i += 1) {
    const ch = input.charAt(i);
    if (ch !== '\\' || i + 1 >= input.length) {
      out += ch;
      continue;
    }
    const next = input.charAt(i + 1);
    i += 1;
    switch (next) {
      case 'n':
        out += '\n';
        break;
      case 'r':
        out += '\r';
        break;
      case 't':
        out += '\t';
        break;
      case '0':
        out += '\0';
        break;
      case '\\':
        out += '\\';
        break;
      case 'x': {
        const hex = input.slice(i + 1, i + 3);
        if (/^[0-9a-fA-F]{2}$/.test(hex)) {
          out += String.fromCharCode(Number.parseInt(hex, 16));
          i += 2;
        } else {
          out += '\\x';
        }
        break;
      }
      default:
        out += `\\${next}`;
        break;
    }
  }
  return out;
}

export function preserveCaseReplacement(matched: string, replacement: string): string {
  const letters = matched.match(/\p{L}/gu) ?? [];
  if (letters.length === 0) return replacement;
  const allUpper = letters.every((c) => c === c.toUpperCase() && c !== c.toLowerCase());
  const allLower = letters.every((c) => c === c.toLowerCase() && c !== c.toUpperCase());
  if (allUpper && (letters.length > 1 || replacement.length <= 1)) {
    return replacement.toUpperCase();
  }
  if (allLower) {
    return replacement.toLowerCase();
  }
  const first = letters[0] ?? '';
  const restLower = letters.slice(1).every((c) => c === c.toLowerCase());
  if (first === first.toUpperCase() && restLower) {
    return replacement.charAt(0).toUpperCase() + replacement.slice(1).toLowerCase();
  }
  return replacement;
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function compileSearchRegExp(opts: BufferSearchQuery): { regex: RegExp | null; error: string | null } {
  if (!opts.query) return { regex: null, error: null };
  try {
    const raw = opts.extendedEscapes ? decodeExtendedEscapes(opts.query) : opts.query;
    let source = opts.regex ? raw : escapeRegExp(raw);
    if (opts.wholeWord) {
      source = `\\b(?:${source})\\b`;
    }
    let flags = 'g';
    if (!opts.matchCase) flags += 'i';
    if (opts.multiline) flags += 'ms';
    return { regex: new RegExp(source, flags), error: null };
  } catch (err) {
    return { regex: null, error: err instanceof Error ? err.message : 'Invalid pattern' };
  }
}

export function computeBufferMatches(text: string, opts: BufferSearchQuery): BufferSearchResult {
  const { regex, error } = compileSearchRegExp(opts);
  if (error) return { matches: [], error };
  if (!regex) return { matches: [], error: null };

  // Precompute line starts for fast line/column resolution
  const lineStarts: number[] = [0];
  for (let i = 0; i < text.length; i += 1) {
    if (text.charCodeAt(i) === 10) lineStarts.push(i + 1);
  }

  const locate = (pos: number): { line: number; column: number } => {
    let lo = 0;
    let hi = lineStarts.length - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      const start = lineStarts[mid] ?? 0;
      if (start <= pos) lo = mid + 1;
      else hi = mid - 1;
    }
    const lineIdx = Math.max(0, hi);
    return { line: lineIdx + 1, column: pos - (lineStarts[lineIdx] ?? 0) + 1 };
  };

  const matches: BufferMatch[] = [];
  let m: RegExpExecArray | null;
  while ((m = regex.exec(text)) !== null) {
    const from = m.index;
    const matchedText = m[0] ?? '';
    const to = from + matchedText.length;
    const { line, column } = locate(from);
    matches.push({ from, to, line, column, text: matchedText });
    if (matchedText.length === 0) {
      regex.lastIndex += 1;
    }
    if (matches.length >= 10000) break;
  }
  return { matches, error: null };
}

export function formatReplacementText(
  matched: string,
  replacement: string,
  opts: BufferSearchQuery,
  preserveCase: boolean,
  regexMatch?: RegExpExecArray | null,
): string {
  const raw = opts.extendedEscapes ? decodeExtendedEscapes(replacement) : replacement;
  let expanded = raw;
  if (opts.regex && regexMatch) {
    expanded = raw.replace(/\$(\d+|&)/g, (_, grp: string) => {
      if (grp === '&') return matched;
      const idx = Number.parseInt(grp, 10);
      return regexMatch[idx] ?? '';
    });
  }
  return preserveCase ? preserveCaseReplacement(matched, expanded) : expanded;
}

export function replaceAllInBuffer(
  text: string,
  replacement: string,
  opts: BufferSearchQuery,
  preserveCase: boolean,
): { nextText: string; count: number; error: string | null } {
  const { regex, error } = compileSearchRegExp(opts);
  if (error || !regex) return { nextText: text, count: 0, error };
  let count = 0;
  const nextText = text.replace(regex, (...args) => {
    count += 1;
    const matched = String(args[0] ?? '');
    const raw = opts.extendedEscapes ? decodeExtendedEscapes(replacement) : replacement;
    let expanded = raw;
    if (opts.regex) {
      expanded = raw.replace(/\$(\d+|&)/g, (_, grp: string) => {
        if (grp === '&') return matched;
        const idx = Number.parseInt(grp, 10);
        return typeof args[idx] === 'string' ? args[idx] : '';
      });
    }
    return preserveCase ? preserveCaseReplacement(matched, expanded) : expanded;
  });
  return { nextText, count, error: null };
}
