import React, { memo, useEffect, useMemo, useRef, useState } from 'react';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeHighlight from 'rehype-highlight';
import { useVirtualizer } from '@tanstack/react-virtual';
import { Badge, IconButton, ScrollArea } from '../../ui';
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

// [OPTIMASI-#3] Block javascript:/vbscript:/unsafe data URIs in Markdown previews.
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
    <span className={styles.taskGlyph} aria-hidden="true">
      {props.checked ? '☑' : '☐'}
    </span>
  ),
  a: ({ href, children }: { href?: string; children?: React.ReactNode }) => (
    <a href={href || '#'} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  ),
};

const MemoMarkdownChunk = memo(function MemoMarkdownChunk({ text }: { text: string }) {
  return (
    <Markdown
      remarkPlugins={REMARK_PLUGINS}
      rehypePlugins={REHYPE_PLUGINS}
      urlTransform={safeMarkdownUrlTransform}
      components={MD_COMPONENTS}
    >
      {text}
    </Markdown>
  );
});

function VirtualizedMarkdownBody({
  content,
  chunks,
}: {
  content: string;
  chunks: readonly MarkdownChunkDesc[];
}) {
  const scrollRef = useRef<HTMLDivElement>(null);

  const virtualizer = useVirtualizer({
    count: chunks.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: (index) => Math.max(120, (chunks[index]?.lineCount ?? TARGET_CHUNK_LINES) * 26),
    overscan: 2,
    initialRect: { width: 520, height: 640 },
  });

  const virtualItems = virtualizer.getVirtualItems();

  return (
    <div ref={scrollRef} className={styles.virtualScroll}>
      <div
        className={styles.body}
        style={{
          height: virtualizer.getTotalSize(),
          position: 'relative',
          paddingTop: 0,
          paddingBottom: 0,
        }}
      >
        {virtualItems.map((vRow) => {
          const chunk = chunks[vRow.index];
          if (!chunk) return null;
          return (
            <div
              key={`${vRow.index}-${chunk.start}`}
              data-index={vRow.index}
              ref={virtualizer.measureElement}
              style={{
                position: 'absolute',
                top: 0,
                left: 28,
                right: 28,
                transform: `translateY(${vRow.start}px)`,
                paddingTop: vRow.index === 0 ? 20 : 0,
                paddingBottom: vRow.index === chunks.length - 1 ? 24 : 0,
              }}
            >
              <MemoMarkdownChunk text={content.slice(chunk.start, chunk.end)} />
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** Live GFM + syntax-highlighted Markdown preview with chunked virtualization for 100k-1M+ line buffers. */
export function MarkdownPreview({ title, content, onClose }: MarkdownPreviewProps) {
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
  const chunked = useMemo(
    () => (isLarge ? splitMarkdownIntoChunks(activeContent) : null),
    [activeContent, isLarge],
  );

  return (
    <section className={styles.container} aria-label="Markdown preview">
      <div className={styles.header}>
        <div className={styles.titleGroup}>
          <Badge tone="accent">Preview</Badge>
          <span>{title}</span>
          {chunked ? (
            <span className={styles.metaTag}>{chunked.totalLines.toLocaleString()} lines</span>
          ) : null}
        </div>
        <IconButton icon="close" size="sm" label="Close preview" onPress={onClose} />
      </div>
      {chunked ? (
        <VirtualizedMarkdownBody content={activeContent} chunks={chunked.chunks} />
      ) : (
        <ScrollArea style={{ flex: 1 }}>
          <div className={styles.body}>
            <MemoMarkdownChunk text={activeContent} />
          </div>
        </ScrollArea>
      )}
    </section>
  );
}
