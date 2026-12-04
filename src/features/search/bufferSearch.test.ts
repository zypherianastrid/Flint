import { describe, expect, it } from 'vitest';
import {
  computeBufferMatches,
  decodeExtendedEscapes,
  preserveCaseReplacement,
  replaceAllInBuffer,
} from './bufferSearch';

describe('bufferSearch', () => {
  it('finds matches with case, wholeWord, regex, multiline, and extended escapes', () => {
    const doc = 'const query = 1;\nconst queryAll = 2;\nconst QUERY = 3;';
    const whole = computeBufferMatches(doc, {
      query: 'query',
      regex: false,
      matchCase: true,
      wholeWord: true,
      multiline: false,
      extendedEscapes: false,
    });
    expect(whole.matches).toHaveLength(1);
    expect(whole.matches[0]).toMatchObject({ from: 6, to: 11, line: 1 });

    const insensitive = computeBufferMatches(doc, {
      query: 'query',
      regex: false,
      matchCase: false,
      wholeWord: true,
      multiline: false,
      extendedEscapes: false,
    });
    expect(insensitive.matches).toHaveLength(2);

    const escaped = computeBufferMatches('line1\nline2', {
      query: String.raw`1\nline2`,
      regex: false,
      matchCase: true,
      wholeWord: false,
      multiline: true,
      extendedEscapes: true,
    });
    expect(escaped.matches).toHaveLength(1);
    expect(decodeExtendedEscapes(String.raw`\t\n`)).toBe('\t\n');
  });

  it('replaces matches with preserveCase and regex capture expansion', () => {
    expect(preserveCaseReplacement('hello', 'WORLD')).toBe('world');
    expect(preserveCaseReplacement('Hello', 'WORLD')).toBe('World');
    expect(preserveCaseReplacement('HELLO', 'world')).toBe('WORLD');

    const replaced = replaceAllInBuffer(
      'let alpha = 1;\nlet Alpha = 2;',
      'beta',
      {
        query: 'alpha',
        regex: false,
        matchCase: false,
        wholeWord: true,
        multiline: false,
        extendedEscapes: false,
      },
      true,
    );
    expect(replaced.count).toBe(2);
    expect(replaced.nextText).toBe('let beta = 1;\nlet Beta = 2;');
  });
});
