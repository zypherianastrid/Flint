import { useState } from 'react';
import clsx from 'clsx';
import { Icon } from '../Icon/Icon';
import { IconButton } from '../IconButton/IconButton';
import { Kbd } from '../Kbd/Kbd';
import { TextInputPrimitive } from '../TextField/TextInputPrimitive';
import styles from './SearchField.module.css';

export interface SearchFieldProps {
  label?: string;
  value?: string;
  defaultValue?: string;
  placeholder?: string;
  shortcutHint?: string;
  showIcon?: boolean;
  isDisabled?: boolean;
  onChange?: (value: string) => void;
  onSubmit?: (value: string) => void;
  className?: string;
}

/** Search input matching Main.dc.html Explorer filter and Find widget styling. */
export function SearchField({
  label = 'Search',
  value: controlledValue,
  defaultValue = '',
  placeholder = 'Search…',
  shortcutHint,
  showIcon = true,
  isDisabled = false,
  onChange,
  onSubmit,
  className,
}: SearchFieldProps) {
  const [uncontrolledValue, setUncontrolledValue] = useState(defaultValue);
  const currentValue = controlledValue !== undefined ? controlledValue : uncontrolledValue;

  const update = (next: string) => {
    if (controlledValue === undefined) {
      setUncontrolledValue(next);
    }
    onChange?.(next);
  };

  return (
    <div className={clsx(styles.searchBox, className)}>
      {showIcon ? <Icon name="search" size={14} style={{ color: 'var(--tx-dim)' }} /> : null}
      <TextInputPrimitive
        value={currentValue}
        placeholder={placeholder}
        ariaLabel={label}
        isDisabled={isDisabled}
        onChange={update}
        onEnter={(val) => onSubmit?.(val)}
        onEscape={() => update('')}
      />
      {currentValue.length > 0 ? (
        <IconButton icon="close" label="Clear search" size="sm" onPress={() => update('')} />
      ) : shortcutHint ? (
        <Kbd size="sm">{shortcutHint}</Kbd>
      ) : null}
    </div>
  );
}
