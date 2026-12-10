import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { FileIcon, resolveFileIconKind } from './FileIcon';

describe('FileIcon', () => {
  it('resolves distinct file type kinds for code, markup, config, and binary files', () => {
    const samples = [
      ['search.ts', 'typescript'],
      ['search.ts ●', 'typescript'],
      ['AppShell.tsx', 'tsx'],
      ['index.js', 'javascript'],
      ['lib.rs', 'rust'],
      ['script.py', 'python'],
      ['main.go', 'go'],
      ['index.html', 'html'],
      ['tokens.css', 'css'],
      ['package.json', 'json'],
      ['README.md', 'markdown'],
      ['config.yaml', 'yaml'],
      ['Cargo.toml', 'toml'],
      ['logo.svg', 'svg'],
      ['query.sql', 'sql'],
      ['deploy.sh', 'shell'],
      ['Dockerfile', 'docker'],
      ['.gitignore', 'git'],
      ['.env.local', 'env'],
      ['Cargo.lock', 'lock'],
      ['Launcher.exe', 'binary'],
      ['core.dll', 'binary'],
      ['Hydra.lnk', 'lnk'],
      ['Main.cfg', 'config'],
      ['app.ini', 'config'],
      ['notes.txt', 'text'],
      ['untitled-1', 'default'],
    ] as const;

    for (const [filename, expected] of samples) {
      expect(resolveFileIconKind(filename)).toBe(expected);
      const { container } = render(<FileIcon filename={filename} size={14} />);
      const svg = container.querySelector('svg');
      expect(svg).toHaveAttribute('data-file-icon', expected);
      expect(svg).toHaveAttribute('width', '14');
      expect(svg).toHaveAttribute('height', '14');
    }
  });
});
