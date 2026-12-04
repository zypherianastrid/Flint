import { describe, expect, it } from 'vitest';
import {
  detectLanguageId,
  getLanguageDisplayName,
  isJsonLanguage,
  isMarkdownLanguage,
} from './languages';
import { middleTruncatePath } from '../../core/text/pathUtils';

describe('Expanded language & file detection', () => {
  it('detects web, config, data, and markdown formats accurately', () => {
    expect(detectLanguageId('README.mdx', '')).toBe('markdown');
    expect(detectLanguageId('notes.rmd', '')).toBe('markdown');
    expect(detectLanguageId('tsconfig.jsonc', '')).toBe('json');
    expect(detectLanguageId('settings.json5', '')).toBe('json');
    expect(detectLanguageId('map.geojson', '')).toBe('json');
    expect(detectLanguageId('.prettierrc', '')).toBe('json');
    expect(detectLanguageId('styles.scss', '')).toBe('scss');
    expect(detectLanguageId('theme.less', '')).toBe('less');
    expect(detectLanguageId('App.svelte', '')).toBe('html');
    expect(detectLanguageId('Page.astro', '')).toBe('html');
    expect(detectLanguageId('home.blade.php', '')).toBe('php');
    expect(detectLanguageId('vector.svg', '')).toBe('xml');
    expect(detectLanguageId('data.csv', '')).toBe('spreadsheet');
    expect(detectLanguageId('.env.local', '')).toBe('properties files');
    expect(detectLanguageId('.gitignore', '')).toBe('properties files');
    expect(detectLanguageId('Dockerfile', '')).toBe('dockerfile');
    expect(detectLanguageId('Dockerfile.prod', '')).toBe('dockerfile');
    expect(detectLanguageId('Makefile', '')).toBe('shell');
    expect(detectLanguageId('deploy.bat', '')).toBe('powershell');
    expect(detectLanguageId('schema.graphql', '')).toBe('sql');
    expect(detectLanguageId('main.kt', '')).toBe('kotlin');
    expect(detectLanguageId('main.dart', '')).toBe('dart');
    expect(detectLanguageId('app.swift', '')).toBe('swift');
    expect(detectLanguageId('App.vue', '')).toBe('vue');
  });

  it('detects JSON from content heuristics for extensionless files', () => {
    expect(detectLanguageId('payload', '{\n  "ok": true\n}')).toBe('json');
    expect(detectLanguageId('items', '[1, 2, 3]')).toBe('json');
    expect(detectLanguageId('notes.txt', '{"notJsonOverride": true}')).toBe('plaintext');
  });

  it('provides helper predicates and clean display names', () => {
    expect(isMarkdownLanguage('markdown')).toBe(true);
    expect(isMarkdownLanguage('mdx')).toBe(true);
    expect(isMarkdownLanguage('html')).toBe(false);

    expect(isJsonLanguage('json')).toBe(true);
    expect(isJsonLanguage('jsonc')).toBe(true);
    expect(isJsonLanguage('javascript')).toBe(false);

    expect(getLanguageDisplayName('scss')).toBe('SCSS');
    expect(getLanguageDisplayName('markdown')).toBe('Markdown');
    expect(getLanguageDisplayName('json')).toBe('JSON');
  });
});

describe('middleTruncatePath', () => {
  it('preserves head drive/folder and tail segments within maxLength', () => {
    const longWin = 'C:\\Users\\Administrator\\Documents\\Work\\Clients\\Acme\\src\\components\\Editor.tsx';
    const truncated = middleTruncatePath(longWin, 42);
    expect(truncated.length).toBeLessThanOrEqual(42);
    expect(truncated).toContain('…');
    expect(truncated.startsWith('C:\\Users\\')).toBe(true);
    expect(truncated.endsWith('Editor.tsx')).toBe(true);
  });

  it('returns original path when already short enough', () => {
    expect(middleTruncatePath('src/App.tsx', 40)).toBe('src/App.tsx');
  });
});
