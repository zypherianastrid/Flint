import type { EditorState } from '@codemirror/state';
import { syntaxTree } from '@codemirror/language';
import { isJsonLanguage, isMarkdownLanguage, normalizeLanguageId } from './languages';

type SyntaxNode = ReturnType<ReturnType<typeof syntaxTree>['resolveInner']>;

export interface SymbolCrumb {
  label: string;
  kind: 'heading' | 'class' | 'function' | 'tag' | 'key' | 'rule';
  line: number;
}

const CODE_SYMBOL_PARENTS = new Set([
  'ClassDeclaration',
  'ClassDefinition',
  'InterfaceDeclaration',
  'FunctionDeclaration',
  'FunctionDefinition',
  'MethodDeclaration',
  'MethodDefinition',
  'FunctionItem',
  'StructItem',
  'EnumItem',
  'ImplItem',
  'TypeAliasDeclaration',
]);

const IDENT_CHILD_NAMES = [
  'VariableDefinition',
  'PropertyDefinition',
  'TypeDefinition',
  'Identifier',
  'TypeIdentifier',
  'FieldIdentifier',
];

function nodeText(state: EditorState, node: SyntaxNode): string {
  return state.sliceDoc(node.from, node.to).trim();
}

function lineOf(state: EditorState, pos: number): number {
  const safe = Math.max(0, Math.min(state.doc.length, pos));
  return state.doc.lineAt(safe).number;
}

function extractMarkdownHeadingCrumbs(state: EditorState, cursorLine: number): SymbolCrumb[] {
  const stack: Array<{ level: number; crumb: SymbolCrumb }> = [];
  const limit = Math.min(cursorLine, state.doc.lines, 4000);
  let inFence = false;

  for (let ln = 1; ln <= limit; ln++) {
    const text = state.doc.line(ln).text;
    const trimmed = text.trimStart();
    if (trimmed.startsWith('```') || trimmed.startsWith('~~~')) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    const match = trimmed.match(/^(#{1,6})\s+(.+?)\s*#*$/);
    if (!match) continue;
    const level = match[1]!.length;
    const title = match[2]!.trim();
    while (stack.length > 0 && stack[stack.length - 1]!.level >= level) {
      stack.pop();
    }
    stack.push({
      level,
      crumb: {
        label: `${'#'.repeat(level)} ${title}`,
        kind: 'heading',
        line: ln,
      },
    });
  }
  return stack.map((item) => item.crumb);
}

/** Extracts active hierarchy symbols (headings, JSON keys, HTML tags, CSS rules, functions/classes) at `pos`. */
export function extractSymbolBreadcrumbs(
  state: EditorState,
  pos: number,
  languageId: string,
): SymbolCrumb[] {
  const norm = normalizeLanguageId(languageId);
  const safePos = Math.max(0, Math.min(state.doc.length, pos));
  const cursorLine = lineOf(state, safePos);

  if (isMarkdownLanguage(norm)) {
    return extractMarkdownHeadingCrumbs(state, cursorLine);
  }

  const tree = syntaxTree(state);
  const crumbs: SymbolCrumb[] = [];
  const isJson = isJsonLanguage(norm);

  for (let node: SyntaxNode | null = tree.resolveInner(safePos, -1); node; node = node.parent) {
    if (isJson && node.name === 'Property') {
      const keyNode = node.getChild('PropertyName');
      if (keyNode) {
        const cleanKey = nodeText(state, keyNode).replace(/^["']|["']$/g, '');
        if (cleanKey) {
          crumbs.unshift({ label: cleanKey, kind: 'key', line: lineOf(state, node.from) });
        }
      }
      continue;
    }

    if (node.name === 'Element') {
      const openTag = node.getChild('OpenTag') ?? node.getChild('SelfClosingTag');
      const tagName = openTag?.getChild('TagName');
      if (tagName) {
        const name = nodeText(state, tagName);
        if (name) {
          crumbs.unshift({ label: `<${name}>`, kind: 'tag', line: lineOf(state, node.from) });
        }
      }
      continue;
    }

    if (node.name === 'RuleSet') {
      const firstChild = node.firstChild;
      if (firstChild) {
        const selectorText = nodeText(state, firstChild).replace(/\s+/g, ' ').slice(0, 48);
        if (selectorText) {
          crumbs.unshift({ label: selectorText, kind: 'rule', line: lineOf(state, node.from) });
        }
      }
      continue;
    }

    if (CODE_SYMBOL_PARENTS.has(node.name)) {
      let ident: SyntaxNode | null = null;
      for (const childType of IDENT_CHILD_NAMES) {
        ident = node.getChild(childType);
        if (ident) break;
      }
      if (ident) {
        const name = nodeText(state, ident);
        const isCallable =
          node.name.includes('Function') || node.name.includes('Method');
        crumbs.unshift({
          label: isCallable ? `${name}()` : name,
          kind: isCallable ? 'function' : 'class',
          line: lineOf(state, node.from),
        });
      }
    }
  }

  return crumbs;
}
