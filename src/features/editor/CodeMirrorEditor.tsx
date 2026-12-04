import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { Compartment, EditorSelection, EditorState, RangeSetBuilder, StateEffect, StateField } from '@codemirror/state';
import {
  Decoration,
  type DecorationSet,
  EditorView,
  GutterMarker,
  crosshairCursor,
  drawSelection,
  dropCursor,
  gutter,
  highlightActiveLine,
  highlightActiveLineGutter,
  highlightSpecialChars,
  highlightWhitespace,
  keymap,
  lineNumbers,
  rectangularSelection,
} from '@codemirror/view';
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
} from '@codemirror/language';
import { closeBrackets, closeBracketsKeymap } from '@codemirror/autocomplete';
import { showMinimap } from '@replit/codemirror-minimap';
import { indentationMarkers } from '@replit/codemirror-indentation-markers';
import { useTheme } from '../../themes';
import { buildNotepadPeakCmTheme } from './cmTheme';
import { extractSymbolBreadcrumbs, type SymbolCrumb } from './breadcrumbs';
import { createEmmetExtension, runEmmetCommand, wrapWithEmmetAbbreviationText, type EmmetActionName } from './emmet';
import { loadLanguageExtension } from './languages';
import styles from './CodeMirrorEditor.module.css';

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
  bookmarks: readonly number[];
  onChange: (value: string) => void;
  onCursorChange?: (line: number, col: number, selectionCount: number, selectionChars: number) => void;
  onBreadcrumbsChange?: (crumbs: SymbolCrumb[]) => void;
  onToggleBookmark?: (line: number) => void;
  onZoomDelta?: (deltaPct: number) => void;
}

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
  return showMinimap.compute(['doc'], () => ({
    create: () => ({ dom: document.createElement('div') }),
    displayText: 'blocks',
    showOverlay: 'mouse-over',
  }));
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
      bookmarks,
      onChange,
      onCursorChange,
      onBreadcrumbsChange,
      onToggleBookmark,
      onZoomDelta,
    },
    ref,
  ) {
    const hostRef = useRef<HTMLDivElement>(null);
    const viewRef = useRef<EditorView | null>(null);
    const { resolvedTheme } = useTheme();
    const isDark = resolvedTheme !== 'light';

    const themeComp = useRef(new Compartment());
    const langComp = useRef(new Compartment());
    const emmetComp = useRef(new Compartment());
    const wrapComp = useRef(new Compartment());
    const wsComp = useRef(new Compartment());
    const minimapComp = useRef(new Compartment());
    const indentComp = useRef(new Compartment());
    const readOnlyComp = useRef(new Compartment());
    const spellComp = useRef(new Compartment());

    const languageRef = useRef(language);
    languageRef.current = language;
    const indentRef = useRef(useSpaces ? ' '.repeat(indentSize) : '\t');
    indentRef.current = useSpaces ? ' '.repeat(indentSize) : '\t';
    const callbacksRef = useRef({ onChange, onCursorChange, onBreadcrumbsChange, onToggleBookmark });
    callbacksRef.current = { onChange, onCursorChange, onBreadcrumbsChange, onToggleBookmark };

    useEffect(() => {
      const parent = hostRef.current;
      if (!parent) return;

      const fontSizePx = Math.round((baseFontSize * zoomPct) / 100);
      const indentStr = useSpaces ? ' '.repeat(indentSize) : '\t';

      const state = EditorState.create({
        doc: value,
        extensions: [
          lineNumbers(),
          highlightActiveLineGutter(),
          highlightSpecialChars(),
          history(),
          foldGutter(),
          drawSelection(),
          dropCursor(),
          EditorState.allowMultipleSelections.of(true),
          indentOnInput(),
          bracketMatching(),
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
          emmetComp.current.of(createEmmetExtension(language, emmetEnabled)),
          keymap.of([
            ...closeBracketsKeymap,
            ...defaultKeymap,
            ...historyKeymap,
            ...foldKeymap,
            indentWithTab,
          ]),
          themeComp.current.of(buildNotepadPeakCmTheme(fontSizePx, isDark)),
          langComp.current.of([]),
          wrapComp.current.of(wordWrap ? EditorView.lineWrapping : []),
          wsComp.current.of(showWhitespace ? highlightWhitespace() : []),
          minimapComp.current.of(createMinimapExtension(minimapEnabled)),
          indentComp.current.of([
            indentUnit.of(indentStr),
            EditorState.tabSize.of(indentSize),
            indentationMarkers({ highlightActiveBlock: true }),
          ]),
          readOnlyComp.current.of(EditorState.readOnly.of(isReadOnly)),
          EditorView.contentAttributes.of({ 'aria-label': 'Code editor' }),
          spellComp.current.of(
            EditorView.contentAttributes.of({ spellcheck: spellCheck ? 'true' : 'false' }),
          ),
          EditorView.updateListener.of((update) => {
            if (update.docChanged) {
              callbacksRef.current.onChange(update.state.doc.toString());
            }
            if (update.selectionSet || update.docChanged) {
              const main = update.state.selection.main;
              const line = update.state.doc.lineAt(main.head);
              const selectionChars = update.state.selection.ranges.reduce(
                (acc, r) => acc + Math.abs(r.to - r.from),
                0,
              );
              callbacksRef.current.onCursorChange?.(
                line.number,
                main.head - line.from + 1,
                update.state.selection.ranges.length,
                selectionChars,
              );
              callbacksRef.current.onBreadcrumbsChange?.(
                extractSymbolBreadcrumbs(update.state, main.head, languageRef.current),
              );
            }
          }),
        ],
      });

      const view = new EditorView({ state, parent });
      viewRef.current = view;
      callbacksRef.current.onBreadcrumbsChange?.(
        extractSymbolBreadcrumbs(view.state, 0, languageRef.current),
      );

      return () => {
        view.destroy();
        viewRef.current = null;
      };
      // Recreate editor cleanly when switching active tab ID
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [docId]);

    // Sync external content updates (e.g. text tools, undo history restore)
    useEffect(() => {
      const view = viewRef.current;
      if (!view) return;
      const current = view.state.doc.toString();
      if (current !== value) {
        view.dispatch({
          changes: { from: 0, to: current.length, insert: value },
        });
      }
    }, [value]);

    // Lazy-load language extension & refresh Emmet/symbol breadcrumbs
    useEffect(() => {
      let cancelled = false;
      void loadLanguageExtension(language).then((ext) => {
        if (cancelled || !viewRef.current) return;
        const view = viewRef.current;
        view.dispatch({
          effects: [
            langComp.current.reconfigure(ext),
            emmetComp.current.reconfigure(createEmmetExtension(language, emmetEnabled)),
          ],
        });
        callbacksRef.current.onBreadcrumbsChange?.(
          extractSymbolBreadcrumbs(view.state, view.state.selection.main.head, language),
        );
      });
      return () => {
        cancelled = true;
      };
    }, [language, emmetEnabled]);

    useEffect(() => {
      const view = viewRef.current;
      if (!view) return;
      const fontSizePx = Math.round((baseFontSize * zoomPct) / 100);
      view.dispatch({
        effects: themeComp.current.reconfigure(buildNotepadPeakCmTheme(fontSizePx, isDark)),
      });
    }, [baseFontSize, zoomPct, isDark]);

    useEffect(() => {
      viewRef.current?.dispatch({
        effects: wrapComp.current.reconfigure(wordWrap ? EditorView.lineWrapping : []),
      });
    }, [wordWrap]);

    useEffect(() => {
      viewRef.current?.dispatch({
        effects: wsComp.current.reconfigure(showWhitespace ? highlightWhitespace() : []),
      });
    }, [showWhitespace]);

    useEffect(() => {
      viewRef.current?.dispatch({
        effects: minimapComp.current.reconfigure(createMinimapExtension(minimapEnabled)),
      });
    }, [minimapEnabled]);

    useEffect(() => {
      const indentStr = useSpaces ? ' '.repeat(indentSize) : '\t';
      viewRef.current?.dispatch({
        effects: indentComp.current.reconfigure([
          indentUnit.of(indentStr),
          EditorState.tabSize.of(indentSize),
          indentationMarkers({ highlightActiveBlock: true }),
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
        runEmmet: (action: EmmetActionName) => {
          const view = viewRef.current;
          if (!view) return false;
          const ok = runEmmetCommand(view, action);
          view.focus();
          return ok;
        },
        wrapWithEmmet: (abbreviation: string) => {
          const view = viewRef.current;
          if (!view) return false;
          const main = view.state.selection.main;
          const line = view.state.doc.lineAt(main.from);
          const from = main.empty ? line.from : main.from;
          const to = main.empty ? line.to : main.to;
          const raw = view.state.sliceDoc(from, to);
          const wrapped = wrapWithEmmetAbbreviationText(
            raw,
            abbreviation,
            languageRef.current,
            indentRef.current,
          );
          if (wrapped === raw) return false;
          view.dispatch({
            changes: { from, to, insert: wrapped },
            selection: EditorSelection.cursor(from + wrapped.length),
          });
          view.focus();
          return true;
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
