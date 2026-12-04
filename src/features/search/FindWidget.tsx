import React from 'react';
import { Badge, Button, IconButton, Menu, Popover, Presence, TextInputPrimitive } from '../../ui';
import { useSearchStore } from '../../stores/searchStore';
import styles from './FindWidget.module.css';

export interface FindWidgetProps {
  isOpen: boolean;
  matchCount: number;
  activeIndex: number;
  patternError?: string | null;
  onNext: () => void;
  onPrev: () => void;
  onReplace: () => void;
  onReplaceAll: () => void;
  onClose: () => void;
}

function ToggleChip({
  label,
  text,
  active,
  onToggle,
}: {
  label: string;
  text: string;
  active: boolean;
  onToggle: () => void;
}) {
  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={`${label}: ${text}`}
      aria-pressed={active}
      className={styles.chipBtn}
      onClick={onToggle}
      onKeyDown={(e: React.KeyboardEvent<HTMLDivElement>) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onToggle();
        }
      }}
    >
      <span aria-hidden="true">
        <Badge tone={active ? 'subtleAccent' : 'default'}>{text}</Badge>
      </span>
    </div>
  );
}

/** Floating non-blocking Find & Replace widget matching Main.dc.html. */
export function FindWidget({
  isOpen,
  matchCount,
  activeIndex,
  patternError,
  onNext,
  onPrev,
  onReplace,
  onReplaceAll,
  onClose,
}: FindWidgetProps) {
  const {
    query,
    replacement,
    replaceExpanded,
    matchCase,
    regex,
    wholeWord,
    multiline,
    extendedEscapes,
    preserveCase,
    markAll,
    history,
    setQuery,
    setReplacement,
    setFindOpen,
    toggleFlag,
    pushHistory,
  } = useSearchStore();

  const countLabel =
    !query
      ? '0 of 0'
      : matchCount === 0
        ? 'No results'
        : `${Math.min(activeIndex + 1, matchCount)} of ${matchCount}`;

  return (
    <Presence present={isOpen} variant="slideDown" duration="fast">
      <div className={styles.widget} role="region" aria-label="Find and Replace">
        <div className={styles.row}>
          <IconButton
            icon={replaceExpanded ? 'chevron-down' : 'chevron-right'}
            size="sm"
            label="Toggle replace"
            isActive={replaceExpanded}
            onPress={() => setFindOpen(true, !replaceExpanded)}
          />
          <div className={styles.inputBox}>
            <TextInputPrimitive
              value={query}
              onChange={setQuery}
              placeholder="Find…"
              ariaLabel="Find query"
              autoFocus={isOpen}
              onEnter={() => {
                pushHistory(query);
                onNext();
              }}
              onEscape={onClose}
            />
          </div>
          {history.length > 0 ? (
            <Popover
              placement="bottom-start"
              trigger={<IconButton icon="more" size="sm" label="Search history" />}
              content={
                <Menu
                  ariaLabel="Search history"
                  items={history.slice(0, 8).map((q) => ({
                    id: `hist-${q}`,
                    label: q,
                    onSelect: () => setQuery(q),
                  }))}
                />
              }
            />
          ) : null}
          <span className={styles.count}>{countLabel}</span>
          <ToggleChip label="Match case" text="Aa" active={matchCase} onToggle={() => toggleFlag('matchCase')} />
          <ToggleChip label="Use regex" text=".*" active={regex} onToggle={() => toggleFlag('regex')} />
          <ToggleChip label="Whole word" text="\b" active={wholeWord} onToggle={() => toggleFlag('wholeWord')} />
          <ToggleChip label="Extended escapes" text="\n" active={extendedEscapes} onToggle={() => toggleFlag('extendedEscapes')} />
          <ToggleChip label="Multiline" text="ML" active={multiline} onToggle={() => toggleFlag('multiline')} />
          <ToggleChip label="Mark all" text="Mark" active={markAll} onToggle={() => toggleFlag('markAll')} />
          <IconButton icon="arrow-up" size="sm" label="Previous match" onPress={onPrev} />
          <IconButton icon="arrow-down" size="sm" label="Next match" onPress={onNext} />
          <IconButton icon="close" size="sm" label="Close find widget" onPress={onClose} />
        </div>

        {patternError ? <div className={styles.errorText}>{patternError}</div> : null}

        <Presence present={replaceExpanded} variant="collapse" duration="fast">
          <div className={styles.row}>
            <span className={styles.replaceIndent} />
            <div className={`${styles.inputBox} ${styles.inputBoxSecondary}`}>
              <TextInputPrimitive
                value={replacement}
                onChange={setReplacement}
                placeholder="Replace…"
                ariaLabel="Replace text"
                onEnter={onReplace}
                onEscape={onClose}
              />
            </div>
            <ToggleChip
              label="Preserve case"
              text="ab"
              active={preserveCase}
              onToggle={() => toggleFlag('preserveCase')}
            />
            <Button size="sm" onPress={onReplace} isDisabled={matchCount === 0}>
              Replace
            </Button>
            <Button size="sm" variant="primary" onPress={onReplaceAll} isDisabled={matchCount === 0}>
              Replace All
            </Button>
          </div>
        </Presence>
      </div>
    </Presence>
  );
}
