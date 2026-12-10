import { describe, expect, it, vi } from 'vitest';
import { render } from '@testing-library/react';
import { ThemeProvider } from '../../themes';
import { MarkdownPreview } from '../../features/preview/MarkdownPreview';
import { exportDocumentAsHtml, startDraggingAppWindow } from './fileService';

describe('Security & Sanitization Guarantees', () => {
  it('escapes HTML injection payloads in both title and body of exported HTML', async () => {
    let capturedBlob: Blob | null = null;
    const origCreate = (URL as unknown as Record<string, unknown>).createObjectURL;
    const origRevoke = (URL as unknown as Record<string, unknown>).revokeObjectURL;
    (URL as unknown as Record<string, unknown>).createObjectURL = (obj: Blob | MediaSource) => {
      capturedBlob = obj as Blob;
      return 'blob:mock';
    };
    (URL as unknown as Record<string, unknown>).revokeObjectURL = () => {};
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => {});

    try {
      await exportDocumentAsHtml('</title><script>alert(1)</script>', '<img src=x onerror=alert(2)>');

      expect(capturedBlob).not.toBeNull();
      const html = await (capturedBlob as unknown as Blob).text();
      expect(html).not.toContain('<script>');
      expect(html).not.toContain('<img');
      expect(html).toContain('&lt;/title&gt;&lt;script&gt;alert(1)&lt;/script&gt;');
      expect(html).toContain('&lt;img src=x onerror=alert(2)&gt;');
    } finally {
      (URL as unknown as Record<string, unknown>).createObjectURL = origCreate;
      (URL as unknown as Record<string, unknown>).revokeObjectURL = origRevoke;
      clickSpy.mockRestore();
    }
  });

  it('strips javascript: URLs inside MarkdownPreview links', () => {
    const { container } = render(
      <ThemeProvider>
        <MarkdownPreview
          title="untrusted.md"
          content="[Click me](javascript:alert(1)) and [Safe](https://example.com)"
          onClose={vi.fn()}
        />
      </ThemeProvider>,
    );

    const iframe = container.querySelector('iframe[sandbox=""]');
    expect(iframe).toBeTruthy();
    const parsed = new DOMParser().parseFromString(
      iframe?.getAttribute('srcdoc') ?? '',
      'text/html',
    );
    const links = Array.from(parsed.querySelectorAll('a'));
    expect(links.length).toBe(2);
    expect(links[0]?.getAttribute('href')).toBe('#');
    expect(links[1]?.getAttribute('href')).toBe('https://example.com');
    expect(links[1]?.getAttribute('rel')).toBe('noopener noreferrer');
  });

  it('safely handles startDraggingAppWindow in browser and Tauri runtimes', async () => {
    await expect(startDraggingAppWindow()).resolves.toBeUndefined();

    const invokeMock = vi.fn().mockResolvedValue(undefined);
    const win = window as unknown as Record<string, unknown>;
    const prevInternals = win.__TAURI_INTERNALS__;
    win.__TAURI_INTERNALS__ = {
      invoke: invokeMock,
      metadata: { currentWindow: { label: 'main' }, currentWebview: { label: 'main', windowLabel: 'main' } },
    };

    try {
      await startDraggingAppWindow();
      expect(invokeMock).toHaveBeenCalledWith('plugin:window|start_dragging', { label: 'main' }, undefined);
    } finally {
      if (prevInternals === undefined) {
        delete win.__TAURI_INTERNALS__;
      } else {
        win.__TAURI_INTERNALS__ = prevInternals;
      }
    }
  });
});
