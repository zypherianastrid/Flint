import React, { useEffect, useMemo, useState } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import DOMPurify from 'dompurify';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeHighlight from 'rehype-highlight';
import { useTheme } from '../../themes';
import { Badge, IconButton } from '../../ui';
import styles from './MarkdownPreview.module.css';

export interface MarkdownPreviewProps {
  title: string;
  content: string;
  onClose: () => void;
}

const VIRTUAL_THRESHOLD_CHARS = 20_000;
const TARGET_CHUNK_LINES = 64;
const MAX_CHUNK_LINES = 140;
const MAX_FENCE_CHUNK_LINES = 320;
const MAX_PREVIEW_RENDER_CHARS = 250_000;

interface MarkdownChunkDesc {
  start: number;
  end: number;
  lineCount: number;
}

function isFenceLine(text: string, start: number, end: number): boolean {
  let i = start;
  let spaces = 0;
  while (i < end && spaces < 4 && text.charCodeAt(i) === 32) {
    i += 1;
    spaces += 1;
  }
  if (i + 2 >= end) return false;
  const c0 = text.charCodeAt(i);
  return (c0 === 96 || c0 === 126) && text.charCodeAt(i + 1) === c0 && text.charCodeAt(i + 2) === c0;
}

function isBlankLine(text: string, start: number, end: number): boolean {
  for (let i = start; i < end; i += 1) {
    const c = text.charCodeAt(i);
    if (c !== 32 && c !== 9 && c !== 13) return false;
  }
  return true;
}

function isHeadingLine(text: string, start: number, end: number): boolean {
  let i = start;
  let spaces = 0;
  while (i < end && spaces < 4 && text.charCodeAt(i) === 32) {
    i += 1;
    spaces += 1;
  }
  return i < end && text.charCodeAt(i) === 35; // '#'
}

/** Splits huge Markdown documents into fence-safe offset descriptors without slicing strings upfront. */
export function splitMarkdownIntoChunks(text: string): {
  chunks: MarkdownChunkDesc[];
  totalLines: number;
} {
  const chunks: MarkdownChunkDesc[] = [];
  const len = text.length;
  if (len === 0) return { chunks: [], totalLines: 0 };

  let chunkStart = 0;
  let lineStart = 0;
  let linesInChunk = 0;
  let totalLines = 0;
  let inFence = false;

  while (lineStart < len) {
    const nl = text.indexOf('\n', lineStart);
    const lineEnd = nl === -1 ? len : nl;
    const nextStart = nl === -1 ? len : nl + 1;

    if (isFenceLine(text, lineStart, lineEnd)) {
      inFence = !inFence;
    }

    linesInChunk += 1;
    totalLines += 1;

    const atDocEnd = nextStart >= len;
    if (!atDocEnd) {
      const canBreakAtBlank = !inFence && linesInChunk >= TARGET_CHUNK_LINES && isBlankLine(text, lineStart, lineEnd);
      const nextIsHeading =
        !inFence &&
        linesInChunk >= TARGET_CHUNK_LINES &&
        nextStart < len &&
        isHeadingLine(text, nextStart, Math.min(len, nextStart + 16));
      const hitHardCap = !inFence
        ? linesInChunk >= MAX_CHUNK_LINES
        : linesInChunk >= MAX_FENCE_CHUNK_LINES;

      if (canBreakAtBlank || nextIsHeading || hitHardCap) {
        chunks.push({ start: chunkStart, end: nextStart, lineCount: linesInChunk });
        chunkStart = nextStart;
        linesInChunk = 0;
      }
    }

    lineStart = nextStart;
  }

  if (chunkStart < len) {
    chunks.push({ start: chunkStart, end: len, lineCount: linesInChunk });
  }

  return { chunks, totalLines };
}

// Block javascript:/vbscript:/unsafe data URIs in Markdown previews.
function safeMarkdownUrlTransform(url: string): string {
  const trimmed = url.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('#') || trimmed.startsWith('/') || trimmed.startsWith('./') || trimmed.startsWith('../')) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed, 'https://flint.invalid');
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:' || parsed.protocol === 'mailto:') {
      return trimmed;
    }
    return '';
  } catch {
    return '';
  }
}

const REMARK_PLUGINS = [remarkGfm];
const REHYPE_PLUGINS = [rehypeHighlight];
const MD_COMPONENTS = {
  input: (props: React.InputHTMLAttributes<HTMLInputElement>) => (
    <span className="task-glyph" aria-hidden="true">
      {props.checked ? '☑' : '☐'}
    </span>
  ),
  a: ({ href, children }: { href?: string; children?: React.ReactNode }) => (
    <a href={href || '#'} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  ),
};

function sanitizeMarkdownHtml(markdownSource: string): string {
  const rawMarkup = renderToStaticMarkup(
    <Markdown
      remarkPlugins={REMARK_PLUGINS}
      rehypePlugins={REHYPE_PLUGINS}
      urlTransform={safeMarkdownUrlTransform}
      components={MD_COMPONENTS}
    >
      {markdownSource}
    </Markdown>,
  );

  return DOMPurify.sanitize(rawMarkup, {
    USE_PROFILES: { html: true },
    FORBID_TAGS: ['script', 'style', 'iframe', 'object', 'embed', 'form', 'input', 'textarea', 'select', 'button'],
    FORBID_ATTR: ['style', 'onerror', 'onload', 'onclick', 'onmouseover', 'onfocus', 'formaction'],
    ADD_ATTR: ['target', 'rel'],
  });
}

function buildSandboxedDocument(bodyHtml: string, resolvedTheme: 'dark' | 'light' | 'amoled'): string {
  const isLight = resolvedTheme === 'light';
  const isAmoled = resolvedTheme === 'amoled';
  const bg = isLight ? '#FBFBFB' : isAmoled ? '#000000' : '#18181B';
  const surface = isLight ? '#F3F3F6' : isAmoled ? '#0A0A0B' : '#131316';
  const raised = isLight ? '#ECECEE' : isAmoled ? '#121214' : '#222227';
  const border = isLight ? 'rgba(23,23,23,0.1)' : 'rgba(255,255,255,0.08)';
  const tx = isLight ? '#171717' : '#EDEDED';
  const txStrong = isLight ? '#09090B' : '#FFFFFF';
  const ac = '#D97706';
  const synK = isLight ? '#7C3AED' : '#C4A7F5';
  const synS = isLight ? '#92400E' : '#F59E0B';
  const synF = isLight ? '#2563EB' : '#7FA8FF';
  const synC = isLight ? '#66666D' : '#85858B';
  const synN = isLight ? '#C2410C' : '#F3A07A';
  const synT = isLight ? '#15803D' : '#9AD69E';

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src https: http: data:;" />
<style>
  body {
    margin: 0;
    padding: 20px 28px;
    background: ${bg};
    color: ${tx};
    font-family: 'IBM Plex Sans', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
    font-size: 14px;
    line-height: 1.65;
  }
  h1, h2, h3 { color: ${txStrong}; margin: 18px 0 8px; line-height: 1.3; font-weight: 500; }
  h1 { font-size: 22px; border-bottom: 1px solid ${border}; padding-bottom: 6px; }
  h2 { font-size: 18px; }
  p { margin: 0 0 12px; }
  a { color: ${ac}; text-decoration: none; }
  a:hover { text-decoration: underline; }
  code { font-family: 'IBM Plex Mono', Consolas, monospace; font-size: 12.5px; background: ${raised}; border: 1px solid ${border}; border-radius: 4px; padding: 1px 5px; }
  pre { background: ${surface}; border: 1px solid ${border}; border-radius: 8px; padding: 12px 14px; overflow-x: auto; }
  pre code { border: none; background: transparent; padding: 0; }
  table { border-collapse: collapse; margin: 12px 0; }
  th, td { border: 1px solid ${border}; padding: 6px 12px; text-align: left; }
  th { background: ${surface}; color: ${txStrong}; }
  .task-glyph { display: inline-block; margin-right: 6px; color: ${ac}; }
  .hljs-keyword, .hljs-selector-tag, .hljs-built_in { color: ${synK}; }
  .hljs-string, .hljs-attr, .hljs-attribute { color: ${synS}; }
  .hljs-title, .hljs-function, .hljs-section { color: ${synF}; }
  .hljs-comment, .hljs-quote { color: ${synC}; font-style: italic; }
  .hljs-number, .hljs-literal { color: ${synN}; }
  .hljs-type, .hljs-class { color: ${synT}; }
</style>
</head>
<body>${bodyHtml}</body>
</html>`;
}

/** Live GFM + syntax-highlighted Markdown preview strictly sanitized via DOMPurify inside a zero-privilege sandboxed iframe. */
export function MarkdownPreview({ title, content, onClose }: MarkdownPreviewProps) {
  const { resolvedTheme } = useTheme();
  const isLarge = content.length > VIRTUAL_THRESHOLD_CHARS;
  const [renderedContent, setRenderedContent] = useState(content);

  useEffect(() => {
    if (!isLarge) {
      setRenderedContent(content);
      return;
    }
    const timer = window.setTimeout(() => {
      setRenderedContent(content);
    }, 180);
    return () => window.clearTimeout(timer);
  }, [content, isLarge]);

  const activeContent = isLarge ? renderedContent : content;
  const totalLines = useMemo(
    () => (isLarge ? splitMarkdownIntoChunks(activeContent).totalLines : 0),
    [activeContent, isLarge],
  );

  const srcDoc = useMemo(() => {
    const bounded =
      activeContent.length > MAX_PREVIEW_RENDER_CHARS
        ? `${activeContent.slice(0, MAX_PREVIEW_RENDER_CHARS)}\n\n> Preview truncated at 250,000 characters for responsiveness.`
        : activeContent;
    const sanitized = sanitizeMarkdownHtml(bounded);
    return buildSandboxedDocument(sanitized, resolvedTheme);
  }, [activeContent, resolvedTheme]);

  return (
    <section className={styles.container} aria-label="Markdown preview">
      <div className={styles.header}>
        <div className={styles.titleGroup}>
          <Badge tone="accent">Preview</Badge>
          <span>{title}</span>
          {isLarge ? (
            <span className={styles.metaTag}>{totalLines.toLocaleString()} lines</span>
          ) : null}
        </div>
        <IconButton icon="close" size="sm" label="Close preview" onPress={onClose} />
      </div>
      <iframe
        title={`${title} markdown preview`}
        sandbox=""
        srcDoc={srcDoc}
        className={styles.sandboxFrame}
      />
    </section>
  );
}
