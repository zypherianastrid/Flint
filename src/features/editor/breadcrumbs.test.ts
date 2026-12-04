import { describe, expect, it } from 'vitest';
import { EditorState } from '@codemirror/state';
import { loadLanguageExtension } from './languages';
import { extractSymbolBreadcrumbs } from './breadcrumbs';

describe('extractSymbolBreadcrumbs', () => {
  it('extracts active Markdown heading hierarchy up to cursor line', () => {
    const md = '# Overview\nIntro text\n## Setup\nDetails\n### Install\npnpm i\n## Usage\nRun';
    const state = EditorState.create({ doc: md });
    const installLine = state.doc.line(6).from + 2;
    const crumbs = extractSymbolBreadcrumbs(state, installLine, 'markdown');
    expect(crumbs.map((c) => c.label)).toEqual(['# Overview', '## Setup', '### Install']);

    const usageLine = state.doc.line(8).from;
    const usageCrumbs = extractSymbolBreadcrumbs(state, usageLine, 'markdown');
    expect(crumbs.length).toBe(3);
    expect(usageCrumbs.map((c) => c.label)).toEqual(['# Overview', '## Usage']);
  });

  it('extracts JSON nested key path from Lezer tree', async () => {
    const raw = '{\n  "editor": {\n    "emmet": {\n      "enabled": true\n    }\n  }\n}';
    const ext = await loadLanguageExtension('json');
    const state = EditorState.create({ doc: raw, extensions: [ext] });
    const pos = raw.indexOf('true');
    const crumbs = extractSymbolBreadcrumbs(state, pos, 'json');
    expect(crumbs.map((c) => c.label)).toEqual(['editor', 'emmet', 'enabled']);
  });

  it('extracts HTML ancestor tags cleanly', async () => {
    const raw = '<main>\n  <section>\n    <p>Hello</p>\n  </section>\n</main>';
    const ext = await loadLanguageExtension('html');
    const state = EditorState.create({ doc: raw, extensions: [ext] });
    const pos = raw.indexOf('Hello');
    const crumbs = extractSymbolBreadcrumbs(state, pos, 'html');
    expect(crumbs.map((c) => c.label)).toEqual(['<main>', '<section>', '<p>']);
  });

  it('extracts JS/TS class and method breadcrumbs', async () => {
    const raw = 'class EditorCore {\n  expandAbbrev() {\n    return true;\n  }\n}';
    const ext = await loadLanguageExtension('typescript');
    const state = EditorState.create({ doc: raw, extensions: [ext] });
    const pos = raw.indexOf('return');
    const crumbs = extractSymbolBreadcrumbs(state, pos, 'typescript');
    expect(crumbs.map((c) => c.label)).toEqual(['EditorCore', 'expandAbbrev()']);
  });

  it('extracts CSS selector breadcrumbs', async () => {
    const raw = '.card > .title {\n  color: red;\n}';
    const ext = await loadLanguageExtension('css');
    const state = EditorState.create({ doc: raw, extensions: [ext] });
    const pos = raw.indexOf('color');
    const crumbs = extractSymbolBreadcrumbs(state, pos, 'css');
    expect(crumbs.map((c) => c.label)).toEqual(['.card > .title']);
  });
});
