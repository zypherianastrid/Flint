import type { InstalledExtensionRecord, VscodeExtensionSummary } from '../../core/ipc/bindings';
import { Icon, type IconName } from '../../ui';
import styles from './ExtensionPreviewShot.module.css';

export type ExtensionPreviewKind = 'theme' | 'formatter' | 'csv' | 'git' | 'lsp' | 'worker';

export function resolveExtensionIcon(summary: VscodeExtensionSummary): IconName {
  const hay = `${summary.id} ${summary.display_name} ${summary.categories.join(' ')} ${summary.description}`.toLowerCase();
  if (hay.includes('theme') || hay.includes('dracula') || hay.includes('catppuccin') || hay.includes('tokyo') || hay.includes('nord') || hay.includes('monokai')) {
    return 'palette';
  }
  if (hay.includes('git') || hay.includes('scm') || hay.includes('blame') || hay.includes('diff')) {
    return 'git-branch';
  }
  if (hay.includes('csv') || hay.includes('table') || hay.includes('column')) {
    return 'columns';
  }
  if (hay.includes('prettier') || hay.includes('format') || hay.includes('eslint') || hay.includes('json')) {
    return 'braces';
  }
  if (hay.includes('terminal') || hay.includes('shell') || hay.includes('bash') || hay.includes('docker')) {
    return 'terminal';
  }
  if (hay.includes('markdown') || hay.includes('preview')) {
    return 'eye';
  }
  if (hay.includes('rust') || hay.includes('python') || hay.includes('typescript') || hay.includes('go') || hay.includes('analyzer') || hay.includes('snippet') || hay.includes('language')) {
    return 'code';
  }
  return 'blocks';
}

export function resolvePreviewKind(summary: VscodeExtensionSummary): ExtensionPreviewKind {
  const hay = `${summary.id} ${summary.display_name} ${summary.categories.join(' ')} ${summary.description}`.toLowerCase();
  if (summary.compatibility === 'theme-snippet' || hay.includes('theme') || hay.includes('dracula') || hay.includes('catppuccin') || hay.includes('tokyo') || hay.includes('nord')) {
    return 'theme';
  }
  if (hay.includes('csv') || hay.includes('tabular') || hay.includes('align')) {
    return 'csv';
  }
  if (hay.includes('git') || hay.includes('scm') || hay.includes('blame') || hay.includes('diff')) {
    return 'git';
  }
  if (/\b(prettier|formatter|formatters|format)\b/.test(hay)) {
    return 'formatter';
  }
  if (
    hay.includes('rust') ||
    hay.includes('python') ||
    hay.includes('language') ||
    hay.includes('analyzer') ||
    /\blsp\b/.test(hay)
  ) {
    return 'lsp';
  }
  if (/\b(eslint|linter|linters|lint)\b/.test(hay)) {
    return 'formatter';
  }
  return 'worker';
}

export function getThemePreviewPalette(summary: VscodeExtensionSummary, installed?: InstalledExtensionRecord) {
  const activeTheme = installed?.themes[0];
  if (activeTheme) {
    return {
      bg: activeTheme.bg ?? '#141415',
      panel: activeTheme.panel ?? '#19191B',
      tx: activeTheme.tx ?? '#EDEDED',
      accent: activeTheme.accent ?? '#D97706',
      synK: activeTheme.syn_k ?? '#C084FC',
      synS: activeTheme.syn_s ?? '#86EFAC',
      synF: activeTheme.syn_f ?? '#93C5FD',
      synC: activeTheme.syn_c ?? '#85858B',
      label: activeTheme.label,
    };
  }
  const hay = `${summary.id} ${summary.display_name}`.toLowerCase();
  if (hay.includes('dracula')) {
    return { bg: '#282A36', panel: '#21222C', tx: '#F8F8F2', accent: '#BD93F9', synK: '#FF79C6', synS: '#F1FA8C', synF: '#50FA7B', synC: '#6272A4', label: 'Dracula' };
  }
  if (hay.includes('catppuccin')) {
    return { bg: '#1E1E2E', panel: '#181825', tx: '#CDD6F4', accent: '#CBA6F7', synK: '#CBA6F7', synS: '#A6E3A1', synF: '#89B4FA', synC: '#7F849C', label: 'Catppuccin' };
  }
  if (hay.includes('tokyo')) {
    return { bg: '#1A1B26', panel: '#16161E', tx: '#C0CAF5', accent: '#7AA2F7', synK: '#BB9AF7', synS: '#9ECE6A', synF: '#7AA2F7', synC: '#565F89', label: 'Tokyo Night' };
  }
  if (hay.includes('light')) {
    return { bg: '#FAFAFA', panel: '#F4F4F5', tx: '#171717', accent: '#D97706', synK: '#9333EA', synS: '#15803D', synF: '#2563EB', synC: '#66666D', label: 'Light Palette' };
  }
  return { bg: '#18181B', panel: '#141415', tx: '#EDEDED', accent: '#D97706', synK: '#C084FC', synS: '#86EFAC', synF: '#60A5FA', synC: '#85858B', label: summary.display_name };
}

export function describeExtensionUsage(summary: VscodeExtensionSummary, installed?: InstalledExtensionRecord): string {
  const kind = resolvePreviewKind(summary);
  if (kind === 'theme') {
    const themeCount = installed?.themes.length ?? 0;
    return themeCount > 1
      ? `Includes ${themeCount} color theme variants & editor syntax highlights + snippets inside Flint.`
      : 'Changes Flint UI surfaces, syntax highlighting colors, and installs optional code snippets (.vsix).';
  }
  if (kind === 'formatter') {
    return 'Formats messy JSON/TS/Markdown code cleanly on command inside Flint without network access.';
  }
  if (kind === 'csv') {
    return 'Aligns delimited CSV/TSV columns neatly and counts rows inside an isolated Web Worker.';
  }
  if (kind === 'git') {
    return 'Shows inline commit blame, Git author annotations, and side-by-side file diff markers via Sidecar.';
  }
  if (kind === 'lsp') {
    return 'Adds compiler errors, hover type docs, Go-to-Definition (F12), and autocomplete via Native LSP / Sidecar.';
  }
  return summary.compatibility === 'worker-native'
    ? 'Runs text transforms and buffer diagnostics inside an isolated zero-network Web Worker.'
    : 'Activates in Flint Node.js Sidecar host using the VS Code API shim.';
}

export interface ExtensionPreviewShotProps {
  summary: VscodeExtensionSummary;
  installed?: InstalledExtensionRecord;
  mode?: 'card' | 'detail';
}

/** Crisp interactive vector screenshot showing what an extension looks like inside Flint. */
export function ExtensionPreviewShot({ summary, installed, mode = 'card' }: ExtensionPreviewShotProps) {
  const kind = resolvePreviewKind(summary);
  const icon = resolveExtensionIcon(summary);

  if (kind === 'theme') {
    const p = getThemePreviewPalette(summary, installed);
    return (
      <div
        className={`${styles.shotFrame} ${mode === 'detail' ? styles.shotDetail : styles.shotCard}`}
        style={{ background: p.bg, color: p.tx, borderColor: 'rgba(128, 128, 138, 0.28)' }}
        data-preview-kind="theme"
      >
        <div
          className={styles.shotTitlebar}
          style={{ background: p.panel, color: p.tx, borderBottomColor: 'rgba(128, 128, 138, 0.22)' }}
        >
          <span className={styles.shotTitleLeft}>
            <Icon name={icon} size={11} />
            <span>{p.label}</span>
          </span>
          <span className={styles.shotBadge} style={{ borderColor: p.accent, color: p.accent }}>
            Theme Preview
          </span>
        </div>
        <div className={styles.shotSplitBody}>
          <div
            className={styles.shotMiniSidebar}
            style={{ background: p.panel, borderRightColor: 'rgba(128, 128, 138, 0.22)' }}
          >
            <span className={styles.miniBar} style={{ background: p.accent, width: '70%' }} />
            <span className={styles.miniBar} style={{ background: p.synC, width: '55%' }} />
            <span className={styles.miniBar} style={{ background: p.synC, width: '80%' }} />
          </div>
          <div className={styles.shotCode}>
            <div>
              <span className={styles.ln} style={{ color: p.synC }}>1</span>{' '}
              <span style={{ color: p.synC }}>// Syntax &amp; UI palette preview</span>
            </div>
            <div>
              <span className={styles.ln} style={{ color: p.synC }}>2</span>{' '}
              <span style={{ color: p.synK }}>export function</span>{' '}
              <span style={{ color: p.synF }}>renderTheme</span>() {'{'}
            </div>
            <div>
              <span className={styles.ln} style={{ color: p.synC }}>3</span>{' '}
              &nbsp;&nbsp;<span style={{ color: p.synK }}>return</span>{' '}
              <span style={{ color: p.synS }}>&quot;{p.label}&quot;</span>;
            </div>
            {mode === 'detail' ? (
              <div>
                <span className={styles.ln} style={{ color: p.synC }}>4</span> {'}'}
              </div>
            ) : null}
          </div>
        </div>
      </div>
    );
  }

  if (kind === 'csv') {
    return (
      <div
        className={`${styles.shotFrame} ${mode === 'detail' ? styles.shotDetail : styles.shotCard}`}
        data-preview-kind="csv"
      >
        <div className={styles.shotTitlebar}>
          <span className={styles.shotTitleLeft}>
            <Icon name={icon} size={11} />
            <span>data.csv · Aligned Columns</span>
          </span>
          <span className={styles.shotBadge}>Before → After</span>
        </div>
        <div className={styles.shotCode}>
          <div className={styles.mutedLine}>id,name,role &nbsp;→ &nbsp;id | name &nbsp;&nbsp;&nbsp;| role</div>
          <div>
            <span className={styles.codeAccent}>01</span> | <span className={styles.codeTx}>Aria</span> &nbsp;| <span className={styles.codeSec}>Maintainer</span>
          </div>
          <div>
            <span className={styles.codeAccent}>02</span> | <span className={styles.codeTx}>Bima</span> &nbsp;| <span className={styles.codeSec}>Reviewer</span>
          </div>
        </div>
      </div>
    );
  }

  if (kind === 'git') {
    return (
      <div
        className={`${styles.shotFrame} ${mode === 'detail' ? styles.shotDetail : styles.shotCard}`}
        data-preview-kind="git"
      >
        <div className={styles.shotTitlebar}>
          <span className={styles.shotTitleLeft}>
            <Icon name={icon} size={11} />
            <span>Git Blame &amp; Diff Annotations</span>
          </span>
          <span className={styles.shotBadge}>Inline History</span>
        </div>
        <div className={styles.shotCode}>
          <div>
            <span className={styles.ln}>14</span> <span className={styles.codeTx}>export const cfg = loadConfig();</span>{' '}
            <span className={styles.blameTag}> · Adi, 2h ago · feat: lsp</span>
          </div>
          <div className={styles.diffAddLine}>
            <span className={styles.ln}>+</span> enableSidecarHost: true,
          </div>
          {mode === 'detail' ? (
            <div className={styles.diffDelLine}>
              <span className={styles.ln}>-</span> enableSidecarHost: false,
            </div>
          ) : null}
        </div>
      </div>
    );
  }

  if (kind === 'lsp') {
    return (
      <div
        className={`${styles.shotFrame} ${mode === 'detail' ? styles.shotDetail : styles.shotCard}`}
        data-preview-kind="lsp"
      >
        <div className={styles.shotTitlebar}>
          <span className={styles.shotTitleLeft}>
            <Icon name={icon} size={11} />
            <span>IntelliSense · Diagnostics · F12</span>
          </span>
          <span className={styles.shotBadge}>LSP Live</span>
        </div>
        <div className={styles.shotCode}>
          <div>
            <span className={styles.ln}>7</span> <span className={styles.codeAccent}>fn</span> <span className={styles.codeTx}>main() {'{'} let port = app.listen(); {'}'}</span>
          </div>
          <div className={styles.hoverPopup}>
            <span className={styles.popupBadge}>hover</span> fn listen() -&gt; Result&lt;u16, Error&gt;
          </div>
          {mode === 'detail' ? (
            <div className={styles.diagLine}>
              <span className={styles.emberDot} /> 1 warning · unused variable `port`
            </div>
          ) : null}
        </div>
      </div>
    );
  }

  // formatter / worker default
  return (
    <div
      className={`${styles.shotFrame} ${mode === 'detail' ? styles.shotDetail : styles.shotCard}`}
      data-preview-kind={kind}
    >
      <div className={styles.shotTitlebar}>
        <span className={styles.shotTitleLeft}>
          <Icon name={icon} size={11} />
          <span>{summary.display_name} · Output Preview</span>
        </span>
        <span className={styles.shotBadge}>Formatted</span>
      </div>
      <div className={styles.shotCode}>
        <div className={styles.mutedLine}>Before: {'{'}&quot;name&quot;:&quot;flint&quot;,&quot;fast&quot;:true{'}'}</div>
        <div>
          After: {'{'} <span className={styles.codeAccent}>&quot;name&quot;</span>: <span className={styles.codeTx}>&quot;flint&quot;</span>, <span className={styles.codeAccent}>&quot;fast&quot;</span>: true {'}'}
        </div>
        {mode === 'detail' ? (
          <div className={styles.mutedLine}>Executed safely inside Web Worker Sandbox</div>
        ) : null}
      </div>
    </div>
  );
}
