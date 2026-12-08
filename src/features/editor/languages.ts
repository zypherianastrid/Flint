import { languages } from '@codemirror/language-data';
import { LanguageDescription } from '@codemirror/language';
import type { Extension } from '@codemirror/state';

export interface LanguageOption {
  id: string;
  label: string;
}

const EXTRA_BASENAME_MAP: Record<string, string> = {
  dockerfile: 'Dockerfile',
  containerfile: 'Dockerfile',
  makefile: 'Shell',
  gnumakefile: 'Shell',
  rakefile: 'Ruby',
  gemfile: 'Ruby',
  podfile: 'Ruby',
  vagrantfile: 'Ruby',
  jenkinsfile: 'Groovy',
  '.gitignore': 'Properties files',
  '.gitattributes': 'Properties files',
  '.gitmodules': 'Properties files',
  '.dockerignore': 'Properties files',
  '.npmignore': 'Properties files',
  '.eslintignore': 'Properties files',
  '.prettierignore': 'Properties files',
  '.editorconfig': 'Properties files',
  '.env': 'Properties files',
  '.npmrc': 'Properties files',
  '.yarnrc': 'YAML',
  '.eslintrc': 'JSON',
  '.prettierrc': 'JSON',
  '.babelrc': 'JSON',
  '.swcrc': 'JSON',
  '.stylelintrc': 'JSON',
  'cargo.lock': 'TOML',
  'poetry.lock': 'TOML',
  'uv.lock': 'TOML',
  'composer.lock': 'JSON',
  'package-lock.json': 'JSON',
  'pnpm-lock.yaml': 'YAML',
  '.htaccess': 'Shell',
};

const EXTRA_SUFFIX_MAP: Array<[suffix: string, language: string]> = [
  ['.blade.php', 'PHP'],
  ['.d.ts', 'TypeScript'],
  ['.d.mts', 'TypeScript'],
  ['.d.cts', 'TypeScript'],
  ['.env.', 'Properties files'],
];

const EXTRA_EXTENSION_MAP: Record<string, string> = {
  // JavaScript / TypeScript / Web Frameworks
  ts: 'TypeScript',
  mts: 'TypeScript',
  cts: 'TypeScript',
  tsx: 'TSX',
  js: 'JavaScript',
  mjs: 'JavaScript',
  cjs: 'JavaScript',
  jsx: 'JSX',
  vue: 'Vue',
  svelte: 'HTML',
  astro: 'HTML',
  angular: 'Angular Template',

  // Markup, Templates & Stylesheets
  html: 'HTML',
  htm: 'HTML',
  xhtml: 'HTML',
  hbs: 'HTML',
  handlebars: 'HTML',
  mustache: 'HTML',
  ejs: 'HTML',
  erb: 'HTML',
  twig: 'HTML',
  razor: 'HTML',
  cshtml: 'HTML',
  jsp: 'HTML',
  pug: 'Pug',
  jade: 'Pug',
  jinja: 'Jinja',
  jinja2: 'Jinja',
  j2: 'Jinja',
  liquid: 'Liquid',
  css: 'CSS',
  scss: 'SCSS',
  sass: 'Sass',
  less: 'LESS',
  styl: 'Stylus',
  pcss: 'CSS',
  postcss: 'CSS',
  xml: 'XML',
  xsl: 'XML',
  xslt: 'XML',
  xsd: 'XML',
  wsdl: 'XML',
  svg: 'XML',
  plist: 'XML',
  xaml: 'XML',
  csproj: 'XML',
  vbproj: 'XML',
  vcxproj: 'XML',

  // Docs, Data & Config
  md: 'Markdown',
  markdown: 'Markdown',
  mdx: 'Markdown',
  mkd: 'Markdown',
  mkdn: 'Markdown',
  mdown: 'Markdown',
  rmd: 'Markdown',
  json: 'JSON',
  jsonc: 'JSON',
  json5: 'JSON',
  geojson: 'JSON',
  topojson: 'JSON',
  webmanifest: 'JSON',
  ipynb: 'JSON',
  arb: 'JSON',
  jsonld: 'JSON-LD',
  yaml: 'YAML',
  yml: 'YAML',
  toml: 'TOML',
  lock: 'TOML',
  ini: 'Properties files',
  conf: 'Properties files',
  cfg: 'Properties files',
  env: 'Properties files',
  properties: 'Properties files',
  csv: 'Spreadsheet',
  tsv: 'Spreadsheet',

  // Systems, Backend & Scripting
  rs: 'Rust',
  py: 'Python',
  pyw: 'Python',
  pyi: 'Python',
  bzl: 'Python',
  go: 'Go',
  mod: 'Go',
  java: 'Java',
  kt: 'Kotlin',
  kts: 'Kotlin',
  scala: 'Scala',
  groovy: 'Groovy',
  gradle: 'Groovy',
  cs: 'C#',
  fs: 'F#',
  c: 'C',
  h: 'C',
  cpp: 'C++',
  cxx: 'C++',
  cc: 'C++',
  hpp: 'C++',
  hxx: 'C++',
  hh: 'C++',
  php: 'PHP',
  phtml: 'PHP',
  rb: 'Ruby',
  swift: 'Swift',
  dart: 'Dart',
  lua: 'Lua',
  pl: 'Perl',
  pm: 'Perl',
  r: 'R',
  hs: 'Haskell',
  ex: 'Erlang',
  exs: 'Erlang',
  erl: 'Erlang',
  hrl: 'Erlang',
  clj: 'Clojure',
  cljs: 'ClojureScript',
  elm: 'Elm',
  zig: 'Rust',
  nix: 'TOML',
  tf: 'TOML',
  hcl: 'TOML',
  prisma: 'SQL',
  graphql: 'SQL',
  gql: 'SQL',
  sql: 'SQL',
  psql: 'SQL',
  sh: 'Shell',
  bash: 'Shell',
  zsh: 'Shell',
  fish: 'Shell',
  ksh: 'Shell',
  ps1: 'PowerShell',
  psm1: 'PowerShell',
  psd1: 'PowerShell',
  bat: 'PowerShell',
  cmd: 'PowerShell',
  dockerfile: 'Dockerfile',
  cmake: 'CMake',
  proto: 'ProtoBuf',
  diff: 'diff',
  patch: 'diff',
  tex: 'LaTeX',
  ltx: 'LaTeX',
  txt: 'Plain Text',
  log: 'Plain Text',
};

export function normalizeLanguageId(name: string): string {
  const lower = name.trim().toLowerCase();
  if (lower === 'plain text' || lower === 'plaintext' || lower === 'text') return 'plaintext';
  if (lower === 'c++') return 'cpp';
  return lower;
}

export function isMarkdownLanguage(languageId: string): boolean {
  const id = normalizeLanguageId(languageId);
  return id === 'markdown' || id === 'mdx';
}

export function isJsonLanguage(languageId: string): boolean {
  const id = normalizeLanguageId(languageId);
  return id === 'json' || id === 'jsonc' || id === 'json5' || id === 'json-ld';
}

export function detectLanguageId(fileName: string, content: string): string {
  const baseName = (fileName.split(/[\\/]/).pop() ?? fileName).trim().toLowerCase();
  if (baseName && EXTRA_BASENAME_MAP[baseName]) {
    return normalizeLanguageId(EXTRA_BASENAME_MAP[baseName]);
  }
  if (baseName.startsWith('dockerfile.')) {
    return 'dockerfile';
  }
  for (const [suffix, lang] of EXTRA_SUFFIX_MAP) {
    if (baseName.includes(suffix)) {
      return normalizeLanguageId(lang);
    }
  }

  const ext = baseName.includes('.') ? (baseName.split('.').pop()?.toLowerCase() ?? '') : '';
  if (ext && EXTRA_EXTENSION_MAP[ext]) {
    return normalizeLanguageId(EXTRA_EXTENSION_MAP[ext]);
  }
  const byFile = LanguageDescription.matchFilename(languages, fileName);
  if (byFile) {
    return normalizeLanguageId(byFile.name);
  }

  // Only inspect the leading 4 KB slice so huge buffers never trigger full-string scans/JSON parses.
  const head = content.length > 4096 ? content.slice(0, 4096) : content;
  const nlIdx = head.search(/\r?\n/);
  const firstLine = (nlIdx === -1 ? head : head.slice(0, nlIdx)).trim();
  if (firstLine.startsWith('#!')) {
    if (/python/i.test(firstLine)) return 'python';
    if (/\b(bash|sh|zsh|fish)\b/i.test(firstLine)) return 'shell';
    if (/pwsh|powershell/i.test(firstLine)) return 'powershell';
    if (/node|deno|bun|tsx/i.test(firstLine)) return 'javascript';
    if (/ruby/i.test(firstLine)) return 'ruby';
    if (/perl/i.test(firstLine)) return 'perl';
    if (/php/i.test(firstLine)) return 'php';
  }
  if (firstLine.startsWith('<?xml')) return 'xml';
  if (firstLine.startsWith('<?php')) return 'php';
  if (firstLine.startsWith('<!doctype html') || firstLine.startsWith('<html')) return 'html';

  // Content heuristic only for extensionless / untitled generic buffers up to 256 KB
  if ((!ext || ext === 'tmp') && content.length <= 262_144) {
    const trimmed = content.trim();
    if (
      (trimmed.startsWith('{') && trimmed.endsWith('}')) ||
      (trimmed.startsWith('[') && trimmed.endsWith(']'))
    ) {
      try {
        JSON.parse(trimmed);
        return 'json';
      } catch {
        // Ignore invalid JSON guesses
      }
    }
  }

  return 'plaintext';
}

export function getAvailableLanguages(): LanguageOption[] {
  const seen = new Map<string, string>();
  seen.set('plaintext', 'Plain Text');
  for (const desc of languages) {
    const id = normalizeLanguageId(desc.name);
    if (!seen.has(id)) {
      seen.set(id, desc.name);
    }
  }
  return Array.from(seen.entries())
    .map(([id, label]) => ({ id, label }))
    .sort((a, b) => a.label.localeCompare(b.label));
}

const PRIMARY_LANGUAGE_IDS = [
  'plaintext',
  'markdown',
  'json',
  'html',
  'css',
  'scss',
  'less',
  'sass',
  'javascript',
  'jsx',
  'typescript',
  'tsx',
  'vue',
  'php',
  'python',
  'rust',
  'go',
  'java',
  'c',
  'cpp',
  'c#',
  'kotlin',
  'swift',
  'dart',
  'ruby',
  'sql',
  'shell',
  'powershell',
  'xml',
  'yaml',
  'toml',
  'properties files',
  'dockerfile',
  'spreadsheet',
];

export function getPrimaryLanguages(): LanguageOption[] {
  const all = getAvailableLanguages();
  const byId = new Map(all.map((opt) => [opt.id, opt]));
  return PRIMARY_LANGUAGE_IDS.map((id) => byId.get(id)).filter((x): x is LanguageOption => Boolean(x));
}

export function getLanguageDisplayName(id: string): string {
  const normalized = normalizeLanguageId(id);
  if (normalized === 'plaintext') return 'Plain Text';
  const match = languages.find(
    (d) => normalizeLanguageId(d.name) === normalized || d.alias.some((a) => normalizeLanguageId(a) === normalized),
  );
  return match ? match.name : normalized.toUpperCase();
}

const LANGUAGE_DEFAULT_EXTENSION: Record<string, string> = {
  plaintext: 'txt',
  markdown: 'md',
  json: 'json',
  html: 'html',
  css: 'css',
  scss: 'scss',
  less: 'less',
  sass: 'sass',
  javascript: 'js',
  jsx: 'jsx',
  typescript: 'ts',
  tsx: 'tsx',
  vue: 'vue',
  php: 'php',
  python: 'py',
  rust: 'rs',
  go: 'go',
  java: 'java',
  c: 'c',
  cpp: 'cpp',
  'c#': 'cs',
  kotlin: 'kt',
  swift: 'swift',
  dart: 'dart',
  ruby: 'rb',
  sql: 'sql',
  shell: 'sh',
  powershell: 'ps1',
  xml: 'xml',
  yaml: 'yaml',
  toml: 'toml',
  'properties files': 'properties',
  dockerfile: 'dockerfile',
  spreadsheet: 'csv',
};

export function getDefaultExtensionForLanguage(id: string): string {
  const normalized = normalizeLanguageId(id);
  const direct = LANGUAGE_DEFAULT_EXTENSION[normalized];
  if (direct) return direct;
  const match = languages.find(
    (d) => normalizeLanguageId(d.name) === normalized || d.alias.some((a) => normalizeLanguageId(a) === normalized),
  );
  const candidate = match?.extensions.find((ext) => /^[a-z0-9]+$/.test(ext)) ?? match?.extensions[0];
  return candidate ? candidate.replace(/^\./, '').toLowerCase() : 'txt';
}

export function replaceFilenameExtensionForLanguage(filename: string, languageId: string): string {
  const normalized = normalizeLanguageId(languageId);
  const nextExt = getDefaultExtensionForLanguage(normalized);
  if (!nextExt) return filename;
  if (normalized === 'dockerfile' && filename.toLowerCase() === 'dockerfile') {
    return filename;
  }
  const lastDot = filename.lastIndexOf('.');
  if (lastDot > 0) {
    return `${filename.slice(0, lastDot)}.${nextExt}`;
  }
  return `${filename}.${nextExt}`;
}

/** Lazy-loads the CodeMirror 6 language extension for 140+ languages. */
export async function loadLanguageExtension(id: string): Promise<Extension> {
  const normalized = normalizeLanguageId(id);
  if (normalized === 'plaintext') return [];
  const match = languages.find(
    (d) =>
      normalizeLanguageId(d.name) === normalized ||
      d.alias.some((a) => normalizeLanguageId(a) === normalized),
  );
  if (!match) return [];
  const support = await match.load();
  return support;
}
