export interface CommandDefinition {
  id: string;
  title: string;
  group: string;
  defaultShortcut: string | null;
  keywords?: readonly string[];
}

export const COMMAND_REGISTRY: readonly CommandDefinition[] = [
  // FILE
  { id: 'file.new', title: 'File: New File', group: 'FILE', defaultShortcut: 'Ctrl+N', keywords: ['create', 'tab', 'untitled'] },
  { id: 'file.open', title: 'File: Open File…', group: 'FILE', defaultShortcut: 'Ctrl+O', keywords: ['browse', 'disk'] },
  { id: 'file.openFolder', title: 'File: Open Folder…', group: 'FILE', defaultShortcut: null, keywords: ['workspace', 'project', 'tree'] },
  { id: 'file.save', title: 'File: Save', group: 'FILE', defaultShortcut: 'Ctrl+S', keywords: ['write'] },
  { id: 'file.saveAs', title: 'File: Save As…', group: 'FILE', defaultShortcut: 'Ctrl+Shift+S' },
  { id: 'file.closeTab', title: 'File: Close Tab', group: 'FILE', defaultShortcut: 'Ctrl+W' },
  { id: 'file.exportHtml', title: 'File: Export as HTML', group: 'FILE', defaultShortcut: null },

  // EDIT
  { id: 'edit.undo', title: 'Edit: Undo', group: 'EDIT', defaultShortcut: 'Ctrl+Z' },
  { id: 'edit.redo', title: 'Edit: Redo', group: 'EDIT', defaultShortcut: 'Ctrl+Y' },
  { id: 'edit.duplicateLine', title: 'Edit: Duplicate Line', group: 'EDIT', defaultShortcut: 'Ctrl+D' },
  { id: 'edit.deleteLine', title: 'Edit: Delete Line', group: 'EDIT', defaultShortcut: 'Ctrl+Shift+K' },
  { id: 'edit.moveLineUp', title: 'Edit: Move Line Up', group: 'EDIT', defaultShortcut: 'Alt+ArrowUp' },
  { id: 'edit.moveLineDown', title: 'Edit: Move Line Down', group: 'EDIT', defaultShortcut: 'Alt+ArrowDown' },

  // LINE OPERATIONS
  { id: 'line.sortAsc', title: 'Sort Lines Ascending', group: 'LINE OPERATIONS', defaultShortcut: 'F9', keywords: ['alpha', 'order'] },
  { id: 'line.sortDesc', title: 'Sort Lines Descending', group: 'LINE OPERATIONS', defaultShortcut: 'Shift+F9' },
  { id: 'line.sortNumeric', title: 'Sort Lines Numerically', group: 'LINE OPERATIONS', defaultShortcut: null },
  { id: 'line.removeDuplicates', title: 'Remove Duplicate Lines', group: 'LINE OPERATIONS', defaultShortcut: 'Ctrl+Alt+D', keywords: ['unique', 'dedupe'] },
  { id: 'line.removeEmpty', title: 'Remove Empty Lines', group: 'LINE OPERATIONS', defaultShortcut: null },
  { id: 'line.trimTrailing', title: 'Trim Trailing Whitespace', group: 'LINE OPERATIONS', defaultShortcut: null },

  // TEXT TOOLS
  { id: 'tools.upper', title: 'Convert Case: UPPERCASE', group: 'TEXT TOOLS', defaultShortcut: null },
  { id: 'tools.lower', title: 'Convert Case: lowercase', group: 'TEXT TOOLS', defaultShortcut: null },
  { id: 'tools.camel', title: 'Convert Case: camelCase', group: 'TEXT TOOLS', defaultShortcut: null },
  { id: 'tools.snake', title: 'Convert Case: snake_case', group: 'TEXT TOOLS', defaultShortcut: null },
  { id: 'tools.kebab', title: 'Convert Case: kebab-case', group: 'TEXT TOOLS', defaultShortcut: null },
  { id: 'tools.pascal', title: 'Convert Case: PascalCase', group: 'TEXT TOOLS', defaultShortcut: null },
  { id: 'tools.base64Encode', title: 'Base64 Encode Selection', group: 'TEXT TOOLS', defaultShortcut: null },
  { id: 'tools.base64Decode', title: 'Base64 Decode Selection', group: 'TEXT TOOLS', defaultShortcut: null },
  { id: 'tools.urlEncode', title: 'URL Encode Selection', group: 'TEXT TOOLS', defaultShortcut: null },
  { id: 'tools.urlDecode', title: 'URL Decode Selection', group: 'TEXT TOOLS', defaultShortcut: null },
  { id: 'tools.jsonPretty', title: 'Format JSON', group: 'TEXT TOOLS', defaultShortcut: null, keywords: ['prettier', 'beautify'] },
  { id: 'tools.jsonMinify', title: 'Minify JSON', group: 'TEXT TOOLS', defaultShortcut: null },
  { id: 'tools.xmlPretty', title: 'Format XML / HTML', group: 'TEXT TOOLS', defaultShortcut: null },
  { id: 'tools.hashMd5', title: 'Insert MD5 Hash', group: 'TEXT TOOLS', defaultShortcut: null },
  { id: 'tools.hashSha1', title: 'Insert SHA-1 Hash', group: 'TEXT TOOLS', defaultShortcut: null },
  { id: 'tools.hashSha256', title: 'Insert SHA-256 Hash', group: 'TEXT TOOLS', defaultShortcut: null },
  { id: 'tools.insertTimestamp', title: 'Insert ISO Timestamp', group: 'TEXT TOOLS', defaultShortcut: null },

  // SEARCH & NAVIGATION
  { id: 'search.find', title: 'Search: Find in File', group: 'SEARCH', defaultShortcut: 'Ctrl+F' },
  { id: 'search.replace', title: 'Search: Find & Replace', group: 'SEARCH', defaultShortcut: 'Ctrl+H' },
  { id: 'search.findInFiles', title: 'Search: Find in Files', group: 'SEARCH', defaultShortcut: 'Ctrl+Shift+F' },
  { id: 'search.findNext', title: 'Search: Find Next Match', group: 'SEARCH', defaultShortcut: 'F3' },
  { id: 'search.findPrev', title: 'Search: Find Previous Match', group: 'SEARCH', defaultShortcut: 'Shift+F3' },
  { id: 'navigation.quickOpen', title: 'Quick Open File…', group: 'NAVIGATION', defaultShortcut: 'Ctrl+P', keywords: ['file', 'jump', 'fuzzy', 'workspace'] },
  { id: 'navigation.gotoLine', title: 'Go to Line…', group: 'NAVIGATION', defaultShortcut: 'Ctrl+G' },
  { id: 'navigation.toggleBookmark', title: 'Toggle Line Bookmark', group: 'NAVIGATION', defaultShortcut: 'Ctrl+F2' },

  // EMMET
  { id: 'emmet.expand', title: 'Emmet: Expand Abbreviation', group: 'EMMET', defaultShortcut: 'Ctrl+E', keywords: ['html', 'css', 'jsx', 'snippet'] },
  { id: 'emmet.enterMode', title: 'Emmet: Enter Abbreviation Mode', group: 'EMMET', defaultShortcut: 'Alt+E', keywords: ['interactive', 'preview'] },
  { id: 'emmet.wrap', title: 'Emmet: Wrap with Abbreviation…', group: 'EMMET', defaultShortcut: null, keywords: ['wrap', 'tag', 'surround'] },
  { id: 'emmet.balanceOut', title: 'Emmet: Balance (Outward)', group: 'EMMET', defaultShortcut: null, keywords: ['select', 'tag'] },
  { id: 'emmet.splitJoinTag', title: 'Emmet: Split / Join Tag', group: 'EMMET', defaultShortcut: null },
  { id: 'emmet.removeTag', title: 'Emmet: Remove Tag', group: 'EMMET', defaultShortcut: null },
  { id: 'emmet.matchPair', title: 'Emmet: Go to Matching Tag Pair', group: 'EMMET', defaultShortcut: null },
  { id: 'emmet.evaluateMath', title: 'Emmet: Evaluate Math Expression', group: 'EMMET', defaultShortcut: null },

  // VIEW
  { id: 'view.commandPalette', title: 'Command Palette', group: 'VIEW', defaultShortcut: 'Ctrl+Shift+P', keywords: ['actions'] },
  { id: 'view.toggleSidebar', title: 'View: Toggle Sidebar', group: 'VIEW', defaultShortcut: 'Ctrl+B' },
  { id: 'view.toggleWrap', title: 'View: Toggle Word Wrap', group: 'VIEW', defaultShortcut: 'Alt+Z' },
  { id: 'view.toggleWhitespace', title: 'View: Toggle Whitespace Symbols', group: 'VIEW', defaultShortcut: null },
  { id: 'view.toggleMinimap', title: 'View: Toggle Minimap', group: 'VIEW', defaultShortcut: null },
  { id: 'view.toggleHistory', title: 'View: Toggle Undo History Panel', group: 'VIEW', defaultShortcut: null },
  { id: 'view.zoomIn', title: 'View: Zoom In', group: 'VIEW', defaultShortcut: 'Ctrl+=' },
  { id: 'view.zoomOut', title: 'View: Zoom Out', group: 'VIEW', defaultShortcut: 'Ctrl+-' },
  { id: 'view.zoomReset', title: 'View: Reset Zoom', group: 'VIEW', defaultShortcut: 'Ctrl+0' },
  { id: 'view.splitRight', title: 'View: Split Right', group: 'VIEW', defaultShortcut: 'Ctrl+\\', keywords: ['group', 'side by side'] },
  { id: 'view.splitDown', title: 'View: Split Down', group: 'VIEW', defaultShortcut: null, keywords: ['horizontal', 'group'] },
  { id: 'view.cloneTabSplit', title: 'View: Clone Document in Split', group: 'VIEW', defaultShortcut: null },
  { id: 'view.closeSplit', title: 'View: Close Split Group', group: 'VIEW', defaultShortcut: null },
  { id: 'diff.compareSaved', title: 'Compare Active File with Saved', group: 'DIFF', defaultShortcut: null, keywords: ['diff', 'disk', 'changes'] },
  { id: 'diff.compareTabs', title: 'Compare Active & Split Tabs', group: 'DIFF', defaultShortcut: null, keywords: ['diff', 'compare'] },

  // TERMINAL, PREVIEW, HEX & PLUGINS
  { id: 'view.toggleTerminal', title: 'View: Toggle Terminal', group: 'VIEW', defaultShortcut: 'Ctrl+`', keywords: ['shell', 'pty', 'console'] },
  { id: 'view.toggleMarkdownPreview', title: 'View: Toggle Markdown Preview', group: 'VIEW', defaultShortcut: 'Ctrl+Shift+V', keywords: ['md', 'render'] },
  { id: 'view.toggleHexViewer', title: 'View: Toggle Hex Viewer', group: 'VIEW', defaultShortcut: null, keywords: ['binary', 'bytes'] },
  { id: 'plugin.wordStats', title: 'Plugin: Word Count & Reading Time', group: 'PLUGINS', defaultShortcut: null, keywords: ['stats', 'worker'] },
  { id: 'plugin.reverseLines', title: 'Plugin: Reverse Lines in Selection', group: 'PLUGINS', defaultShortcut: null, keywords: ['reverse', 'worker'] },

  // SETTINGS
  { id: 'settings.open', title: 'Preferences: Open Settings', group: 'SETTINGS', defaultShortcut: 'Ctrl+,', keywords: ['config', 'preferences', 'theme'] },
  { id: 'settings.openKeybindings', title: 'Preferences: Open Keyboard Shortcuts', group: 'SETTINGS', defaultShortcut: 'Ctrl+/', keywords: ['hotkey', 'keymap', 'shortcuts'] },
  { id: 'settings.openJson', title: 'Preferences: Open settings.json', group: 'SETTINGS', defaultShortcut: null, keywords: ['raw', 'config'] },
];

export const DEFAULT_KEYBINDING_MAP: Record<string, string> = Object.fromEntries(
  COMMAND_REGISTRY.filter((c): c is CommandDefinition & { defaultShortcut: string } =>
    Boolean(c.defaultShortcut),
  ).map((c) => [c.id, c.defaultShortcut]),
);
