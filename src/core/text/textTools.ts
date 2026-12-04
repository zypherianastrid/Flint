import { Base64 } from 'js-base64';
import { camelCase, kebabCase, pascalCase, snakeCase } from 'change-case';
import { html as beautifyHtml } from 'js-beautify';
import { format } from 'date-fns';

export type SortOrder = 'asc' | 'desc' | 'numeric' | 'case-insensitive';
export type CaseStyle = 'upper' | 'lower' | 'title' | 'camel' | 'snake' | 'kebab' | 'pascal';
export type EncodeDecodeAction = 'base64-encode' | 'base64-decode' | 'url-encode' | 'url-decode';
export type FormatAction = 'json-pretty' | 'json-minify' | 'xml-pretty' | 'html-pretty';

export function sortLines(text: string, order: SortOrder): string {
  const lines = text.split('\n');
  const sorted = [...lines].sort((a, b) => {
    switch (order) {
      case 'asc':
        return a < b ? -1 : a > b ? 1 : 0;
      case 'desc':
        return a > b ? -1 : a < b ? 1 : 0;
      case 'numeric': {
        const na = Number.parseFloat(a);
        const nb = Number.parseFloat(b);
        if (Number.isNaN(na) && Number.isNaN(nb)) return a.localeCompare(b);
        if (Number.isNaN(na)) return 1;
        if (Number.isNaN(nb)) return -1;
        return na - nb;
      }
      case 'case-insensitive':
        return a.toLowerCase().localeCompare(b.toLowerCase());
    }
  });
  return sorted.join('\n');
}

export function removeDuplicateLines(text: string): string {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const line of text.split('\n')) {
    if (!seen.has(line)) {
      seen.add(line);
      out.push(line);
    }
  }
  return out.join('\n');
}

export function removeEmptyLines(text: string): string {
  return text
    .split('\n')
    .filter((line) => line.trim().length > 0)
    .join('\n');
}

export function trimTrailingWhitespace(text: string): string {
  return text
    .split('\n')
    .map((line) => line.replace(/[ \t]+$/, ''))
    .join('\n');
}

export function joinLines(text: string, delimiter = ' '): string {
  return text.split('\n').join(delimiter);
}

export function splitLinesByDelimiter(text: string, delimiter: string): string {
  if (!delimiter) return text;
  return text.split(delimiter).join('\n');
}

export function convertCase(text: string, style: CaseStyle): string {
  switch (style) {
    case 'upper':
      return text.toUpperCase();
    case 'lower':
      return text.toLowerCase();
    case 'title':
      return text.replace(/\S+/g, (w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase());
    case 'camel':
      return camelCase(text);
    case 'snake':
      return snakeCase(text);
    case 'kebab':
      return kebabCase(text);
    case 'pascal':
      return pascalCase(text);
  }
}

export function encodeDecodeText(text: string, action: EncodeDecodeAction): string {
  switch (action) {
    case 'base64-encode':
      return Base64.encode(text);
    case 'base64-decode':
      return Base64.decode(text);
    case 'url-encode':
      return encodeURIComponent(text);
    case 'url-decode':
      return decodeURIComponent(text);
  }
}

export function formatDocumentText(text: string, action: FormatAction): string {
  switch (action) {
    case 'json-pretty':
      return JSON.stringify(JSON.parse(text), null, 2);
    case 'json-minify':
      return JSON.stringify(JSON.parse(text));
    case 'xml-pretty':
    case 'html-pretty':
      return beautifyHtml(text, { indent_size: 2, preserve_newlines: true });
  }
}

export function formatCurrentTimestamp(pattern = 'yyyy-MM-dd HH:mm:ss'): string {
  return format(new Date(), pattern);
}
