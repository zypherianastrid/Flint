import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitForElementToBeRemoved } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nextProvider } from 'react-i18next';
import { ThemeProvider } from '../../themes';
import { useSettingsStore } from '../../stores/settingsStore';
import { changeAppLanguage, i18n, initI18n } from '../../core/i18n';
import { SettingsView } from './SettingsView';

describe('SettingsView', () => {
  beforeEach(async () => {
    await initI18n('en');
    useSettingsStore.getState().resetSettings();
    useSettingsStore.getState().resetAllKeybindings();
    useSettingsStore.getState().setActiveSection('appearance');
  });

  it('renders Appearance matching Settings.dc.html with zero native form controls and updates settings', async () => {
    const user = userEvent.setup();
    const onOpenConfigFile = vi.fn();
    const { container } = render(
      <ThemeProvider>
        <SettingsView onOpenConfigFile={onOpenConfigFile} onClose={vi.fn()} />
      </ThemeProvider>,
    );

    expect(container.querySelector('input, button, select, textarea')).toBeNull();
    expect(screen.getByText('SETTINGS')).toBeInTheDocument();

    await user.click(screen.getByRole('radio', { name: 'Light' }));
    expect(useSettingsStore.getState().settings.theme).toBe('light');

    // Accent picker is removed in favor of a single adaptive Windows accent color
    expect(screen.queryByRole('button', { name: /Accent #/i })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Open settings.json' }));
    expect(onOpenConfigFile).toHaveBeenCalledWith('settings');
  });

  it('allows searching commands, recording custom keybindings, and detects conflicts', async () => {
    const user = userEvent.setup();
    useSettingsStore.getState().setActiveSection('keybindings');

    render(
      <ThemeProvider>
        <SettingsView onOpenConfigFile={vi.fn()} onClose={vi.fn()} />
      </ThemeProvider>,
    );

    await user.click(screen.getByRole('button', { name: /Edit shortcut for Sort Lines Ascending/i }));
    const recorder = screen.getByRole('region', { name: 'Shortcut recorder' });
    fireEvent.keyDown(recorder, { key: 's', code: 'KeyS', ctrlKey: true });

    expect(useSettingsStore.getState().keybindingOverrides).toEqual([
      { commandId: 'line.sortAsc', shortcut: 'Ctrl+S' },
    ]);
    const conflicts = await screen.findAllByText(/Conflict with/i);
    expect(conflicts.length).toBeGreaterThanOrEqual(2);

    // Filter to non-existent command should show EmptyState
    await user.type(screen.getByRole('textbox', { name: 'Filter keybindings' }), 'zzzz_nonexistent');
    expect(screen.getByTestId('empty-state')).toBeInTheDocument();
  });

  it('requires confirmation before resetting all settings to defaults', async () => {
    const user = userEvent.setup();
    useSettingsStore.getState().updateSettings({ fontSize: 20 });

    render(
      <ThemeProvider>
        <SettingsView onOpenConfigFile={vi.fn()} onClose={vi.fn()} />
      </ThemeProvider>,
    );

    await user.click(screen.getByRole('button', { name: 'Reset defaults' }));
    const dialog = await screen.findByRole('dialog', { name: /Reset settings to defaults/i });
    expect(dialog).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitForElementToBeRemoved(() => screen.queryByRole('dialog', { name: /Reset settings to defaults/i }));
    expect(useSettingsStore.getState().settings.fontSize).toBe(20);

    await user.click(screen.getByRole('button', { name: 'Reset defaults' }));
    const confirmBtn = await screen.findByRole('button', { name: 'Confirm reset' });
    await user.click(confirmBtn);
    expect(useSettingsStore.getState().settings.fontSize).toBe(14);
  });

  it('renders Editor and Reset confirmation modal in Indonesian when locale is id', async () => {
    const user = userEvent.setup();
    await changeAppLanguage('id');
    useSettingsStore.getState().setActiveSection('editor');

    render(
      <I18nextProvider i18n={i18n}>
        <ThemeProvider>
          <SettingsView onOpenConfigFile={vi.fn()} onClose={vi.fn()} />
        </ThemeProvider>
      </I18nextProvider>,
    );

    expect(screen.getByRole('textbox', { name: 'Keluarga huruf' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Atur ulang bawaan' }));
    expect(await screen.findByRole('dialog', { name: 'Atur ulang pengaturan ke bawaan?' })).toBeInTheDocument();
  });

  it('displays current v0.2.0 version badge in About settings tab', () => {
    useSettingsStore.getState().setActiveSection('about');
    render(
      <ThemeProvider>
        <SettingsView onOpenConfigFile={vi.fn()} onClose={vi.fn()} />
      </ThemeProvider>,
    );
    expect(screen.getByText('v0.2.0')).toBeInTheDocument();
  });
});
