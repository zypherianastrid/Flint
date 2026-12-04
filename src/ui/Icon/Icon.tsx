import React from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Bookmark,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clipboard,
  Code2,
  Columns2,
  Command,
  Copy,
  FilePlus2,
  FileText,
  Folder,
  FolderOpen,
  GitBranch,
  Info,
  Maximize2,
  Minus,
  Moon,
  MoreHorizontal,
  PanelBottom,
  PanelLeft,
  Pencil,
  Plus,
  Redo2,
  Save,
  Scissors,
  Search,
  Settings,
  Sparkles,
  Sun,
  Terminal,
  Trash2,
  Undo2,
  X,
  type LucideProps,
} from 'lucide-react';

const ICON_MAP = {
  'file-plus': FilePlus2,
  file: FileText,
  folder: Folder,
  'folder-open': FolderOpen,
  save: Save,
  undo: Undo2,
  redo: Redo2,
  search: Search,
  columns: Columns2,
  code: Code2,
  'chevron-right': ChevronRight,
  'chevron-down': ChevronDown,
  close: X,
  minimize: Minus,
  maximize: Maximize2,
  plus: Plus,
  more: MoreHorizontal,
  check: Check,
  'git-branch': GitBranch,
  command: Command,
  settings: Settings,
  alert: AlertCircle,
  warning: AlertTriangle,
  info: Info,
  success: CheckCircle2,
  trash: Trash2,
  edit: Pencil,
  copy: Copy,
  scissors: Scissors,
  clipboard: Clipboard,
  bookmark: Bookmark,
  terminal: Terminal,
  'panel-bottom': PanelBottom,
  'panel-left': PanelLeft,
  sun: Sun,
  moon: Moon,
  sparkles: Sparkles,
  'arrow-up': ArrowUp,
  'arrow-down': ArrowDown,
  minus: Minus,
} as const;

export type IconName = keyof typeof ICON_MAP;

export interface IconProps {
  name: IconName;
  size?: number;
  className?: string;
  style?: React.CSSProperties;
  strokeWidth?: number;
}

/** Uniform 1.5px stroke icon wrapper backed by lucide-react. */
export function Icon({ name, size = 16, className, style, strokeWidth = 1.5 }: IconProps) {
  const Component = ICON_MAP[name] as React.ComponentType<LucideProps>;
  return (
    <Component
      size={size}
      strokeWidth={strokeWidth}
      className={className}
      style={{ flexShrink: 0, ...style }}
      aria-hidden="true"
    />
  );
}
