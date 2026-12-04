import { describe, expect, it } from 'vitest';
import { EditorState } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { html } from '@codemirror/lang-html';
import { css } from '@codemirror/lang-css';
import { javascript } from '@codemirror/lang-javascript';
import {
  createEmmetExtension,
  resolveEmmetSyntax,
  runEmmetCommand,
  wrapWithEmmetAbbreviationText,
} from './emmet';

function createTestView(doc: string, languageId: string, langExt: ReturnType<typeof html>, cursor?: number) {
  const host = document.createElement('div');
  const pos = cursor ?? doc.length;
  const view = new EditorView({
    state: EditorState.create({
      doc,
      selection: { anchor: pos },
      extensions: [langExt, createEmmetExtension(languageId, true)],
    }),
    parent: host,
  });
  return view;
}

describe('Emmet multi-language integration', () => {
  it('resolves Emmet syntaxes across markup, template, script, and stylesheet languages', () => {
    expect(resolveEmmetSyntax('html')).toBe('html');
    expect(resolveEmmetSyntax('markdown')).toBe('html');
    expect(resolveEmmetSyntax('php')).toBe('html');
    expect(resolveEmmetSyntax('jinja')).toBe('html');
    expect(resolveEmmetSyntax('xml')).toBe('xml');
    expect(resolveEmmetSyntax('vue')).toBe('vue');
    expect(resolveEmmetSyntax('jsx')).toBe('jsx');
    expect(resolveEmmetSyntax('javascript')).toBe('jsx');
    expect(resolveEmmetSyntax('tsx')).toBe('tsx');
    expect(resolveEmmetSyntax('typescript')).toBe('tsx');
    expect(resolveEmmetSyntax('css')).toBe('css');
    expect(resolveEmmetSyntax('scss')).toBe('scss');
    expect(resolveEmmetSyntax('sass')).toBe('sass');
    expect(resolveEmmetSyntax('less')).toBe('less');
    expect(resolveEmmetSyntax('stylus')).toBe('stylus');
    expect(resolveEmmetSyntax('pug')).toBe('pug');
    expect(resolveEmmetSyntax('python')).toBeNull();
    expect(resolveEmmetSyntax('json')).toBeNull();
    expect(resolveEmmetSyntax('plaintext')).toBeNull();
  });

  it('expands HTML abbreviations cleanly', () => {
    const view = createTestView('ul>li.item*2', 'html', html());
    const handled = runEmmetCommand(view, 'expand');
    expect(handled).toBe(true);
    const output = view.state.doc.toString();
    expect(output).toContain('<ul>');
    expect(output).toContain('<li class="item">');
    expect(output.match(/<li class="item">/g)?.length).toBe(2);
    view.destroy();
  });

  it('expands JSX/TSX abbreviations with className attribute', () => {
    const view = createTestView('div.card>span', 'tsx', javascript({ jsx: true, typescript: true }));
    const handled = runEmmetCommand(view, 'expand');
    expect(handled).toBe(true);
    expect(view.state.doc.toString()).toContain('<div className="card">');
    view.destroy();
  });

  it('expands CSS/SCSS property abbreviations inside rulesets', () => {
    const view = createTestView('.box {\n  df\n}', 'scss', css(), 11);
    const handled = runEmmetCommand(view, 'expand');
    expect(handled).toBe(true);
    expect(view.state.doc.toString()).toContain('display: flex;');
    view.destroy();
  });

  it('wraps selected text with Emmet abbreviation without native DOM prompts', () => {
    const wrappedHtml = wrapWithEmmetAbbreviationText('Hello Peak', 'div.card>p', 'html');
    expect(wrappedHtml).toContain('<div class="card">');
    expect(wrappedHtml).toContain('<p>Hello Peak</p>');

    const wrappedJsx = wrapWithEmmetAbbreviationText('Hello Peak', 'div.card>span', 'tsx');
    expect(wrappedJsx).toContain('<div className="card">');
    expect(wrappedJsx).toContain('<span>Hello Peak</span>');
  });

  it('returns empty extensions when Emmet is disabled', () => {
    expect(createEmmetExtension('html', false)).toEqual([]);
  });
});
