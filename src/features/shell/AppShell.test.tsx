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

  it('renders WelcomeView when no tabs are open and opens a new buffer on New File', async () => {
    const user = userEvent.setup();
    render(
      <ThemeProvider defaultTheme="dark">
        <ToastProvider>
          <AppShell />
        </ToastProvider>
      </ThemeProvider>,
    );

    expect(screen.getByText('Fast, calm, powerful editing')).toBeInTheDocument();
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

  it('opens Quick Open modal via Ctrl+P and shows Markdown/JSON/Emmet breadcrumb pills', async () => {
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

    fireEvent.keyDown(window, { key: 'p', code: 'KeyP', ctrlKey: true });
    expect(await screen.findByRole('dialog', { name: 'Quick Open File' })).toBeInTheDocument();
    expect(screen.getAllByText('README.md').length).toBeGreaterThan(0);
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

    await user.click(screen.getByRole('button', { name: 'Toggle Search Panel' }));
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

    // Must open confirmation dialog without mutating content yet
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

  it('marks titlebar and non-interactive children with deep Tauri drag regions while excluding window controls', () => {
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

    const titleEl = within(header as HTMLElement).getByText('NotepadPeak');
    expect(titleEl).toHaveAttribute('data-tauri-drag-region', 'deep');
    expect(titleEl.previousElementSibling).toHaveAttribute('data-tauri-drag-region', 'deep');

    const minimizeBtn = screen.getByRole('button', { name: 'Minimize window' });
    expect(minimizeBtn).not.toHaveAttribute('data-tauri-drag-region');
    expect(minimizeBtn.closest('[data-tauri-drag-region="false"]')).not.toBeNull();

    const fileMenu = screen.getByRole('menuitem', { name: 'File' });
    expect(fileMenu).not.toHaveAttribute('data-tauri-drag-region');
  });

  it('immediately closes Settings when New File or other workspace actions are triggered', async () => {
    const user = userEvent.setup();
    render(
      <ThemeProvider defaultTheme="dark">
        <ToastProvider>
          <AppShell />
        </ToastProvider>
      </ThemeProvider>,
    );

    const openSettingsFromToolbar = async () => {
      await user.click(screen.getByRole('button', { name: 'Settings' }));
      expect(useSettingsStore.getState().settingsOpen).toBe(true);
    };

    // 1. New File button in toolbar closes Settings immediately
    await openSettingsFromToolbar();
    await user.click(screen.getByRole('button', { name: 'New File' }));
    expect(useSettingsStore.getState().settingsOpen).toBe(false);
    expect(screen.getByTestId('codemirror-editor')).toBeInTheDocument();

    // 2. Other toolbar workspace buttons close Settings immediately
    const toolbarButtonNames = [
      'Find in file',
      'Toggle Search Panel',
      'Toggle Sidebar',
      'Toggle Word Wrap',
      'Undo History Panel',
      'Toggle Terminal',
    ];

    for (const btnName of toolbarButtonNames) {
      await openSettingsFromToolbar();
      await user.click(screen.getByRole('button', { name: btnName }));
      expect(useSettingsStore.getState().settingsOpen).toBe(false);
    }

    // 3. Selecting another tab (e.g. via Menu -> File -> New File or store switch) closes Settings
    await openSettingsFromToolbar();
    await user.click(screen.getByRole('menuitem', { name: 'View' }));
    await user.click(screen.getByRole('menuitem', { name: /Toggle Whitespace/i }));
    expect(useSettingsStore.getState().settingsOpen).toBe(false);
  });

  it('includes visible theme name in Cycle theme aria-label and restores editor focus after MenuBar transform', async () => {
    const user = userEvent.setup();
    render(
      <ThemeProvider defaultTheme="dark">
        <ToastProvider>
          <AppShell />
        </ToastProvider>
      </ThemeProvider>,
    );

    const cycleBtn = screen.getByRole('button', { name: /Cycle theme/i });
    expect(cycleBtn.getAttribute('aria-label')).toContain('Dark');

    await user.click(screen.getByRole('button', { name: 'New File' }));
    await user.click(screen.getByRole('menuitem', { name: 'Edit' }));
    await user.click(screen.getByRole('menuitem', { name: 'Sort Ascending' }));
    const cmContent = document.querySelector('[data-testid="codemirror-editor"] .cm-content');
    expect(document.activeElement).toBe(cmContent);

    // Even when a transform fails (e.g., invalid JSON), editor focus must be restored
    await user.click(screen.getByRole('menuitem', { name: 'Tools' }));
    await user.click(screen.getByRole('menuitem', { name: 'Format JSON' }));
    expect(document.activeElement).toBe(cmContent);
  });
});
