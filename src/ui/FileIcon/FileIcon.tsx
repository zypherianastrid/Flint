import React from 'react';

export type FileIconKind =
  | 'typescript'
  | 'tsx'
  | 'javascript'
  | 'jsx'
  | 'rust'
  | 'python'
  | 'go'
  | 'html'
  | 'css'
  | 'json'
  | 'markdown'
  | 'yaml'
  | 'toml'
  | 'xml'
  | 'svg'
  | 'image'
  | 'sql'
  | 'shell'
  | 'c'
  | 'cpp'
  | 'csharp'
  | 'java'
  | 'php'
  | 'ruby'
  | 'docker'
  | 'git'
  | 'env'
  | 'config'
  | 'lnk'
  | 'lock'
  | 'log'
  | 'binary'
  | 'text'
  | 'default';

export interface FileIconProps {
  filename: string;
  size?: number;
  className?: string;
}

const BASENAME_ICON_MAP: Record<string, FileIconKind> = {
  dockerfile: 'docker',
  containerfile: 'docker',
  '.dockerignore': 'docker',
  'docker-compose.yml': 'docker',
  'docker-compose.yaml': 'docker',
  'compose.yml': 'docker',
  'compose.yaml': 'docker',
  '.gitignore': 'git',
  '.gitattributes': 'git',
  '.gitmodules': 'git',
  'cargo.lock': 'lock',
  'package-lock.json': 'lock',
  'pnpm-lock.yaml': 'lock',
  'yarn.lock': 'lock',
  'poetry.lock': 'lock',
  'uv.lock': 'lock',
  'composer.lock': 'lock',
  makefile: 'shell',
  gnumakefile: 'shell',
  '.htaccess': 'shell',
  '.eslintrc': 'json',
  '.prettierrc': 'json',
  '.babelrc': 'json',
  '.swcrc': 'json',
  gemfile: 'ruby',
  rakefile: 'ruby',
  podfile: 'ruby',
  vagrantfile: 'ruby',
  '.env': 'env',
  '.editorconfig': 'env',
  '.npmrc': 'env',
};

const EXT_ICON_MAP: Record<string, FileIconKind> = {
  ts: 'typescript',
  mts: 'typescript',
  cts: 'typescript',
  tsx: 'tsx',
  js: 'javascript',
  mjs: 'javascript',
  cjs: 'javascript',
  jsx: 'jsx',
  rs: 'rust',
  py: 'python',
  pyw: 'python',
  pyi: 'python',
  go: 'go',
  html: 'html',
  htm: 'html',
  xhtml: 'html',
  vue: 'html',
  svelte: 'html',
  astro: 'html',
  hbs: 'html',
  ejs: 'html',
  pug: 'html',
  css: 'css',
  scss: 'css',
  sass: 'css',
  less: 'css',
  styl: 'css',
  pcss: 'css',
  json: 'json',
  jsonc: 'json',
  json5: 'json',
  webmanifest: 'json',
  ipynb: 'json',
  md: 'markdown',
  markdown: 'markdown',
  mdx: 'markdown',
  mkd: 'markdown',
  yml: 'yaml',
  yaml: 'yaml',
  toml: 'toml',
  xml: 'xml',
  xaml: 'xml',
  plist: 'xml',
  csproj: 'xml',
  vbproj: 'xml',
  vcxproj: 'xml',
  svg: 'svg',
  png: 'image',
  jpg: 'image',
  jpeg: 'image',
  webp: 'image',
  gif: 'image',
  ico: 'image',
  bmp: 'image',
  sql: 'sql',
  sqlite: 'sql',
  db: 'sql',
  sh: 'shell',
  bash: 'shell',
  zsh: 'shell',
  fish: 'shell',
  ps1: 'shell',
  psm1: 'shell',
  bat: 'shell',
  cmd: 'shell',
  c: 'c',
  h: 'c',
  cpp: 'cpp',
  cc: 'cpp',
  cxx: 'cpp',
  hpp: 'cpp',
  hh: 'cpp',
  cs: 'csharp',
  java: 'java',
  kt: 'java',
  kts: 'java',
  groovy: 'java',
  gradle: 'java',
  php: 'php',
  rb: 'ruby',
  env: 'env',
  ini: 'config',
  conf: 'config',
  cfg: 'config',
  properties: 'config',
  lnk: 'lnk',
  url: 'lnk',
  desktop: 'lnk',
  dockerfile: 'docker',
  swift: 'c',
  dart: 'typescript',
  lock: 'lock',
  log: 'log',
  bin: 'binary',
  exe: 'binary',
  dll: 'binary',
  sys: 'binary',
  msi: 'binary',
  so: 'binary',
  dylib: 'binary',
  wasm: 'binary',
  txt: 'text',
  csv: 'text',
  tsv: 'text',
};

/** Resolves a canonical adaptive icon kind from any file name or path. */
export function resolveFileIconKind(rawName: string): FileIconKind {
  const cleaned = rawName.replace(/\s*●$/, '').trim();
  const base = (cleaned.split(/[\\/]/).pop() ?? cleaned).toLowerCase();
  if (!base) return 'default';

  const exact = BASENAME_ICON_MAP[base];
  if (exact) return exact;

  if (base.endsWith('.d.ts') || base.endsWith('.d.mts') || base.endsWith('.d.cts')) {
    return 'typescript';
  }
  if (base.startsWith('.env.')) {
    return 'env';
  }

  const dotIdx = base.lastIndexOf('.');
  if (dotIdx <= 0 || dotIdx === base.length - 1) return 'default';
  const ext = base.slice(dotIdx + 1);
  return EXT_ICON_MAP[ext] ?? 'default';
}

function renderGlyph(kind: FileIconKind): React.ReactNode {
  switch (kind) {
    case 'typescript':
      return (
        <>
          <rect x="2" y="2" width="12" height="12" rx="2.5" stroke="currentColor" strokeWidth="1.3" />
          <path d="M4.5 6.2H8.1M6.3 6.2V11.2" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" />
          <path
            d="M11.7 6.8C11.2 6.3 10.3 6.2 9.8 6.6C9.2 7.1 9.5 7.9 10.6 8.3C11.7 8.7 12.1 9.5 11.6 10.4C11.1 11.2 9.8 11.3 9.1 10.6"
            stroke="currentColor"
            strokeWidth="1.25"
            strokeLinecap="round"
          />
        </>
      );
    case 'tsx':
      return (
        <>
          <circle cx="8" cy="8" r="1.4" fill="currentColor" />
          <ellipse cx="8" cy="8" rx="6" ry="2.4" stroke="currentColor" strokeWidth="1.2" />
          <ellipse cx="8" cy="8" rx="6" ry="2.4" transform="rotate(60 8 8)" stroke="currentColor" strokeWidth="1.2" />
          <ellipse cx="8" cy="8" rx="6" ry="2.4" transform="rotate(120 8 8)" stroke="currentColor" strokeWidth="1.2" />
        </>
      );
    case 'javascript':
      return (
        <>
          <rect x="2" y="2" width="12" height="12" rx="2.5" stroke="currentColor" strokeWidth="1.3" />
          <path
            d="M6.8 6V9.7C6.8 10.6 6.2 11.1 5.4 11.1C4.8 11.1 4.4 10.8 4.2 10.4"
            stroke="currentColor"
            strokeWidth="1.3"
            strokeLinecap="round"
          />
          <path
            d="M11.6 6.7C11.1 6.2 10.1 6.1 9.6 6.6C9.1 7.1 9.4 7.8 10.5 8.2C11.5 8.6 11.9 9.4 11.4 10.3C10.9 11.1 9.7 11.2 9 10.5"
            stroke="currentColor"
            strokeWidth="1.25"
            strokeLinecap="round"
          />
        </>
      );
    case 'jsx':
      return (
        <>
          <path d="M5.2 4.5L2.4 8L5.2 11.5" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M10.8 4.5L13.6 8L10.8 11.5" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="8" cy="8" r="1.6" stroke="currentColor" strokeWidth="1.3" />
        </>
      );
    case 'rust':
      return (
        <>
          <circle cx="8" cy="8" r="3.2" stroke="currentColor" strokeWidth="1.35" />
          <path
            d="M8 2.2V3.6M8 12.4V13.8M2.2 8H3.6M12.4 8H13.8M3.9 3.9L4.9 4.9M11.1 11.1L12.1 12.1M12.1 3.9L11.1 4.9M4.9 11.1L3.9 12.1"
            stroke="currentColor"
            strokeWidth="1.3"
            strokeLinecap="round"
          />
        </>
      );
    case 'python':
      return (
        <>
          <path
            d="M5.2 6.2V4.3C5.2 3.3 6 2.6 7.3 2.6H8.8C10 2.6 10.7 3.3 10.7 4.4V6.8C10.7 7.6 10.1 8.1 9.1 8.1H6.2C4.7 8.1 3.7 8.9 3.7 10.2V11.2"
            stroke="currentColor"
            strokeWidth="1.3"
            strokeLinecap="round"
          />
          <path
            d="M10.8 9.8V11.7C10.8 12.7 10 13.4 8.7 13.4H7.2C6 13.4 5.3 12.7 5.3 11.6V9.6"
            stroke="currentColor"
            strokeWidth="1.3"
            strokeLinecap="round"
          />
          <circle cx="7" cy="4.4" r="0.7" fill="currentColor" />
          <circle cx="9" cy="11.6" r="0.7" fill="currentColor" />
        </>
      );
    case 'go':
      return (
        <>
          <path d="M2.2 6H5.2M1.8 8.3H4.6M2.8 10.6H5.4" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" />
          <circle cx="10" cy="8" r="3.6" stroke="currentColor" strokeWidth="1.35" />
          <path d="M10.2 8H12.8" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" />
        </>
      );
    case 'html':
      return (
        <>
          <path d="M5.4 4.4L2.2 8L5.4 11.6" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M10.6 4.4L13.8 8L10.6 11.6" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M9.1 3.6L6.9 12.4" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
        </>
      );
    case 'css':
      return (
        <>
          <path d="M5.6 3L4.4 13M11.6 3L10.4 13" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" />
          <path d="M3.2 6H13M2.8 10H12.6" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" />
        </>
      );
    case 'json':
      return (
        <>
          <path
            d="M5.7 3C4.4 3 4 3.7 4 4.8V6.4C4 7.3 3.4 7.8 2.6 8C3.4 8.2 4 8.7 4 9.6V11.2C4 12.3 4.4 13 5.7 13"
            stroke="currentColor"
            strokeWidth="1.35"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M10.3 3C11.6 3 12 3.7 12 4.8V6.4C12 7.3 12.6 7.8 13.4 8C12.6 8.2 12 8.7 12 9.6V11.2C12 12.3 11.6 13 10.3 13"
            stroke="currentColor"
            strokeWidth="1.35"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      );
    case 'markdown':
      return (
        <>
          <rect x="2" y="3.2" width="12" height="9.6" rx="1.8" stroke="currentColor" strokeWidth="1.3" />
          <path
            d="M4.2 10.2V6L6.1 8.4L8 6V10.2"
            stroke="currentColor"
            strokeWidth="1.3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path d="M11 5.8V10.2M9.6 8.8L11 10.3L12.4 8.8" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round" />
        </>
      );
    case 'yaml':
      return (
        <>
          <circle cx="3.8" cy="4.2" r="1.1" fill="currentColor" />
          <circle cx="3.8" cy="8" r="1.1" fill="currentColor" />
          <circle cx="3.8" cy="11.8" r="1.1" fill="currentColor" />
          <path d="M6.6 4.2H13.4M6.6 8H12.2M6.6 11.8H13.4" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" />
        </>
      );
    case 'toml':
      return (
        <>
          <path d="M5.2 3.2H3V12.8H5.2" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M10.8 3.2H13V12.8H10.8" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M5.8 6.4H10.2M8 6.4V10.6" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
        </>
      );
    case 'xml':
      return (
        <>
          <path d="M5.2 5L2.4 8L5.2 11" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M10.8 5L13.6 8L10.8 11" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="8" cy="8" r="1.2" fill="currentColor" />
        </>
      );
    case 'svg':
      return (
        <>
          <path d="M8 2.6L13 8L8 13.4L3 8L8 2.6Z" stroke="currentColor" strokeWidth="1.25" strokeLinejoin="round" />
          <circle cx="8" cy="2.6" r="1" fill="currentColor" />
          <circle cx="13" cy="8" r="1" fill="currentColor" />
          <circle cx="8" cy="13.4" r="1" fill="currentColor" />
          <circle cx="3" cy="8" r="1" fill="currentColor" />
        </>
      );
    case 'image':
      return (
        <>
          <rect x="2.2" y="2.8" width="11.6" height="10.4" rx="1.8" stroke="currentColor" strokeWidth="1.3" />
          <circle cx="5.6" cy="5.8" r="1" fill="currentColor" />
          <path d="M3.4 11.4L6.6 8.2L8.9 10.4L10.8 8.6L13 11.4" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round" />
        </>
      );
    case 'sql':
      return (
        <>
          <ellipse cx="8" cy="4.2" rx="4.8" ry="1.8" stroke="currentColor" strokeWidth="1.3" />
          <path d="M3.2 4.2V11.8C3.2 12.8 5.3 13.6 8 13.6C10.7 13.6 12.8 12.8 12.8 11.8V4.2" stroke="currentColor" strokeWidth="1.3" />
          <path d="M3.2 8C3.2 9 5.3 9.8 8 9.8C10.7 9.8 12.8 9 12.8 8" stroke="currentColor" strokeWidth="1.25" />
        </>
      );
    case 'shell':
      return (
        <>
          <rect x="2.2" y="2.8" width="11.6" height="10.4" rx="2" stroke="currentColor" strokeWidth="1.3" />
          <path d="M4.6 6L6.9 8L4.6 10" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M8.3 10.2H11.2" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" />
        </>
      );
    case 'c':
      return (
        <>
          <path d="M8 2.2L13 5.1V10.9L8 13.8L3 10.9V5.1L8 2.2Z" stroke="currentColor" strokeWidth="1.25" strokeLinejoin="round" />
          <path d="M9.7 6.3C9.2 5.7 8.4 5.5 7.7 5.7C6.6 6 6 7 6 8C6 9.1 6.7 10.1 7.8 10.3C8.5 10.4 9.2 10.2 9.7 9.6" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" />
        </>
      );
    case 'cpp':
      return (
        <>
          <path d="M8 2.2L13 5.1V10.9L8 13.8L3 10.9V5.1L8 2.2Z" stroke="currentColor" strokeWidth="1.25" strokeLinejoin="round" />
          <path d="M7.6 6.2C7.1 5.7 6.4 5.6 5.9 5.9C5 6.3 4.8 7.3 4.9 8.2C5 9.2 5.7 10.1 6.6 10.1C7.1 10.1 7.5 9.9 7.8 9.5" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" />
          <path d="M9.8 6.8V9.2M8.6 8H11" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" />
        </>
      );
    case 'csharp':
      return (
        <>
          <path d="M8 2.2L13 5.1V10.9L8 13.8L3 10.9V5.1L8 2.2Z" stroke="currentColor" strokeWidth="1.25" strokeLinejoin="round" />
          <path d="M6.4 6.5V9.8M9.6 6.5V9.8M5.2 7.4H10.8M5.2 9H10.8" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
        </>
      );
    case 'java':
      return (
        <>
          <path d="M4.2 7.2H11V10.2C11 11.7 9.7 12.8 8 12.8H7.2C5.5 12.8 4.2 11.7 4.2 10.2V7.2Z" stroke="currentColor" strokeWidth="1.3" />
          <path d="M11 8H12.2C12.9 8 13.4 8.5 13.4 9.2C13.4 9.9 12.9 10.4 12.2 10.4H11" stroke="currentColor" strokeWidth="1.25" />
          <path d="M6.4 4.8C6.4 4 7.2 3.8 7.2 3M8.8 4.8C8.8 4 9.6 3.8 9.6 3" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
        </>
      );
    case 'php':
      return (
        <>
          <ellipse cx="8" cy="8" rx="6" ry="3.8" stroke="currentColor" strokeWidth="1.3" />
          <path d="M5.4 6.7L4.2 8L5.4 9.3M7.7 6.5L6.8 9.5M9.6 6.8C10.5 6.8 11 7.2 11 7.8C11 8.5 10.3 8.8 9.6 8.8V9.6" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
        </>
      );
    case 'ruby':
      return (
        <>
          <path d="M4.6 3.2H11.4L13.6 6.4L8 13L2.4 6.4L4.6 3.2Z" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
          <path d="M2.6 6.4H13.4M5.4 6.4L8 12.8L10.6 6.4" stroke="currentColor" strokeWidth="1.15" strokeLinejoin="round" />
        </>
      );
    case 'docker':
      return (
        <>
          <rect x="3" y="8" width="10" height="4.8" rx="1.2" stroke="currentColor" strokeWidth="1.3" />
          <rect x="4" y="4.8" width="2.4" height="2.4" rx="0.4" stroke="currentColor" strokeWidth="1.1" />
          <rect x="7" y="4.8" width="2.4" height="2.4" rx="0.4" stroke="currentColor" strokeWidth="1.1" />
          <rect x="7" y="2" width="2.4" height="2.2" rx="0.4" stroke="currentColor" strokeWidth="1.1" />
        </>
      );
    case 'git':
      return (
        <>
          <circle cx="5.2" cy="4.2" r="1.4" stroke="currentColor" strokeWidth="1.3" />
          <circle cx="5.2" cy="11.8" r="1.4" stroke="currentColor" strokeWidth="1.3" />
          <circle cx="11.2" cy="6.2" r="1.4" stroke="currentColor" strokeWidth="1.3" />
          <path d="M5.2 5.6V10.4M6.5 11C8.8 10.8 10.8 9.5 11.2 7.6" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
        </>
      );
    case 'env':
      return (
        <>
          <path d="M3 4.8H13M3 8H13M3 11.2H13" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" />
          <circle cx="6" cy="4.8" r="1.4" fill="var(--bg)" stroke="currentColor" strokeWidth="1.25" />
          <circle cx="10.4" cy="8" r="1.4" fill="var(--bg)" stroke="currentColor" strokeWidth="1.25" />
          <circle cx="5.2" cy="11.2" r="1.4" fill="var(--bg)" stroke="currentColor" strokeWidth="1.25" />
        </>
      );
    case 'config':
      return (
        <>
          <rect x="2.4" y="2.6" width="11.2" height="10.8" rx="1.8" stroke="currentColor" strokeWidth="1.3" />
          <path d="M5 6H11M5 8.5H9.2M5 11H10.6" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" />
        </>
      );
    case 'lnk':
      return (
        <>
          <rect x="2.4" y="2.6" width="11.2" height="10.8" rx="1.8" stroke="currentColor" strokeWidth="1.3" />
          <path d="M5.4 10.6L10.4 5.6M6.8 5.6H10.4V9.2" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
        </>
      );
    case 'lock':
      return (
        <>
          <rect x="3.5" y="7" width="9" height="6.2" rx="1.6" stroke="currentColor" strokeWidth="1.3" />
          <path d="M5.4 7V5.2C5.4 3.8 6.5 2.7 8 2.7C9.5 2.7 10.6 3.8 10.6 5.2V7" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
          <circle cx="8" cy="10.1" r="0.9" fill="currentColor" />
        </>
      );
    case 'log':
      return (
        <>
          <rect x="2.6" y="2.4" width="10.8" height="11.2" rx="1.8" stroke="currentColor" strokeWidth="1.3" />
          <path d="M4.6 8.2H6.4L7.6 5.8L9 10.4L10.2 8.2H11.6" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round" />
        </>
      );
    case 'binary':
      return (
        <>
          <rect x="2.4" y="2.4" width="11.2" height="11.2" rx="1.8" stroke="currentColor" strokeWidth="1.3" />
          <rect x="4.8" y="4.8" width="2.2" height="2.8" rx="0.6" stroke="currentColor" strokeWidth="1.15" />
          <path d="M10.4 4.8V7.6M5.8 9V11.8M9.4 9.2H11.2V11.6H9.4V9.2Z" stroke="currentColor" strokeWidth="1.15" strokeLinecap="round" strokeLinejoin="round" />
        </>
      );
    case 'text':
      return (
        <>
          <path d="M4 2.2H9.6L12.6 5.2V13.2C12.6 13.6 12.3 13.9 11.9 13.9H4C3.6 13.9 3.3 13.6 3.3 13.2V2.9C3.3 2.5 3.6 2.2 4 2.2Z" stroke="currentColor" strokeWidth="1.25" strokeLinejoin="round" />
          <path d="M5.4 7.4H10.6M5.4 9.7H10.6M5.4 11.8H8.6" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
        </>
      );
    default:
      return (
        <>
          <path d="M4 2.2H9.5L12.6 5.3V13.2C12.6 13.6 12.3 13.9 11.9 13.9H4C3.6 13.9 3.3 13.6 3.3 13.2V2.9C3.3 2.5 3.6 2.2 4 2.2Z" stroke="currentColor" strokeWidth="1.25" strokeLinejoin="round" />
          <path d="M9.4 2.3V5.4H12.5" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
        </>
      );
  }
}

/** Adaptive per-filetype single-color icon rendered cleanly next to file names across tabs, trees, and lists. */
export function FileIcon({ filename, size = 15, className }: FileIconProps) {
  const kind = resolveFileIconKind(filename);
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 16 16"
      width={size}
      height={size}
      fill="none"
      className={className}
      data-file-icon={kind}
      data-icon-monochrome="true"
      aria-hidden="true"
      style={{ color: 'currentColor', flexShrink: 0, display: 'block' }}
    >
      {renderGlyph(kind)}
    </svg>
  );
}
