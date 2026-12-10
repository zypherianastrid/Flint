import { useEffect, useMemo, useRef, useState } from 'react';
import { EditorState, Text } from '@codemirror/state';
import { EditorView, lineNumbers } from '@codemirror/view';
import { Chunk, MergeView, unifiedMergeView } from '@codemirror/merge';
import { useTheme } from '../../themes';
import { buildFlintCmTheme } from '../editor/cmTheme';
import { Badge, Button, IconButton, RadioGroup, Select } from '../../ui';
import { pickAndOpenFile } from '../../core/ipc/fileService';
import { fetchGitHeadContent } from '../../core/ipc/workspaceService';
import styles from './DiffViewer.module.css';

export type DiffMode = 'side_by_side' | 'inline';

export interface DiffTabCandidate {
  id: string;
  title: string;
  path: string | null;
  content: string;
  savedContent: string;
}

export interface DiffViewerProps {
  leftLabel: string;
  rightLabel: string;
  leftText: string;
  rightText: string;
  fontSize?: number;
  availableTabs?: readonly DiffTabCandidate[];
  activeFilePath?: string | null;
  onClose: () => void;
}

/** Side-by-side and inline diff view powered by @codemirror/merge with source pickers. */
export function DiffViewer({
  leftLabel,
  rightLabel,
  leftText,
  rightText,
  fontSize = 13,
  availableTabs = [],
  activeFilePath = null,
  onClose,
}: DiffViewerProps) {
  const { resolvedTheme } = useTheme();
  const [mode, setMode] = useState<DiffMode>('side_by_side');
  const [leftSource, setLeftSource] = useState({ label: leftLabel, text: leftText });
  const [rightSource, setRightSource] = useState({ label: rightLabel, text: rightText });
  const [gitStatusNote, setGitStatusNote] = useState<string | null>(null);
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setLeftSource({ label: leftLabel, text: leftText });
    setRightSource({ label: rightLabel, text: rightText });
    setGitStatusNote(null);
  }, [leftLabel, leftText, rightLabel, rightText]);

  const tabOptions = useMemo(() => {
    const opts = [{ value: '__initial_left', label: leftLabel }];
    for (const tab of availableTabs) {
      opts.push({ value: `tab:${tab.id}`, label: tab.title });
      opts.push({ value: `saved:${tab.id}`, label: `${tab.title} (saved)` });
    }
    return opts;
  }, [availableTabs, leftLabel]);

  const changeCount = useMemo(
    () =>
      Chunk.build(
        Text.of(leftSource.text.split('\n')),
        Text.of(rightSource.text.split('\n')),
      ).length,
    [leftSource.text, rightSource.text],
  );

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    host.innerHTML = '';

    const baseExtensions = [
      lineNumbers(),
      EditorState.readOnly.of(true),
      EditorView.editable.of(false),
      buildFlintCmTheme(fontSize, resolvedTheme !== 'light'),
    ];

    if (mode === 'side_by_side') {
      const mv = new MergeView({
        parent: host,
        a: {
          doc: leftSource.text,
          extensions: baseExtensions,
        },
        b: {
          doc: rightSource.text,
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
        doc: rightSource.text,
        extensions: [
          ...baseExtensions,
          unifiedMergeView({
            original: leftSource.text,
            highlightChanges: true,
            gutter: true,
            mergeControls: false,
          }),
        ],
      }),
    });
    return () => view.destroy();
  }, [leftSource.text, rightSource.text, mode, resolvedTheme, fontSize]);

  const applySelection = (val: string, side: 'left' | 'right') => {
    const setter = side === 'left' ? setLeftSource : setRightSource;
    if (val === '__initial_left') {
      setter({ label: leftLabel, text: leftText });
      return;
    }
    if (val.startsWith('tab:')) {
      const tab = availableTabs.find((t) => t.id === val.slice(4));
      if (tab) setter({ label: tab.title, text: tab.content });
      return;
    }
    if (val.startsWith('saved:')) {
      const tab = availableTabs.find((t) => t.id === val.slice(6));
      if (tab) setter({ label: `${tab.title} (saved)`, text: tab.savedContent });
    }
  };

  const handleLoadGitHead = async () => {
    if (!activeFilePath) {
      setGitStatusNote('Save file inside a Git repository to compare with HEAD');
      return;
    }
    const head = await fetchGitHeadContent(activeFilePath);
    if (head === null) {
      setGitStatusNote('No committed Git HEAD revision found for this file');
      return;
    }
    setGitStatusNote(null);
    setLeftSource({ label: `${leftLabel.replace(/ \(saved\)$/, '')} (HEAD)`, text: head });
  };

  const handlePickDiskFile = async () => {
    const res = await pickAndOpenFile().catch(() => null);
    if (!res || res.is_binary) return;
    const name = res.path.split(/[\\/]/).pop() || res.path;
    setGitStatusNote(null);
    setLeftSource({ label: `${name} (disk)`, text: res.content });
  };

  return (
    <section className={styles.wrapper} aria-label="Diff viewer">
      <div className={styles.header}>
        <span>Compare</span>
        {availableTabs.length > 0 ? (
          <Select
            label="Left diff source"
            showLabel={false}
            value="__initial_left"
            options={tabOptions}
            onChange={(val) => applySelection(val, 'left')}
          />
        ) : (
          <Badge>{leftSource.label}</Badge>
        )}
        <span style={{ color: 'var(--mu)' }}>↔</span>
        {availableTabs.length > 0 ? (
          <Select
            label="Right diff source"
            showLabel={false}
            value={`tab:${availableTabs.find((t) => t.title === rightSource.label)?.id ?? ''}`}
            options={[
              { value: `tab:${availableTabs.find((t) => t.title === rightSource.label)?.id ?? ''}`, label: rightSource.label },
              ...availableTabs.map((t) => ({ value: `tab:${t.id}`, label: t.title })),
            ].filter((opt, idx, arr) => arr.findIndex((o) => o.value === opt.value) === idx)}
            onChange={(val) => applySelection(val, 'right')}
          />
        ) : (
          <Badge>{rightSource.label}</Badge>
        )}
        <Button size="sm" leftIcon="git-branch" onPress={() => void handleLoadGitHead()}>
          Git HEAD
        </Button>
        <Button size="sm" leftIcon="folder-open" onPress={() => void handlePickDiskFile()}>
          Browse file…
        </Button>
        {gitStatusNote ? <span className={styles.statusNote}>{gitStatusNote}</span> : null}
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
