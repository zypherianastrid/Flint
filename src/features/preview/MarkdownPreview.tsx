import React from 'react';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeHighlight from 'rehype-highlight';
import { Badge, IconButton, ScrollArea } from '../../ui';
import styles from './MarkdownPreview.module.css';

export interface MarkdownPreviewProps {
  title: string;
  content: string;
  onClose: () => void;
}

// [OPTIMASI-#3] Block javascript:/vbscript:/unsafe data URIs in Markdown previews.
function safeMarkdownUrlTransform(url: string): string {
  const trimmed = url.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('#') || trimmed.startsWith('/') || trimmed.startsWith('./') || trimmed.startsWith('../')) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed, 'https://notepadpeak.invalid');
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:' || parsed.protocol === 'mailto:') {
      return trimmed;
    }
    return '';
  } catch {
    return '';
  }
}

/** Live GFM + syntax-highlighted Markdown preview wrapped with custom zero-native task glyphs. */
export function MarkdownPreview({ title, content, onClose }: MarkdownPreviewProps) {
  return (
    <section className={styles.container} aria-label="Markdown preview">
      <div className={styles.header}>
        <div className={styles.titleGroup}>
          <Badge tone="accent">Preview</Badge>
          <span>{title}</span>
        </div>
        <IconButton icon="close" size="sm" label="Close preview" onPress={onClose} />
      </div>
      <ScrollArea style={{ flex: 1 }}>
        <div className={styles.body}>
          <Markdown
            remarkPlugins={[remarkGfm]}
            rehypePlugins={[rehypeHighlight]}
            urlTransform={safeMarkdownUrlTransform}
            components={{
              input: (props: React.InputHTMLAttributes<HTMLInputElement>) => (
                <span className={styles.taskGlyph} aria-hidden="true">
                  {props.checked ? '☑' : '☐'}
                </span>
              ),
              a: ({ href, children }) => (
                <a href={href || '#'} target="_blank" rel="noopener noreferrer">
                  {children}
                </a>
              ),
            }}
          >
            {content}
          </Markdown>
        </div>
      </ScrollArea>
    </section>
  );
}
