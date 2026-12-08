import { beforeEach, describe, expect, it } from 'vitest';
import { computeLocalDiagnostics, normalizeDiagnosticKey, useLspStore } from './lspStore';

describe('lspStore & local diagnostics', () => {
  beforeEach(() => {
    useLspStore.setState({
      diagnosticsByKey: {},
      localDiagnosticsByTab: {},
      docVersions: {},
      logs: [],
    });
  });

  it('detects JSON syntax errors and unbalanced TypeScript braces cleanly', () => {
    const jsonErr = computeLocalDiagnostics('json', '{"a": 1,,}');
    expect(jsonErr.length).toBe(1);
    expect(jsonErr[0]!.severity).toBe('error');
    expect(jsonErr[0]!.source).toBe('flint-json');

    expect(computeLocalDiagnostics('json', '{"a": 1}')).toEqual([]);

    const tsErr = computeLocalDiagnostics('typescript', 'export function foo() {\n  return 1;');
    expect(tsErr.length).toBe(1);
    expect(tsErr[0]!.message).toContain('Unclosed');

    // Ignores brackets inside strings & comments
    expect(computeLocalDiagnostics('typescript', 'const s = "{(["; // (\nfunction ok() {}')).toEqual([]);
  });

  it('prefers server LSP diagnostics by normalized URI over local fallback when present', () => {
    const store = useLspStore.getState();
    store.updateLocalDiagnostics('tab-1', 'typescript', 'const a = (1;');
    expect(store.getDiagnosticsForTab('tab-1', 'C:\\repo\\app.ts')).toHaveLength(1);

    expect(normalizeDiagnosticKey('file:///C:/repo/app.ts')).toBe('c:/repo/app.ts');
    store.setServerDiagnostics('file:///C:/repo/app.ts', [
      {
        start_line: 0,
        start_col: 0,
        end_line: 0,
        end_col: 5,
        severity: 'warning',
        message: 'Unused variable a',
        source: 'typescript-language-server',
      },
    ]);
    const resolved = useLspStore.getState().getDiagnosticsForTab('tab-1', 'C:\\repo\\app.ts');
    expect(resolved).toHaveLength(1);
    expect(resolved[0]!.source).toBe('typescript-language-server');
  });
});
