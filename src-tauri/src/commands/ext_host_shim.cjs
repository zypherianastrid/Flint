'use strict';

const fs = require('fs');
const path = require('path');
const Module = require('module');
const readline = require('readline');

function emitEvent(event, payload) {
  process.stdout.write(JSON.stringify({ type: 'event', event, payload }) + '\n');
}

function respond(id, result, error) {
  const msg = error ? { type: 'response', id, error: String(error) } : { type: 'response', id, result: result ?? null };
  process.stdout.write(JSON.stringify(msg) + '\n');
}

class Disposable {
  constructor(callOnDispose) {
    this._callOnDispose = typeof callOnDispose === 'function' ? callOnDispose : () => {};
    this._disposed = false;
  }
  dispose() {
    if (!this._disposed) {
      this._disposed = true;
      try {
        this._callOnDispose();
      } catch (_) {}
    }
  }
  static from(...disposables) {
    return new Disposable(() => {
      for (const d of disposables) {
        if (d && typeof d.dispose === 'function') d.dispose();
      }
    });
  }
}

class EventEmitter {
  constructor() {
    this._listeners = new Set();
    this.event = (listener, thisArgs, disposables) => {
      const bound = thisArgs ? listener.bind(thisArgs) : listener;
      this._listeners.add(bound);
      const disp = new Disposable(() => this._listeners.delete(bound));
      if (Array.isArray(disposables)) disposables.push(disp);
      return disp;
    };
  }
  fire(data) {
    for (const fn of this._listeners) {
      try {
        fn(data);
      } catch (err) {
        emitEvent('log', { extensionId: 'host', message: 'Listener error: ' + String(err) });
      }
    }
  }
  dispose() {
    this._listeners.clear();
  }
}

class CancellationTokenSource {
  constructor() {
    this._emitter = new EventEmitter();
    this.token = {
      isCancellationRequested: false,
      onCancellationRequested: this._emitter.event,
    };
  }
  cancel() {
    if (!this.token.isCancellationRequested) {
      this.token.isCancellationRequested = true;
      this._emitter.fire();
    }
  }
  dispose() {
    this._emitter.dispose();
  }
}

class Uri {
  constructor(scheme, authority, fsPath, query = '', fragment = '') {
    this.scheme = scheme || 'file';
    this.authority = authority || '';
    this.path = fsPath.replace(/\\/g, '/');
    this.fsPath = fsPath;
    this.query = query;
    this.fragment = fragment;
  }
  with(change) {
    return new Uri(
      change.scheme ?? this.scheme,
      change.authority ?? this.authority,
      change.path ?? this.fsPath,
      change.query ?? this.query,
      change.fragment ?? this.fragment,
    );
  }
  toString() {
    if (this.scheme === 'file') {
      const p = this.path.startsWith('/') ? this.path : '/' + this.path;
      return 'file://' + p;
    }
    return `${this.scheme}://${this.authority}${this.path}`;
  }
  static file(p) {
    return new Uri('file', '', path.resolve(p));
  }
  static parse(value) {
    if (!value) return new Uri('file', '', '');
    if (value.startsWith('file://')) {
      let rest = value.slice(7);
      if (process.platform === 'win32' && rest.startsWith('/') && /^\/[A-Za-z]:/.test(rest)) {
        rest = rest.slice(1);
      }
      return new Uri('file', '', rest.replace(/\//g, path.sep));
    }
    const idx = value.indexOf('://');
    if (idx > 0) {
      return new Uri(value.slice(0, idx), '', value.slice(idx + 3));
    }
    return new Uri('file', '', value);
  }
  static joinPath(base, ...segments) {
    return Uri.file(path.join(base.fsPath || base.path, ...segments));
  }
}

class Position {
  constructor(line, character) {
    this.line = Math.max(0, Number(line) || 0);
    this.character = Math.max(0, Number(character) || 0);
  }
  isBefore(other) {
    return this.line < other.line || (this.line === other.line && this.character < other.character);
  }
  isEqual(other) {
    return this.line === other.line && this.character === other.character;
  }
  translate(lineDelta = 0, characterDelta = 0) {
    return new Position(this.line + lineDelta, this.character + characterDelta);
  }
  with(line = this.line, character = this.character) {
    return new Position(line, character);
  }
}

class Range {
  constructor(startOrLine, startCharOrEnd, endLine, endChar) {
    if (typeof startOrLine === 'number') {
      this.start = new Position(startOrLine, startCharOrEnd);
      this.end = new Position(endLine, endChar);
    } else {
      this.start = startOrLine instanceof Position ? startOrLine : new Position(startOrLine.line, startOrLine.character);
      this.end = startCharOrEnd instanceof Position ? startCharOrEnd : new Position(startCharOrEnd.line, startCharOrEnd.character);
    }
  }
  get isEmpty() {
    return this.start.isEqual(this.end);
  }
}

class Selection extends Range {
  constructor(anchorLine, anchorChar, activeLine, activeChar) {
    if (typeof anchorLine === 'number') {
      super(anchorLine, anchorChar, activeLine, activeChar);
      this.anchor = new Position(anchorLine, anchorChar);
      this.active = new Position(activeLine, activeChar);
    } else {
      super(anchorLine, anchorChar);
      this.anchor = anchorLine;
      this.active = anchorChar;
    }
  }
}

class Location {
  constructor(uri, rangeOrPos) {
    this.uri = uri;
    this.range = rangeOrPos instanceof Range ? rangeOrPos : new Range(rangeOrPos, rangeOrPos);
  }
}

class TextEdit {
  constructor(range, newText) {
    this.range = range;
    this.newText = newText;
  }
  static replace(range, newText) {
    return new TextEdit(range, newText);
  }
  static insert(position, newText) {
    return new TextEdit(new Range(position, position), newText);
  }
  static delete(range) {
    return new TextEdit(range, '');
  }
}

class WorkspaceEdit {
  constructor() {
    this._edits = new Map();
  }
  replace(uri, range, newText) {
    const k = uri.toString();
    const list = this._edits.get(k) || [];
    list.push(TextEdit.replace(range, newText));
    this._edits.set(k, list);
  }
  insert(uri, position, newText) {
    const k = uri.toString();
    const list = this._edits.get(k) || [];
    list.push(TextEdit.insert(position, newText));
    this._edits.set(k, list);
  }
  delete(uri, range) {
    const k = uri.toString();
    const list = this._edits.get(k) || [];
    list.push(TextEdit.delete(range));
    this._edits.set(k, list);
  }
  entries() {
    return Array.from(this._edits.entries()).map(([u, list]) => [Uri.parse(u), list]);
  }
}

class MarkdownString {
  constructor(value = '') {
    this.value = value;
    this.isTrusted = false;
  }
  appendText(v) {
    this.value += v;
    return this;
  }
  appendMarkdown(v) {
    this.value += v;
    return this;
  }
}

class Hover {
  constructor(contents, range) {
    this.contents = Array.isArray(contents) ? contents : [contents];
    this.range = range;
  }
}

class CompletionItem {
  constructor(label, kind) {
    this.label = label;
    this.kind = kind;
  }
}

class CompletionList {
  constructor(items = [], isIncomplete = false) {
    this.items = items;
    this.isIncomplete = isIncomplete;
  }
}

class Diagnostic {
  constructor(range, message, severity = 0) {
    this.range = range;
    this.message = message;
    this.severity = severity;
  }
}

class ThemeIcon {
  constructor(id) {
    this.id = id;
  }
}

class TreeItem {
  constructor(label, collapsibleState = 0) {
    this.label = label;
    this.collapsibleState = collapsibleState;
  }
}

const DiagnosticSeverity = { Error: 0, Warning: 1, Information: 2, Hint: 3 };
const CompletionItemKind = { Text: 0, Method: 1, Function: 2, Constructor: 3, Field: 4, Variable: 5, Class: 6, Interface: 7, Module: 8, Property: 9, Keyword: 13, Snippet: 14 };
const StatusBarAlignment = { Left: 1, Right: 2 };
const ViewColumn = { Active: -1, Beside: -2, One: 1, Two: 2, Three: 3 };
const TreeItemCollapsibleState = { None: 0, Collapsed: 1, Expanded: 2 };
const ConfigurationTarget = { Global: 1, Workspace: 2, WorkspaceFolder: 3 };
const EndOfLine = { LF: 1, CRLF: 2 };

// Live state shared across shim
const state = {
  workspaceRoot: '',
  documents: new Map(),
  activeUri: null,
  commands: new Map(),
  completionProviders: [],
  formattingProviders: [],
  hoverProviders: [],
  diagnosticCollections: new Map(),
  activatedExtensions: new Map(),
  configStore: {},
  webviewCounter: 0,
};

function createTextDocument(uriStr, languageId, text, version = 1) {
  const uri = Uri.parse(uriStr);
  const getLines = () => String(text ?? '').split(/\r?\n/);
  return {
    uri,
    fileName: uri.fsPath,
    isUntitled: uri.scheme !== 'file',
    languageId: languageId || 'plaintext',
    version,
    isDirty: false,
    eol: text.includes('\r\n') ? EndOfLine.CRLF : EndOfLine.LF,
    get lineCount() {
      return getLines().length;
    },
    getText(range) {
      if (!range) return text;
      const lines = getLines();
      const sLine = Math.max(0, Math.min(lines.length - 1, range.start.line));
      const eLine = Math.max(sLine, Math.min(lines.length - 1, range.end.line));
      if (sLine === eLine) {
        return (lines[sLine] || '').slice(range.start.character, range.end.character);
      }
      const out = [(lines[sLine] || '').slice(range.start.character)];
      for (let i = sLine + 1; i < eLine; i++) out.push(lines[i] || '');
      out.push((lines[eLine] || '').slice(0, range.end.character));
      return out.join('\n');
    },
    lineAt(lineOrPos) {
      const idx = typeof lineOrPos === 'number' ? lineOrPos : lineOrPos.line;
      const lines = getLines();
      const lineStr = lines[Math.max(0, Math.min(lines.length - 1, idx))] || '';
      return {
        lineNumber: idx,
        text: lineStr,
        range: new Range(idx, 0, idx, lineStr.length),
        isEmptyOrWhitespace: lineStr.trim().length === 0,
      };
    },
    positionAt(offset) {
      const upTo = text.slice(0, Math.max(0, offset));
      const lines = upTo.split('\n');
      return new Position(lines.length - 1, lines[lines.length - 1].length);
    },
    offsetAt(pos) {
      const lines = getLines();
      let total = 0;
      for (let i = 0; i < Math.min(pos.line, lines.length); i++) {
        total += lines[i].length + 1;
      }
      return total + pos.character;
    },
    save: async () => true,
  };
}

function createTextEditor(doc) {
  return {
    document: doc,
    selection: new Selection(0, 0, 0, 0),
    selections: [new Selection(0, 0, 0, 0)],
    viewColumn: ViewColumn.One,
    edit: async (callback) => {
      const edits = [];
      const builder = {
        replace: (range, val) => edits.push(TextEdit.replace(range, val)),
        insert: (pos, val) => edits.push(TextEdit.insert(pos, val)),
        delete: (range) => edits.push(TextEdit.delete(range)),
      };
      callback(builder);
      if (edits.length > 0) {
        applyTextEditsToDoc(doc.uri.toString(), edits);
      }
      return true;
    },
  };
}

function applyTextEditsToDoc(uriStr, edits) {
  const doc = state.documents.get(uriStr);
  if (!doc) return;
  let current = doc.getText();
  // Apply from end to start
  const sorted = [...edits].sort((a, b) => b.range.start.line - a.range.start.line || b.range.start.character - a.range.start.character);
  for (const ed of sorted) {
    const startOff = doc.offsetAt(ed.range.start);
    const endOff = doc.offsetAt(ed.range.end);
    current = current.slice(0, startOff) + ed.newText + current.slice(endOff);
  }
  const nextDoc = createTextDocument(uriStr, doc.languageId, current, doc.version + 1);
  state.documents.set(uriStr, nextDoc);
  emitEvent('edit', { uri: uriStr, newText: current });
}

const onDidOpenDoc = new EventEmitter();
const onDidChangeDoc = new EventEmitter();
const onDidCloseDoc = new EventEmitter();
const onDidSaveDoc = new EventEmitter();
const onDidChangeActiveEditor = new EventEmitter();
const onDidChangeConfig = new EventEmitter();

function mapSeverityLabel(sev) {
  if (sev === 0 || sev === 'Error') return 'error';
  if (sev === 1 || sev === 'Warning') return 'warning';
  return 'info';
}

function createVscodeApi(extensionId = 'flint-host') {
  return {
    version: '1.95.0',
    Uri,
    Position,
    Range,
    Selection,
    Location,
    TextEdit,
    WorkspaceEdit,
    MarkdownString,
    Hover,
    CompletionItem,
    CompletionList,
    CompletionItemKind,
    Diagnostic,
    DiagnosticSeverity,
    StatusBarAlignment,
    ViewColumn,
    ThemeIcon,
    TreeItem,
    TreeItemCollapsibleState,
    ConfigurationTarget,
    EndOfLine,
    Disposable,
    EventEmitter,
    CancellationTokenSource,
    env: {
      appName: 'Flint',
      appRoot: process.cwd(),
      appHost: 'desktop',
      language: 'en',
      uriScheme: 'flint',
      clipboard: {
        readText: async () => '',
        writeText: async () => {},
      },
      openExternal: async () => true,
    },
    commands: {
      registerCommand(commandId, callback, thisArg) {
        const fn = thisArg ? callback.bind(thisArg) : callback;
        state.commands.set(commandId, fn);
        return new Disposable(() => state.commands.delete(commandId));
      },
      registerTextEditorCommand(commandId, callback, thisArg) {
        return this.registerCommand(commandId, (...args) => {
          const doc = state.activeUri ? state.documents.get(state.activeUri) : null;
          if (!doc) return undefined;
          const editor = createTextEditor(doc);
          return callback.apply(thisArg, [editor, { replace: () => {}, insert: () => {}, delete: () => {} }, ...args]);
        });
      },
      async executeCommand(commandId, ...args) {
        const fn = state.commands.get(commandId);
        if (!fn) return undefined;
        return await fn(...args);
      },
      async getCommands() {
        return Array.from(state.commands.keys());
      },
    },
    window: {
      get activeTextEditor() {
        const doc = state.activeUri ? state.documents.get(state.activeUri) : null;
        return doc ? createTextEditor(doc) : undefined;
      },
      get visibleTextEditors() {
        const ed = this.activeTextEditor;
        return ed ? [ed] : [];
      },
      onDidChangeActiveTextEditor: onDidChangeActiveEditor.event,
      showInformationMessage: async (msg, ...items) => {
        emitEvent('message', { level: 'info', message: String(msg), extensionId });
        return items[0];
      },
      showWarningMessage: async (msg, ...items) => {
        emitEvent('message', { level: 'warning', message: String(msg), extensionId });
        return items[0];
      },
      showErrorMessage: async (msg, ...items) => {
        emitEvent('message', { level: 'danger', message: String(msg), extensionId });
        return items[0];
      },
      showQuickPick: async (items) => {
        const arr = await Promise.resolve(items);
        return Array.isArray(arr) ? arr[0] : undefined;
      },
      showInputBox: async (opts) => (opts && opts.value) || '',
      createOutputChannel(name) {
        return {
          name,
          append: (v) => emitEvent('log', { extensionId, message: `[${name}] ${v}` }),
          appendLine: (v) => emitEvent('log', { extensionId, message: `[${name}] ${v}` }),
          clear: () => {},
          show: () => {},
          hide: () => {},
          dispose: () => {},
        };
      },
      createStatusBarItem(alignment = StatusBarAlignment.Left, priority = 0) {
        const id = `sb_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
        const item = {
          alignment,
          priority,
          text: '',
          tooltip: '',
          command: undefined,
          show: () => emitEvent('statusBar', { id, text: item.text, tooltip: item.tooltip, command: item.command, visible: true }),
          hide: () => emitEvent('statusBar', { id, text: item.text, visible: false }),
          dispose: () => emitEvent('statusBar', { id, visible: false }),
        };
        return item;
      },
      createWebviewPanel(viewType, title, _showOptions, _options) {
        const id = `wv_${++state.webviewCounter}`;
        let htmlContent = '';
        const msgEmitter = new EventEmitter();
        const disposeEmitter = new EventEmitter();
        const panel = {
          viewType,
          title,
          webview: {
            get html() {
              return htmlContent;
            },
            set html(val) {
              htmlContent = String(val);
              emitEvent('webview', { id, viewType, title: panel.title, html: htmlContent });
            },
            onDidReceiveMessage: msgEmitter.event,
            postMessage: async () => true,
            asWebviewUri: (u) => u,
          },
          reveal: () => emitEvent('webview', { id, viewType, title: panel.title, html: htmlContent }),
          onDidDispose: disposeEmitter.event,
          dispose: () => disposeEmitter.fire(),
        };
        return panel;
      },
      withProgress: async (_options, task) => task({ report: () => {} }, new CancellationTokenSource().token),
      registerTreeDataProvider: () => new Disposable(),
      createTreeView: () => ({ dispose: () => {} }),
    },
    workspace: {
      get workspaceFolders() {
        if (!state.workspaceRoot) return undefined;
        const uri = Uri.file(state.workspaceRoot);
        return [{ uri, name: path.basename(state.workspaceRoot) || 'workspace', index: 0 }];
      },
      get textDocuments() {
        return Array.from(state.documents.values());
      },
      onDidOpenTextDocument: onDidOpenDoc.event,
      onDidChangeTextDocument: onDidChangeDoc.event,
      onDidCloseTextDocument: onDidCloseDoc.event,
      onDidSaveTextDocument: onDidSaveDoc.event,
      onDidChangeConfiguration: onDidChangeConfig.event,
      async openTextDocument(uriOrPath) {
        const key = typeof uriOrPath === 'string' ? Uri.file(uriOrPath).toString() : uriOrPath.toString();
        if (state.documents.has(key)) return state.documents.get(key);
        const fsPath = Uri.parse(key).fsPath;
        const content = fs.existsSync(fsPath) ? fs.readFileSync(fsPath, 'utf8') : '';
        const doc = createTextDocument(key, 'plaintext', content, 1);
        state.documents.set(key, doc);
        return doc;
      },
      getConfiguration(section) {
        const prefix = section ? `${section}.` : '';
        return {
          get: (key, defaultVal) => {
            const full = `${prefix}${key}`;
            return Object.prototype.hasOwnProperty.call(state.configStore, full) ? state.configStore[full] : defaultVal;
          },
          has: (key) => Object.prototype.hasOwnProperty.call(state.configStore, `${prefix}${key}`),
          update: async (key, value) => {
            state.configStore[`${prefix}${key}`] = value;
            onDidChangeConfig.fire({ affectsConfiguration: (s) => s.startsWith(section || '') });
          },
        };
      },
      async applyEdit(wsEdit) {
        for (const [uri, edits] of wsEdit.entries()) {
          applyTextEditsToDoc(uri.toString(), edits);
        }
        return true;
      },
      findFiles: async () => [],
      fs: {
        readFile: async (uri) => fs.promises.readFile(uri.fsPath),
        writeFile: async (uri, content) => fs.promises.writeFile(uri.fsPath, content),
        stat: async (uri) => {
          const st = await fs.promises.stat(uri.fsPath);
          return { type: st.isDirectory() ? 2 : 1, ctime: st.ctimeMs, mtime: st.mtimeMs, size: st.size };
        },
        readDirectory: async (uri) => {
          const entries = await fs.promises.readdir(uri.fsPath, { withFileTypes: true });
          return entries.map((e) => [e.name, e.isDirectory() ? 2 : 1]);
        },
      },
    },
    languages: {
      createDiagnosticCollection(name = 'vscode') {
        const map = new Map();
        const collection = {
          name,
          set(uri, diagnostics) {
            const key = uri.toString();
            const list = Array.isArray(diagnostics)
              ? diagnostics.map((d) => ({
                  start_line: d.range ? d.range.start.line : 0,
                  start_col: d.range ? d.range.start.character : 0,
                  end_line: d.range ? d.range.end.line : 0,
                  end_col: d.range ? d.range.end.character : 1,
                  severity: mapSeverityLabel(d.severity),
                  message: String(d.message || ''),
                  source: name,
                }))
              : [];
            map.set(key, list);
            emitEvent('diagnostics', { uri: key, diagnostics: list });
          },
          delete(uri) {
            const key = uri.toString();
            map.delete(key);
            emitEvent('diagnostics', { uri: key, diagnostics: [] });
          },
          clear() {
            for (const key of map.keys()) {
              emitEvent('diagnostics', { uri: key, diagnostics: [] });
            }
            map.clear();
          },
          dispose() {
            this.clear();
          },
        };
        state.diagnosticCollections.set(name, collection);
        return collection;
      },
      registerCompletionItemProvider(selector, provider) {
        const entry = { selector, provider };
        state.completionProviders.push(entry);
        return new Disposable(() => {
          state.completionProviders = state.completionProviders.filter((x) => x !== entry);
        });
      },
      registerDocumentFormattingEditProvider(selector, provider) {
        const entry = { selector, provider };
        state.formattingProviders.push(entry);
        return new Disposable(() => {
          state.formattingProviders = state.formattingProviders.filter((x) => x !== entry);
        });
      },
      registerHoverProvider(selector, provider) {
        const entry = { selector, provider };
        state.hoverProviders.push(entry);
        return new Disposable(() => {
          state.hoverProviders = state.hoverProviders.filter((x) => x !== entry);
        });
      },
      getLanguages: async () => ['plaintext', 'typescript', 'javascript', 'json', 'rust', 'python', 'markdown'],
    },
  };
}

// Intercept require('vscode') globally for loaded CommonJS extensions
const sharedVscodeApi = createVscodeApi('flint-host');
const originalLoad = Module._load;
Module._load = function flintModuleLoader(request, parent, isMain) {
  if (request === 'vscode') {
    return sharedVscodeApi;
  }
  return originalLoad.apply(this, arguments);
};

function matchesSelector(selector, doc) {
  if (!selector) return true;
  if (typeof selector === 'string') return selector === '*' || selector === doc.languageId;
  if (Array.isArray(selector)) return selector.some((s) => matchesSelector(s, doc));
  if (typeof selector === 'object' && selector.language) {
    return selector.language === '*' || selector.language === doc.languageId;
  }
  return true;
}

function createMemento() {
  const store = new Map();
  return {
    keys: () => Array.from(store.keys()),
    get: (k, def) => (store.has(k) ? store.get(k) : def),
    update: async (k, v) => {
      if (v === undefined) store.delete(k);
      else store.set(k, v);
    },
  };
}

async function handleRpc(req) {
  const { id, method, params } = req;
  try {
    if (method === 'ping') {
      return respond(id, { ok: true, nodeVersion: process.version });
    }
    if (method === 'setWorkspace') {
      state.workspaceRoot = (params && params.workspaceRoot) || '';
      return respond(id, { ok: true });
    }
    if (method === 'activateExtension') {
      const { extensionId, installDir, mainPath } = params;
      if (state.activatedExtensions.has(extensionId)) {
        return respond(id, {
          extensionId,
          commands: Array.from(state.commands.keys()),
        });
      }
      const absMain = path.resolve(installDir, mainPath);
      if (!fs.existsSync(absMain)) {
        return respond(id, null, `Extension entry file not found: ${absMain}`);
      }
      const context = {
        subscriptions: [],
        extensionPath: path.dirname(absMain),
        extensionUri: Uri.file(path.dirname(absMain)),
        globalState: createMemento(),
        workspaceState: createMemento(),
        storageUri: Uri.file(path.join(installDir, '.storage')),
        globalStorageUri: Uri.file(path.join(installDir, '.globalStorage')),
        asAbsolutePath: (rel) => path.join(path.dirname(absMain), rel),
        secrets: { get: async () => undefined, store: async () => {}, delete: async () => {} },
      };
      const extMod = require(absMain);
      let exportsVal = null;
      if (extMod && typeof extMod.activate === 'function') {
        exportsVal = await Promise.resolve(extMod.activate(context));
      }
      state.activatedExtensions.set(extensionId, { context, module: extMod, exportsVal });
      emitEvent('log', { extensionId, message: `Activated sidecar extension (${path.basename(absMain)})` });
      return respond(id, {
        extensionId,
        commands: Array.from(state.commands.keys()),
      });
    }
    if (method === 'executeCommand') {
      const { commandId, args } = params;
      const fn = state.commands.get(commandId);
      if (!fn) {
        return respond(id, null, `Command not registered in extension host: ${commandId}`);
      }
      const res = await Promise.resolve(fn(...(Array.isArray(args) ? args : [])));
      return respond(id, res ?? { ok: true });
    }
    if (method === 'syncDocument') {
      const { uri, languageId, text, version } = params;
      const prev = state.documents.get(uri);
      const nextDoc = createTextDocument(uri, languageId, text || '', version || 1);
      state.documents.set(uri, nextDoc);
      const wasActive = state.activeUri === uri;
      state.activeUri = uri;
      if (!prev) onDidOpenDoc.fire(nextDoc);
      else onDidChangeDoc.fire({ document: nextDoc, contentChanges: [{ text }] });
      if (!wasActive) onDidChangeActiveEditor.fire(createTextEditor(nextDoc));
      return respond(id, { ok: true });
    }
    if (method === 'provideCompletions') {
      const { uri, line, character } = params;
      const doc = state.documents.get(uri);
      if (!doc) return respond(id, []);
      const pos = new Position(line, character);
      const token = new CancellationTokenSource().token;
      const out = [];
      for (const p of state.completionProviders) {
        if (!matchesSelector(p.selector, doc)) continue;
        const res = await Promise.resolve(p.provider.provideCompletionItems(doc, pos, token, {}));
        const items = Array.isArray(res) ? res : (res && Array.isArray(res.items) ? res.items : []);
        for (const it of items.slice(0, 40)) {
          out.push({
            label: typeof it.label === 'string' ? it.label : (it.label && it.label.label) || '',
            detail: it.detail || null,
            kind: 'function',
            insert_text: typeof it.insertText === 'string' ? it.insertText : null,
            documentation: typeof it.documentation === 'string' ? it.documentation : (it.documentation && it.documentation.value) || null,
          });
        }
      }
      return respond(id, out);
    }
    if (method === 'formatDocument') {
      const { uri, tabSize, insertSpaces } = params;
      const doc = state.documents.get(uri);
      if (!doc) return respond(id, []);
      const token = new CancellationTokenSource().token;
      for (const p of state.formattingProviders) {
        if (!matchesSelector(p.selector, doc)) continue;
        const edits = await Promise.resolve(p.provider.provideDocumentFormattingEdits(doc, { tabSize: tabSize || 2, insertSpaces: insertSpaces !== false }, token));
        if (Array.isArray(edits) && edits.length > 0) {
          return respond(
            id,
            edits.map((e) => ({
              start_line: e.range.start.line,
              start_col: e.range.start.character,
              end_line: e.range.end.line,
              end_col: e.range.end.character,
              new_text: e.newText,
            })),
          );
        }
      }
      return respond(id, []);
    }
    if (method === 'shutdown') {
      for (const ext of state.activatedExtensions.values()) {
        if (ext.module && typeof ext.module.deactivate === 'function') {
          try {
            await Promise.resolve(ext.module.deactivate());
          } catch (_) {}
        }
      }
      respond(id, { ok: true });
      process.exit(0);
    }
    return respond(id, null, `Unknown extension host method: ${method}`);
  } catch (err) {
    return respond(id, null, err && err.stack ? err.stack : String(err));
  }
}

const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
rl.on('line', (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  let req;
  try {
    req = JSON.parse(trimmed);
  } catch (err) {
    emitEvent('log', { extensionId: 'host', message: 'Invalid JSON RPC line: ' + String(err) });
    return;
  }
  void handleRpc(req);
});

emitEvent('ready', { pid: process.pid, nodeVersion: process.version });
