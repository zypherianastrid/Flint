import { render, screen, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ThemeProvider } from '../../themes';
import { ToastProvider } from '../../ui';
import { ExtensionStoreView } from './ExtensionStoreView';
import { BUILTIN_SANDBOX_CATALOG, useExtensionStore } from '../../stores/extensionStore';

describe('ExtensionStoreView', () => {
  beforeEach(() => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: false,
      json: async () => ({}),
    } as Response);
    useExtensionStore.setState({
      catalog: [...BUILTIN_SANDBOX_CATALOG],
      selectedExtensionId: null,
      activeCategory: 'all',
      searchQuery: '',
      filterText: '',
      loadingCatalog: false,
      installingId: null,
      errorMessage: null,
      registrySource: 'offline-cache',
    });
  });

  function renderView() {
    return render(
      <ThemeProvider>
        <ToastProvider>
          <ExtensionStoreView />
        </ToastProvider>
      </ThemeProvider>,
    );
  }

  it('renders Extension Store hero, categories, installed list, and extension cards with single-color icons', () => {
    const { container } = renderView();
    expect(screen.getByRole('heading', { name: /Extension Store/i })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'flint-prettier-format' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Dracula Official' })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Install from manifest/i })).toBeTruthy();

    const svgs = container.querySelectorAll('svg');
    expect(svgs.length).toBeGreaterThan(0);
    svgs.forEach((svg) => {
      const stroke = svg.getAttribute('stroke');
      const fill = svg.getAttribute('fill');
      expect(stroke === 'currentColor' || fill === 'currentColor' || fill === 'none').toBe(true);
    });

    expect(container.querySelector('button, input, select, textarea')).toBeNull();

    // Each card renders a crisp preview screenshot and clear usage description
    const previews = container.querySelectorAll('[data-preview-kind]');
    expect(previews.length).toBe(BUILTIN_SANDBOX_CATALOG.length);
    expect(container.querySelector('[data-preview-kind="formatter"]')).toBeTruthy();
    expect(container.querySelector('[data-preview-kind="theme"]')).toBeTruthy();
    expect(container.querySelector('[data-preview-kind="csv"]')).toBeTruthy();
    expect(screen.getAllByText(/Formats messy JSON\/TS\/Markdown code cleanly on command/i).length).toBeGreaterThanOrEqual(1);
  });

  it('navigates into Extension Detail and switches between README, Permissions, and Changelog tabs', async () => {
    const { container } = renderView();
    const card = screen.getByRole('button', { name: /Open Dracula Official details/i });
    fireEvent.click(card);

    expect(await screen.findByRole('button', { name: /Back to Extension Store/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Inspect manifest/i })).toBeTruthy();
    expect(screen.getByRole('heading', { name: /Visual Preview & Overview/i })).toBeTruthy();
    expect(container.querySelector('[data-preview-kind="theme"]')).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: /Permissions/i }));
    expect(screen.getByText(/Sandbox Permissions/i)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Back to Extension Store/i }));
    expect(screen.getByRole('heading', { name: /Extension Store/i })).toBeTruthy();
  });

  it('installs multi-variant theme pack and switches polarity when applying Light variant', async () => {
    renderView();
    fireEvent.click(screen.getByRole('button', { name: /Open Catppuccin for VS Code details/i }));
    const installBtn = await screen.findByRole('button', { name: /Install v3\.17\.0/i });
    fireEvent.click(installBtn);

    const latteBtn = await screen.findByRole('button', { name: /Catppuccin Latte/i });
    fireEvent.click(latteBtn);
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
  });

  it('filters by text, clears inline, switches runtime scope chips, and supports clear on registry search bar', async () => {
    const user = userEvent.setup();
    const { container } = renderView();

    const searchLandmarks = container.querySelectorAll('[role="search"]');
    expect(searchLandmarks.length).toBe(2);

    const filterInput = screen.getByRole('searchbox', { name: 'Filter' });
    fireEvent.keyDown(window, { key: '/' });
    expect(document.activeElement).toBe(filterInput);

    await user.type(filterInput, 'dracula');
    expect(screen.getByRole('heading', { name: 'Dracula Official' })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'flint-prettier-format' })).toBeNull();

    const clearFilterBtn = screen.getByRole('button', { name: 'Clear filter' });
    await user.click(clearFilterBtn);
    expect(filterInput.textContent).toBe('');
    expect(screen.getByRole('heading', { name: 'flint-prettier-format' })).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Worker' }));
    expect(screen.getByRole('heading', { name: 'flint-prettier-format' })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Dracula Official' })).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Reset' }));
    expect(screen.getByRole('heading', { name: 'Dracula Official' })).toBeTruthy();

    const registryInput = screen.getByRole('searchbox', { name: 'Search Open VSX extensions' });
    await user.type(registryInput, 'tokyo');
    expect(registryInput.textContent).toBe('tokyo');
    await user.click(screen.getByRole('button', { name: 'Clear registry search' }));
    expect(registryInput.textContent).toBe('');
  });
});
