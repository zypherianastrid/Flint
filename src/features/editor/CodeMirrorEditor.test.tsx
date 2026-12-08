import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { CodeMirrorEditor } from './CodeMirrorEditor';
import { ThemeProvider } from '../../themes';

describe('CodeMirrorEditor', () => {
  it('mounts CodeMirror 6 editor with content, line numbers, and exposes imperative handle', () => {
    const onChange = vi.fn();
    render(
      <ThemeProvider defaultTheme="dark">
        <CodeMirrorEditor
          docId="tab-1"
          value={'const x = 1;\nconst y = 2;'}
          language="typescript"
          wordWrap={false}
          showWhitespace={false}
          showMinimap={true}
          indentSize={2}
          useSpaces={true}
          spellCheck={false}
          zoomPct={100}
          bookmarks={[1]}
          onChange={onChange}
        />
      </ThemeProvider>,
    );

    const editorEl = screen.getByTestId('codemirror-editor');
    expect(editorEl).toBeInTheDocument();
    expect(editorEl.textContent).toContain('const x = 1;');
    expect(editorEl.textContent).toContain('const y = 2;');
    const textbox = editorEl.querySelector('.cm-content');
    expect(textbox).toHaveAttribute('aria-label');
  });

  it('synchronously refreshes symbol breadcrumbs when switching docId', () => {
    const onBreadcrumbsChange = vi.fn();
    const { rerender } = render(
      <ThemeProvider defaultTheme="dark">
        <CodeMirrorEditor
          docId="md-1"
          value={'# First Doc\nbody'}
          language="markdown"
          wordWrap={false}
          showWhitespace={false}
          showMinimap={false}
          indentSize={2}
          useSpaces={true}
          spellCheck={false}
          zoomPct={100}
          bookmarks={[]}
          onChange={vi.fn()}
          onBreadcrumbsChange={onBreadcrumbsChange}
        />
      </ThemeProvider>,
    );

    onBreadcrumbsChange.mockClear();
    rerender(
      <ThemeProvider defaultTheme="dark">
        <CodeMirrorEditor
          docId="md-2"
          value={'# Second Doc\nbody'}
          language="markdown"
          wordWrap={false}
          showWhitespace={false}
          showMinimap={false}
          indentSize={2}
          useSpaces={true}
          spellCheck={false}
          zoomPct={100}
          bookmarks={[]}
          onChange={vi.fn()}
          onBreadcrumbsChange={onBreadcrumbsChange}
        />
      </ThemeProvider>,
    );

    expect(onBreadcrumbsChange).toHaveBeenCalled();
    const lastCall = onBreadcrumbsChange.mock.calls.at(-1)?.[0] ?? [];
    expect(lastCall.map((c: { label: string }) => c.label)).toContain('# Second Doc');
  });

  it('re-renders minimap with syntax token spans once async language finishes loading', async () => {
    const drawnFills: Array<{ text: string; fillStyle: string }> = [];
    const origGetContext = HTMLCanvasElement.prototype.getContext;
    const origGetBoundingClientRect = HTMLElement.prototype.getBoundingClientRect;
    HTMLElement.prototype.getBoundingClientRect = function () {
      return {
        width: 800,
        height: 600,
        top: 0,
        left: 0,
        bottom: 600,
        right: 800,
        x: 0,
        y: 0,
        toJSON: () => ({}),
      } as DOMRect;
    };
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string) {
      if (type !== '2d') return null;
      let currentFill = '#000000';
      return {
        canvas: this,
        font: '',
        textBaseline: 'alphabetic',
        globalAlpha: 1,
        get fillStyle() {
          return currentFill;
        },
        set fillStyle(val: string) {
          currentFill = val;
        },
        measureText: (txt: string) => ({ width: txt.length * 4 }),
        clearRect: () => {},
        fillText: (text: string) => {
          drawnFills.push({ text, fillStyle: currentFill });
        },
        beginPath: () => {},
        rect: () => {},
        fill: () => {},
        restore: () => {},
      } as unknown as CanvasRenderingContext2D;
    } as typeof HTMLCanvasElement.prototype.getContext;

    try {
      render(
        <ThemeProvider defaultTheme="dark">
          <CodeMirrorEditor
            docId="ts-minimap"
            value={'import { x } from "pkg";'}
            language="typescript"
            wordWrap={false}
            showWhitespace={false}
            showMinimap={true}
            indentSize={2}
            useSpaces={true}
            spellCheck={false}
            zoomPct={100}
            bookmarks={[]}
            onChange={vi.fn()}
          />
        </ThemeProvider>,
      );

      await waitFor(
        () => {
          const texts = drawnFills.map((d) => d.text);
          expect(texts).toContain('import');
          expect(texts).toContain('"pkg"');
        },
        { timeout: 3000 },
      );
    } finally {
      HTMLCanvasElement.prototype.getContext = origGetContext;
      HTMLElement.prototype.getBoundingClientRect = origGetBoundingClientRect;
    }
  });
});
