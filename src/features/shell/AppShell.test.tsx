import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nextProvider } from 'react-i18next';
import { AppShell } from './AppShell';
import { ThemeProvider } from '../../themes';
import { ToastProvider } from '../../ui';
import { changeAppLanguage, i18n, initI18n } from '../../core/i18n';
import { useEditorStore } from '../../stores/editorStore';
import { useSearchStore } from '../../stores/searchStore';
import { useSettingsStore } from '../../stores/settingsStore';
import { clearSessionSnapshot } from '../../core/config/sessionService';

describe('AppShell', () => {
  beforeEach(async () => {
    await initI18n('en');
    clearSessionSnapshot();
    useEditorStore.getState().reset();
    useSearchStore.getState().reset();
    useSettingsStore.getState().closeSettings();
  });

  it('renders redesigned WelcomeView with polarity cards and opens a new buffer on New File', async () => {
    const user = userEvent.setup();
    render(
      <ThemeProvider defaultTheme="dark">
        <ToastProvider>
          <AppShell />
        </ToastProvider>
      </ThemeProvider>,
    );

    expect(screen.getByRole('heading', { name: 'Welcome to Flint' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Graphite Light' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /New File Ctrl N/i }));
    expect(screen.getByTestId('codemirror-editor')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /untitled-1\.txt/i })).toBeInTheDocument();
  });

  it('prompts Save changes dialog when closing a dirty tab', async () => {
    const user = userEvent.setup();
    const id = useEditorStore.getState().newTab({ title: 'draft.ts', content: 'const a = 1;' });
    useEditorStore.getState().updateContent(id, 'const a = 2;');

    render(
      <ThemeProvider defaultTheme="dark">
        <ToastProvider>
          <AppShell />
        </ToastProvider>
      </ThemeProvider>,
    );

    await user.click(screen.getByRole('button', { name: 'Close draft.ts' }));
    expect(await screen.findByRole('dialog', { name: 'Save changes to draft.ts?' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: "Don't save" }));
    expect(useEditorStore.getState().tabs).toHaveLength(0);
  });

  it('opens Quick Open modal from header trigger or Ctrl+P and shows breadcrumb pills', async () => {
    const user = userEvent.setup();
    useEditorStore.getState().newTab({ title: 'README.md', content: '# Notes\n\n## Intro\nHello' });
    useEditorStore.getState().newTab({ title: 'config.json', content: '{"a":1}' });

    render(
      <ThemeProvider defaultTheme="dark">
        <ToastProvider>
          <AppShell />
        </ToastProvider>
      </ThemeProvider>,
    );

    const nav = screen.getByTestId('breadcrumb-bar');
    expect(nav).toHaveTextContent('config.json');
    expect(screen.getByText('Format JSON')).toBeInTheDocument();
    expect(screen.getByTestId('quick-actions-btn')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Quick open' }));
    expect(await screen.findByRole('dialog', { name: 'Quick Open File' })).toBeInTheDocument();
    expect(screen.getAllByText('README.md').length).toBeGreaterThan(0);
  });

  it('switches Activity Rail between Explorer, Ripgrep Search, and Extension Store cleanly', async () => {
    const user = userEvent.setup();
    render(
      <ThemeProvider defaultTheme="dark">
        <ToastProvider>
          <AppShell />
        </ToastProvider>
      </ThemeProvider>,
    );

    const rail = screen.getByRole('navigation', { name: 'Activity bar' });
    expect(within(rail).getByRole('button', { name: 'Explorer' })).toBeInTheDocument();
    expect(within(rail).getByRole('button', { name: 'Ripgrep Search' })).toBeInTheDocument();
    expect(within(rail).getByRole('button', { name: 'Diff Viewer' })).toBeInTheDocument();
    expect(within(rail).getByRole('button', { name: 'Extensions' })).toBeInTheDocument();
    expect(within(rail).getByRole('button', { name: 'Hex Inspector' })).toBeInTheDocument();

    await user.click(within(rail).getByRole('button', { name: 'Ripgrep Search' }));
    expect(screen.getByRole('complementary', { name: 'Ripgrep Search sidebar' })).toBeInTheDocument();

    await user.click(within(rail).getByRole('button', { name: 'Extensions' }));
    expect(await screen.findByTestId('extension-store-view')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Back to editor/i }));
    expect(screen.getByTestId('welcome-view')).toBeInTheDocument();
  });

  it('requires confirmation before executing Replace in Files across open buffer', async () => {
    const user = userEvent.setup();
    const id = useEditorStore.getState().newTab({ title: 'notes.txt', content: 'alpha beta alpha' });

    render(
      <ThemeProvider defaultTheme="dark">
        <ToastProvider>
          <AppShell />
        </ToastProvider>
      </ThemeProvider>,
    );

    fireEvent.keyDown(window, { key: 'F', code: 'KeyF', ctrlKey: true, shiftKey: true });
    await user.click(await screen.findByRole('tab', { name: 'Find in Files' }));
    await user.click(screen.getByRole('radio', { name: 'File' }));
    const findBox = screen.getByRole('textbox', { name: 'Find' });
    findBox.textContent = 'alpha';
    fireEvent.input(findBox);
    expect(useSearchStore.getState().query).toBe('alpha');
    const replaceBox = screen.getByRole('textbox', { name: 'Replace' });
    replaceBox.textContent = 'omega';
    fireEvent.input(replaceBox);
    await user.click(screen.getByRole('button', { name: 'Replace in Files' }));

    expect(await screen.findByRole('dialog', { name: /Replace in files/i })).toBeInTheDocument();
    expect(useEditorStore.getState().tabs.find((t) => t.id === id)?.content).toBe('alpha beta alpha');

    await user.click(screen.getByRole('button', { name: 'Replace all' }));
    expect(useEditorStore.getState().tabs.find((t) => t.id === id)?.content).toBe('omega beta omega');
  });

  it('provides skip link to main workspace and translates WelcomeView/Explorer in Indonesian', async () => {
    await changeAppLanguage('id');
    render(
      <I18nextProvider i18n={i18n}>
        <ThemeProvider defaultTheme="dark">
          <ToastProvider>
            <AppShell />
          </ToastProvider>
        </ThemeProvider>
      </I18nextProvider>,
    );

    expect(screen.getByRole('link', { name: 'Lewati ke editor utama' })).toBeInTheDocument();
    expect(screen.getByText('Penyuntingan cepat, tenang, dan bertenaga')).toBeInTheDocument();
    expect(screen.getByText('PENJELAJAH')).toBeInTheDocument();
  });

  it('marks titlebar and non-interactive children with deep Tauri drag regions while excluding interactive controls', () => {
    const { container } = render(
      <ThemeProvider defaultTheme="dark">
        <ToastProvider>
          <AppShell />
        </ToastProvider>
      </ThemeProvider>,
    );

    const header = container.querySelector('header');
    expect(header).not.toBeNull();
    expect(header).toHaveAttribute('data-tauri-drag-region', 'deep');

    const titleEl = within(header as HTMLElement).getByText('Flint');
    expect(titleEl).toHaveAttribute('data-tauri-drag-region', 'deep');

    const minimizeBtn = screen.getByRole('button', { name: 'Minimize window' });
    expect(minimizeBtn).not.toHaveAttribute('data-tauri-drag-region');
    expect(minimizeBtn.closest('[data-tauri-drag-region="false"]')).not.toBeNull();

    const quickOpenBtn = within(header as HTMLElement).getByRole('button', { name: 'Quick open' });
    expect(quickOpenBtn).toHaveAttribute('data-tauri-drag-region', 'false');
  });

  it('immediately closes Settings when workspace actions are triggered', async () => {
    const user = userEvent.setup();
    render(
      <ThemeProvider defaultTheme="dark">
        <ToastProvider>
          <AppShell />
        </ToastProvider>
      </ThemeProvider>,
    );

    await user.click(screen.getByRole('button', { name: 'Settings' }));
    expect(useSettingsStore.getState().settingsOpen).toBe(true);

    await user.click(screen.getByRole('button', { name: 'Workspace menu' }));
    await user.click(await screen.findByRole('menuitem', { name: /New File/i }));
    expect(useSettingsStore.getState().settingsOpen).toBe(false);
    expect(screen.getByTestId('codemirror-editor')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Open Settings' }));
    expect(useSettingsStore.getState().settingsOpen).toBe(true);

    await user.click(screen.getByRole('button', { name: 'Toggle Terminal' }));
    expect(useSettingsStore.getState().settingsOpen).toBe(false);
    expect(screen.getByTestId('bottom-integrated-dock')).toBeInTheDocument();
  });

  it('switches themes via rail control and updates filename extension when switching language in StatusBar', async () => {
    const user = userEvent.setup();
    render(
      <ThemeProvider defaultTheme="dark">
        <ToastProvider>
          <AppShell />
        </ToastProvider>
      </ThemeProvider>,
    );

    await user.click(screen.getByRole('button', { name: 'Toggle Light or Dark theme' }));
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');

    await user.click(screen.getByRole('button', { name: /New File Ctrl N/i }));
    const breadcrumb = screen.getByTestId('breadcrumb-bar');
    expect(breadcrumb.textContent).toContain('untitled-1.txt');
    expect(breadcrumb.querySelector('[data-file-icon="text"]')).not.toBeNull();

    // Language switch from StatusBar renames extension to .sass and uses monochrome FileIcon
    await user.click(screen.getByRole('button', { name: 'Plain Text' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Sass' }));

    expect(breadcrumb.textContent).toContain('untitled-1.sass');
    expect(breadcrumb.querySelector('[data-file-icon="css"]')).not.toBeNull();
    expect(screen.getByRole('tab', { name: /untitled-1\.sass/i })).toBeInTheDocument();
    const icons = document.querySelectorAll('[data-file-icon]');
    icons.forEach((icon) => {
      expect(icon).toHaveAttribute('data-icon-monochrome', 'true');
    });
  });

  it('uses Flint light logo by default/light/amoled and dark logo only when UI mode is dark', async () => {
    await useSettingsStore.getState().updateSettings({ theme: 'dark' });
    const user = userEvent.setup();
    render(
      <ThemeProvider defaultTheme="dark">
        <ToastProvider>
          <AppShell />
        </ToastProvider>
      </ThemeProvider>,
    );

    await user.click(screen.getByRole('button', { name: 'Settings' }));
    await user.click(screen.getByRole('button', { name: 'About' }));
    expect(screen.getByRole('img', { name: 'Flint logo' })).toHaveAttribute('data-logo-variant', 'dark');

    await user.click(screen.getByRole('button', { name: 'Appearance' }));
    await user.click(screen.getByRole('radio', { name: 'Light' }));
    await user.click(screen.getByRole('button', { name: 'About' }));
    expect(screen.getByRole('img', { name: 'Flint logo' })).toHaveAttribute('data-logo-variant', 'light');

    await user.click(screen.getByRole('button', { name: 'Appearance' }));
    await user.click(screen.getByRole('radio', { name: 'AMOLED' }));
    await user.click(screen.getByRole('button', { name: 'About' }));
    expect(screen.getByRole('img', { name: 'Flint logo' })).toHaveAttribute('data-logo-variant', 'light');
  });
});
