import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ThemeProvider } from '../../themes';
import { MarkdownPreview, splitMarkdownIntoChunks } from './MarkdownPreview';

describe('MarkdownPreview', () => {
  it('renders GFM markdown inside a strict sandboxed iframe with DOMPurify XSS sanitization', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();

    const { container } = render(
      <ThemeProvider>
        <MarkdownPreview
          title="README.md"
          content={
            '# Flint\n\n- [x] Phase 6\n- [ ] Ship\n\n[bad](javascript:alert(1))\n\n<img src="x" onerror="alert(2)" />\n\n| Key | Val |\n| --- | --- |\n| a | 1 |\n'
          }
          onClose={onClose}
        />
      </ThemeProvider>,
    );

    expect(container.querySelector('button, input, select, textarea')).toBeNull();
    const iframe = screen.getByTitle('README.md markdown preview') as HTMLIFrameElement;
    expect(iframe).toHaveAttribute('sandbox', '');
    const srcDoc = iframe.getAttribute('srcdoc') ?? '';
    expect(srcDoc).toContain('<h1');
    expect(srcDoc).toContain('Flint');
    expect(srcDoc).toContain('Phase 6');
    expect(srcDoc).not.toContain('javascript:');
    expect(srcDoc).not.toMatch(/<img\b|<script\b/i);
    const parsed = new DOMParser().parseFromString(srcDoc, 'text/html');
    expect(parsed.querySelectorAll('img, script, [onerror], [onload]')).toHaveLength(0);

    await user.click(screen.getByRole('button', { name: 'Close preview' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('splits huge Markdown buffers into fence-safe virtualized chunks without breaking code fences', () => {
    const fenceBlock = '```ts\n' + Array.from({ length: 80 }, (_, i) => `const v${i} = ${i};`).join('\n') + '\n```\n\n';
    const hugeDoc = ('## Section\n\nParagraph text.\n\n' + fenceBlock).repeat(400);
    const { chunks, totalLines } = splitMarkdownIntoChunks(hugeDoc);

    expect(totalLines).toBeGreaterThan(30_000);
    expect(chunks.length).toBeGreaterThan(100);
    // Ensure no chunk starts or ends mid-fence (even number of ``` markers per chunk)
    for (const ch of chunks.slice(0, 40)) {
      const slice = hugeDoc.slice(ch.start, ch.end);
      const fenceMatches = slice.match(/^```/gm) ?? [];
      expect(fenceMatches.length % 2).toBe(0);
    }
  });
});
