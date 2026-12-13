import { EditorView } from '@codemirror/view';
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import { tags as t } from '@lezer/highlight';
import type { Extension } from '@codemirror/state';

const flintHighlightStyle = HighlightStyle.define([
  { tag: [t.keyword, t.operatorKeyword, t.modifier, t.controlKeyword], color: 'var(--syn-k)' },
  { tag: [t.string, t.special(t.string), t.regexp], color: 'var(--syn-s)' },
  { tag: [t.function(t.variableName), t.function(t.propertyName), t.macroName], color: 'var(--syn-f)' },
  { tag: [t.comment, t.lineComment, t.blockComment, t.docComment], color: 'var(--syn-c)', fontStyle: 'italic' },
  { tag: [t.number, t.bool, t.null, t.atom], color: 'var(--syn-n)' },
  { tag: [t.typeName, t.className, t.namespace, t.tagName], color: 'var(--syn-t)' },
  { tag: [t.variableName, t.propertyName], color: 'var(--tx)' },
  { tag: [t.punctuation, t.bracket, t.operator], color: 'var(--tx-sec)' },
  { tag: t.heading, color: 'var(--ac)', fontWeight: '600' },
]);

export const flintSyntaxHighlighting: Extension = syntaxHighlighting(flintHighlightStyle);

/** CodeMirror 6 theme bound dynamically to Flint CSS design tokens. */
export function buildFlintCmTheme(fontSizePx: number, isDark: boolean): Extension[] {
  const editorTheme = EditorView.theme(
    {
      '&': {
        height: '100%',
        backgroundColor: 'var(--bg-lowest)',
        color: 'var(--tx)',
        fontFamily: 'var(--font-mono)',
        fontSize: `${fontSizePx}px`,
      },
      '.cm-scroller': {
        fontFamily: 'var(--font-mono)',
        lineHeight: '1.65',
        overflow: 'auto',
      },
      '.cm-content': {
        caretColor: 'var(--ember)',
        paddingTop: '12px',
        paddingBottom: '48px',
      },
      '.cm-cursor, .cm-dropCursor': {
        borderLeftColor: 'var(--ember)',
        borderLeftWidth: '2px',
      },
      '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, ::selection': {
        backgroundColor: 'var(--sel-bg, var(--ac-soft))',
      },
      '.cm-activeLine': {
        backgroundColor: 'var(--line-active)',
      },
      '.cm-gutters': {
        backgroundColor: 'var(--bg-lowest)',
        color: 'var(--tx-gutter)',
        borderRight: '1px solid var(--bd)',
        paddingLeft: '4px',
        paddingRight: '2px',
        userSelect: 'none',
      },
      '.cm-lineNumbers .cm-gutterElement': {
        minWidth: '34px',
        paddingRight: '8px',
        textAlign: 'right',
        fontVariantNumeric: 'tabular-nums',
      },
      '.cm-activeLineGutter': {
        backgroundColor: 'var(--line-active)',
        color: 'var(--tx-strong)',
      },
      '.cm-lineNumbers .cm-activeLineGutter': {
        boxShadow: 'inset 2px 0 0 var(--ac)',
      },
      '.cm-foldGutter .cm-gutterElement': {
        width: '14px',
        color: 'var(--tx-dim)',
        cursor: 'pointer',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      },
      '.cm-foldGutter .cm-gutterElement:hover': {
        color: 'var(--tx-strong)',
      },
      '.cm-indentation-marker': {
        '--indent-marker-bg-color': 'var(--bd)',
        '--indent-marker-active-bg-color': 'rgba(217, 119, 6, 0.42)',
      },
      '.cm-bracket-depth-0': { color: 'var(--syn-s)' },
      '.cm-bracket-depth-1': { color: 'var(--syn-k)' },
      '.cm-bracket-depth-2': { color: 'var(--syn-f)' },
      '.cm-bookmark-gutter': {
        width: '12px',
        cursor: 'pointer',
      },
      '.cm-bookmark-gutter:not(:has(span))': {
        width: '0px',
        minWidth: '0px',
        padding: '0',
      },
      '.cm-gutter-lint': {
        width: '16px',
      },
      '.cm-gutter-lint:not(:has(.cm-lint-marker))': {
        width: '0px',
        minWidth: '0px',
        padding: '0',
      },
      '.cm-matchingBracket': {
        backgroundColor: 'var(--hv)',
        outline: '1px solid var(--ac)',
        borderRadius: '2px',
      },
      '.cm-minimap-gutter': {
        borderLeft: '1px solid var(--bd)',
        backgroundColor: 'var(--bg-lowest)',
        paddingLeft: '4px',
        paddingRight: '4px',
        opacity: '1',
      },
      '.cm-panels': {
        backgroundColor: 'var(--pn)',
        color: 'var(--tx)',
        borderColor: 'var(--bd)',
      },
      '&.cm-focused': {
        outline: 'none',
      },
    },
    { dark: isDark },
  );

  return [editorTheme, flintSyntaxHighlighting];
}
