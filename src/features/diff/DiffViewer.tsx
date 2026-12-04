import { useEffect, useMemo, useRef, useState } from 'react';
import { EditorState, Text } from '@codemirror/state';
import { EditorView, lineNumbers } from '@codemirror/view';
import { Chunk, MergeView, unifiedMergeView } from '@codemirror/merge';
import { useTheme } from '../../themes';
import { buildNotepadPeakCmTheme } from '../editor/cmTheme';
import { Badge, IconButton, RadioGroup } from '../../ui';
import styles from './DiffViewer.module.css';

export type DiffMode = 'side_by_side' | 'inline';

export interface DiffViewerProps {
  leftLabel: string;
  rightLabel: string;
  leftText: string;
  rightText: string;
  fontSize?: number;
  onClose: () => void;
}

/** Side-by-side and inline diff view powered by @codemirror/merge matching Diff.dc.html. */
export function DiffViewer({
  leftLabel,
  rightLabel,
  leftText,
  rightText,
  fontSize = 13,
  onClose,
}: DiffViewerProps) {
  const { resolvedTheme } = useTheme();
  const [mode, setMode] = useState<DiffMode>('side_by_side');
  const hostRef = useRef<HTMLDivElement>(null);

  const changeCount = useMemo(
    () => Chunk.build(Text.of(leftText.split('\n')), Text.of(rightText.split('\n'))).length,
    [leftText, rightText],
  );

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    host.innerHTML = '';

    const baseExtensions = [
      lineNumbers(),
      EditorState.readOnly.of(true),
      EditorView.editable.of(false),
      buildNotepadPeakCmTheme(fontSize, resolvedTheme !== 'light'),
    ];

    if (mode === 'side_by_side') {
      const mv = new MergeView({
        parent: host,
        a: {
          doc: leftText,
          extensions: baseExtensions,
        },
        b: {
          doc: rightText,
          extensions: baseExtensions,
        },
        gutter: true,
        highlightChanges: true,
      });
      return () => mv.destroy();
    }

    const view = new EditorView({
      parent: host,
      state: EditorState.create({
        doc: rightText,
        extensions: [
          ...baseExtensions,
          unifiedMergeView({
            original: leftText,
            highlightChanges: true,
            gutter: true,
            mergeControls: false,
          }),
        ],
      }),
    });
    return () => view.destroy();
  }, [leftText, rightText, mode, resolvedTheme, fontSize]);

  return (
    <section className={styles.wrapper} aria-label="Diff viewer">
      <div className={styles.header}>
        <span>Compare</span>
        <Badge>{leftLabel}</Badge>
        <span style={{ color: 'var(--mu)' }}>↔</span>
        <Badge>{rightLabel}</Badge>
        <span className={styles.spacer} />
        <RadioGroup
          label="Diff layout"
          variant="segmented"
          value={mode}
          onChange={(val) => setMode(val as DiffMode)}
          options={[
            { value: 'side_by_side', label: 'Side by side' },
            { value: 'inline', label: 'Inline' },
          ]}
        />
        <span className={styles.changeCount}>
          {changeCount} {changeCount === 1 ? 'change' : 'changes'}
        </span>
        <IconButton icon="close" size="sm" label="Close diff view" onPress={onClose} />
      </div>
      <div ref={hostRef} className={styles.mergeHost} data-testid="diff-merge-host" />
    </section>
  );
}
