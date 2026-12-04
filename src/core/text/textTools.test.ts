import { describe, expect, it } from 'vitest';
import {
  convertCase,
  encodeDecodeText,
  formatDocumentText,
  joinLines,
  removeDuplicateLines,
  removeEmptyLines,
  sortLines,
  splitLinesByDelimiter,
  trimTrailingWhitespace,
} from './textTools';

describe('textTools', () => {
  it('performs line sorting, dedup, empty removal, join/split, and trim', () => {
    expect(sortLines('b\na\nc\n10\n2', 'asc')).toBe('10\n2\na\nb\nc');
    expect(sortLines('10\n2\n1', 'numeric')).toBe('1\n2\n10');
    expect(sortLines('b\nA\nc', 'case-insensitive')).toBe('A\nb\nc');
    expect(removeDuplicateLines('a\nb\na\nc\nb')).toBe('a\nb\nc');
    expect(removeEmptyLines('a\n\n  \nb')).toBe('a\nb');
    expect(trimTrailingWhitespace('hello   \nworld\t ')).toBe('hello\nworld');
    expect(joinLines('a\nb\nc', ', ')).toBe('a, b, c');
    expect(splitLinesByDelimiter('a, b, c', ', ')).toBe('a\nb\nc');
  });

  it('converts between all supported casing styles', () => {
    expect(convertCase('helloWorld', 'upper')).toBe('HELLOWORLD');
    expect(convertCase('helloWorld', 'lower')).toBe('helloworld');
    expect(convertCase('hello world', 'title')).toBe('Hello World');
    expect(convertCase('hello_world', 'camel')).toBe('helloWorld');
    expect(convertCase('helloWorld', 'snake')).toBe('hello_world');
    expect(convertCase('helloWorld', 'kebab')).toBe('hello-world');
    expect(convertCase('hello_world', 'pascal')).toBe('HelloWorld');
  });

  it('encodes/decodes Base64 & URL and formats JSON/HTML/XML', () => {
    const b64 = encodeDecodeText('NotepadPeak ✓', 'base64-encode');
    expect(encodeDecodeText(b64, 'base64-decode')).toBe('NotepadPeak ✓');

    const url = encodeDecodeText('a b&c=1', 'url-encode');
    expect(url).toBe('a%20b%26c%3D1');
    expect(encodeDecodeText(url, 'url-decode')).toBe('a b&c=1');

    expect(formatDocumentText('{"a":1,"b":[2,3]}', 'json-pretty')).toContain('\n  "a": 1');
    expect(formatDocumentText('{\n  "a": 1\n}', 'json-minify')).toBe('{"a":1}');
    expect(formatDocumentText('<root><item>1</item></root>', 'xml-pretty')).toContain('\n  <item>');
  });
});
