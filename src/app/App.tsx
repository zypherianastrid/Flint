import { I18nextProvider } from 'react-i18next';
import { i18n, initI18n } from '../core/i18n';
import { AppShell } from '../features/shell/AppShell';
import { ThemeProvider } from '../themes';
import { ToastProvider } from '../ui';

void initI18n('en');

export function App() {
  return (
    <I18nextProvider i18n={i18n}>
      <ThemeProvider defaultTheme="dark">
        <ToastProvider>
          <AppShell />
        </ToastProvider>
      </ThemeProvider>
    </I18nextProvider>
  );
}
