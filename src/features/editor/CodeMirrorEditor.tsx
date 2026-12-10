import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { Compartment, EditorSelection, EditorState, RangeSetBuilder, StateEffect, StateField } from '@codemirror/state';
import {
  Decoration,
  type DecorationSet,
  EditorView,
  GutterMarker,
  ViewPlugin,
  type ViewUpdate,
  crosshairCursor,
  drawSelection,
  dropCursor,
  gutter,
  highlightActiveLine,
  highlightActiveLineGutter,
  highlightSpecialChars,
  highlightWhitespace,
  hoverTooltip,
  keymap,
  lineNumbers,
  rectangularSelection,
} from '@codemirror/view';
import { lintGutter, setDiagnostics, type Diagnostic as CmDiagnostic } from '@codemirror/lint';
import {
  copyLineDown,
  defaultKeymap,
  deleteLine,
  history,
  historyKeymap,
  indentWithTab,
  moveLineDown,
  moveLineUp,
  redo,
  undo,
} from '@codemirror/commands';
import {
  bracketMatching,
  foldGutter,
  foldKeymap,
  indentOnInput,
  indentUnit,
  language as cmLanguage,
} from '@codemirror/language';
import { closeBrackets, closeBracketsKeymap, snippetCompletion, type CompletionSource } from '@codemirror/autocomplete';
import { showMinimap } from '@replit/codemirror-minimap';
import { indentationMarkers } from '@replit/codemirror-indentation-markers';
import { useTheme } from '../../themes';
import { buildFlintCmTheme } from './cmTheme';
import { extractSymbolBreadcrumbs, type SymbolCrumb } from './breadcrumbs';
import type { EmmetActionName } from './emmet';
import { loadLanguageExtension } from './languages';
import type {
  InstalledVscodeSnippet,
  LspCompletionItem,
  LspDiagnostic,
  LspHoverResult,
} from '../../core/ipc/bindings';
import styles from './CodeMirrorEditor.module.css';

type EmmetModule = typeof import('./emmet');
let cachedEmmetModule: EmmetModule | null = null;
let emmetModulePromise: Promise<EmmetModule> | null = null;

function loadEmmetModule(): Promise<EmmetModule> {
  if (cachedEmmetModule) return Promise.resolve(cachedEmmetModule);
  if (!emmetModulePromise) {
    emmetModulePromise = import('./emmet').then((m) => {
      cachedEmmetModule = m;
      return m;
    });
  }
  return emmetModulePromise;
}

export interface CodeMirrorHandle {
  undo: () => void;
  redo: () => void;
  duplicateLine: () => void;
  deleteLine: () => void;
  moveLineUp: () => void;
  moveLineDown: () => void;
  gotoLine: (line: number, col?: number) => void;
  selectRange: (from: number, to: number) => void;
  replaceRange: (from: number, to: number, text: string) => void;
  setSearchHighlights: (ranges: ReadonlyArray<{ from: number; to: number }>, activeIndex: number) => void;
  getSelectionOrAll: () => { text: string; hasSelection: boolean };
  replaceSelectionOrAll: (nextText: string) => void;
  insertText: (text: string) => void;
  getContent: () => string;
  flushContent: () => void;
  runEmmet: (action: EmmetActionName) => boolean;
  wrapWithEmmet: (abbreviation: string) => boolean;
  focus: () => void;
}

export interface CodeMirrorEditorProps {
  docId: string;
  value: string;
  language: string;
  wordWrap: boolean;
  showWhitespace: boolean;
  showMinimap: boolean;
  indentSize: number;
  useSpaces: boolean;
  spellCheck: boolean;
  emmetEnabled?: boolean;
  zoomPct: number;
  baseFontSize?: number;
  isReadOnly?: boolean;
  snippets?: readonly InstalledVscodeSnippet[];
  diagnostics?: readonly LspDiagnostic[];
  bookmarks: readonly number[];
  onChange: (value: string) => void;
  onDirtyMetaChange?: (isDirty: boolean, approxSizeBytes: number) => void;
  onCursorChange?: (line: number, col: number, selectionCount: number, selectionChars: number) => void;
  onBreadcrumbsChange?: (crumbs: SymbolCrumb[]) => void;
  onToggleBookmark?: (line: number) => void;
  onZoomDelta?: (deltaPct: number) => void;
  onRequestCompletions?: (line0: number, col0: number) => Promise<LspCompletionItem[]>;
  onRequestHover?: (line0: number, col0: number) => Promise<LspHoverResult | null>;
  onGotoDefinition?: (line0: number, col0: number) => void;
}

const LARGE_SYNC_DOC_CHARS = 100_000;
const HEAVY_EXT_DISABLE_CHARS = 750_000;
const ULTRA_LARGE_DOC_CHARS = 5_000_000;

class BookmarkMarker extends GutterMarker {
  toDOM() {
    const span = document.createElement('span');
    span.className = styles.bookmarkDot ?? '';
    span.setAttribute('aria-label', 'Bookmarked line');
    return span;
  }
}

const bookmarkMarkerInstance = new BookmarkMarker();
const setBookmarksEffect = StateEffect.define<readonly number[]>();
const setSearchHighlightsEffect = StateEffect.define<{
  ranges: ReadonlyArray<{ from: number; to: number }>;
  activeIndex: number;
}>();

const searchMark = Decoration.mark({ class: 'cm-search-hit' });
const searchActiveMark = Decoration.mark({ class: 'cm-search-hit-active' });

const searchHighlightsField = StateField.define<DecorationSet>({
  create() {
    return Decoration.none;
  },
  update(decos, tr) {
    for (const eff of tr.effects) {
      if (eff.is(setSearchHighlightsEffect)) {
        const builder = new RangeSetBuilder<Decoration>();
        const sorted = eff.value.ranges
          .map((r, idx) => ({ ...r, idx }))
          .filter((r) => r.from < r.to && r.to <= tr.state.doc.length)
          .sort((a, b) => a.from - b.from || a.to - b.to);
        for (const r of sorted) {
          builder.add(r.from, r.to, r.idx === eff.value.activeIndex ? searchActiveMark : searchMark);
        }
        return builder.finish();
      }
    }
    return decos.map(tr.changes);
  },
  provide: (f) => EditorView.decorations.from(f),
});

const BRACKET_OPEN = new Set(['(', '[', '{']);
const BRACKET_CLOSE = new Set([')', ']', '}']);
const BRACKET_DEPTH_MAX_CHARS = 200_000;

function buildBracketDepthDecorations(view: EditorView): DecorationSet {
  if (view.state.doc.length > BRACKET_DEPTH_MAX_CHARS) {
    return Decoration.none;
  }
  const builder = new RangeSetBuilder<Decoration>();
  const stack: number[] = [];
  for (const range of view.visibleRanges) {
    const slice = view.state.sliceDoc(range.from, range.to);
    for (let i = 0; i < slice.length; i += 1) {
      const ch = slice[i]!;
      if (BRACKET_OPEN.has(ch)) {
        const depth = stack.length % 3;
        stack.push(depth);
        const pos = range.from + i;
        builder.add(pos, pos + 1, Decoration.mark({ class: `cm-bracket-depth-${depth}` }));
      } else if (BRACKET_CLOSE.has(ch)) {
        const depth = stack.length > 0 ? stack.pop()! : 0;
        const pos = range.from + i;
        builder.add(pos, pos + 1, Decoration.mark({ class: `cm-bracket-depth-${depth}` }));
      }
    }
  }
  return builder.finish();
}

const bracketDepthPlugin = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet;
    constructor(view: EditorView) {
      this.decorations = buildBracketDepthDecorations(view);
    }
    update(update: ViewUpdate) {
      if (update.docChanged || update.viewportChanged) {
        this.decorations = buildBracketDepthDecorations(update.view);
      }
    }
  },
  { decorations: (v) => v.decorations },
);

const bookmarksField = StateField.define({
  create() {
    return RangeSetBuilder.prototype ? new RangeSetBuilder<GutterMarker>().finish() : new RangeSetBuilder<GutterMarker>().finish();
  },
  update(set, tr) {
    for (const eff of tr.effects) {
      if (eff.is(setBookmarksEffect)) {
        const builder = new RangeSetBuilder<GutterMarker>();
        const lines = [...eff.value].sort((a, b) => a - b);
        for (const ln of lines) {
          if (ln >= 1 && ln <= tr.state.doc.lines) {
            const lineInfo = tr.state.doc.line(ln);
            builder.add(lineInfo.from, lineInfo.from, bookmarkMarkerInstance);
          }
        }
        return builder.finish();
      }
    }
    return set.map(tr.changes);
  },
});

function createMinimapExtension(enabled: boolean) {
  if (!enabled || typeof document === 'undefined') return [];
  // Guard headless jsdom where canvas context may be unavailable
  try {
    const testCanvas = document.createElement('canvas');
    if (typeof testCanvas.getContext !== 'function' || !testCanvas.getContext('2d')) {
      return [];
    }
  } catch {
    return [];
  }
  return showMinimap.compute(['doc', cmLanguage], () => ({
    create: () => ({ dom: document.createElement('div') }),
    displayText: 'characters',
    showOverlay: 'mouse-over',
  }));
}

function toCmSnippetTemplate(body: string): string {
  return body
    .replace(/\$\{(\d+):([^}]+)\}/g, (_m, n: string, ph: string) => `\${${n}:${ph}}`)
    .replace(/\$0\b/g, '${}')
    .replace(/\$(\d+)\b/g, (_m, n: string) => `\${${n}}`);
}

function buildCompletionExtension(
  snippets: readonly InstalledVscodeSnippet[],
  onRequestCompletionsRef: React.MutableRefObject<CodeMirrorEditorProps['onRequestCompletions']>,
) {
  const snippetOptions = snippets.map((s) =>
    snippetCompletion(toCmSnippetTemplate(s.body), {
      label: s.prefix,
      detail: s.description || `Snippet (${s.language})`,
      type: 'keyword',
    }),
  );

  const source: CompletionSource = async (context) => {
    const word = context.matchBefore(/[\w$-]+/);
    if (!word && !context.explicit) return null;
    const from = word ? word.from : context.pos;

    let lspOptions: ReturnType<typeof snippetCompletion>[] = [];
    const reqFn = onRequestCompletionsRef.current;
    if (reqFn) {
      const lineInfo = context.state.doc.lineAt(context.pos);
      const line0 = lineInfo.number - 1;
      const col0 = context.pos - lineInfo.from;
      const lspItems = await reqFn(line0, col0);
      lspOptions = lspItems.map((item) => ({
        label: item.label,
        detail: item.detail ?? undefined,
        info: item.documentation ?? undefined,
        type: item.kind || 'text',
        apply: item.insert_text ?? item.label,
      }));
    }

    const merged = [...lspOptions, ...snippetOptions];
    if (merged.length === 0) return null;
    return { from, options: merged };
  };

  return EditorState.languageData.of(() => [{ autocomplete: source }]);
}

function mapDiagnosticsToCm(state: EditorState, diagnostics: readonly LspDiagnostic[]): CmDiagnostic[] {
  const doc = state.doc;
  const maxLines = doc.lines;
  const out: CmDiagnostic[] = [];
  for (const d of diagnostics) {
    const sl = Math.max(1, Math.min(maxLines, d.start_line + 1));
    const el = Math.max(sl, Math.min(maxLines, d.end_line + 1));
    const startLineObj = doc.line(sl);
    const endLineObj = doc.line(el);
    const from = Math.min(startLineObj.to, startLineObj.from + Math.max(0, d.start_col));
    const rawTo = Math.min(endLineObj.to, endLineObj.from + Math.max(0, d.end_col));
    const to = Math.max(from + 1, rawTo);
    const severity: CmDiagnostic['severity'] =
      d.severity === 'error' ? 'error' : d.severity === 'warning' ? 'warning' : 'info';
    out.push({
      from,
      to: Math.min(doc.length, to),
      severity,
      source: d.source,
      message: d.message,
    });
  }
  return out;
}

/** Thin CodeMirror 6 React wrapper using Compartments for zero-remount dynamic settings. */
export const CodeMirrorEditor = forwardRef<CodeMirrorHandle, CodeMirrorEditorProps>(
  function CodeMirrorEditor(
    {
      docId,
      value,
      language,
      wordWrap,
      showWhitespace,
      showMinimap: minimapEnabled,
      indentSize,
      useSpaces,
      spellCheck,
      emmetEnabled = true,
      zoomPct,
      baseFontSize = 14,
      isReadOnly = false,
      snippets = [],
      diagnostics = [],
      bookmarks,
      onChange,
      onDirtyMetaChange,
      onCursorChange,
      onBreadcrumbsChange,
      onToggleBookmark,
      onZoomDelta,
      onRequestCompletions,
      onRequestHover,
      onGotoDefinition,
    },
    ref,
  ) {
    const hostRef = useRef<HTMLDivElement>(null);
    const viewRef = useRef<EditorView | null>(null);
    const { resolvedTheme, accent } = useTheme();
    const isDark = resolvedTheme !== 'light';
    const minimapEnabledRef = useRef(minimapEnabled);
    minimapEnabledRef.current = minimapEnabled;
    const lastSyncedValueRef = useRef<string>(value);
    const dirtySinceSyncRef = useRef(false);
    const syncTimerRef = useRef<number | null>(null);
    const cursorRafRef = useRef<number | null>(null);
    const breadcrumbTimerRef = useRef<number | null>(null);
    const lastBreadcrumbLineRef = useRef<number>(-1);
    const notifiedDirtyRef = useRef(false);

    const themeComp = useRef(new Compartment());
    const langComp = useRef(new Compartment());
    const emmetComp = useRef(new Compartment());
    const wrapComp = useRef(new Compartment());
    const wsComp = useRef(new Compartment());
    const minimapComp = useRef(new Compartment());
    const indentComp = useRef(new Compartment());
    const readOnlyComp = useRef(new Compartment());
    const spellComp = useRef(new Compartment());
    const snippetComp = useRef(new Compartment());

    const languageRef = useRef(language);
    languageRef.current = language;
    const indentRef = useRef(useSpaces ? ' '.repeat(indentSize) : '\t');
    indentRef.current = useSpaces ? ' '.repeat(indentSize) : '\t';
    const onRequestCompletionsRef = useRef(onRequestCompletions);
    onRequestCompletionsRef.current = onRequestCompletions;
    const callbacksRef = useRef({
      onChange,
      onDirtyMetaChange,
      onCursorChange,
      onBreadcrumbsChange,
      onToggleBookmark,
      onRequestHover,
      onGotoDefinition,
    });
    callbacksRef.current = {
      onChange,
      onDirtyMetaChange,
      onCursorChange,
      onBreadcrumbsChange,
      onToggleBookmark,
      onRequestHover,
      onGotoDefinition,
    };

    const flushPendingContent = () => {
      if (syncTimerRef.current !== null) {
        window.clearTimeout(syncTimerRef.current);
        syncTimerRef.current = null;
      }
      const view = viewRef.current;
      if (!view || !dirtySinceSyncRef.current) return;
      const text = view.state.doc.toString();
      lastSyncedValueRef.current = text;
      dirtySinceSyncRef.current = false;
      callbacksRef.current.onChange(text);
    };

    useEffect(() => {
      const parent = hostRef.current;
      if (!parent) return;

      lastSyncedValueRef.current = value;
      dirtySinceSyncRef.current = false;
      notifiedDirtyRef.current = false;
      lastBreadcrumbLineRef.current = -1;

      const fontSizePx = Math.round((baseFontSize * zoomPct) / 100);
      const indentStr = useSpaces ? ' '.repeat(indentSize) : '\t';
      const isHeavyDoc = value.length > HEAVY_EXT_DISABLE_CHARS;
      const isUltraDoc = value.length > ULTRA_LARGE_DOC_CHARS;

      const state = EditorState.create({
        doc: value,
        extensions: [
          lineNumbers(),
          highlightActiveLineGutter(),
          highlightSpecialChars(),
          history(),
          ...(isUltraDoc ? [] : [foldGutter({ openText: '▾', closedText: '▸' })]),
          drawSelection(),
          dropCursor(),
          EditorState.allowMultipleSelections.of(true),
          indentOnInput(),
          bracketMatching(),
          bracketDepthPlugin,
          closeBrackets(),
          rectangularSelection(),
          crosshairCursor(),
          highlightActiveLine(),
          bookmarksField,
          searchHighlightsField,
          gutter({
            class: 'cm-bookmark-gutter',
            markers: (v) => v.state.field(bookmarksField),
            domEventHandlers: {
              mousedown(view, line) {
                const lineNum = view.state.doc.lineAt(line.from).number;
                callbacksRef.current.onToggleBookmark?.(lineNum);
                return true;
              },
            },
          }),
          emmetComp.current.of([]),
          ...(isUltraDoc ? [] : [lintGutter()]),
          keymap.of([
            ...closeBracketsKeymap,
            ...defaultKeymap,
            ...historyKeymap,
            ...foldKeymap,
            {
              key: 'F12',
              run: (v) => {
                const pos = v.state.selection.main.head;
                const lineInfo = v.state.doc.lineAt(pos);
                callbacksRef.current.onGotoDefinition?.(lineInfo.number - 1, pos - lineInfo.from);
                return true;
              },
            },
            indentWithTab,
          ]),
          themeComp.current.of(buildFlintCmTheme(fontSizePx, isDark)),
          langComp.current.of([]),
          wrapComp.current.of(wordWrap ? EditorView.lineWrapping : []),
          wsComp.current.of(showWhitespace && !isUltraDoc ? highlightWhitespace() : []),
          minimapComp.current.of(createMinimapExtension(minimapEnabled && !isHeavyDoc)),
          indentComp.current.of([
            indentUnit.of(indentStr),
            EditorState.tabSize.of(indentSize),
            ...(isHeavyDoc ? [] : [indentationMarkers({ highlightActiveBlock: true })]),
          ]),
          readOnlyComp.current.of(EditorState.readOnly.of(isReadOnly)),
          EditorView.contentAttributes.of({ 'aria-label': 'Code editor' }),
          spellComp.current.of(
            EditorView.contentAttributes.of({ spellcheck: spellCheck ? 'true' : 'false' }),
          ),
          snippetComp.current.of(buildCompletionExtension(snippets, onRequestCompletionsRef)),
          hoverTooltip(async (view, pos) => {
            const fn = callbacksRef.current.onRequestHover;
            if (!fn) return null;
            const lineInfo = view.state.doc.lineAt(pos);
            const res = await fn(lineInfo.number - 1, pos - lineInfo.from);
            if (!res || !res.contents.trim()) return null;
            return {
              pos,
              above: true,
              create() {
                const dom = document.createElement('div');
                dom.style.padding = '8px 10px';
                dom.style.maxWidth = '420px';
                dom.style.background = 'var(--el)';
                dom.style.color = 'var(--tx)';
                dom.style.border = '1px solid var(--bd-strong)';
                dom.style.borderRadius = 'var(--r-md)';
                dom.style.fontFamily = 'var(--font-mono)';
                dom.style.fontSize = '12px';
                dom.style.whiteSpace = 'pre-wrap';
                dom.textContent = res.contents;
                return { dom };
              },
            };
          }),
          EditorView.updateListener.of((update) => {
            const docLen = update.state.doc.length;
            const isLargeSync = docLen > LARGE_SYNC_DOC_CHARS;

            if (update.docChanged) {
              if (!isLargeSync) {
                const nextText = update.state.doc.toString();
                lastSyncedValueRef.current = nextText;
                dirtySinceSyncRef.current = false;
                callbacksRef.current.onChange(nextText);
              } else {
                dirtySinceSyncRef.current = true;
                if (!notifiedDirtyRef.current) {
                  notifiedDirtyRef.current = true;
                  callbacksRef.current.onDirtyMetaChange?.(true, docLen);
                }
                if (syncTimerRef.current !== null) {
                  window.clearTimeout(syncTimerRef.current);
                }
                const syncDelay = docLen > ULTRA_LARGE_DOC_CHARS ? 1000 : 450;
                syncTimerRef.current = window.setTimeout(() => {
                  syncTimerRef.current = null;
                  if (!viewRef.current || !dirtySinceSyncRef.current) return;
                  const nextText = viewRef.current.state.doc.toString();
                  lastSyncedValueRef.current = nextText;
                  dirtySinceSyncRef.current = false;
                  callbacksRef.current.onChange(nextText);
                }, syncDelay);
              }
            }

            if (update.selectionSet || update.docChanged) {
              const emitCursor = () => {
                const viewNow = viewRef.current;
                if (!viewNow) return;
                const main = viewNow.state.selection.main;
                const line = viewNow.state.doc.lineAt(main.head);
                const selectionChars = viewNow.state.selection.ranges.reduce(
                  (acc, r) => acc + Math.abs(r.to - r.from),
                  0,
                );
                callbacksRef.current.onCursorChange?.(
                  line.number,
                  main.head - line.from + 1,
                  viewNow.state.selection.ranges.length,
                  selectionChars,
                );

                if (
                  callbacksRef.current.onBreadcrumbsChange &&
                  (update.docChanged || line.number !== lastBreadcrumbLineRef.current)
                ) {
                  lastBreadcrumbLineRef.current = line.number;
                  if (viewNow.state.doc.length <= LARGE_SYNC_DOC_CHARS) {
                    callbacksRef.current.onBreadcrumbsChange(
                      extractSymbolBreadcrumbs(viewNow.state, main.head, languageRef.current),
                    );
                  } else {
                    if (breadcrumbTimerRef.current !== null) {
                      window.clearTimeout(breadcrumbTimerRef.current);
                    }
                    breadcrumbTimerRef.current = window.setTimeout(() => {
                      breadcrumbTimerRef.current = null;
                      if (!viewRef.current) return;
                      const headPos = viewRef.current.state.selection.main.head;
                      callbacksRef.current.onBreadcrumbsChange?.(
                        extractSymbolBreadcrumbs(viewRef.current.state, headPos, languageRef.current),
                      );
                    }, 180);
                  }
                }
              };

              if (!isLargeSync) {
                emitCursor();
              } else if (cursorRafRef.current === null) {
                cursorRafRef.current = window.requestAnimationFrame(() => {
                  cursorRafRef.current = null;
                  emitCursor();
                });
              }
            }
          }),
        ],
      });

      const view = new EditorView({ state, parent });
      viewRef.current = view;
      if (value.length <= LARGE_SYNC_DOC_CHARS) {
        callbacksRef.current.onBreadcrumbsChange?.(
          extractSymbolBreadcrumbs(view.state, 0, languageRef.current),
        );
      } else {
        callbacksRef.current.onBreadcrumbsChange?.([]);
      }

      return () => {
        if (cursorRafRef.current !== null) {
          window.cancelAnimationFrame(cursorRafRef.current);
          cursorRafRef.current = null;
        }
        if (breadcrumbTimerRef.current !== null) {
          window.clearTimeout(breadcrumbTimerRef.current);
          breadcrumbTimerRef.current = null;
        }
        if (syncTimerRef.current !== null) {
          window.clearTimeout(syncTimerRef.current);
          syncTimerRef.current = null;
        }
        if (dirtySinceSyncRef.current) {
          const finalDoc = view.state.doc.toString();
          lastSyncedValueRef.current = finalDoc;
          dirtySinceSyncRef.current = false;
          callbacksRef.current.onChange(finalDoc);
        }
        view.destroy();
        viewRef.current = null;
      };
      // Recreate editor cleanly when switching active tab ID
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [docId]);

    // Sync external content updates (e.g. text tools, undo history restore) in O(1) when already synced
    useEffect(() => {
      if (value === lastSyncedValueRef.current) return;
      const view = viewRef.current;
      if (!view) return;
      const current = view.state.doc.toString();
      lastSyncedValueRef.current = value;
      dirtySinceSyncRef.current = false;
      if (current !== value) {
        view.dispatch({
          changes: { from: 0, to: current.length, insert: value },
        });
      }
    }, [value]);

    // Lazy-load language & Emmet extensions asynchronously so initial editor paint is instant
    useEffect(() => {
      let cancelled = false;
      void Promise.all([
        loadLanguageExtension(language),
        emmetEnabled ? loadEmmetModule() : Promise.resolve(null),
      ]).then(([ext, emmetMod]) => {
        if (cancelled || !viewRef.current) return;
        const view = viewRef.current;
        const isHeavyDoc = view.state.doc.length > HEAVY_EXT_DISABLE_CHARS;
        view.dispatch({
          effects: [
            langComp.current.reconfigure(ext),
            emmetComp.current.reconfigure(emmetMod ? emmetMod.createEmmetExtension(language, emmetEnabled) : []),
            minimapComp.current.reconfigure(createMinimapExtension(minimapEnabledRef.current && !isHeavyDoc)),
          ],
        });
        if (view.state.doc.length <= LARGE_SYNC_DOC_CHARS) {
          callbacksRef.current.onBreadcrumbsChange?.(
            extractSymbolBreadcrumbs(view.state, view.state.selection.main.head, language),
          );
        }
      });
      return () => {
        cancelled = true;
      };
    }, [docId, language, emmetEnabled]);

    useEffect(() => {
      const view = viewRef.current;
      if (!view) return;
      const fontSizePx = Math.round((baseFontSize * zoomPct) / 100);
      view.dispatch({
        effects: themeComp.current.reconfigure(buildFlintCmTheme(fontSizePx, isDark)),
      });
      // Refresh minimap after parent ThemeProvider updates data-theme & StyleModule mounts CSS
      const rafId = window.requestAnimationFrame(() => {
        const activeView = viewRef.current;
        if (!activeView) return;
        const isHeavyDoc = activeView.state.doc.length > HEAVY_EXT_DISABLE_CHARS;
        activeView.dispatch({
          effects: minimapComp.current.reconfigure(createMinimapExtension(minimapEnabledRef.current && !isHeavyDoc)),
        });
      });
      return () => window.cancelAnimationFrame(rafId);
    }, [baseFontSize, zoomPct, isDark, resolvedTheme, accent]);

    useEffect(() => {
      viewRef.current?.dispatch({
        effects: wrapComp.current.reconfigure(wordWrap ? EditorView.lineWrapping : []),
      });
    }, [wordWrap]);

    useEffect(() => {
      viewRef.current?.dispatch({
        effects: snippetComp.current.reconfigure(buildCompletionExtension(snippets, onRequestCompletionsRef)),
      });
    }, [snippets]);

    useEffect(() => {
      const view = viewRef.current;
      if (!view) return;
      view.dispatch(setDiagnostics(view.state, mapDiagnosticsToCm(view.state, diagnostics)));
    }, [diagnostics, docId]);

    useEffect(() => {
      viewRef.current?.dispatch({
        effects: wsComp.current.reconfigure(showWhitespace ? highlightWhitespace() : []),
      });
    }, [showWhitespace]);

    useEffect(() => {
      const view = viewRef.current;
      if (!view) return;
      const isHeavyDoc = view.state.doc.length > HEAVY_EXT_DISABLE_CHARS;
      view.dispatch({
        effects: minimapComp.current.reconfigure(createMinimapExtension(minimapEnabled && !isHeavyDoc)),
      });
    }, [minimapEnabled]);

    useEffect(() => {
      const view = viewRef.current;
      if (!view) return;
      const isHeavyDoc = view.state.doc.length > HEAVY_EXT_DISABLE_CHARS;
      const indentStr = useSpaces ? ' '.repeat(indentSize) : '\t';
      view.dispatch({
        effects: indentComp.current.reconfigure([
          indentUnit.of(indentStr),
          EditorState.tabSize.of(indentSize),
          ...(isHeavyDoc ? [] : [indentationMarkers({ highlightActiveBlock: true })]),
        ]),
      });
    }, [indentSize, useSpaces]);

    useEffect(() => {
      viewRef.current?.dispatch({
        effects: readOnlyComp.current.reconfigure(EditorState.readOnly.of(isReadOnly)),
      });
    }, [isReadOnly]);

    useEffect(() => {
      viewRef.current?.dispatch({
        effects: spellComp.current.reconfigure(
          EditorView.contentAttributes.of({ spellcheck: spellCheck ? 'true' : 'false' }),
        ),
      });
    }, [spellCheck]);

    useEffect(() => {
      viewRef.current?.dispatch({
        effects: setBookmarksEffect.of(bookmarks),
      });
    }, [bookmarks]);

    useImperativeHandle(
      ref,
      () => ({
        undo: () => {
          if (viewRef.current) undo(viewRef.current);
        },
        redo: () => {
          if (viewRef.current) redo(viewRef.current);
        },
        duplicateLine: () => {
          if (viewRef.current) copyLineDown(viewRef.current);
        },
        deleteLine: () => {
          if (viewRef.current) deleteLine(viewRef.current);
        },
        moveLineUp: () => {
          if (viewRef.current) moveLineUp(viewRef.current);
        },
        moveLineDown: () => {
          if (viewRef.current) moveLineDown(viewRef.current);
        },
        gotoLine: (line, col = 1) => {
          const view = viewRef.current;
          if (!view) return;
          const clampedLine = Math.max(1, Math.min(view.state.doc.lines, line));
          const info = view.state.doc.line(clampedLine);
          const pos = Math.min(info.to, info.from + Math.max(0, col - 1));
          view.dispatch({
            selection: EditorSelection.cursor(pos),
            effects: EditorView.scrollIntoView(pos, { y: 'center' }),
          });
          view.focus();
        },
        selectRange: (from, to) => {
          const view = viewRef.current;
          if (!view) return;
          const safeFrom = Math.max(0, Math.min(view.state.doc.length, from));
          const safeTo = Math.max(safeFrom, Math.min(view.state.doc.length, to));
          view.dispatch({
            selection: EditorSelection.range(safeFrom, safeTo),
            effects: EditorView.scrollIntoView(safeFrom, { y: 'center' }),
          });
        },
        replaceRange: (from, to, text) => {
          const view = viewRef.current;
          if (!view) return;
          const safeFrom = Math.max(0, Math.min(view.state.doc.length, from));
          const safeTo = Math.max(safeFrom, Math.min(view.state.doc.length, to));
          view.dispatch({
            changes: { from: safeFrom, to: safeTo, insert: text },
            selection: EditorSelection.cursor(safeFrom + text.length),
          });
        },
        setSearchHighlights: (ranges, activeIndex) => {
          viewRef.current?.dispatch({
            effects: setSearchHighlightsEffect.of({ ranges, activeIndex }),
          });
        },
        getSelectionOrAll: () => {
          const view = viewRef.current;
          if (!view) return { text: '', hasSelection: false };
          const main = view.state.selection.main;
          if (!main.empty) {
            return { text: view.state.sliceDoc(main.from, main.to), hasSelection: true };
          }
          return { text: view.state.doc.toString(), hasSelection: false };
        },
        replaceSelectionOrAll: (nextText: string) => {
          const view = viewRef.current;
          if (!view) return;
          const main = view.state.selection.main;
          if (!main.empty) {
            view.dispatch({
              changes: { from: main.from, to: main.to, insert: nextText },
            });
          } else {
            view.dispatch({
              changes: { from: 0, to: view.state.doc.length, insert: nextText },
            });
          }
        },
        insertText: (text: string) => {
          const view = viewRef.current;
          if (!view) return;
          const main = view.state.selection.main;
          view.dispatch({
            changes: { from: main.from, to: main.to, insert: text },
            selection: EditorSelection.cursor(main.from + text.length),
          });
        },
        getContent: () => viewRef.current?.state.doc.toString() ?? lastSyncedValueRef.current,
        flushContent: () => flushPendingContent(),
        runEmmet: (action: EmmetActionName) => {
          const view = viewRef.current;
          if (!view) return false;
          if (!cachedEmmetModule) {
            void loadEmmetModule().then((mod) => {
              if (!viewRef.current) return;
              mod.runEmmetCommand(viewRef.current, action);
              viewRef.current.focus();
            });
            return true;
          }
          const ok = cachedEmmetModule.runEmmetCommand(view, action);
          view.focus();
          return ok;
        },
        wrapWithEmmet: (abbreviation: string) => {
          const view = viewRef.current;
          if (!view) return false;
          const applyWrap = (mod: EmmetModule) => {
            const activeView = viewRef.current;
            if (!activeView) return false;
            const main = activeView.state.selection.main;
            const line = activeView.state.doc.lineAt(main.from);
            const from = main.empty ? line.from : main.from;
            const to = main.empty ? line.to : main.to;
            const raw = activeView.state.sliceDoc(from, to);
            const wrapped = mod.wrapWithEmmetAbbreviationText(
              raw,
              abbreviation,
              languageRef.current,
              indentRef.current,
            );
            if (wrapped === raw) return false;
            activeView.dispatch({
              changes: { from, to, insert: wrapped },
              selection: EditorSelection.cursor(from + wrapped.length),
            });
            activeView.focus();
            return true;
          };
          if (!cachedEmmetModule) {
            void loadEmmetModule().then(applyWrap);
            return true;
          }
          return applyWrap(cachedEmmetModule);
        },
        focus: () => viewRef.current?.focus(),
      }),
      [],
    );

    return (
      <div
        ref={hostRef}
        data-testid="codemirror-editor"
        className={styles.editorHost}
        onWheel={(e) => {
          if ((e.ctrlKey || e.metaKey) && onZoomDelta) {
            e.preventDefault();
            onZoomDelta(e.deltaY < 0 ? 10 : -10);
          }
        }}
      />
    );
  },
);
