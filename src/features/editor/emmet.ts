import expandAbbreviationText, { resolveConfig } from 'emmet';
import {
  EmmetKnownSyntax,
  abbreviationTracker,
  balanceInward,
  balanceOutward,
  decrementNumber1,
  emmetCompletionSource,
  emmetConfig,
  enterAbbreviationMode,
  evaluateMath,
  expandAbbreviation,
  goToNextEditPoint,
  goToPreviousEditPoint,
  goToTagPair,
  incrementNumber1,
  removeTag,
  selectNextItem,
  selectPreviousItem,
  splitJoinTag,
  toggleComment,
} from '@emmetio/codemirror6-plugin';
import { autocompletion } from '@codemirror/autocomplete';
import { type Extension } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { normalizeLanguageId } from './languages';

export type EmmetActionName =
  | 'expand'
  | 'enterMode'
  | 'balanceOut'
  | 'balanceIn'
  | 'splitJoinTag'
  | 'removeTag'
  | 'matchPair'
  | 'nextEditPoint'
  | 'prevEditPoint'
  | 'toggleComment'
  | 'evaluateMath'
  | 'selectNext'
  | 'selectPrev'
  | 'inc1'
  | 'dec1';

const LANGUAGE_TO_EMMET: Record<string, EmmetKnownSyntax> = {
  html: EmmetKnownSyntax.html,
  markdown: EmmetKnownSyntax.html,
  mdx: EmmetKnownSyntax.html,
  php: EmmetKnownSyntax.html,
  jinja: EmmetKnownSyntax.html,
  liquid: EmmetKnownSyntax.html,
  'angular template': EmmetKnownSyntax.html,
  xml: EmmetKnownSyntax.xml,
  xsl: EmmetKnownSyntax.xsl,
  dtd: EmmetKnownSyntax.xml,
  vue: EmmetKnownSyntax.vue,
  jsx: EmmetKnownSyntax.jsx,
  javascript: EmmetKnownSyntax.jsx,
  tsx: EmmetKnownSyntax.tsx,
  typescript: EmmetKnownSyntax.tsx,
  css: EmmetKnownSyntax.css,
  scss: EmmetKnownSyntax.scss,
  sass: EmmetKnownSyntax.sass,
  less: EmmetKnownSyntax.less,
  stylus: EmmetKnownSyntax.stylus,
  'closure stylesheets (gss)': EmmetKnownSyntax.css,
  pug: EmmetKnownSyntax.pug,
};

/** Maps a NotepadPeak language ID to an Emmet syntax dialect, or `null` if non-Emmet language. */
export function resolveEmmetSyntax(languageId: string): EmmetKnownSyntax | null {
  const normalized = normalizeLanguageId(languageId);
  return LANGUAGE_TO_EMMET[normalized] ?? null;
}

export function isEmmetSupportedLanguage(languageId: string): boolean {
  return resolveEmmetSyntax(languageId) !== null;
}

const EMMET_THEME = EditorView.baseTheme({
  '.emmet-tracker': {
    textDecoration: 'underline 1.5px var(--ac)',
    textUnderlineOffset: '3px',
  },
  '.emmet-preview': {
    backgroundColor: 'var(--bg-elevated)',
    color: 'var(--tx)',
    border: '1px solid var(--bd)',
    borderRadius: '6px',
    padding: '4px 8px',
    boxShadow: 'var(--shadow-md)',
    maxWidth: '460px',
    overflow: 'hidden',
  },
  '.emmet-preview_error': {
    color: 'var(--danger)',
  },
});

/** Builds the wrapped CodeMirror 6 Emmet extension bundle for supported markup/script/stylesheet modes. */
export function createEmmetExtension(languageId: string, enabled: boolean): Extension {
  if (!enabled) return [];
  const syntax = resolveEmmetSyntax(languageId);
  if (!syntax) return [];

  const markupStyle =
    syntax === EmmetKnownSyntax.xml ||
    syntax === EmmetKnownSyntax.xsl ||
    syntax === EmmetKnownSyntax.jsx ||
    syntax === EmmetKnownSyntax.tsx
      ? 'xhtml'
      : 'html';

  return [
    EMMET_THEME,
    emmetConfig.of({
      syntax,
      markupStyle,
      autocompleteTab: true,
      previewEnabled: true,
      markTagPairs: true,
      autoRenameTags: true,
      comments: false,
    }),
    abbreviationTracker({
      syntax,
      autocompleteTab: true,
      previewEnabled: true,
    }),
    autocompletion({
      activateOnTyping: true,
      override: [emmetCompletionSource],
    }),
  ];
}

/** Dispatches an imperative Emmet StateCommand against the active CodeMirror view. */
export function runEmmetCommand(view: EditorView, action: EmmetActionName): boolean {
  switch (action) {
    case 'expand':
      return expandAbbreviation(view);
    case 'enterMode':
      return enterAbbreviationMode(view);
    case 'balanceOut':
      return balanceOutward(view);
    case 'balanceIn':
      return balanceInward(view);
    case 'splitJoinTag':
      return splitJoinTag(view);
    case 'removeTag':
      return removeTag(view);
    case 'matchPair':
      return goToTagPair(view);
    case 'nextEditPoint':
      return goToNextEditPoint(view);
    case 'prevEditPoint':
      return goToPreviousEditPoint(view);
    case 'toggleComment':
      return toggleComment(view);
    case 'evaluateMath':
      return evaluateMath(view);
    case 'selectNext':
      return selectNextItem(view);
    case 'selectPrev':
      return selectPreviousItem(view);
    case 'inc1':
      return incrementNumber1(view);
    case 'dec1':
      return decrementNumber1(view);
  }
}

/** Expands an Emmet abbreviation wrapping `content` for custom UI modal execution (no native DOM inputs). */
export function wrapWithEmmetAbbreviationText(
  content: string,
  abbreviation: string,
  languageId: string,
  indentUnit = '  ',
): string {
  const abbr = abbreviation.trim();
  if (!abbr) return content;

  const syntax = resolveEmmetSyntax(languageId) ?? EmmetKnownSyntax.html;
  const emmetCoreSyntax = syntax === EmmetKnownSyntax.tsx ? EmmetKnownSyntax.jsx : syntax;
  const syntaxType =
    syntax === EmmetKnownSyntax.css ||
    syntax === EmmetKnownSyntax.scss ||
    syntax === EmmetKnownSyntax.sass ||
    syntax === EmmetKnownSyntax.less ||
    syntax === EmmetKnownSyntax.stylus ||
    syntax === EmmetKnownSyntax.postcss
      ? 'stylesheet'
      : 'markup';

  const config = resolveConfig({
    type: syntaxType,
    syntax: emmetCoreSyntax,
    text: content.split(/\r?\n/),
    options: {
      'output.indent': indentUnit,
      'jsx.enabled': syntax === EmmetKnownSyntax.jsx || syntax === EmmetKnownSyntax.tsx,
      'output.selfClosingStyle':
        syntax === EmmetKnownSyntax.xml || syntax === EmmetKnownSyntax.jsx || syntax === EmmetKnownSyntax.tsx
          ? 'xhtml'
          : 'html',
    },
  });

  const expanded = expandAbbreviationText(abbr, config);
  return expanded.replace(/\$\{\d+:?([^}]*)\}/g, '$1').replace(/\$\d+/g, '');
}
