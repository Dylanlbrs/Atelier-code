import type {
  ExecutionStep,
  PythonExecutionResult,
  PythonGuiSession,
  PythonGuiSnapshot,
  PythonInputPrompt,
  PythonOutputEntry,
  TkCanvasItem,
  TkWidgetKind,
  TkWidgetNode,
  TracedVariable,
  TranslatedError,
} from '../types/studio';
import { translateErrorToFrench } from './errorTranslator';

// ============================================================================
// Pure TypeScript Python Interpreter & Step-by-Step Tracer
// Supports beginner-to-intermediate Python syntax with zero external deps.
// ============================================================================

interface PyNone {
  kind: 'none';
}
interface PyBool {
  kind: 'bool';
  value: boolean;
}
interface PyNum {
  kind: 'int' | 'float';
  value: number;
}
interface PyStr {
  kind: 'str';
  value: string;
}
interface PyList {
  kind: 'list';
  items: PyValue[];
}
interface PyTuple {
  kind: 'tuple';
  items: PyValue[];
}
interface PyDict {
  kind: 'dict';
  entries: Map<string, { key: PyValue; value: PyValue }>;
}
interface PyFunction {
  kind: 'function';
  name: string;
  params: { name: string; defaultExpr?: ExprNode }[];
  body: StmtNode[];
  closure: EnvFrame;
  line: number;
  moduleFile?: string;
  sourceLines?: string[];
}
interface PyBuiltin {
  kind: 'builtin';
  name: string;
}
interface PyMethod {
  kind: 'method';
  target: PyValue;
  name: string;
}
interface PyClass {
  kind: 'class';
  name: string;
  base?: PyClass;
  methods: Map<string, PyFunction>;
  classAttrs: Map<string, PyValue>;
  line: number;
}
interface PyInstance {
  kind: 'instance';
  cls: PyClass;
  attrs: Map<string, PyValue>;
}
interface PyBoundMethod {
  kind: 'bound_method';
  instance: PyInstance;
  fn: PyFunction;
}
interface PySuperProxy {
  kind: 'super';
  instance: PyInstance;
  startClass: PyClass;
}
interface PyModule {
  kind: 'module';
  name: string;
  attrs: Map<string, PyValue>;
}
interface PyNativeFunc {
  kind: 'native_func';
  name: string;
  fn: (args: PyValue[], kwargs: Map<string, PyValue>, line: number) => PyValue;
}
interface PyExceptionVal {
  kind: 'exception';
  errorType: string;
  message: string;
}

type PyValue =
  | PyNone
  | PyBool
  | PyNum
  | PyStr
  | PyList
  | PyTuple
  | PyDict
  | PyFunction
  | PyBuiltin
  | PyMethod
  | PyClass
  | PyInstance
  | PyBoundMethod
  | PySuperProxy
  | PyModule
  | PyNativeFunc
  | PyExceptionVal;

const PY_NONE: PyNone = { kind: 'none' };

class PyRuntimeError extends Error {
  line?: number;
  errorType: string;
  errorDetail: string;
  moduleFile?: string;
  constructor(message: string, line?: number, moduleFile?: string) {
    super(message);
    this.line = line;
    this.moduleFile = moduleFile;
    const colonIdx = message.indexOf(':');
    if (colonIdx !== -1 && /^[A-Za-z_][A-Za-z0-9_]*$/.test(message.slice(0, colonIdx).trim())) {
      this.errorType = message.slice(0, colonIdx).trim();
      this.errorDetail = message.slice(colonIdx + 1).trim();
    } else {
      this.errorType = 'Exception';
      this.errorDetail = message;
    }
  }
}

class ReturnSignal {
  value: PyValue;
  constructor(value: PyValue) {
    this.value = value;
  }
}
class BreakSignal {}
class ContinueSignal {}

// --- Formatting helpers ---

function pyTypeLabel(val: PyValue): string {
  switch (val.kind) {
    case 'int':
      return 'int (entier)';
    case 'float':
      return 'float (décimal)';
    case 'str':
      return 'str (texte)';
    case 'bool':
      return 'bool (booléen)';
    case 'none':
      return 'NoneType';
    case 'list':
      return `list (${val.items.length})`;
    case 'tuple':
      return `tuple (${val.items.length})`;
    case 'dict':
      return `dict (${val.entries.size})`;
    case 'function':
      return 'fonction';
    case 'builtin':
    case 'native_func':
      return 'fonction intégrée';
    case 'method':
    case 'bound_method':
      return 'méthode';
    case 'class':
      return `classe ${val.name}`;
    case 'instance':
      return `objet ${val.cls.name}`;
    case 'super':
      return 'super()';
    case 'module':
      return `module ${val.name}`;
    case 'exception':
      return val.errorType;
  }
}

export function pyRepr(val: PyValue, forPrint = false): string {
  switch (val.kind) {
    case 'none':
      return 'None';
    case 'bool':
      return val.value ? 'True' : 'False';
    case 'int':
      return String(Math.trunc(val.value));
    case 'float': {
      const s = String(val.value);
      return s.includes('.') || s.includes('e') ? s : `${s}.0`;
    }
    case 'str':
      return forPrint ? val.value : `'${val.value.replace(/'/g, "\\'")}'`;
    case 'list':
      return `[${val.items.map((x) => pyRepr(x, false)).join(', ')}]`;
    case 'tuple':
      if (val.items.length === 1) return `(${pyRepr(val.items[0], false)},)`;
      return `(${val.items.map((x) => pyRepr(x, false)).join(', ')})`;
    case 'dict': {
      const pairs = Array.from(val.entries.values()).map(
        (e) => `${pyRepr(e.key, false)}: ${pyRepr(e.value, false)}`
      );
      return `{${pairs.join(', ')}}`;
    }
    case 'function':
      return `<function ${val.name}>`;
    case 'builtin':
    case 'native_func':
      return `<built-in function ${val.name}>`;
    case 'method':
      return `<method ${val.name}>`;
    case 'bound_method':
      return `<bound method ${val.instance.cls.name}.${val.fn.name}>`;
    case 'class':
      return `<class '${val.name}'>`;
    case 'instance': {
      const tkRepr = val.attrs.get('__tk_repr__');
      if (tkRepr && tkRepr.kind === 'str') return tkRepr.value;
      const entries = Array.from(val.attrs.entries())
        .filter(([k, v]) => !k.startsWith('__') && v.kind !== 'native_func')
        .slice(0, 6)
        .map(([k, v]) => `${k}=${pyRepr(v, false)}`);
      return `${val.cls.name}(${entries.join(', ')})`;
    }
    case 'super':
      return `<super: ${val.startClass.name}>`;
    case 'module':
      return `<module '${val.name}'>`;
    case 'exception':
      return forPrint ? val.message : `${val.errorType}('${val.message}')`;
  }
}

function isTruthy(val: PyValue): boolean {
  switch (val.kind) {
    case 'none':
      return false;
    case 'bool':
      return val.value;
    case 'int':
    case 'float':
      return val.value !== 0;
    case 'str':
      return val.value.length > 0;
    case 'list':
    case 'tuple':
      return val.items.length > 0;
    case 'dict':
      return val.entries.size > 0;
    default:
      return true;
  }
}

function pyEquals(a: PyValue, b: PyValue): boolean {
  if ((a.kind === 'int' || a.kind === 'float' || a.kind === 'bool') &&
      (b.kind === 'int' || b.kind === 'float' || b.kind === 'bool')) {
    const av = a.kind === 'bool' ? (a.value ? 1 : 0) : a.value;
    const bv = b.kind === 'bool' ? (b.value ? 1 : 0) : b.value;
    return av === bv;
  }
  if (a.kind !== b.kind) return false;
  switch (a.kind) {
    case 'none':
      return true;
    case 'str':
      return a.value === (b as PyStr).value;
    case 'list':
    case 'tuple': {
      const bi = (b as PyList | PyTuple).items;
      return a.items.length === bi.length && a.items.every((item, i) => pyEquals(item, bi[i]));
    }
    case 'dict': {
      const be = (b as PyDict).entries;
      if (a.entries.size !== be.size) return false;
      for (const [k, v] of a.entries.entries()) {
        const other = be.get(k);
        if (!other || !pyEquals(v.value, other.value)) return false;
      }
      return true;
    }
    default:
      return a === b;
  }
}

function dictKeyHash(key: PyValue): string {
  switch (key.kind) {
    case 'str':
      return `s:${key.value}`;
    case 'int':
    case 'float':
      return `n:${key.value}`;
    case 'bool':
      return `n:${key.value ? 1 : 0}`;
    case 'none':
      return 'none';
    default:
      throw new PyRuntimeError(`TypeError: unhashable type: '${key.kind}'`);
  }
}

// ============================================================================
// Lexer (Indentation-aware)
// ============================================================================

type TokenKind =
  | 'INDENT'
  | 'DEDENT'
  | 'NEWLINE'
  | 'EOF'
  | 'NAME'
  | 'NUMBER'
  | 'STRING'
  | 'FSTRING'
  | 'OP';

interface LexToken {
  kind: TokenKind;
  value: string;
  line: number;
}

const PY_MULTI_OPS = ['//=', '**=', '+=', '-=', '*=', '/=', '%=', '==', '!=', '<=', '>=', '//', '**', '->'];

function lexPython(source: string): LexToken[] {
  const lines = source.replace(/\r\n/g, '\n').split('\n');
  const tokens: LexToken[] = [];
  const indentStack: number[] = [0];
  let parenDepth = 0;

  let inTripleQuote: '"""' | "'''" | null = null;
  let tripleBuffer = '';
  let tripleStartLine = 1;

  for (let idx = 0; idx < lines.length; idx++) {
    const rawLine = lines[idx];
    const lineNum = idx + 1;

    // Continue an open multi-line triple-quoted string
    if (inTripleQuote) {
      const closeIdx = rawLine.indexOf(inTripleQuote);
      if (closeIdx === -1) {
        tripleBuffer += rawLine + '\n';
        continue;
      }
      tripleBuffer += rawLine.slice(0, closeIdx);
      tokens.push({ kind: 'STRING', value: tripleBuffer, line: tripleStartLine });
      inTripleQuote = null;
      tripleBuffer = '';
      const rest = rawLine.slice(closeIdx + 3).trim();
      if (!rest || rest.startsWith('#')) {
        if (parenDepth === 0) tokens.push({ kind: 'NEWLINE', value: '\n', line: lineNum });
        continue;
      }
      // Continue lexing remainder of line below by shifting start index
    }

    // Strip blank / comment-only lines when outside parentheses
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith('#')) {
      continue;
    }

    if (parenDepth === 0) {
      let indent = 0;
      for (let c = 0; c < rawLine.length; c++) {
        if (rawLine[c] === ' ') indent += 1;
        else if (rawLine[c] === '\t') indent += 4;
        else break;
      }

      const top = indentStack[indentStack.length - 1];
      if (indent > top) {
        indentStack.push(indent);
        tokens.push({ kind: 'INDENT', value: '', line: lineNum });
      } else if (indent < top) {
        while (indentStack.length > 1 && indent < indentStack[indentStack.length - 1]) {
          indentStack.pop();
          tokens.push({ kind: 'DEDENT', value: '', line: lineNum });
        }
        if (indent !== indentStack[indentStack.length - 1]) {
          throw new PyRuntimeError(
            'IndentationError: unindent does not match any outer indentation level',
            lineNum
          );
        }
      }
    }

    let i = 0;
    while (i < rawLine.length) {
      const ch = rawLine[i];
      if (ch === ' ' || ch === '\t') {
        i++;
        continue;
      }
      if (ch === '#') {
        break;
      }

      // Triple-quoted string: """...""" or '''...'''
      if (rawLine.startsWith('"""', i) || rawLine.startsWith("'''", i)) {
        const delim = rawLine.slice(i, i + 3) as '"""' | "'''";
        const endOnSameLine = rawLine.indexOf(delim, i + 3);
        if (endOnSameLine !== -1) {
          tokens.push({
            kind: 'STRING',
            value: rawLine.slice(i + 3, endOnSameLine),
            line: lineNum,
          });
          i = endOnSameLine + 3;
          continue;
        }
        inTripleQuote = delim;
        tripleStartLine = lineNum;
        tripleBuffer = rawLine.slice(i + 3) + '\n';
        i = rawLine.length;
        break;
      }

      // f-string: f"..." or f'...'
      if ((ch === 'f' || ch === 'F') && (rawLine[i + 1] === '"' || rawLine[i + 1] === "'")) {
        const quote = rawLine[i + 1];
        let j = i + 2;
        let out = '';
        let closed = false;
        while (j < rawLine.length) {
          if (rawLine[j] === '\\' && j + 1 < rawLine.length) {
            const esc = rawLine[j + 1];
            out += esc === 'n' ? '\n' : esc === 't' ? '\t' : esc;
            j += 2;
            continue;
          }
          if (rawLine[j] === quote) {
            closed = true;
            j++;
            break;
          }
          out += rawLine[j];
          j++;
        }
        if (!closed) {
          throw new PyRuntimeError('SyntaxError: unterminated f-string literal', lineNum);
        }
        tokens.push({ kind: 'FSTRING', value: out, line: lineNum });
        i = j;
        continue;
      }

      // Regular string
      if (ch === '"' || ch === "'") {
        const quote = ch;
        let j = i + 1;
        let out = '';
        let closed = false;
        while (j < rawLine.length) {
          if (rawLine[j] === '\\' && j + 1 < rawLine.length) {
            const esc = rawLine[j + 1];
            out += esc === 'n' ? '\n' : esc === 't' ? '\t' : esc;
            j += 2;
            continue;
          }
          if (rawLine[j] === quote) {
            closed = true;
            j++;
            break;
          }
          out += rawLine[j];
          j++;
        }
        if (!closed) {
          throw new PyRuntimeError('SyntaxError: unterminated string literal', lineNum);
        }
        tokens.push({ kind: 'STRING', value: out, line: lineNum });
        i = j;
        continue;
      }

      // Number
      if (/[0-9]/.test(ch) || (ch === '.' && /[0-9]/.test(rawLine[i + 1] || ''))) {
        let j = i;
        let hasDot = false;
        while (j < rawLine.length && (/[0-9_]/.test(rawLine[j]) || (rawLine[j] === '.' && !hasDot))) {
          if (rawLine[j] === '.') hasDot = true;
          j++;
        }
        tokens.push({ kind: 'NUMBER', value: rawLine.slice(i, j).replace(/_/g, ''), line: lineNum });
        i = j;
        continue;
      }

      // Identifier or keyword (supporting French accents in names too!)
      if (/[a-zA-Z_\u00C0-\u024F]/.test(ch)) {
        let j = i;
        while (j < rawLine.length && /[a-zA-Z0-9_\u00C0-\u024F]/.test(rawLine[j])) {
          j++;
        }
        tokens.push({ kind: 'NAME', value: rawLine.slice(i, j), line: lineNum });
        i = j;
        continue;
      }

      // Multi-char operators
      let matchedOp = '';
      for (const op of PY_MULTI_OPS) {
        if (rawLine.startsWith(op, i)) {
          matchedOp = op;
          break;
        }
      }
      if (matchedOp) {
        tokens.push({ kind: 'OP', value: matchedOp, line: lineNum });
        i += matchedOp.length;
        continue;
      }

      if ('([{' .includes(ch)) parenDepth++;
      if (')]}' .includes(ch)) parenDepth = Math.max(0, parenDepth - 1);

      if ('+-*/%<>=!:,()[]{}.@'.includes(ch)) {
        tokens.push({ kind: 'OP', value: ch, line: lineNum });
        i++;
        continue;
      }

      throw new PyRuntimeError(`SyntaxError: unexpected character '${ch}'`, lineNum);
    }

    if (parenDepth === 0 && !inTripleQuote) {
      tokens.push({ kind: 'NEWLINE', value: '\n', line: lineNum });
    }
  }

  if (inTripleQuote) {
    throw new PyRuntimeError('SyntaxError: unterminated triple-quoted string', tripleStartLine);
  }

  if (parenDepth > 0) {
    throw new PyRuntimeError('SyntaxError: unclosed parenthesis or bracket', lines.length);
  }

  while (indentStack.length > 1) {
    indentStack.pop();
    tokens.push({ kind: 'DEDENT', value: '', line: lines.length });
  }

  tokens.push({ kind: 'EOF', value: '', line: lines.length });
  return tokens;
}

// ============================================================================
// AST Nodes & Recursive-Descent Parser
// ============================================================================

type ExprNode =
  | { type: 'num'; raw: string; value: number; isFloat: boolean; line: number }
  | { type: 'str'; value: string; line: number }
  | { type: 'fstr'; template: string; line: number }
  | { type: 'bool'; value: boolean; line: number }
  | { type: 'none'; line: number }
  | { type: 'name'; name: string; line: number }
  | { type: 'list'; items: ExprNode[]; line: number }
  | { type: 'listcomp'; expr: ExprNode; target: string[]; iter: ExprNode; cond?: ExprNode; line: number }
  | { type: 'tuple'; items: ExprNode[]; line: number }
  | { type: 'dict'; entries: { key: ExprNode; value: ExprNode }[]; line: number }
  | { type: 'unary'; op: string; arg: ExprNode; line: number }
  | { type: 'binop'; op: string; left: ExprNode; right: ExprNode; line: number }
  | { type: 'compare'; left: ExprNode; ops: { op: string; right: ExprNode }[]; line: number }
  | { type: 'ternary'; body: ExprNode; test: ExprNode; orelse: ExprNode; line: number }
  | { type: 'call'; callee: ExprNode; args: ExprNode[]; kwargs: { name: string; value: ExprNode }[]; line: number }
  | { type: 'attr'; object: ExprNode; attr: string; line: number }
  | { type: 'subscript'; object: ExprNode; index: ExprNode; line: number }
  | { type: 'slice'; object: ExprNode; start?: ExprNode; stop?: ExprNode; step?: ExprNode; line: number }
  | { type: 'lambda'; params: { name: string; defaultExpr?: ExprNode }[]; body: ExprNode; line: number };

type StmtNode =
  | { type: 'assign'; targets: ExprNode[]; value: ExprNode; line: number }
  | { type: 'augassign'; target: ExprNode; op: string; value: ExprNode; line: number }
  | { type: 'expr'; expr: ExprNode; line: number }
  | { type: 'if'; branches: { test: ExprNode; body: StmtNode[]; line: number }[]; elseBody?: StmtNode[]; line: number }
  | { type: 'for'; targetNames: string[]; iter: ExprNode; body: StmtNode[]; line: number }
  | { type: 'while'; test: ExprNode; body: StmtNode[]; line: number }
  | { type: 'def'; name: string; params: { name: string; defaultExpr?: ExprNode }[]; body: StmtNode[]; line: number }
  | { type: 'class'; name: string; base?: ExprNode; body: StmtNode[]; line: number }
  | {
      type: 'try';
      body: StmtNode[];
      handlers: { errorType?: string; alias?: string; body: StmtNode[]; line: number }[];
      elseBody?: StmtNode[];
      finallyBody?: StmtNode[];
      line: number;
    }
  | { type: 'raise'; expr?: ExprNode; line: number }
  | { type: 'assert'; test: ExprNode; message?: ExprNode; line: number }
  | { type: 'import'; names: { name: string; alias?: string }[]; line: number }
  | { type: 'from_import'; moduleName: string; names: { name: string; alias?: string }[]; line: number }
  | { type: 'global'; names: string[]; line: number }
  | { type: 'return'; value?: ExprNode; line: number }
  | { type: 'break'; line: number }
  | { type: 'continue'; line: number }
  | { type: 'pass'; line: number };

class Parser {
  private tokens: LexToken[];
  private pos = 0;

  constructor(tokens: LexToken[]) {
    this.tokens = tokens;
  }

  private peek(offset = 0): LexToken {
    return this.tokens[Math.min(this.pos + offset, this.tokens.length - 1)];
  }

  private advance(): LexToken {
    const tok = this.peek();
    if (this.pos < this.tokens.length - 1) this.pos++;
    return tok;
  }

  private matchOp(op: string): boolean {
    const t = this.peek();
    if (t.kind === 'OP' && t.value === op) {
      this.advance();
      return true;
    }
    return false;
  }

  private matchKeyword(kw: string): boolean {
    const t = this.peek();
    if (t.kind === 'NAME' && t.value === kw) {
      this.advance();
      return true;
    }
    return false;
  }

  private expectOp(op: string, msg?: string): LexToken {
    const t = this.peek();
    if (t.kind === 'OP' && t.value === op) {
      return this.advance();
    }
    throw new PyRuntimeError(msg ?? `SyntaxError: expected '${op}'`, t.line);
  }

  private expectNewline(): void {
    const t = this.peek();
    if (t.kind === 'NEWLINE') {
      this.advance();
      return;
    }
    if (t.kind === 'EOF' || t.kind === 'DEDENT') return;
    throw new PyRuntimeError(`SyntaxError: unexpected token '${t.value}'`, t.line);
  }

  parseProgram(): StmtNode[] {
    const stmts: StmtNode[] = [];
    while (this.peek().kind !== 'EOF') {
      if (this.peek().kind === 'NEWLINE') {
        this.advance();
        continue;
      }
      stmts.push(this.parseStmt());
    }
    return stmts;
  }

  parseSingleExpr(): ExprNode {
    const expr = this.parseExpr();
    return expr;
  }

  private parseSuite(): StmtNode[] {
    this.expectOp(':', "SyntaxError: expected ':'");
    if (this.peek().kind !== 'NEWLINE') {
      const single = this.parseSimpleStmt();
      this.expectNewline();
      return [single];
    }
    this.advance(); // NEWLINE
    if (this.peek().kind !== 'INDENT') {
      throw new PyRuntimeError('IndentationError: expected an indented block', this.peek().line);
    }
    this.advance(); // INDENT
    const body: StmtNode[] = [];
    while (this.peek().kind !== 'DEDENT' && this.peek().kind !== 'EOF') {
      if (this.peek().kind === 'NEWLINE') {
        this.advance();
        continue;
      }
      body.push(this.parseStmt());
    }
    if (this.peek().kind === 'DEDENT') this.advance();
    return body;
  }

  private parseStmt(): StmtNode {
    const tok = this.peek();
    if (tok.kind === 'NAME') {
      if (tok.value === 'if') return this.parseIf();
      if (tok.value === 'for') return this.parseFor();
      if (tok.value === 'while') return this.parseWhile();
      if (tok.value === 'def') return this.parseDef();
      if (tok.value === 'class') return this.parseClass();
      if (tok.value === 'try') return this.parseTry();
    }
    const stmt = this.parseSimpleStmt();
    this.expectNewline();
    return stmt;
  }

  private parseSimpleStmt(): StmtNode {
    const tok = this.peek();
    if (tok.kind === 'NAME') {
      if (tok.value === 'return') {
        this.advance();
        if (this.peek().kind === 'NEWLINE' || this.peek().kind === 'EOF' || this.peek().kind === 'DEDENT') {
          return { type: 'return', line: tok.line };
        }
        return { type: 'return', value: this.parseTupleOrExpr(), line: tok.line };
      }
      if (tok.value === 'break') {
        this.advance();
        return { type: 'break', line: tok.line };
      }
      if (tok.value === 'continue') {
        this.advance();
        return { type: 'continue', line: tok.line };
      }
      if (tok.value === 'pass') {
        this.advance();
        return { type: 'pass', line: tok.line };
      }
      if (tok.value === 'global') {
        this.advance();
        const names: string[] = [];
        while (true) {
          const idTok = this.peek();
          if (idTok.kind !== 'NAME') {
            throw new PyRuntimeError('SyntaxError: expected variable name after global', idTok.line);
          }
          names.push(this.advance().value);
          if (!this.matchOp(',')) break;
        }
        return { type: 'global', names, line: tok.line };
      }
      if (tok.value === 'raise') {
        this.advance();
        if (this.peek().kind === 'NEWLINE' || this.peek().kind === 'EOF' || this.peek().kind === 'DEDENT') {
          return { type: 'raise', line: tok.line };
        }
        return { type: 'raise', expr: this.parseExpr(), line: tok.line };
      }
      if (tok.value === 'assert') {
        this.advance();
        const test = this.parseExpr();
        let message: ExprNode | undefined;
        if (this.matchOp(',')) {
          message = this.parseExpr();
        }
        return { type: 'assert', test, message, line: tok.line };
      }
      if (tok.value === 'import') {
        this.advance();
        const names: { name: string; alias?: string }[] = [];
        while (true) {
          const modTok = this.peek();
          if (modTok.kind !== 'NAME') {
            throw new PyRuntimeError('SyntaxError: expected module name after import', modTok.line);
          }
          let name = this.advance().value;
          while (this.matchOp('.')) {
            const sub = this.peek();
            if (sub.kind !== 'NAME') throw new PyRuntimeError('SyntaxError: expected submodule name', sub.line);
            name += '.' + this.advance().value;
          }
          let alias: string | undefined;
          if (this.matchKeyword('as')) {
            const aliasTok = this.peek();
            if (aliasTok.kind !== 'NAME') throw new PyRuntimeError('SyntaxError: expected alias after as', aliasTok.line);
            alias = this.advance().value;
          }
          names.push({ name, alias });
          if (!this.matchOp(',')) break;
        }
        return { type: 'import', names, line: tok.line };
      }
      if (tok.value === 'from') {
        this.advance();
        const modTok = this.peek();
        if (modTok.kind !== 'NAME') {
          throw new PyRuntimeError('SyntaxError: expected module name after from', modTok.line);
        }
        let moduleName = this.advance().value;
        while (this.matchOp('.')) {
          const sub = this.peek();
          if (sub.kind !== 'NAME') throw new PyRuntimeError('SyntaxError: expected submodule name', sub.line);
          moduleName += '.' + this.advance().value;
        }
        if (!this.matchKeyword('import')) {
          throw new PyRuntimeError("SyntaxError: expected 'import' in from-import statement", this.peek().line);
        }
        const names: { name: string; alias?: string }[] = [];
        const hasParen = this.matchOp('(');
        while (true) {
          if (this.matchOp('*')) {
            names.push({ name: '*' });
            break;
          }
          const nTok = this.peek();
          if (nTok.kind !== 'NAME') {
            throw new PyRuntimeError('SyntaxError: expected imported symbol name', nTok.line);
          }
          const name = this.advance().value;
          let alias: string | undefined;
          if (this.matchKeyword('as')) {
            const aliasTok = this.peek();
            if (aliasTok.kind !== 'NAME') throw new PyRuntimeError('SyntaxError: expected alias after as', aliasTok.line);
            alias = this.advance().value;
          }
          names.push({ name, alias });
          if (!this.matchOp(',')) break;
          if (hasParen && this.peek().kind === 'OP' && this.peek().value === ')') break;
        }
        if (hasParen) this.expectOp(')', "SyntaxError: expected ')'");
        return { type: 'from_import', moduleName, names, line: tok.line };
      }
    }

    const left = this.parseTupleOrExpr();
    const next = this.peek();

    if (next.kind === 'OP' && next.value === '=') {
      this.advance();
      const right = this.parseTupleOrExpr();
      const targets = left.type === 'tuple' ? left.items : [left];
      return { type: 'assign', targets, value: right, line: tok.line };
    }

    if (next.kind === 'OP' && ['+=', '-=', '*=', '/=', '//=', '%=', '**='].includes(next.value)) {
      this.advance();
      const right = this.parseExpr();
      return { type: 'augassign', target: left, op: next.value, value: right, line: tok.line };
    }

    return { type: 'expr', expr: left, line: tok.line };
  }

  private parseIf(): StmtNode {
    const startLine = this.advance().line; // 'if'
    const firstTest = this.parseExpr();
    const firstBody = this.parseSuite();
    const branches = [{ test: firstTest, body: firstBody, line: startLine }];

    while (this.peek().kind === 'NAME' && this.peek().value === 'elif') {
      const elifLine = this.advance().line;
      const test = this.parseExpr();
      const body = this.parseSuite();
      branches.push({ test, body, line: elifLine });
    }

    let elseBody: StmtNode[] | undefined;
    if (this.peek().kind === 'NAME' && this.peek().value === 'else') {
      this.advance();
      elseBody = this.parseSuite();
    }

    return { type: 'if', branches, elseBody, line: startLine };
  }

  private parseFor(): StmtNode {
    const startLine = this.advance().line; // 'for'
    const targetNames: string[] = [];
    const first = this.peek();
    if (first.kind !== 'NAME') {
      throw new PyRuntimeError('SyntaxError: invalid loop variable in for statement', first.line);
    }
    targetNames.push(this.advance().value);
    while (this.matchOp(',')) {
      const n = this.peek();
      if (n.kind !== 'NAME') throw new PyRuntimeError('SyntaxError: expected variable name', n.line);
      targetNames.push(this.advance().value);
    }
    if (!this.matchKeyword('in')) {
      throw new PyRuntimeError("SyntaxError: expected 'in' in for loop", this.peek().line);
    }
    const iter = this.parseExpr();
    const body = this.parseSuite();
    return { type: 'for', targetNames, iter, body, line: startLine };
  }

  private parseWhile(): StmtNode {
    const startLine = this.advance().line; // 'while'
    const test = this.parseExpr();
    const body = this.parseSuite();
    return { type: 'while', test, body, line: startLine };
  }

  private parseDef(): StmtNode {
    const startLine = this.advance().line; // 'def'
    const nameTok = this.peek();
    if (nameTok.kind !== 'NAME') {
      throw new PyRuntimeError('SyntaxError: expected function name after def', nameTok.line);
    }
    this.advance();
    this.expectOp('(', "SyntaxError: expected '(' after function name");
    const params: { name: string; defaultExpr?: ExprNode }[] = [];
    if (!this.matchOp(')')) {
      while (true) {
        const pTok = this.peek();
        if (pTok.kind !== 'NAME') {
          throw new PyRuntimeError('SyntaxError: expected parameter name', pTok.line);
        }
        this.advance();
        let defaultExpr: ExprNode | undefined;
        if (this.matchOp('=')) {
          defaultExpr = this.parseExpr();
        }
        params.push({ name: pTok.value, defaultExpr });
        if (!this.matchOp(',')) break;
        if (this.peek().kind === 'OP' && this.peek().value === ')') break;
      }
      this.expectOp(')', "SyntaxError: expected ')' after parameters");
    }
    const body = this.parseSuite();
    return { type: 'def', name: nameTok.value, params, body, line: startLine };
  }

  private parseClass(): StmtNode {
    const startLine = this.advance().line; // 'class'
    const nameTok = this.peek();
    if (nameTok.kind !== 'NAME') {
      throw new PyRuntimeError('SyntaxError: expected class name after class', nameTok.line);
    }
    this.advance();
    let base: ExprNode | undefined;
    if (this.matchOp('(')) {
      if (!this.matchOp(')')) {
        base = this.parseExpr();
        this.expectOp(')', "SyntaxError: expected ')' after base class");
      }
    }
    const body = this.parseSuite();
    return { type: 'class', name: nameTok.value, base, body, line: startLine };
  }

  private parseTry(): StmtNode {
    const startLine = this.advance().line; // 'try'
    const body = this.parseSuite();
    const handlers: { errorType?: string; alias?: string; body: StmtNode[]; line: number }[] = [];

    while (this.peek().kind === 'NAME' && this.peek().value === 'except') {
      const hLine = this.advance().line;
      let errorType: string | undefined;
      let alias: string | undefined;
      if (this.peek().kind === 'NAME') {
        errorType = this.advance().value;
        if (this.matchKeyword('as')) {
          const aTok = this.peek();
          if (aTok.kind !== 'NAME') {
            throw new PyRuntimeError('SyntaxError: expected variable name after as', aTok.line);
          }
          alias = this.advance().value;
        }
      }
      const hBody = this.parseSuite();
      handlers.push({ errorType, alias, body: hBody, line: hLine });
    }

    let elseBody: StmtNode[] | undefined;
    if (this.peek().kind === 'NAME' && this.peek().value === 'else') {
      this.advance();
      elseBody = this.parseSuite();
    }

    let finallyBody: StmtNode[] | undefined;
    if (this.peek().kind === 'NAME' && this.peek().value === 'finally') {
      this.advance();
      finallyBody = this.parseSuite();
    }

    if (handlers.length === 0 && !finallyBody) {
      throw new PyRuntimeError("SyntaxError: expected 'except' or 'finally' after try block", startLine);
    }

    return { type: 'try', body, handlers, elseBody, finallyBody, line: startLine };
  }

  private parseTupleOrExpr(): ExprNode {
    const first = this.parseExpr();
    if (this.peek().kind === 'OP' && this.peek().value === ',') {
      const items: ExprNode[] = [first];
      while (this.matchOp(',')) {
        const next = this.peek();
        if (next.kind === 'NEWLINE' || next.kind === 'EOF' || (next.kind === 'OP' && next.value === '=')) {
          break;
        }
        items.push(this.parseExpr());
      }
      return { type: 'tuple', items, line: first.line };
    }
    return first;
  }

  private parseExpr(): ExprNode {
    if (this.peek().kind === 'NAME' && this.peek().value === 'lambda') {
      const line = this.advance().line;
      const params: { name: string; defaultExpr?: ExprNode }[] = [];
      if (!(this.peek().kind === 'OP' && this.peek().value === ':')) {
        while (true) {
          const pTok = this.peek();
          if (pTok.kind !== 'NAME') {
            throw new PyRuntimeError('SyntaxError: expected parameter name in lambda', pTok.line);
          }
          this.advance();
          let defaultExpr: ExprNode | undefined;
          if (this.matchOp('=')) {
            defaultExpr = this.parseOr();
          }
          params.push({ name: pTok.value, defaultExpr });
          if (!this.matchOp(',')) break;
        }
      }
      this.expectOp(':', "SyntaxError: expected ':' in lambda");
      const body = this.parseExpr();
      return { type: 'lambda', params, body, line };
    }
    const body = this.parseOr();
    if (this.peek().kind === 'NAME' && this.peek().value === 'if') {
      const line = this.advance().line;
      const test = this.parseOr();
      if (!this.matchKeyword('else')) {
        throw new PyRuntimeError("SyntaxError: expected 'else' in conditional expression", this.peek().line);
      }
      const orelse = this.parseExpr();
      return { type: 'ternary', body, test, orelse, line };
    }
    return body;
  }

  private parseOr(): ExprNode {
    let left = this.parseAnd();
    while (this.matchKeyword('or')) {
      const right = this.parseAnd();
      left = { type: 'binop', op: 'or', left, right, line: left.line };
    }
    return left;
  }

  private parseAnd(): ExprNode {
    let left = this.parseNot();
    while (this.matchKeyword('and')) {
      const right = this.parseNot();
      left = { type: 'binop', op: 'and', left, right, line: left.line };
    }
    return left;
  }

  private parseNot(): ExprNode {
    if (this.peek().kind === 'NAME' && this.peek().value === 'not') {
      const line = this.advance().line;
      return { type: 'unary', op: 'not', arg: this.parseNot(), line };
    }
    return this.parseCompare();
  }

  private parseCompare(): ExprNode {
    const left = this.parseAdd();
    const ops: { op: string; right: ExprNode }[] = [];

    while (true) {
      const t = this.peek();
      if (t.kind === 'OP' && ['==', '!=', '<', '<=', '>', '>='].includes(t.value)) {
        this.advance();
        ops.push({ op: t.value, right: this.parseAdd() });
      } else if (t.kind === 'NAME' && t.value === 'in') {
        this.advance();
        ops.push({ op: 'in', right: this.parseAdd() });
      } else if (t.kind === 'NAME' && t.value === 'not' && this.peek(1).kind === 'NAME' && this.peek(1).value === 'in') {
        this.advance();
        this.advance();
        ops.push({ op: 'not in', right: this.parseAdd() });
      } else if (t.kind === 'NAME' && t.value === 'is') {
        this.advance();
        if (this.matchKeyword('not')) {
          ops.push({ op: 'is not', right: this.parseAdd() });
        } else {
          ops.push({ op: 'is', right: this.parseAdd() });
        }
      } else {
        break;
      }
    }

    if (ops.length === 0) return left;
    return { type: 'compare', left, ops, line: left.line };
  }

  private parseAdd(): ExprNode {
    let left = this.parseMul();
    while (this.peek().kind === 'OP' && (this.peek().value === '+' || this.peek().value === '-')) {
      const op = this.advance().value;
      const right = this.parseMul();
      left = { type: 'binop', op, left, right, line: left.line };
    }
    return left;
  }

  private parseMul(): ExprNode {
    let left = this.parseUnary();
    while (this.peek().kind === 'OP' && ['*', '/', '//', '%'].includes(this.peek().value)) {
      const op = this.advance().value;
      const right = this.parseUnary();
      left = { type: 'binop', op, left, right, line: left.line };
    }
    return left;
  }

  private parseUnary(): ExprNode {
    const t = this.peek();
    if (t.kind === 'OP' && (t.value === '-' || t.value === '+')) {
      this.advance();
      return { type: 'unary', op: t.value, arg: this.parseUnary(), line: t.line };
    }
    return this.parsePower();
  }

  private parsePower(): ExprNode {
    const left = this.parsePostfix();
    if (this.matchOp('**')) {
      const right = this.parseUnary();
      return { type: 'binop', op: '**', left, right, line: left.line };
    }
    return left;
  }

  private parsePostfix(): ExprNode {
    let node = this.parseAtom();
    while (true) {
      if (this.matchOp('(')) {
        const args: ExprNode[] = [];
        const kwargs: { name: string; value: ExprNode }[] = [];
        if (!this.matchOp(')')) {
          while (true) {
            if (
              this.peek().kind === 'NAME' &&
              this.peek(1).kind === 'OP' &&
              this.peek(1).value === '='
            ) {
              const kwName = this.advance().value;
              this.advance(); // '='
              kwargs.push({ name: kwName, value: this.parseExpr() });
            } else {
              args.push(this.parseExpr());
            }
            if (!this.matchOp(',')) break;
            if (this.peek().kind === 'OP' && this.peek().value === ')') break;
          }
          this.expectOp(')', "SyntaxError: expected ')'");
        }
        node = { type: 'call', callee: node, args, kwargs, line: node.line };
      } else if (this.matchOp('.')) {
        const attrTok = this.peek();
        if (attrTok.kind !== 'NAME') {
          throw new PyRuntimeError('SyntaxError: expected attribute name after "."', attrTok.line);
        }
        this.advance();
        node = { type: 'attr', object: node, attr: attrTok.value, line: node.line };
      } else if (this.matchOp('[')) {
        // Index or slice [start:stop:step]
        let start: ExprNode | undefined;
        let isSlice = false;
        let stop: ExprNode | undefined;
        let step: ExprNode | undefined;

        if (!this.matchOp(':')) {
          start = this.parseExpr();
          if (this.matchOp(':')) {
            isSlice = true;
          }
        } else {
          isSlice = true;
        }

        if (isSlice) {
          if (this.peek().kind !== 'OP' || (this.peek().value !== ':' && this.peek().value !== ']')) {
            stop = this.parseExpr();
          }
          if (this.matchOp(':')) {
            if (this.peek().kind !== 'OP' || this.peek().value !== ']') {
              step = this.parseExpr();
            }
          }
          this.expectOp(']', "SyntaxError: expected ']'");
          node = { type: 'slice', object: node, start, stop, step, line: node.line };
        } else {
          this.expectOp(']', "SyntaxError: expected ']'");
          node = { type: 'subscript', object: node, index: start!, line: node.line };
        }
      } else {
        break;
      }
    }
    return node;
  }

  private parseAtom(): ExprNode {
    const t = this.peek();

    if (t.kind === 'NUMBER') {
      this.advance();
      const isFloat = t.value.includes('.');
      return { type: 'num', raw: t.value, value: Number(t.value), isFloat, line: t.line };
    }

    if (t.kind === 'STRING') {
      this.advance();
      return { type: 'str', value: t.value, line: t.line };
    }

    if (t.kind === 'FSTRING') {
      this.advance();
      return { type: 'fstr', template: t.value, line: t.line };
    }

    if (t.kind === 'NAME') {
      this.advance();
      if (t.value === 'True') return { type: 'bool', value: true, line: t.line };
      if (t.value === 'False') return { type: 'bool', value: false, line: t.line };
      if (t.value === 'None') return { type: 'none', line: t.line };
      return { type: 'name', name: t.value, line: t.line };
    }

    if (this.matchOp('(')) {
      if (this.matchOp(')')) {
        return { type: 'tuple', items: [], line: t.line };
      }
      const first = this.parseExpr();
      if (this.matchOp(',')) {
        const items: ExprNode[] = [first];
        if (!this.matchOp(')')) {
          while (true) {
            items.push(this.parseExpr());
            if (!this.matchOp(',')) break;
            if (this.peek().kind === 'OP' && this.peek().value === ')') break;
          }
          this.expectOp(')', "SyntaxError: expected ')'");
        }
        return { type: 'tuple', items, line: t.line };
      }
      this.expectOp(')', "SyntaxError: expected ')'");
      return first;
    }

    if (this.matchOp('[')) {
      if (this.matchOp(']')) {
        return { type: 'list', items: [], line: t.line };
      }
      const first = this.parseExpr();
      // List comprehension: [expr for x in iterable if cond]
      if (this.matchKeyword('for')) {
        const target: string[] = [];
        const vTok = this.peek();
        if (vTok.kind !== 'NAME') throw new PyRuntimeError('SyntaxError: expected variable name', vTok.line);
        target.push(this.advance().value);
        while (this.matchOp(',')) {
          const nextV = this.peek();
          if (nextV.kind !== 'NAME') throw new PyRuntimeError('SyntaxError: expected variable name', nextV.line);
          target.push(this.advance().value);
        }
        if (!this.matchKeyword('in')) {
          throw new PyRuntimeError("SyntaxError: expected 'in' in list comprehension", this.peek().line);
        }
        const iter = this.parseOr();
        let cond: ExprNode | undefined;
        if (this.matchKeyword('if')) {
          cond = this.parseExpr();
        }
        this.expectOp(']', "SyntaxError: expected ']'");
        return { type: 'listcomp', expr: first, target, iter, cond, line: t.line };
      }

      const items: ExprNode[] = [first];
      while (this.matchOp(',')) {
        if (this.peek().kind === 'OP' && this.peek().value === ']') break;
        items.push(this.parseExpr());
      }
      this.expectOp(']', "SyntaxError: expected ']'");
      return { type: 'list', items, line: t.line };
    }

    if (this.matchOp('{')) {
      const entries: { key: ExprNode; value: ExprNode }[] = [];
      if (!this.matchOp('}')) {
        while (true) {
          const key = this.parseExpr();
          this.expectOp(':', "SyntaxError: expected ':' in dictionary");
          const value = this.parseExpr();
          entries.push({ key, value });
          if (!this.matchOp(',')) break;
          if (this.peek().kind === 'OP' && this.peek().value === '}') break;
        }
        this.expectOp('}', "SyntaxError: expected '}'");
      }
      return { type: 'dict', entries, line: t.line };
    }

    throw new PyRuntimeError(`SyntaxError: unexpected syntax near '${t.value || t.kind}'`, t.line);
  }
}

// ============================================================================
// Runtime Environment & Evaluator with Step-by-Step Tracing
// ============================================================================

interface EnvFrame {
  name: string;
  vars: Map<string, PyValue>;
  parent?: EnvFrame;
  globals?: Set<string>;
}

const EXCEPTION_BUILTINS = [
  'Exception',
  'ValueError',
  'TypeError',
  'KeyError',
  'IndexError',
  'ZeroDivisionError',
  'RuntimeError',
  'AssertionError',
  'AttributeError',
  'NameError',
  'ImportError',
  'ModuleNotFoundError',
];

const BUILTIN_NAMES = [
  'print',
  'len',
  'range',
  'int',
  'float',
  'str',
  'bool',
  'list',
  'tuple',
  'dict',
  'set',
  'type',
  'isinstance',
  'super',
  'hasattr',
  'getattr',
  'any',
  'all',
  'abs',
  'round',
  'min',
  'max',
  'sum',
  'sorted',
  'enumerate',
  'zip',
  'reversed',
  'input',
  ...EXCEPTION_BUILTINS,
];

const MAX_STEPS = 850;
const MAX_CALL_DEPTH = 32;

function pyToJs(val: PyValue, line: number): unknown {
  switch (val.kind) {
    case 'none':
      return null;
    case 'bool':
      return val.value;
    case 'int':
    case 'float':
      return val.value;
    case 'str':
      return val.value;
    case 'list':
    case 'tuple':
      return val.items.map((it) => pyToJs(it, line));
    case 'dict': {
      const obj: Record<string, unknown> = {};
      for (const e of val.entries.values()) {
        obj[pyRepr(e.key, true)] = pyToJs(e.value, line);
      }
      return obj;
    }
    case 'instance': {
      const obj: Record<string, unknown> = {};
      for (const [k, v] of val.attrs.entries()) {
        obj[k] = pyToJs(v, line);
      }
      return obj;
    }
    default:
      throw new PyRuntimeError(`TypeError: Object of type '${val.kind}' is not JSON serializable`, line);
  }
}

function jsToPy(val: unknown): PyValue {
  if (val === null || val === undefined) return PY_NONE;
  if (typeof val === 'boolean') return { kind: 'bool', value: val };
  if (typeof val === 'number') {
    return { kind: Number.isInteger(val) ? 'int' : 'float', value: val };
  }
  if (typeof val === 'string') return { kind: 'str', value: val };
  if (Array.isArray(val)) {
    return { kind: 'list', items: val.map((item) => jsToPy(item)) };
  }
  if (typeof val === 'object') {
    const entries = new Map<string, { key: PyValue; value: PyValue }>();
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      const keyVal: PyValue = { kind: 'str', value: k };
      entries.set(dictKeyHash(keyVal), { key: keyVal, value: jsToPy(v) });
    }
    return { kind: 'dict', entries };
  }
  return { kind: 'str', value: String(val) };
}

function findClassMethod(cls: PyClass | undefined, name: string): { fn: PyFunction; owner: PyClass } | null {
  let cur: PyClass | undefined = cls;
  while (cur) {
    const fn = cur.methods.get(name);
    if (fn) return { fn, owner: cur };
    cur = cur.base;
  }
  return null;
}

function findClassAttr(cls: PyClass | undefined, name: string): PyValue | undefined {
  let cur: PyClass | undefined = cls;
  while (cur) {
    if (cur.classAttrs.has(name)) return cur.classAttrs.get(name);
    cur = cur.base;
  }
  return undefined;
}

function isSubclassOf(cls: PyClass | undefined, target: PyClass): boolean {
  let cur: PyClass | undefined = cls;
  while (cur) {
    if (cur === target) return true;
    cur = cur.base;
  }
  return false;
}

export function createPythonGuiSession(
  code: string,
  userInputs: string[] = [],
  modules: Record<string, string> = {}
): PythonGuiSession {
  let activeSourceLines = code.replace(/\r\n/g, '\n').split('\n');
  let activeModuleFile: string | undefined = undefined;
  const output: string[] = [];
  const outputEntries: PythonOutputEntry[] = [];
  const steps: ExecutionStep[] = [];
  const inputPrompts: PythonInputPrompt[] = [];
  let inputCursor = 0;
  let stepCounter = 0;
  let interactiveMode = false;
  let activeClassContext: { instance: PyInstance; ownerClass: PyClass }[] = [];
  let lastCaughtError: PyRuntimeError | null = null;

  // --- Interactive Tkinter GUI Runtime State ---
  interface TkVarRecord {
    id: string;
    varType: 'str' | 'int' | 'float' | 'bool';
    value: PyValue;
  }
  interface TkWidgetRecord {
    id: string;
    kind: TkWidgetKind;
    parentId: string | null;
    variableName?: string;
    sourceLine: number;
    moduleFile: string;
    command?: PyValue;
    commandName?: string;
    commandLine?: number;
    textVar?: TkVarRecord;
    checkVar?: TkVarRecord;
    packed: boolean;
    layout?: TkWidgetNode['layout'];
    props: TkWidgetNode['props'];
    canvasItems: TkCanvasItem[];
    childrenIds: string[];
  }
  interface TkTimerRecord {
    id: number;
    dueAt: number;
    delay: number;
    callback: PyValue;
    line: number;
  }

  let nextTkWidgetNum = 1;
  let nextTkVarNum = 1;
  let nextTkCanvasItemId = 1;
  let nextTkTimerId = 1;
  let tkRootId: string | null = null;
  let tkSimNow = 0;
  const tkWidgets = new Map<string, TkWidgetRecord>();
  const tkVars = new Map<string, TkVarRecord>();
  let tkTimers: TkTimerRecord[] = [];

  const parseFontArg = (val: PyValue | undefined): string | undefined => {
    if (!val || val.kind === 'none') return undefined;
    if (val.kind === 'str') return val.value;
    if (val.kind === 'tuple' || val.kind === 'list') {
      return val.items.map((it) => pyRepr(it, true)).join(' ');
    }
    return pyRepr(val, true);
  };

  const buildGuiSnapshot = (): PythonGuiSnapshot | null => {
    if (!tkRootId) return null;
    const rootRec = tkWidgets.get(tkRootId);
    if (!rootRec) return null;

    let count = 0;
    const toNode = (rec: TkWidgetRecord): TkWidgetNode => {
      count++;
      const resolvedProps: TkWidgetNode['props'] = {
        ...rec.props,
        items: rec.props.items ? [...rec.props.items] : undefined,
      };
      if (rec.textVar) {
        const strVal = pyRepr(rec.textVar.value, true);
        if (rec.kind === 'entry') {
          resolvedProps.value = strVal;
        } else {
          resolvedProps.text = strVal;
        }
      }
      if (rec.checkVar) {
        resolvedProps.checked = isTruthy(rec.checkVar.value);
      }

      const children: TkWidgetNode[] = [];
      for (const cid of rec.childrenIds) {
        const child = tkWidgets.get(cid);
        if (child && child.packed) {
          children.push(toNode(child));
        }
      }

      return {
        id: rec.id,
        kind: rec.kind,
        parentId: rec.parentId,
        variableName: rec.variableName,
        sourceLine: rec.sourceLine,
        moduleFile: rec.moduleFile,
        commandName: rec.commandName,
        commandLine: rec.commandLine,
        layout: rec.layout ? { ...rec.layout } : undefined,
        props: resolvedProps,
        canvasItems: rec.kind === 'canvas' ? rec.canvasItems.map((it) => ({ ...it, coords: [...it.coords], tags: [...it.tags] })) : undefined,
        children,
      };
    };

    const rootNode = toNode(rootRec);
    return {
      title: rootRec.props.title || 'Fenêtre Tkinter',
      bg: rootRec.props.bg || '#f8fafc',
      width: rootRec.props.width || 420,
      height: rootRec.props.height || 340,
      root: rootNode,
      widgetCount: count,
      hasActiveTimers: tkTimers.length > 0,
    };
  };
  let randomSeedState: number | null = null;

  const nextRandom = (): number => {
    if (randomSeedState === null) return Math.random();
    randomSeedState = (1664525 * randomSeedState + 1013904223) >>> 0;
    return randomSeedState / 0x100000000;
  };

  const globalEnv: EnvFrame = { name: '<programme>', vars: new Map() };
  for (const b of BUILTIN_NAMES) {
    globalEnv.vars.set(b, { kind: 'builtin', name: b });
  }
  globalEnv.vars.set('__name__', { kind: 'str', value: '__main__' });

  let prevVarSnapshot = new Map<string, string>();
  const callStack: string[] = ['<programme>'];
  const loadedModules = new Map<string, PyModule>();

  const collectVisibleVars = (env: EnvFrame): TracedVariable[] => {
    const result: TracedVariable[] = [];
    const seen = new Set<string>();
    const frames: EnvFrame[] = [];
    let cur: EnvFrame | undefined = env;
    while (cur) {
      frames.push(cur);
      cur = cur.parent;
    }

    for (const frame of frames) {
      for (const [name, val] of frame.vars.entries()) {
        if (val.kind === 'builtin' || name === '__name__') continue;
        if (seen.has(name)) continue;
        seen.add(name);
        const repr = pyRepr(val, false);
        const key = `${frame.name}:${name}`;
        const prev = prevVarSnapshot.get(key);
        result.push({
          name,
          value: repr,
          typeLabel: pyTypeLabel(val),
          changed: prev !== undefined && prev !== repr,
          isNew: prev === undefined,
          scope: frame.name === '<programme>' ? 'global' : frame.name,
        });
      }
    }

    const nextSnap = new Map<string, string>();
    for (const frame of frames) {
      for (const [name, val] of frame.vars.entries()) {
        if (val.kind === 'builtin' || name === '__name__') continue;
        nextSnap.set(`${frame.name}:${name}`, pyRepr(val, false));
      }
    }
    prevVarSnapshot = nextSnap;
    return result;
  };

  const recordStep = (line: number, action: string, env: EnvFrame) => {
    stepCounter++;
    if (stepCounter > MAX_STEPS) {
      throw new PyRuntimeError(
        'TimeoutError: Boucle infinie ou trop d’étapes détectées',
        line,
        activeModuleFile
      );
    }
    // Skip verbose internal steps during module import loading or long interactive GUI loops
    if (activeModuleFile) return;
    if (interactiveMode && steps.length >= 350) return;
    const lineText = (activeSourceLines[line - 1] ?? '').trim();
    steps.push({
      stepIndex: steps.length,
      line,
      moduleFile: activeModuleFile,
      lineText,
      action,
      variables: collectVisibleVars(env),
      callStack: [...callStack],
      output: [...output],
    });
  };

  const lookupVar = (name: string, env: EnvFrame, line: number): PyValue => {
    let cur: EnvFrame | undefined = env;
    while (cur) {
      if (cur.vars.has(name)) return cur.vars.get(name)!;
      cur = cur.parent;
    }
    throw new PyRuntimeError(`NameError: name '${name}' is not defined`, line, activeModuleFile);
  };

  const toNumber = (v: PyValue, line: number): number => {
    if (v.kind === 'int' || v.kind === 'float') return v.value;
    if (v.kind === 'bool') return v.value ? 1 : 0;
    throw new PyRuntimeError(`TypeError: expected number, got '${v.kind}'`, line, activeModuleFile);
  };

  const toIterable = (v: PyValue, line: number): PyValue[] => {
    if (v.kind === 'list' || v.kind === 'tuple') return v.items;
    if (v.kind === 'str') return [...v.value].map((c) => ({ kind: 'str', value: c }));
    if (v.kind === 'dict') return Array.from(v.entries.values()).map((e) => e.key);
    throw new PyRuntimeError(`TypeError: '${v.kind}' object is not iterable`, line, activeModuleFile);
  };

  const formatForPrint = (val: PyValue, line: number): string => {
    if (val.kind === 'instance') {
      const strMethod = findClassMethod(val.cls, '__str__');
      if (strMethod && callStack.length < MAX_CALL_DEPTH - 2) {
        const res = invokeFunction(
          strMethod.fn,
          [val],
          new Map(),
          line,
          { instance: val, ownerClass: strMethod.owner },
          true
        );
        return pyRepr(res, true);
      }
    }
    return pyRepr(val, true);
  };

  const applyBinOp = (op: string, left: PyValue, right: PyValue, line: number): PyValue => {
    if (op === '+') {
      if (left.kind === 'str' && right.kind === 'str') {
        return { kind: 'str', value: left.value + right.value };
      }
      if (left.kind === 'list' && right.kind === 'list') {
        return { kind: 'list', items: [...left.items, ...right.items] };
      }
      if (
        (left.kind === 'int' || left.kind === 'float' || left.kind === 'bool') &&
        (right.kind === 'int' || right.kind === 'float' || right.kind === 'bool')
      ) {
        const res = toNumber(left, line) + toNumber(right, line);
        return { kind: left.kind === 'float' || right.kind === 'float' ? 'float' : 'int', value: res };
      }
      throw new PyRuntimeError(
        `TypeError: unsupported operand type(s) for +: '${left.kind}' and '${right.kind}'`,
        line,
        activeModuleFile
      );
    }

    if (op === '*') {
      if (left.kind === 'str' && (right.kind === 'int' || right.kind === 'bool')) {
        return { kind: 'str', value: left.value.repeat(Math.max(0, Math.trunc(toNumber(right, line)))) };
      }
      if ((left.kind === 'int' || left.kind === 'bool') && right.kind === 'str') {
        return { kind: 'str', value: right.value.repeat(Math.max(0, Math.trunc(toNumber(left, line)))) };
      }
      if (left.kind === 'list' && (right.kind === 'int' || right.kind === 'bool')) {
        const times = Math.max(0, Math.trunc(toNumber(right, line)));
        const items: PyValue[] = [];
        for (let k = 0; k < times; k++) items.push(...left.items);
        return { kind: 'list', items };
      }
      const res = toNumber(left, line) * toNumber(right, line);
      return { kind: left.kind === 'float' || right.kind === 'float' ? 'float' : 'int', value: res };
    }

    const a = toNumber(left, line);
    const b = toNumber(right, line);
    const isFloat = left.kind === 'float' || right.kind === 'float';

    switch (op) {
      case '-':
        return { kind: isFloat ? 'float' : 'int', value: a - b };
      case '/':
        if (b === 0) throw new PyRuntimeError('ZeroDivisionError: division by zero', line, activeModuleFile);
        return { kind: 'float', value: a / b };
      case '//':
        if (b === 0) throw new PyRuntimeError('ZeroDivisionError: integer division by zero', line, activeModuleFile);
        return { kind: isFloat ? 'float' : 'int', value: Math.floor(a / b) };
      case '%':
        if (b === 0) throw new PyRuntimeError('ZeroDivisionError: modulo by zero', line, activeModuleFile);
        return { kind: isFloat ? 'float' : 'int', value: ((a % b) + b) % b };
      case '**': {
        const res = Math.pow(a, b);
        return { kind: isFloat || b < 0 ? 'float' : 'int', value: res };
      }
      default:
        throw new PyRuntimeError(`TypeError: unsupported operator '${op}'`, line, activeModuleFile);
    }
  };

  const applyCompare = (op: string, left: PyValue, right: PyValue, line: number): boolean => {
    switch (op) {
      case '==':
        return pyEquals(left, right);
      case '!=':
        return !pyEquals(left, right);
      case 'is':
        return left.kind === 'none' && right.kind === 'none' ? true : left === right;
      case 'is not':
        return !(left.kind === 'none' && right.kind === 'none' ? true : left === right);
      case 'in':
      case 'not in': {
        let found = false;
        if (right.kind === 'str') {
          if (left.kind !== 'str') {
            throw new PyRuntimeError(
              "TypeError: 'in <string>' requires string as left operand",
              line,
              activeModuleFile
            );
          }
          found = right.value.includes(left.value);
        } else if (right.kind === 'list' || right.kind === 'tuple') {
          found = right.items.some((item) => pyEquals(left, item));
        } else if (right.kind === 'dict') {
          found = right.entries.has(dictKeyHash(left));
        } else {
          throw new PyRuntimeError(
            `TypeError: argument of type '${right.kind}' is not iterable`,
            line,
            activeModuleFile
          );
        }
        return op === 'in' ? found : !found;
      }
      case '<':
      case '<=':
      case '>':
      case '>=': {
        if (left.kind === 'str' && right.kind === 'str') {
          if (op === '<') return left.value < right.value;
          if (op === '<=') return left.value <= right.value;
          if (op === '>') return left.value > right.value;
          return left.value >= right.value;
        }
        const a = toNumber(left, line);
        const b = toNumber(right, line);
        if (op === '<') return a < b;
        if (op === '<=') return a <= b;
        if (op === '>') return a > b;
        return a >= b;
      }
      default:
        return false;
    }
  };

  const evalFString = (template: string, env: EnvFrame, line: number): string => {
    let result = '';
    let i = 0;
    while (i < template.length) {
      if (template[i] === '{') {
        if (template[i + 1] === '{') {
          result += '{';
          i += 2;
          continue;
        }
        let depth = 1;
        let j = i + 1;
        while (j < template.length && depth > 0) {
          if (template[j] === '{') depth++;
          else if (template[j] === '}') depth--;
          j++;
        }
        if (depth !== 0) {
          throw new PyRuntimeError('SyntaxError: unclosed "{" in f-string', line, activeModuleFile);
        }
        const innerRaw = template.slice(i + 1, j - 1);
        let exprSrc = innerRaw;
        let fmtSpec = '';
        const colonIdx = innerRaw.lastIndexOf(':');
        if (
          colonIdx !== -1 &&
          !innerRaw.slice(colonIdx + 1).includes('"') &&
          !innerRaw.slice(colonIdx + 1).includes("'")
        ) {
          const candidateFmt = innerRaw.slice(colonIdx + 1).trim();
          if (/^\.?\d*[fd%]?$/.test(candidateFmt)) {
            exprSrc = innerRaw.slice(0, colonIdx);
            fmtSpec = candidateFmt;
          }
        }

        const subTokens = lexPython(exprSrc.trim());
        const subParser = new Parser(subTokens);
        const subExpr = subParser.parseSingleExpr();
        const val = evalExpr(subExpr, env);

        if (fmtSpec) {
          const fixedMatch = fmtSpec.match(/^\.(\d+)f$/);
          if (fixedMatch && (val.kind === 'int' || val.kind === 'float')) {
            result += val.value.toFixed(Number(fixedMatch[1]));
          } else {
            result += formatForPrint(val, line);
          }
        } else {
          result += formatForPrint(val, line);
        }
        i = j;
        continue;
      }
      if (template[i] === '}' && template[i + 1] === '}') {
        result += '}';
        i += 2;
        continue;
      }
      result += template[i];
      i++;
    }
    return result;
  };

  const invokeFunction = (
    fn: PyFunction,
    args: PyValue[],
    kwargs: Map<string, PyValue>,
    callLine: number,
    classCtx?: { instance: PyInstance; ownerClass: PyClass },
    silent = false
  ): PyValue => {
    if (callStack.length >= MAX_CALL_DEPTH) {
      throw new PyRuntimeError('RecursionError: maximum recursion depth exceeded', callLine, activeModuleFile);
    }
    const fnEnv: EnvFrame = {
      name: classCtx ? `${classCtx.ownerClass.name}.${fn.name}()` : `${fn.name}()`,
      vars: new Map(),
      parent: fn.closure,
    };
    for (let p = 0; p < fn.params.length; p++) {
      const param = fn.params[p];
      if (p < args.length) {
        fnEnv.vars.set(param.name, args[p]);
      } else if (kwargs.has(param.name)) {
        fnEnv.vars.set(param.name, kwargs.get(param.name)!);
      } else if (param.defaultExpr) {
        fnEnv.vars.set(param.name, evalExpr(param.defaultExpr, fn.closure));
      } else {
        throw new PyRuntimeError(
          `TypeError: ${fn.name}() missing required positional argument: '${param.name}'`,
          callLine,
          activeModuleFile
        );
      }
    }
    callStack.push(fnEnv.name);
    if (classCtx) activeClassContext.push(classCtx);
    const prevModuleFile = activeModuleFile;
    const prevSourceLines = activeSourceLines;
    if (fn.sourceLines) {
      activeModuleFile = fn.moduleFile;
      activeSourceLines = fn.sourceLines;
    }
    if (!silent) {
      const displayArgs = classCtx ? args.slice(1) : args;
      const argDisplay = displayArgs.map((a) => pyRepr(a, false)).join(', ');
      recordStep(fn.line, `Entre dans ${fnEnv.name.replace('()', '')}(${argDisplay})`, fnEnv);
    }
    try {
      execBlock(fn.body, fnEnv);
      return PY_NONE;
    } catch (sig) {
      if (sig instanceof ReturnSignal) return sig.value;
      throw sig;
    } finally {
      activeModuleFile = prevModuleFile;
      activeSourceLines = prevSourceLines;
      if (classCtx) activeClassContext.pop();
      callStack.pop();
    }
  };

  const invokeCallable = (
    callee: PyValue,
    args: PyValue[],
    kwargs: Map<string, PyValue>,
    line: number
  ): PyValue => {
    if (callee.kind === 'builtin') {
      return callBuiltin(callee.name, args, kwargs, line);
    }
    if (callee.kind === 'native_func') {
      return callee.fn(args, kwargs, line);
    }
    if (callee.kind === 'method') {
      return callMethod(callee.target, callee.name, args, kwargs, line);
    }
    if (callee.kind === 'bound_method') {
      const found = findClassMethod(callee.instance.cls, callee.fn.name);
      return invokeFunction(callee.fn, [callee.instance, ...args], kwargs, line, {
        instance: callee.instance,
        ownerClass: found?.owner ?? callee.instance.cls,
      });
    }
    if (callee.kind === 'function') {
      return invokeFunction(callee, args, kwargs, line);
    }
    if (callee.kind === 'class') {
      const nativeNew = callee.classAttrs.get('__native_new__');
      if (nativeNew && nativeNew.kind === 'native_func') {
        return nativeNew.fn(args, kwargs, line);
      }
      const instance: PyInstance = {
        kind: 'instance',
        cls: callee,
        attrs: new Map(),
      };
      const init = findClassMethod(callee, '__init__');
      if (init) {
        invokeFunction(init.fn, [instance, ...args], kwargs, line, {
          instance,
          ownerClass: init.owner,
        });
      }
      return instance;
    }
    throw new PyRuntimeError(`TypeError: '${callee.kind}' object is not callable`, line, activeModuleFile);
  };

  const createStdModule = (modName: string): PyModule | null => {
    const nf = (
      name: string,
      fn: (args: PyValue[], kwargs: Map<string, PyValue>, line: number) => PyValue
    ): PyNativeFunc => ({ kind: 'native_func', name, fn });

    if (modName === 'math') {
      const attrs = new Map<string, PyValue>([
        ['pi', { kind: 'float', value: Math.PI }],
        ['e', { kind: 'float', value: Math.E }],
        ['sqrt', nf('math.sqrt', (a, _, l) => {
          const x = toNumber(a[0] ?? PY_NONE, l);
          if (x < 0) throw new PyRuntimeError('ValueError: math domain error', l, activeModuleFile);
          return { kind: 'float', value: Math.sqrt(x) };
        })],
        ['ceil', nf('math.ceil', (a, _, l) => ({ kind: 'int', value: Math.ceil(toNumber(a[0] ?? PY_NONE, l)) }))],
        ['floor', nf('math.floor', (a, _, l) => ({ kind: 'int', value: Math.floor(toNumber(a[0] ?? PY_NONE, l)) }))],
        ['fabs', nf('math.fabs', (a, _, l) => ({ kind: 'float', value: Math.abs(toNumber(a[0] ?? PY_NONE, l)) }))],
        ['pow', nf('math.pow', (a, _, l) => ({ kind: 'float', value: Math.pow(toNumber(a[0] ?? PY_NONE, l), toNumber(a[1] ?? PY_NONE, l)) }))],
        ['sin', nf('math.sin', (a, _, l) => ({ kind: 'float', value: Math.sin(toNumber(a[0] ?? PY_NONE, l)) }))],
        ['cos', nf('math.cos', (a, _, l) => ({ kind: 'float', value: Math.cos(toNumber(a[0] ?? PY_NONE, l)) }))],
        ['tan', nf('math.tan', (a, _, l) => ({ kind: 'float', value: Math.tan(toNumber(a[0] ?? PY_NONE, l)) }))],
        ['log', nf('math.log', (a, _, l) => {
          const x = toNumber(a[0] ?? PY_NONE, l);
          if (x <= 0) throw new PyRuntimeError('ValueError: math domain error', l, activeModuleFile);
          const base = a[1] ? toNumber(a[1], l) : Math.E;
          return { kind: 'float', value: Math.log(x) / Math.log(base) };
        })],
        ['log10', nf('math.log10', (a, _, l) => ({ kind: 'float', value: Math.log10(toNumber(a[0] ?? PY_NONE, l)) }))],
        ['gcd', nf('math.gcd', (a, _, l) => {
          let x = Math.abs(Math.trunc(toNumber(a[0] ?? PY_NONE, l)));
          let y = Math.abs(Math.trunc(toNumber(a[1] ?? PY_NONE, l)));
          while (y) { const t = y; y = x % y; x = t; }
          return { kind: 'int', value: x };
        })],
        ['isclose', nf('math.isclose', (a, kw, l) => {
          const x = toNumber(a[0] ?? PY_NONE, l);
          const y = toNumber(a[1] ?? PY_NONE, l);
          const relTol = kw.get('rel_tol') ? toNumber(kw.get('rel_tol')!, l) : 1e-9;
          const absTol = kw.get('abs_tol') ? toNumber(kw.get('abs_tol')!, l) : 0;
          return { kind: 'bool', value: Math.abs(x - y) <= Math.max(relTol * Math.max(Math.abs(x), Math.abs(y)), absTol) };
        })],
      ]);
      return { kind: 'module', name: 'math', attrs };
    }

    if (modName === 'json') {
      const attrs = new Map<string, PyValue>([
        ['dumps', nf('json.dumps', (a, kw, l) => {
          const jsObj = pyToJs(a[0] ?? PY_NONE, l);
          const indentVal = kw.get('indent');
          const indent = indentVal && (indentVal.kind === 'int' || indentVal.kind === 'float')
            ? Math.trunc(indentVal.value)
            : undefined;
          return { kind: 'str', value: JSON.stringify(jsObj, null, indent) };
        })],
        ['loads', nf('json.loads', (a, _, l) => {
          const raw = a[0];
          if (!raw || raw.kind !== 'str') {
            throw new PyRuntimeError('TypeError: the JSON object must be str', l, activeModuleFile);
          }
          try {
            return jsToPy(JSON.parse(raw.value));
          } catch (e) {
            throw new PyRuntimeError(`JSONDecodeError: ${e instanceof Error ? e.message : 'invalid JSON'}`, l, activeModuleFile);
          }
        })],
      ]);
      return { kind: 'module', name: 'json', attrs };
    }

    if (modName === 'random') {
      const attrs = new Map<string, PyValue>([
        ['seed', nf('random.seed', (a, _, l) => {
          randomSeedState = a[0] ? Math.trunc(toNumber(a[0], l)) >>> 0 : null;
          return PY_NONE;
        })],
        ['random', nf('random.random', () => ({ kind: 'float', value: nextRandom() }))],
        ['randint', nf('random.randint', (a, _, l) => {
          const lo = Math.trunc(toNumber(a[0] ?? PY_NONE, l));
          const hi = Math.trunc(toNumber(a[1] ?? PY_NONE, l));
          if (lo > hi) throw new PyRuntimeError('ValueError: empty range for randint()', l, activeModuleFile);
          return { kind: 'int', value: Math.floor(nextRandom() * (hi - lo + 1)) + lo };
        })],
        ['uniform', nf('random.uniform', (a, _, l) => {
          const lo = toNumber(a[0] ?? PY_NONE, l);
          const hi = toNumber(a[1] ?? PY_NONE, l);
          return { kind: 'float', value: lo + nextRandom() * (hi - lo) };
        })],
        ['choice', nf('random.choice', (a, _, l) => {
          const items = toIterable(a[0] ?? PY_NONE, l);
          if (items.length === 0) throw new PyRuntimeError('IndexError: Cannot choose from an empty sequence', l, activeModuleFile);
          return items[Math.floor(nextRandom() * items.length)];
        })],
        ['shuffle', nf('random.shuffle', (a, _, l) => {
          const target = a[0];
          if (!target || target.kind !== 'list') {
            throw new PyRuntimeError('TypeError: shuffle() expects a list', l, activeModuleFile);
          }
          for (let i = target.items.length - 1; i > 0; i--) {
            const j = Math.floor(nextRandom() * (i + 1));
            [target.items[i], target.items[j]] = [target.items[j], target.items[i]];
          }
          return PY_NONE;
        })],
      ]);
      return { kind: 'module', name: 'random', attrs };
    }

    if (modName === 'statistics') {
      const attrs = new Map<string, PyValue>([
        ['mean', nf('statistics.mean', (a, _, l) => {
          const nums = toIterable(a[0] ?? PY_NONE, l).map((x) => toNumber(x, l));
          if (nums.length === 0) throw new PyRuntimeError('ValueError: mean requires at least one data point', l, activeModuleFile);
          return { kind: 'float', value: nums.reduce((s, n) => s + n, 0) / nums.length };
        })],
        ['median', nf('statistics.median', (a, _, l) => {
          const nums = toIterable(a[0] ?? PY_NONE, l).map((x) => toNumber(x, l)).sort((x, y) => x - y);
          if (nums.length === 0) throw new PyRuntimeError('ValueError: no median for empty data', l, activeModuleFile);
          const mid = Math.floor(nums.length / 2);
          const val = nums.length % 2 === 1 ? nums[mid] : (nums[mid - 1] + nums[mid]) / 2;
          return { kind: Number.isInteger(val) ? 'int' : 'float', value: val };
        })],
        ['stdev', nf('statistics.stdev', (a, _, l) => {
          const nums = toIterable(a[0] ?? PY_NONE, l).map((x) => toNumber(x, l));
          if (nums.length < 2) throw new PyRuntimeError('ValueError: stdev requires at least two data points', l, activeModuleFile);
          const avg = nums.reduce((s, n) => s + n, 0) / nums.length;
          const variance = nums.reduce((s, n) => s + (n - avg) ** 2, 0) / (nums.length - 1);
          return { kind: 'float', value: Math.sqrt(variance) };
        })],
      ]);
      return { kind: 'module', name: 'statistics', attrs };
    }

    if (modName === 'datetime') {
      const pad2 = (n: number) => String(n).padStart(2, '0');
      const dateCls: PyClass = {
        kind: 'class',
        name: 'date',
        methods: new Map(),
        classAttrs: new Map(),
        line: 1,
      };
      const dtCls: PyClass = {
        kind: 'class',
        name: 'datetime',
        base: dateCls,
        methods: new Map(),
        classAttrs: new Map(),
        line: 1,
      };

      const makeDateInstance = (d: Date, clsName: 'date' | 'datetime'): PyInstance => {
        const cls = clsName === 'date' ? dateCls : dtCls;
        const isoStr =
          clsName === 'date'
            ? `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
            : `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
        const instAttrs = new Map<string, PyValue>([
          ['year', { kind: 'int', value: d.getFullYear() }],
          ['month', { kind: 'int', value: d.getMonth() + 1 }],
          ['day', { kind: 'int', value: d.getDate() }],
          ['hour', { kind: 'int', value: d.getHours() }],
          ['minute', { kind: 'int', value: d.getMinutes() }],
          ['second', { kind: 'int', value: d.getSeconds() }],
          ['isoformat', nf(`${clsName}.isoformat`, () => ({ kind: 'str', value: isoStr }))],
          ['strftime', nf(`${clsName}.strftime`, (args) => {
            const fmt = args[0] ? pyRepr(args[0], true) : '%Y-%m-%d';
            const rendered = fmt
              .replace(/%Y/g, String(d.getFullYear()))
              .replace(/%m/g, pad2(d.getMonth() + 1))
              .replace(/%d/g, pad2(d.getDate()))
              .replace(/%H/g, pad2(d.getHours()))
              .replace(/%M/g, pad2(d.getMinutes()))
              .replace(/%S/g, pad2(d.getSeconds()));
            return { kind: 'str', value: rendered };
          })],
        ]);
        return { kind: 'instance', cls, attrs: instAttrs };
      };

      dateCls.classAttrs.set('today', nf('date.today', () => makeDateInstance(new Date(), 'date')));
      dateCls.classAttrs.set(
        'fromisoformat',
        nf('date.fromisoformat', (a) => {
          const raw = pyRepr(a[0] ?? PY_NONE, true);
          const parts = raw.split('-').map(Number);
          const dt = parts.length >= 3 ? new Date(parts[0], parts[1] - 1, parts[2]) : new Date(raw);
          return makeDateInstance(dt, 'date');
        })
      );
      dateCls.classAttrs.set(
        '__native_new__',
        nf('date', (args, _, l) => {
          const y = toNumber(args[0] ?? PY_NONE, l);
          const m = toNumber(args[1] ?? PY_NONE, l);
          const day = toNumber(args[2] ?? PY_NONE, l);
          return makeDateInstance(new Date(y, m - 1, day), 'date');
        })
      );

      dtCls.classAttrs.set('now', nf('datetime.now', () => makeDateInstance(new Date(), 'datetime')));
      dtCls.classAttrs.set('today', nf('datetime.today', () => makeDateInstance(new Date(), 'datetime')));
      dtCls.classAttrs.set(
        '__native_new__',
        nf('datetime', (args, _, l) => {
          const y = toNumber(args[0] ?? PY_NONE, l);
          const m = toNumber(args[1] ?? PY_NONE, l);
          const day = toNumber(args[2] ?? PY_NONE, l);
          const h = args[3] ? toNumber(args[3], l) : 0;
          const min = args[4] ? toNumber(args[4], l) : 0;
          const sec = args[5] ? toNumber(args[5], l) : 0;
          return makeDateInstance(new Date(y, m - 1, day, h, min, sec), 'datetime');
        })
      );

      const attrs = new Map<string, PyValue>([
        ['date', dateCls],
        ['datetime', dtCls],
        ['today', nf('datetime.today', () => makeDateInstance(new Date(), 'date'))],
      ]);
      return { kind: 'module', name: 'datetime', attrs };
    }

    if (modName === 'tkinter') {
      const tkWidgetClassCache = new Map<string, PyClass>();
      const getWidgetClass = (name: string): PyClass => {
        if (!tkWidgetClassCache.has(name)) {
          tkWidgetClassCache.set(name, {
            kind: 'class',
            name,
            methods: new Map(),
            classAttrs: new Map(),
            line: 1,
          });
        }
        return tkWidgetClassCache.get(name)!;
      };

      const applyWidgetOptions = (rec: TkWidgetRecord, kwargs: Map<string, PyValue>, line: number) => {
        const getStrOpt = (...keys: string[]): string | undefined => {
          for (const k of keys) {
            const v = kwargs.get(k);
            if (v !== undefined && v.kind !== 'none') return pyRepr(v, true);
          }
          return undefined;
        };
        const getNumOpt = (...keys: string[]): number | undefined => {
          for (const k of keys) {
            const v = kwargs.get(k);
            if (v !== undefined && v.kind !== 'none') {
              if (v.kind === 'int' || v.kind === 'float') return v.value;
              const parsed = Number(pyRepr(v, true));
              if (!Number.isNaN(parsed)) return parsed;
            }
          }
          return undefined;
        };

        const text = getStrOpt('text');
        if (text !== undefined) rec.props.text = text;
        const bg = getStrOpt('bg', 'background');
        if (bg !== undefined) rec.props.bg = bg;
        const fg = getStrOpt('fg', 'foreground');
        if (fg !== undefined) rec.props.fg = fg;
        const relief = getStrOpt('relief');
        if (relief !== undefined) rec.props.relief = relief;
        const label = getStrOpt('label');
        if (label !== undefined) rec.props.label = label;
        const orient = getStrOpt('orient');
        if (orient === 'horizontal' || orient === 'vertical') rec.props.orient = orient;
        const state = getStrOpt('state');
        if (state === 'normal' || state === 'disabled') rec.props.state = state;

        if (kwargs.has('font')) {
          rec.props.font = parseFontArg(kwargs.get('font'));
        }
        const width = getNumOpt('width');
        if (width !== undefined) rec.props.width = width;
        const height = getNumOpt('height');
        if (height !== undefined) rec.props.height = height;
        const padx = getNumOpt('padx');
        if (padx !== undefined) rec.props.padx = padx;
        const pady = getNumOpt('pady');
        if (pady !== undefined) rec.props.pady = pady;
        const bd = getNumOpt('bd', 'borderwidth');
        if (bd !== undefined) rec.props.bd = bd;
        const fromVal = getNumOpt('from_', 'from');
        if (fromVal !== undefined) rec.props.from_ = fromVal;
        const toVal = getNumOpt('to');
        if (toVal !== undefined) rec.props.to = toVal;

        const cmd = kwargs.get('command');
        if (cmd !== undefined) {
          if (cmd.kind === 'none') {
            rec.command = undefined;
            rec.commandName = undefined;
            rec.commandLine = undefined;
          } else {
            rec.command = cmd;
            if (cmd.kind === 'function') {
              rec.commandName = cmd.name;
              rec.commandLine = cmd.line;
            } else if (cmd.kind === 'bound_method') {
              rec.commandName = `${cmd.instance.cls.name}.${cmd.fn.name}`;
              rec.commandLine = cmd.fn.line;
            }
          }
        }

        const tv = kwargs.get('textvariable');
        if (tv && tv.kind === 'instance') {
          const vid = tv.attrs.get('__tk_var_id__');
          if (vid && vid.kind === 'str' && tkVars.has(vid.value)) {
            rec.textVar = tkVars.get(vid.value)!;
          }
        }
        const cv = kwargs.get('variable');
        if (cv && cv.kind === 'instance') {
          const vid = cv.attrs.get('__tk_var_id__');
          if (vid && vid.kind === 'str' && tkVars.has(vid.value)) {
            rec.checkVar = tkVars.get(vid.value)!;
          }
        }
        void line;
      };

      const makeTkVar = (varType: 'str' | 'int' | 'float' | 'bool', clsName: string): PyClass => {
        const cls = getWidgetClass(clsName);
        cls.classAttrs.set(
          '__native_new__',
          nf(clsName, (args, kwargs, line) => {
            const id = `tkvar-${nextTkVarNum++}`;
            let initVal: PyValue =
              varType === 'str'
                ? { kind: 'str', value: '' }
                : varType === 'int'
                ? { kind: 'int', value: 0 }
                : varType === 'float'
                ? { kind: 'float', value: 0 }
                : { kind: 'bool', value: false };

            const rawVal = kwargs.get('value') ?? (args.length >= 2 ? args[1] : args.length === 1 && args[0].kind !== 'instance' ? args[0] : undefined);
            if (rawVal !== undefined && rawVal.kind !== 'none') {
              if (varType === 'str') initVal = { kind: 'str', value: pyRepr(rawVal, true) };
              else if (varType === 'int') initVal = { kind: 'int', value: Math.trunc(toNumber(rawVal, line)) };
              else if (varType === 'float') initVal = { kind: 'float', value: toNumber(rawVal, line) };
              else initVal = { kind: 'bool', value: isTruthy(rawVal) };
            }

            const rec: TkVarRecord = { id, varType, value: initVal };
            tkVars.set(id, rec);

            const attrs = new Map<string, PyValue>([
              ['__tk_var_id__', { kind: 'str', value: id }],
              ['__tk_repr__', { kind: 'str', value: `${clsName}(${pyRepr(rec.value, false)})` }],
              ['get', nf(`${clsName}.get`, () => rec.value)],
              [
                'set',
                nf(`${clsName}.set`, (a, _, l) => {
                  const next = a[0] ?? PY_NONE;
                  if (varType === 'str') rec.value = { kind: 'str', value: pyRepr(next, true) };
                  else if (varType === 'int') rec.value = { kind: 'int', value: Math.trunc(toNumber(next, l)) };
                  else if (varType === 'float') rec.value = { kind: 'float', value: toNumber(next, l) };
                  else rec.value = { kind: 'bool', value: isTruthy(next) };
                  attrs.set('__tk_repr__', { kind: 'str', value: `${clsName}(${pyRepr(rec.value, false)})` });
                  return PY_NONE;
                }),
              ],
            ]);
            return { kind: 'instance', cls, attrs };
          })
        );
        return cls;
      };

      const makeWidgetInstance = (
        kind: TkWidgetKind,
        clsName: string,
        parentArg: PyValue | undefined,
        kwargs: Map<string, PyValue>,
        line: number
      ): PyInstance => {
        const id = `tk-${kind}-${nextTkWidgetNum++}`;
        let parentId: string | null = null;
        if (kind === 'window') {
          tkRootId = id;
        } else if (parentArg && parentArg.kind === 'instance') {
          const pid = parentArg.attrs.get('__tk_id__');
          if (pid && pid.kind === 'str') parentId = pid.value;
        } else if (tkRootId) {
          parentId = tkRootId;
        }

        const rec: TkWidgetRecord = {
          id,
          kind,
          parentId,
          sourceLine: line,
          moduleFile: activeModuleFile ?? 'main.py',
          packed: kind === 'window',
          props:
            kind === 'window'
              ? { title: 'Fenêtre Tkinter', bg: '#f8fafc', width: 420, height: 340 }
              : kind === 'canvas'
              ? { width: 340, height: 180, bg: '#ffffff' }
              : kind === 'scale'
              ? { from_: 0, to: 100, orient: 'horizontal', numericValue: 0 }
              : kind === 'entry'
              ? { value: '' }
              : kind === 'checkbutton'
              ? { checked: false }
              : kind === 'listbox'
              ? { items: [] }
              : {},
          canvasItems: [],
          childrenIds: [],
        };

        applyWidgetOptions(rec, kwargs, line);
        if (kind === 'scale' && rec.props.numericValue === undefined) {
          rec.props.numericValue = rec.props.from_ ?? 0;
        }
        tkWidgets.set(id, rec);

        const updateRepr = () => {
          const preview =
            rec.props.title ??
            rec.props.text ??
            (rec.kind === 'canvas' ? `${rec.props.width ?? 340}x${rec.props.height ?? 180}` : '');
          attrs.set('__tk_repr__', {
            kind: 'str',
            value: preview ? `<Tk.${clsName} "${preview.slice(0, 24)}">` : `<Tk.${clsName}>`,
          });
        };

        const cls = getWidgetClass(clsName);
        const attachToParent = () => {
          rec.packed = true;
          const pId = rec.parentId ?? tkRootId;
          if (pId && pId !== rec.id) {
            rec.parentId = pId;
            const parent = tkWidgets.get(pId);
            if (parent && !parent.childrenIds.includes(rec.id)) {
              parent.childrenIds.push(rec.id);
            }
          }
        };

        const getPropAsPy = (key: string): PyValue => {
          if (key === 'text') {
            return { kind: 'str', value: rec.textVar ? pyRepr(rec.textVar.value, true) : (rec.props.text ?? '') };
          }
          if (key === 'bg' || key === 'background') return { kind: 'str', value: rec.props.bg ?? '' };
          if (key === 'fg' || key === 'foreground') return { kind: 'str', value: rec.props.fg ?? '' };
          if (key === 'state') return { kind: 'str', value: rec.props.state ?? 'normal' };
          if (key === 'width') return { kind: 'int', value: rec.props.width ?? 0 };
          if (key === 'height') return { kind: 'int', value: rec.props.height ?? 0 };
          return PY_NONE;
        };

        const configFn = nf(`${clsName}.config`, (_, kw, l) => {
          applyWidgetOptions(rec, kw, l);
          updateRepr();
          return PY_NONE;
        });

        const attrs = new Map<string, PyValue>([
          ['__tk_id__', { kind: 'str', value: id }],
          ['config', configFn],
          ['configure', configFn],
          [
            'cget',
            nf(`${clsName}.cget`, (a) => getPropAsPy(a[0] ? pyRepr(a[0], true) : '')),
          ],
          [
            '__getitem__',
            nf(`${clsName}.__getitem__`, (a) => getPropAsPy(a[0] ? pyRepr(a[0], true) : '')),
          ],
          [
            '__setitem__',
            nf(`${clsName}.__setitem__`, (a, _, l) => {
              const key = a[0] ? pyRepr(a[0], true) : '';
              const val = a[1] ?? PY_NONE;
              const kw = new Map<string, PyValue>([[key, val]]);
              applyWidgetOptions(rec, kw, l);
              updateRepr();
              return PY_NONE;
            }),
          ],
          [
            'pack',
            nf(`${clsName}.pack`, (_, kw) => {
              attachToParent();
              const sideRaw = kw.get('side') ? pyRepr(kw.get('side')!, true).toLowerCase() : undefined;
              const fillRaw = kw.get('fill') ? pyRepr(kw.get('fill')!, true).toLowerCase() : undefined;
              const padxVal = kw.get('padx');
              const padyVal = kw.get('pady');
              const toPad = (v: PyValue | undefined): number | undefined => {
                if (!v || v.kind === 'none') return undefined;
                if (v.kind === 'int' || v.kind === 'float') return v.value;
                if ((v.kind === 'tuple' || v.kind === 'list') && v.items[0] && (v.items[0].kind === 'int' || v.items[0].kind === 'float')) {
                  return v.items[0].value;
                }
                return undefined;
              };
              rec.layout = {
                manager: 'pack',
                side:
                  sideRaw === 'left' || sideRaw === 'right' || sideRaw === 'bottom' || sideRaw === 'top'
                    ? sideRaw
                    : 'top',
                fill:
                  fillRaw === 'x' || fillRaw === 'y' || fillRaw === 'both' || fillRaw === 'none'
                    ? fillRaw
                    : 'none',
                expand: kw.has('expand') ? isTruthy(kw.get('expand')!) : false,
                padx: toPad(padxVal),
                pady: toPad(padyVal),
              };
              return PY_NONE;
            }),
          ],
          [
            'grid',
            nf(`${clsName}.grid`, (_, kw, l) => {
              attachToParent();
              const row = kw.has('row') ? Math.trunc(toNumber(kw.get('row')!, l)) : 0;
              const column = kw.has('column') ? Math.trunc(toNumber(kw.get('column')!, l)) : 0;
              const columnspan = kw.has('columnspan') ? Math.trunc(toNumber(kw.get('columnspan')!, l)) : 1;
              const padx = kw.has('padx') ? Math.trunc(toNumber(kw.get('padx')!, l)) : undefined;
              const pady = kw.has('pady') ? Math.trunc(toNumber(kw.get('pady')!, l)) : undefined;
              rec.layout = {
                manager: 'grid',
                row,
                column,
                columnspan,
                padx,
                pady,
              };
              return PY_NONE;
            }),
          ],
          [
            'after',
            nf(`${clsName}.after`, (a, _, l) => {
              const delayMs = Math.max(16, Math.trunc(toNumber(a[0] ?? { kind: 'int', value: 100 }, l)));
              const cb = a[1];
              if (!cb || cb.kind === 'none') return PY_NONE;
              const tid = nextTkTimerId++;
              tkTimers.push({
                id: tid,
                dueAt: tkSimNow + delayMs,
                delay: delayMs,
                callback: cb,
                line: l,
              });
              return { kind: 'int', value: tid };
            }),
          ],
          [
            'after_cancel',
            nf(`${clsName}.after_cancel`, (a, _, l) => {
              if (a[0] && a[0].kind !== 'none') {
                const tid = Math.trunc(toNumber(a[0], l));
                tkTimers = tkTimers.filter((t) => t.id !== tid);
              }
              return PY_NONE;
            }),
          ],
          [
            'destroy',
            nf(`${clsName}.destroy`, () => {
              rec.packed = false;
              if (rec.parentId) {
                const p = tkWidgets.get(rec.parentId);
                if (p) p.childrenIds = p.childrenIds.filter((c) => c !== rec.id);
              }
              return PY_NONE;
            }),
          ],
        ]);

        if (kind === 'window') {
          attrs.set(
            'title',
            nf('Tk.title', (a) => {
              if (a[0]) {
                rec.props.title = pyRepr(a[0], true);
                updateRepr();
              }
              return { kind: 'str', value: rec.props.title ?? '' };
            })
          );
          attrs.set(
            'geometry',
            nf('Tk.geometry', (a) => {
              if (a[0]) {
                const spec = pyRepr(a[0], true);
                const m = spec.match(/^(\d+)x(\d+)/);
                if (m) {
                  rec.props.width = Number(m[1]);
                  rec.props.height = Number(m[2]);
                }
              }
              return PY_NONE;
            })
          );
          attrs.set(
            'mainloop',
            nf('Tk.mainloop', () => PY_NONE)
          );
        }

        if (kind === 'entry') {
          attrs.set(
            'get',
            nf('Entry.get', () => ({
              kind: 'str',
              value: rec.textVar ? pyRepr(rec.textVar.value, true) : (rec.props.value ?? ''),
            }))
          );
          attrs.set(
            'insert',
            nf('Entry.insert', (a) => {
              const cur = rec.textVar ? pyRepr(rec.textVar.value, true) : (rec.props.value ?? '');
              const txt = a[1] ? pyRepr(a[1], true) : '';
              const idxRaw = a[0] ? pyRepr(a[0], true) : 'end';
              const next = idxRaw === '0' ? txt + cur : cur + txt;
              rec.props.value = next;
              if (rec.textVar) rec.textVar.value = { kind: 'str', value: next };
              return PY_NONE;
            })
          );
          attrs.set(
            'delete',
            nf('Entry.delete', (a) => {
              const startRaw = a[0] ? pyRepr(a[0], true) : '0';
              const endRaw = a[1] ? pyRepr(a[1], true) : 'end';
              if (startRaw === '0' && endRaw.toLowerCase() === 'end') {
                rec.props.value = '';
                if (rec.textVar) rec.textVar.value = { kind: 'str', value: '' };
              } else {
                const cur = rec.textVar ? pyRepr(rec.textVar.value, true) : (rec.props.value ?? '');
                const s = Math.max(0, Number(startRaw) || 0);
                const e = endRaw.toLowerCase() === 'end' ? cur.length : Number(endRaw) || s + 1;
                const next = cur.slice(0, s) + cur.slice(e);
                rec.props.value = next;
                if (rec.textVar) rec.textVar.value = { kind: 'str', value: next };
              }
              return PY_NONE;
            })
          );
        }

        if (kind === 'scale') {
          attrs.set(
            'get',
            nf('Scale.get', () => ({
              kind: 'float',
              value: rec.props.numericValue ?? rec.props.from_ ?? 0,
            }))
          );
          attrs.set(
            'set',
            nf('Scale.set', (a, _, l) => {
              const v = toNumber(a[0] ?? { kind: 'int', value: 0 }, l);
              rec.props.numericValue = v;
              return PY_NONE;
            })
          );
        }

        if (kind === 'listbox') {
          attrs.set(
            'insert',
            nf('Listbox.insert', (a) => {
              const items = rec.props.items ?? (rec.props.items = []);
              const idxRaw = a[0] ? pyRepr(a[0], true) : 'end';
              const txt = a[1] ? pyRepr(a[1], true) : '';
              if (idxRaw.toLowerCase() === 'end') {
                items.push(txt);
              } else {
                const idx = Math.max(0, Math.min(items.length, Number(idxRaw) || 0));
                items.splice(idx, 0, txt);
              }
              return PY_NONE;
            })
          );
          attrs.set(
            'delete',
            nf('Listbox.delete', (a) => {
              const items = rec.props.items ?? (rec.props.items = []);
              const startRaw = a[0] ? pyRepr(a[0], true) : '0';
              const endRaw = a[1] ? pyRepr(a[1], true) : startRaw;
              if (startRaw === '0' && endRaw.toLowerCase() === 'end') {
                rec.props.items = [];
              } else {
                const s = Math.max(0, Number(startRaw) || 0);
                const e = endRaw.toLowerCase() === 'end' ? items.length - 1 : Number(endRaw) || s;
                items.splice(s, Math.max(0, e - s + 1));
              }
              return PY_NONE;
            })
          );
          attrs.set(
            'size',
            nf('Listbox.size', () => ({ kind: 'int', value: (rec.props.items ?? []).length }))
          );
          attrs.set(
            'get',
            nf('Listbox.get', (a) => {
              const items = rec.props.items ?? [];
              const idx = Math.max(0, Math.min(items.length - 1, Number(a[0] ? pyRepr(a[0], true) : 0) || 0));
              return { kind: 'str', value: items[idx] ?? '' };
            })
          );
        }

        if (kind === 'canvas') {
          const parseTags = (val: PyValue | undefined): string[] => {
            if (!val || val.kind === 'none') return [];
            if (val.kind === 'str') return [val.value];
            if (val.kind === 'list' || val.kind === 'tuple') return val.items.map((x) => pyRepr(x, true));
            return [];
          };
          const extractCoords = (args: PyValue[], l: number): number[] => {
            const out: number[] = [];
            for (const a of args) {
              if (a.kind === 'list' || a.kind === 'tuple') {
                for (const sub of a.items) out.push(toNumber(sub, l));
              } else {
                out.push(toNumber(a, l));
              }
            }
            return out;
          };
          const addCanvasShape = (
            shapeKind: TkCanvasItem['kind'],
            args: PyValue[],
            kw: Map<string, PyValue>,
            l: number
          ): PyValue => {
            const itemId = nextTkCanvasItemId++;
            const coords = extractCoords(args, l);
            const item: TkCanvasItem = {
              id: itemId,
              kind: shapeKind,
              coords,
              fill: kw.has('fill') ? pyRepr(kw.get('fill')!, true) : undefined,
              outline: kw.has('outline') ? pyRepr(kw.get('outline')!, true) : undefined,
              width: kw.has('width') ? toNumber(kw.get('width')!, l) : undefined,
              text: kw.has('text') ? pyRepr(kw.get('text')!, true) : undefined,
              font: kw.has('font') ? parseFontArg(kw.get('font')) : undefined,
              anchor: kw.has('anchor') ? pyRepr(kw.get('anchor')!, true) : undefined,
              tags: parseTags(kw.get('tags') ?? kw.get('tag')),
              sourceLine: l,
              moduleFile: activeModuleFile ?? 'main.py',
            };
            rec.canvasItems.push(item);
            return { kind: 'int', value: itemId };
          };

          attrs.set('create_rectangle', nf('Canvas.create_rectangle', (a, kw, l) => addCanvasShape('rectangle', a, kw, l)));
          attrs.set('create_oval', nf('Canvas.create_oval', (a, kw, l) => addCanvasShape('oval', a, kw, l)));
          attrs.set('create_line', nf('Canvas.create_line', (a, kw, l) => addCanvasShape('line', a, kw, l)));
          attrs.set('create_polygon', nf('Canvas.create_polygon', (a, kw, l) => addCanvasShape('polygon', a, kw, l)));
          attrs.set('create_text', nf('Canvas.create_text', (a, kw, l) => addCanvasShape('text', a, kw, l)));
          attrs.set(
            'delete',
            nf('Canvas.delete', (a) => {
              const target = a[0];
              if (!target || target.kind === 'none') return PY_NONE;
              if (target.kind === 'str') {
                if (target.value === 'all') {
                  rec.canvasItems = [];
                } else {
                  rec.canvasItems = rec.canvasItems.filter((it) => !it.tags.includes(target.value));
                }
              } else if (target.kind === 'int' || target.kind === 'float') {
                const targetId = Math.trunc(target.value);
                rec.canvasItems = rec.canvasItems.filter((it) => it.id !== targetId);
              }
              return PY_NONE;
            })
          );
          attrs.set(
            'coords',
            nf('Canvas.coords', (a, _, l) => {
              const target = a[0];
              if (!target) return { kind: 'list', items: [] };
              const targetId = target.kind === 'int' || target.kind === 'float' ? Math.trunc(target.value) : -1;
              const found = rec.canvasItems.find((it) => it.id === targetId);
              if (!found) return { kind: 'list', items: [] };
              if (a.length === 1) {
                return { kind: 'list', items: found.coords.map((c) => ({ kind: 'float', value: c })) };
              }
              found.coords = extractCoords(a.slice(1), l);
              return PY_NONE;
            })
          );
          attrs.set(
            'move',
            nf('Canvas.move', (a, _, l) => {
              const target = a[0];
              const dx = toNumber(a[1] ?? { kind: 'int', value: 0 }, l);
              const dy = toNumber(a[2] ?? { kind: 'int', value: 0 }, l);
              for (const it of rec.canvasItems) {
                const match =
                  target?.kind === 'str'
                    ? it.tags.includes(target.value)
                    : target && (target.kind === 'int' || target.kind === 'float')
                    ? it.id === Math.trunc(target.value)
                    : false;
                if (match) {
                  for (let k = 0; k < it.coords.length; k += 2) {
                    it.coords[k] += dx;
                    if (k + 1 < it.coords.length) it.coords[k + 1] += dy;
                  }
                }
              }
              return PY_NONE;
            })
          );
          attrs.set(
            'itemconfig',
            nf('Canvas.itemconfig', (a, kw, l) => {
              const target = a[0];
              for (const it of rec.canvasItems) {
                const match =
                  target?.kind === 'str'
                    ? it.tags.includes(target.value)
                    : target && (target.kind === 'int' || target.kind === 'float')
                    ? it.id === Math.trunc(target.value)
                    : false;
                if (match) {
                  if (kw.has('fill')) it.fill = pyRepr(kw.get('fill')!, true);
                  if (kw.has('outline')) it.outline = pyRepr(kw.get('outline')!, true);
                  if (kw.has('width')) it.width = toNumber(kw.get('width')!, l);
                  if (kw.has('text')) it.text = pyRepr(kw.get('text')!, true);
                }
              }
              return PY_NONE;
            })
          );
        }

        updateRepr();
        return { kind: 'instance', cls, attrs };
      };

      const makeWidgetCtor = (kind: TkWidgetKind, clsName: string): PyClass => {
        const cls = getWidgetClass(clsName);
        cls.classAttrs.set(
          '__native_new__',
          nf(clsName, (args, kwargs, line) => {
            const parent = kind === 'window' ? undefined : args[0];
            return makeWidgetInstance(kind, clsName, parent, kwargs, line);
          })
        );
        return cls;
      };

      const attrs = new Map<string, PyValue>([
        ['Tk', makeWidgetCtor('window', 'Tk')],
        ['Frame', makeWidgetCtor('frame', 'Frame')],
        ['Label', makeWidgetCtor('label', 'Label')],
        ['Button', makeWidgetCtor('button', 'Button')],
        ['Entry', makeWidgetCtor('entry', 'Entry')],
        ['Checkbutton', makeWidgetCtor('checkbutton', 'Checkbutton')],
        ['Scale', makeWidgetCtor('scale', 'Scale')],
        ['Canvas', makeWidgetCtor('canvas', 'Canvas')],
        ['Listbox', makeWidgetCtor('listbox', 'Listbox')],
        ['StringVar', makeTkVar('str', 'StringVar')],
        ['IntVar', makeTkVar('int', 'IntVar')],
        ['DoubleVar', makeTkVar('float', 'DoubleVar')],
        ['BooleanVar', makeTkVar('bool', 'BooleanVar')],
        ['END', { kind: 'str', value: 'end' }],
        ['LEFT', { kind: 'str', value: 'left' }],
        ['RIGHT', { kind: 'str', value: 'right' }],
        ['TOP', { kind: 'str', value: 'top' }],
        ['BOTTOM', { kind: 'str', value: 'bottom' }],
        ['BOTH', { kind: 'str', value: 'both' }],
        ['X', { kind: 'str', value: 'x' }],
        ['Y', { kind: 'str', value: 'y' }],
        ['NONE', { kind: 'str', value: 'none' }],
        ['HORIZONTAL', { kind: 'str', value: 'horizontal' }],
        ['VERTICAL', { kind: 'str', value: 'vertical' }],
        ['CENTER', { kind: 'str', value: 'center' }],
        ['W', { kind: 'str', value: 'w' }],
        ['E', { kind: 'str', value: 'e' }],
        ['N', { kind: 'str', value: 'n' }],
        ['S', { kind: 'str', value: 's' }],
        ['FLAT', { kind: 'str', value: 'flat' }],
        ['RAISED', { kind: 'str', value: 'raised' }],
        ['SUNKEN', { kind: 'str', value: 'sunken' }],
        ['RIDGE', { kind: 'str', value: 'ridge' }],
        ['GROOVE', { kind: 'str', value: 'groove' }],
        ['SOLID', { kind: 'str', value: 'solid' }],
      ]);
      return { kind: 'module', name: 'tkinter', attrs };
    }

    return null;
  };

  const loadModule = (modName: string, line: number): PyModule => {
    if (loadedModules.has(modName)) {
      return loadedModules.get(modName)!;
    }

    // 1. Check local multi-file Python modules (e.g. models.py -> import models)
    const fileKey = modules[`${modName}.py`] !== undefined
      ? `${modName}.py`
      : modules[modName] !== undefined
      ? modName
      : undefined;

    if (fileKey) {
      const modCode = modules[fileKey];
      const modEnv: EnvFrame = { name: fileKey, vars: new Map() };
      for (const b of BUILTIN_NAMES) {
        modEnv.vars.set(b, { kind: 'builtin', name: b });
      }
      modEnv.vars.set('__name__', { kind: 'str', value: modName });

      const prevLines = activeSourceLines;
      const prevFile = activeModuleFile;
      activeSourceLines = modCode.replace(/\r\n/g, '\n').split('\n');
      activeModuleFile = fileKey;
      try {
        const modTokens = lexPython(modCode);
        const modParser = new Parser(modTokens);
        const modAst = modParser.parseProgram();
        execBlock(modAst, modEnv);
      } finally {
        activeSourceLines = prevLines;
        activeModuleFile = prevFile;
      }

      const exported = new Map<string, PyValue>();
      for (const [k, v] of modEnv.vars.entries()) {
        if (v.kind === 'builtin' || k === '__name__') continue;
        exported.set(k, v);
      }
      const pyMod: PyModule = { kind: 'module', name: modName, attrs: exported };
      loadedModules.set(modName, pyMod);
      return pyMod;
    }

    // 2. Check built-in standard library modules
    const stdMod = createStdModule(modName);
    if (stdMod) {
      loadedModules.set(modName, stdMod);
      return stdMod;
    }

    throw new PyRuntimeError(`ModuleNotFoundError: No module named '${modName}'`, line, activeModuleFile);
  };

  const callBuiltin = (
    name: string,
    args: PyValue[],
    kwargs: Map<string, PyValue>,
    line: number
  ): PyValue => {
    if (EXCEPTION_BUILTINS.includes(name)) {
      const msg = args.length > 0 ? formatForPrint(args[0], line) : '';
      return { kind: 'exception', errorType: name, message: msg };
    }

    switch (name) {
      case 'print': {
        const sepVal = kwargs.get('sep');
        const sep = sepVal && sepVal.kind === 'str' ? sepVal.value : ' ';
        const text = args.map((a) => formatForPrint(a, line)).join(sep);
        output.push(text);
        outputEntries.push({
          index: output.length - 1,
          text,
          line,
          moduleFile: activeModuleFile ?? 'main.py',
          stepIndex: steps.length,
        });
        return PY_NONE;
      }
      case 'input': {
        const promptText = args[0] ? formatForPrint(args[0], line) : '';
        const idx = inputCursor++;
        const supplied = userInputs[idx] ?? '';
        inputPrompts.push({
          index: idx,
          prompt: promptText,
          value: supplied,
          line,
          moduleFile: activeModuleFile ?? 'main.py',
        });
        return { kind: 'str', value: supplied };
      }
      case 'len': {
        if (args.length !== 1) throw new PyRuntimeError('TypeError: len() takes exactly one argument', line, activeModuleFile);
        const t = args[0];
        if (t.kind === 'str') return { kind: 'int', value: t.value.length };
        if (t.kind === 'list' || t.kind === 'tuple') return { kind: 'int', value: t.items.length };
        if (t.kind === 'dict') return { kind: 'int', value: t.entries.size };
        if (t.kind === 'instance') {
          const lenFn = findClassMethod(t.cls, '__len__');
          if (lenFn) {
            return invokeFunction(lenFn.fn, [t], new Map(), line, { instance: t, ownerClass: lenFn.owner }, true);
          }
        }
        throw new PyRuntimeError(`TypeError: object of type '${t.kind}' has no len()`, line, activeModuleFile);
      }
      case 'range': {
        let start = 0;
        let stop = 0;
        let step = 1;
        if (args.length === 1) {
          stop = Math.trunc(toNumber(args[0], line));
        } else if (args.length === 2) {
          start = Math.trunc(toNumber(args[0], line));
          stop = Math.trunc(toNumber(args[1], line));
        } else if (args.length === 3) {
          start = Math.trunc(toNumber(args[0], line));
          stop = Math.trunc(toNumber(args[1], line));
          step = Math.trunc(toNumber(args[2], line));
        } else {
          throw new PyRuntimeError('TypeError: range() expects 1 to 3 arguments', line, activeModuleFile);
        }
        if (step === 0) throw new PyRuntimeError('ValueError: range() arg 3 must not be zero', line, activeModuleFile);
        const items: PyValue[] = [];
        for (let n = start; step > 0 ? n < stop : n > stop; n += step) {
          items.push({ kind: 'int', value: n });
          if (items.length > 500) break;
        }
        return { kind: 'list', items };
      }
      case 'int': {
        if (args.length === 0) return { kind: 'int', value: 0 };
        const a = args[0];
        if (a.kind === 'int' || a.kind === 'float') return { kind: 'int', value: Math.trunc(a.value) };
        if (a.kind === 'bool') return { kind: 'int', value: a.value ? 1 : 0 };
        if (a.kind === 'str') {
          const parsed = Number(a.value.trim());
          if (!a.value.trim() || !Number.isFinite(parsed) || !Number.isInteger(parsed)) {
            throw new PyRuntimeError(`ValueError: invalid literal for int(): '${a.value}'`, line, activeModuleFile);
          }
          return { kind: 'int', value: parsed };
        }
        throw new PyRuntimeError(`TypeError: int() argument cannot be '${a.kind}'`, line, activeModuleFile);
      }
      case 'float': {
        if (args.length === 0) return { kind: 'float', value: 0 };
        const a = args[0];
        if (a.kind === 'int' || a.kind === 'float') return { kind: 'float', value: a.value };
        if (a.kind === 'bool') return { kind: 'float', value: a.value ? 1 : 0 };
        if (a.kind === 'str') {
          const parsed = Number(a.value.trim().replace(',', '.'));
          if (!a.value.trim() || !Number.isFinite(parsed)) {
            throw new PyRuntimeError(`ValueError: could not convert string to float: '${a.value}'`, line, activeModuleFile);
          }
          return { kind: 'float', value: parsed };
        }
        throw new PyRuntimeError(`TypeError: float() argument cannot be '${a.kind}'`, line, activeModuleFile);
      }
      case 'str':
        return { kind: 'str', value: args.length === 0 ? '' : formatForPrint(args[0], line) };
      case 'bool':
        return { kind: 'bool', value: args.length === 0 ? false : isTruthy(args[0]) };
      case 'list':
        return { kind: 'list', items: args.length === 0 ? [] : [...toIterable(args[0], line)] };
      case 'tuple':
        return { kind: 'tuple', items: args.length === 0 ? [] : [...toIterable(args[0], line)] };
      case 'set': {
        const raw = args.length === 0 ? [] : toIterable(args[0], line);
        const unique: PyValue[] = [];
        for (const it of raw) {
          if (!unique.some((u) => pyEquals(u, it))) unique.push(it);
        }
        return { kind: 'list', items: unique };
      }
      case 'dict':
        return { kind: 'dict', entries: new Map() };
      case 'type': {
        const a = args[0] ?? PY_NONE;
        const typeName =
          a.kind === 'none'
            ? 'NoneType'
            : a.kind === 'instance'
            ? a.cls.name
            : a.kind;
        return { kind: 'str', value: `<class '${typeName}'>` };
      }
      case 'isinstance': {
        if (args.length !== 2) {
          throw new PyRuntimeError('TypeError: isinstance() expects 2 arguments', line, activeModuleFile);
        }
        const [obj, clsArg] = args;
        if (clsArg.kind === 'class') {
          return { kind: 'bool', value: obj.kind === 'instance' && isSubclassOf(obj.cls, clsArg) };
        }
        if (clsArg.kind === 'builtin') {
          const matchKind =
            (clsArg.name === 'int' && (obj.kind === 'int' || obj.kind === 'bool')) ||
            (clsArg.name === 'float' && obj.kind === 'float') ||
            (clsArg.name === 'str' && obj.kind === 'str') ||
            (clsArg.name === 'bool' && obj.kind === 'bool') ||
            (clsArg.name === 'list' && obj.kind === 'list') ||
            (clsArg.name === 'tuple' && obj.kind === 'tuple') ||
            (clsArg.name === 'dict' && obj.kind === 'dict');
          return { kind: 'bool', value: matchKind };
        }
        return { kind: 'bool', value: false };
      }
      case 'super': {
        const ctx = activeClassContext[activeClassContext.length - 1];
        if (!ctx) {
          throw new PyRuntimeError('RuntimeError: super(): no active class method context', line, activeModuleFile);
        }
        return { kind: 'super', instance: ctx.instance, startClass: ctx.ownerClass };
      }
      case 'hasattr': {
        const [obj, attrName] = args;
        if (!obj || !attrName || attrName.kind !== 'str') return { kind: 'bool', value: false };
        if (obj.kind === 'instance') {
          return {
            kind: 'bool',
            value:
              obj.attrs.has(attrName.value) ||
              findClassMethod(obj.cls, attrName.value) !== null ||
              findClassAttr(obj.cls, attrName.value) !== undefined,
          };
        }
        if (obj.kind === 'module') return { kind: 'bool', value: obj.attrs.has(attrName.value) };
        return { kind: 'bool', value: false };
      }
      case 'getattr': {
        const [obj, attrName, fallback] = args;
        if (!obj || !attrName || attrName.kind !== 'str') {
          throw new PyRuntimeError('TypeError: getattr() expects object and attribute name', line, activeModuleFile);
        }
        if (obj.kind === 'instance' && obj.attrs.has(attrName.value)) {
          return obj.attrs.get(attrName.value)!;
        }
        if (fallback !== undefined) return fallback;
        throw new PyRuntimeError(`AttributeError: object has no attribute '${attrName.value}'`, line, activeModuleFile);
      }
      case 'any': {
        const items = toIterable(args[0] ?? PY_NONE, line);
        return { kind: 'bool', value: items.some((it) => isTruthy(it)) };
      }
      case 'all': {
        const items = toIterable(args[0] ?? PY_NONE, line);
        return { kind: 'bool', value: items.every((it) => isTruthy(it)) };
      }
      case 'abs': {
        const v = toNumber(args[0] ?? PY_NONE, line);
        return { kind: args[0]?.kind === 'float' ? 'float' : 'int', value: Math.abs(v) };
      }
      case 'round': {
        const v = toNumber(args[0] ?? PY_NONE, line);
        const digits = args[1] ? Math.trunc(toNumber(args[1], line)) : 0;
        if (digits === 0) return { kind: 'int', value: Math.round(v) };
        const factor = Math.pow(10, digits);
        return { kind: 'float', value: Math.round(v * factor) / factor };
      }
      case 'sum': {
        const items = toIterable(args[0] ?? PY_NONE, line);
        let total = args[1] ? toNumber(args[1], line) : 0;
        let isFloat = args[1]?.kind === 'float';
        for (const it of items) {
          if (it.kind === 'float') isFloat = true;
          total += toNumber(it, line);
        }
        return { kind: isFloat ? 'float' : 'int', value: total };
      }
      case 'min':
      case 'max': {
        const items = args.length === 1 ? toIterable(args[0], line) : args;
        if (items.length === 0) throw new PyRuntimeError(`ValueError: ${name}() arg is an empty sequence`, line, activeModuleFile);
        const keyFn = kwargs.get('key');
        let best = items[0];
        let bestKey = keyFn ? invokeCallable(keyFn, [best], new Map(), line) : best;
        for (let k = 1; k < items.length; k++) {
          const curKey = keyFn ? invokeCallable(keyFn, [items[k]], new Map(), line) : items[k];
          const cmp = name === 'min' ? applyCompare('<', curKey, bestKey, line) : applyCompare('>', curKey, bestKey, line);
          if (cmp) {
            best = items[k];
            bestKey = curKey;
          }
        }
        return best;
      }
      case 'sorted': {
        const items = [...toIterable(args[0] ?? PY_NONE, line)];
        const rev = kwargs.get('reverse') ? isTruthy(kwargs.get('reverse')!) : false;
        const keyFn = kwargs.get('key');
        const keyed = items.map((item) => ({
          item,
          key: keyFn ? invokeCallable(keyFn, [item], new Map(), line) : item,
        }));
        keyed.sort((a, b) => {
          if (applyCompare('<', a.key, b.key, line)) return rev ? 1 : -1;
          if (applyCompare('>', a.key, b.key, line)) return rev ? -1 : 1;
          return 0;
        });
        return { kind: 'list', items: keyed.map((k) => k.item) };
      }
      case 'enumerate': {
        const items = toIterable(args[0] ?? PY_NONE, line);
        const start = args[1] ? Math.trunc(toNumber(args[1], line)) : 0;
        return {
          kind: 'list',
          items: items.map((it, idx) => ({
            kind: 'tuple',
            items: [{ kind: 'int', value: start + idx }, it],
          })),
        };
      }
      case 'zip': {
        const lists = args.map((a) => toIterable(a, line));
        const minLen = lists.length === 0 ? 0 : Math.min(...lists.map((l) => l.length));
        const zipped: PyValue[] = [];
        for (let k = 0; k < minLen; k++) {
          zipped.push({ kind: 'tuple', items: lists.map((l) => l[k]) });
        }
        return { kind: 'list', items: zipped };
      }
      case 'reversed': {
        const items = [...toIterable(args[0] ?? PY_NONE, line)].reverse();
        return { kind: 'list', items };
      }
      default:
        throw new PyRuntimeError(`NameError: name '${name}' is not defined`, line, activeModuleFile);
    }
  };

  const callMethod = (
    target: PyValue,
    name: string,
    args: PyValue[],
    kwargs: Map<string, PyValue>,
    line: number
  ): PyValue => {
    if (target.kind === 'list') {
      switch (name) {
        case 'append':
          if (args.length !== 1) throw new PyRuntimeError('TypeError: append() takes exactly one argument', line, activeModuleFile);
          target.items.push(args[0]);
          return PY_NONE;
        case 'extend':
          target.items.push(...toIterable(args[0] ?? PY_NONE, line));
          return PY_NONE;
        case 'pop': {
          if (target.items.length === 0) throw new PyRuntimeError('IndexError: pop from empty list', line, activeModuleFile);
          if (args.length === 0) return target.items.pop()!;
          let idx = Math.trunc(toNumber(args[0], line));
          if (idx < 0) idx += target.items.length;
          if (idx < 0 || idx >= target.items.length) throw new PyRuntimeError('IndexError: pop index out of range', line, activeModuleFile);
          return target.items.splice(idx, 1)[0];
        }
        case 'insert': {
          const idx = Math.trunc(toNumber(args[0] ?? PY_NONE, line));
          target.items.splice(Math.max(0, idx), 0, args[1] ?? PY_NONE);
          return PY_NONE;
        }
        case 'remove': {
          const idx = target.items.findIndex((it) => pyEquals(it, args[0] ?? PY_NONE));
          if (idx === -1) throw new PyRuntimeError('ValueError: list.remove(x): x not in list', line, activeModuleFile);
          target.items.splice(idx, 1);
          return PY_NONE;
        }
        case 'sort': {
          const rev = kwargs.get('reverse') ? isTruthy(kwargs.get('reverse')!) : false;
          const keyFn = kwargs.get('key');
          const keyed = target.items.map((item) => ({
            item,
            key: keyFn ? invokeCallable(keyFn, [item], new Map(), line) : item,
          }));
          keyed.sort((a, b) => {
            if (applyCompare('<', a.key, b.key, line)) return rev ? 1 : -1;
            if (applyCompare('>', a.key, b.key, line)) return rev ? -1 : 1;
            return 0;
          });
          target.items = keyed.map((k) => k.item);
          return PY_NONE;
        }
        case 'reverse':
          target.items.reverse();
          return PY_NONE;
        case 'count':
          return { kind: 'int', value: target.items.filter((it) => pyEquals(it, args[0] ?? PY_NONE)).length };
        case 'index': {
          const idx = target.items.findIndex((it) => pyEquals(it, args[0] ?? PY_NONE));
          if (idx === -1) throw new PyRuntimeError('ValueError: item is not in list', line, activeModuleFile);
          return { kind: 'int', value: idx };
        }
        case 'copy':
          return { kind: 'list', items: [...target.items] };
        case 'clear':
          target.items.length = 0;
          return PY_NONE;
      }
    }

    if (target.kind === 'str') {
      switch (name) {
        case 'upper':
          return { kind: 'str', value: target.value.toUpperCase() };
        case 'lower':
          return { kind: 'str', value: target.value.toLowerCase() };
        case 'capitalize':
          return {
            kind: 'str',
            value: target.value ? target.value[0].toUpperCase() + target.value.slice(1).toLowerCase() : '',
          };
        case 'title':
          return {
            kind: 'str',
            value: target.value.replace(/\b\w/g, (c) => c.toUpperCase()),
          };
        case 'strip':
          return { kind: 'str', value: target.value.trim() };
        case 'isdigit':
          return { kind: 'bool', value: /^\d+$/.test(target.value) };
        case 'isalpha':
          return { kind: 'bool', value: /^[a-zA-Z\u00C0-\u024F]+$/.test(target.value) };
        case 'format': {
          let argIdx = 0;
          const formatted = target.value.replace(/\{([^}]*)\}/g, (_, token: string) => {
            const key = token.trim();
            if (!key) {
              const v = args[argIdx++];
              return v ? formatForPrint(v, line) : '';
            }
            if (/^\d+$/.test(key)) {
              const v = args[Number(key)];
              return v ? formatForPrint(v, line) : '';
            }
            const kwVal = kwargs.get(key);
            return kwVal ? formatForPrint(kwVal, line) : `{${key}}`;
          });
          return { kind: 'str', value: formatted };
        }
        case 'split': {
          const sep = args[0] ? pyRepr(args[0], true) : undefined;
          const parts = sep !== undefined ? target.value.split(sep) : target.value.trim().split(/\s+/).filter(Boolean);
          return { kind: 'list', items: parts.map((p) => ({ kind: 'str', value: p })) };
        }
        case 'join': {
          const parts = toIterable(args[0] ?? PY_NONE, line).map((x) => {
            if (x.kind !== 'str') throw new PyRuntimeError('TypeError: sequence item expected str', line, activeModuleFile);
            return x.value;
          });
          return { kind: 'str', value: parts.join(target.value) };
        }
        case 'replace': {
          const from = pyRepr(args[0] ?? PY_NONE, true);
          const to = pyRepr(args[1] ?? PY_NONE, true);
          return { kind: 'str', value: target.value.split(from).join(to) };
        }
        case 'startswith':
          return { kind: 'bool', value: target.value.startsWith(pyRepr(args[0] ?? PY_NONE, true)) };
        case 'endswith':
          return { kind: 'bool', value: target.value.endsWith(pyRepr(args[0] ?? PY_NONE, true)) };
        case 'find':
          return { kind: 'int', value: target.value.indexOf(pyRepr(args[0] ?? PY_NONE, true)) };
        case 'count': {
          const sub = pyRepr(args[0] ?? PY_NONE, true);
          if (!sub) return { kind: 'int', value: target.value.length + 1 };
          return { kind: 'int', value: target.value.split(sub).length - 1 };
        }
      }
    }

    if (target.kind === 'dict') {
      switch (name) {
        case 'keys':
          return { kind: 'list', items: Array.from(target.entries.values()).map((e) => e.key) };
        case 'values':
          return { kind: 'list', items: Array.from(target.entries.values()).map((e) => e.value) };
        case 'items':
          return {
            kind: 'list',
            items: Array.from(target.entries.values()).map((e) => ({
              kind: 'tuple',
              items: [e.key, e.value],
            })),
          };
        case 'get': {
          const k = dictKeyHash(args[0] ?? PY_NONE);
          const found = target.entries.get(k);
          return found ? found.value : (args[1] ?? PY_NONE);
        }
        case 'update': {
          const other = args[0];
          if (other && other.kind === 'dict') {
            for (const [k, v] of other.entries.entries()) {
              target.entries.set(k, v);
            }
          }
          return PY_NONE;
        }
        case 'pop': {
          const k = dictKeyHash(args[0] ?? PY_NONE);
          const found = target.entries.get(k);
          if (!found) {
            if (args.length >= 2) return args[1];
            throw new PyRuntimeError(`KeyError: ${pyRepr(args[0] ?? PY_NONE)}`, line, activeModuleFile);
          }
          target.entries.delete(k);
          return found.value;
        }
      }
    }

    throw new PyRuntimeError(`AttributeError: '${target.kind}' object has no attribute '${name}'`, line, activeModuleFile);
  };

  const evalExpr = (node: ExprNode, env: EnvFrame): PyValue => {
    switch (node.type) {
      case 'num':
        return { kind: node.isFloat ? 'float' : 'int', value: node.value };
      case 'str':
        return { kind: 'str', value: node.value };
      case 'fstr':
        return { kind: 'str', value: evalFString(node.template, env, node.line) };
      case 'bool':
        return { kind: 'bool', value: node.value };
      case 'none':
        return PY_NONE;
      case 'name':
        return lookupVar(node.name, env, node.line);
      case 'lambda':
        return {
          kind: 'function',
          name: '<lambda>',
          params: node.params,
          body: [{ type: 'return', value: node.body, line: node.line }],
          closure: env,
          line: node.line,
        };
      case 'list':
        return { kind: 'list', items: node.items.map((it) => evalExpr(it, env)) };
      case 'listcomp': {
        const iterable = toIterable(evalExpr(node.iter, env), node.line);
        const compEnv: EnvFrame = { name: env.name, vars: new Map(), parent: env };
        const outItems: PyValue[] = [];
        for (const item of iterable) {
          if (node.target.length === 1) {
            compEnv.vars.set(node.target[0], item);
          } else {
            const unpacked = toIterable(item, node.line);
            node.target.forEach((n, idx) => compEnv.vars.set(n, unpacked[idx] ?? PY_NONE));
          }
          if (!node.cond || isTruthy(evalExpr(node.cond, compEnv))) {
            outItems.push(evalExpr(node.expr, compEnv));
          }
        }
        return { kind: 'list', items: outItems };
      }
      case 'tuple':
        return { kind: 'tuple', items: node.items.map((it) => evalExpr(it, env)) };
      case 'dict': {
        const entries = new Map<string, { key: PyValue; value: PyValue }>();
        for (const e of node.entries) {
          const k = evalExpr(e.key, env);
          const v = evalExpr(e.value, env);
          entries.set(dictKeyHash(k), { key: k, value: v });
        }
        return { kind: 'dict', entries };
      }
      case 'unary': {
        const val = evalExpr(node.arg, env);
        if (node.op === 'not') return { kind: 'bool', value: !isTruthy(val) };
        const n = toNumber(val, node.line);
        return { kind: val.kind === 'float' ? 'float' : 'int', value: node.op === '-' ? -n : n };
      }
      case 'binop': {
        if (node.op === 'and') {
          const l = evalExpr(node.left, env);
          return isTruthy(l) ? evalExpr(node.right, env) : l;
        }
        if (node.op === 'or') {
          const l = evalExpr(node.left, env);
          return isTruthy(l) ? l : evalExpr(node.right, env);
        }
        return applyBinOp(node.op, evalExpr(node.left, env), evalExpr(node.right, env), node.line);
      }
      case 'compare': {
        let leftVal = evalExpr(node.left, env);
        for (const step of node.ops) {
          const rightVal = evalExpr(step.right, env);
          if (!applyCompare(step.op, leftVal, rightVal, node.line)) {
            return { kind: 'bool', value: false };
          }
          leftVal = rightVal;
        }
        return { kind: 'bool', value: true };
      }
      case 'ternary':
        return isTruthy(evalExpr(node.test, env))
          ? evalExpr(node.body, env)
          : evalExpr(node.orelse, env);
      case 'attr': {
        const obj = evalExpr(node.object, env);
        if (obj.kind === 'instance') {
          if (obj.attrs.has(node.attr)) {
            return obj.attrs.get(node.attr)!;
          }
          const foundMethod = findClassMethod(obj.cls, node.attr);
          if (foundMethod) {
            return { kind: 'bound_method', instance: obj, fn: foundMethod.fn };
          }
          const clsAttr = findClassAttr(obj.cls, node.attr);
          if (clsAttr !== undefined) return clsAttr;
          throw new PyRuntimeError(
            `AttributeError: '${obj.cls.name}' object has no attribute '${node.attr}'`,
            node.line,
            activeModuleFile
          );
        }
        if (obj.kind === 'super') {
          const foundMethod = findClassMethod(obj.startClass.base, node.attr);
          if (foundMethod) {
            return { kind: 'bound_method', instance: obj.instance, fn: foundMethod.fn };
          }
          throw new PyRuntimeError(
            `AttributeError: 'super' object has no attribute '${node.attr}'`,
            node.line,
            activeModuleFile
          );
        }
        if (obj.kind === 'class') {
          const clsAttr = findClassAttr(obj, node.attr);
          if (clsAttr !== undefined) return clsAttr;
          const foundMethod = findClassMethod(obj, node.attr);
          if (foundMethod) return foundMethod.fn;
          throw new PyRuntimeError(
            `AttributeError: type object '${obj.name}' has no attribute '${node.attr}'`,
            node.line,
            activeModuleFile
          );
        }
        if (obj.kind === 'module') {
          if (obj.attrs.has(node.attr)) return obj.attrs.get(node.attr)!;
          throw new PyRuntimeError(
            `AttributeError: module '${obj.name}' has no attribute '${node.attr}'`,
            node.line,
            activeModuleFile
          );
        }
        return { kind: 'method', target: obj, name: node.attr };
      }
      case 'subscript': {
        const obj = evalExpr(node.object, env);
        const idxVal = evalExpr(node.index, env);
        if (obj.kind === 'dict') {
          const found = obj.entries.get(dictKeyHash(idxVal));
          if (!found) throw new PyRuntimeError(`KeyError: ${pyRepr(idxVal)}`, node.line, activeModuleFile);
          return found.value;
        }
        if (obj.kind === 'instance') {
          const getter = obj.attrs.get('__getitem__');
          if (getter && getter.kind === 'native_func') {
            return getter.fn([idxVal], new Map(), node.line);
          }
        }
        let idx = Math.trunc(toNumber(idxVal, node.line));
        if (obj.kind === 'list' || obj.kind === 'tuple') {
          if (idx < 0) idx += obj.items.length;
          if (idx < 0 || idx >= obj.items.length) {
            throw new PyRuntimeError('IndexError: list index out of range', node.line, activeModuleFile);
          }
          return obj.items[idx];
        }
        if (obj.kind === 'str') {
          if (idx < 0) idx += obj.value.length;
          if (idx < 0 || idx >= obj.value.length) {
            throw new PyRuntimeError('IndexError: string index out of range', node.line, activeModuleFile);
          }
          return { kind: 'str', value: obj.value[idx] };
        }
        throw new PyRuntimeError(`TypeError: '${obj.kind}' object is not subscriptable`, node.line, activeModuleFile);
      }
      case 'slice': {
        const obj = evalExpr(node.object, env);
        const length = obj.kind === 'str' ? obj.value.length : obj.kind === 'list' || obj.kind === 'tuple' ? obj.items.length : -1;
        if (length === -1) throw new PyRuntimeError(`TypeError: '${obj.kind}' object is not subscriptable`, node.line, activeModuleFile);
        const stepVal = node.step ? Math.trunc(toNumber(evalExpr(node.step, env), node.line)) : 1;
        if (stepVal === 0) throw new PyRuntimeError('ValueError: slice step cannot be zero', node.line, activeModuleFile);

        let start = node.start ? Math.trunc(toNumber(evalExpr(node.start, env), node.line)) : (stepVal > 0 ? 0 : length - 1);
        let stop = node.stop ? Math.trunc(toNumber(evalExpr(node.stop, env), node.line)) : (stepVal > 0 ? length : -length - 1);
        if (start < 0) start = Math.max(stepVal > 0 ? 0 : -1, start + length);
        if (stop < 0 && node.stop) stop = Math.max(stepVal > 0 ? 0 : -1, stop + length);
        start = Math.min(start, stepVal > 0 ? length : length - 1);
        stop = Math.min(stop, length);

        if (obj.kind === 'str') {
          let s = '';
          for (let k = start; stepVal > 0 ? k < stop : k > stop; k += stepVal) {
            s += obj.value[k];
          }
          return { kind: 'str', value: s };
        }
        const items: PyValue[] = [];
        for (let k = start; stepVal > 0 ? k < stop : k > stop; k += stepVal) {
          items.push((obj as PyList | PyTuple).items[k]);
        }
        return obj.kind === 'tuple' ? { kind: 'tuple', items } : { kind: 'list', items };
      }
      case 'call': {
        const callee = evalExpr(node.callee, env);
        const args = node.args.map((a) => evalExpr(a, env));
        const kwargs = new Map<string, PyValue>();
        for (const kw of node.kwargs) {
          kwargs.set(kw.name, evalExpr(kw.value, env));
        }
        return invokeCallable(callee, args, kwargs, node.line);
      }
    }
  };

  const assignTarget = (target: ExprNode, value: PyValue, env: EnvFrame): string => {
    if (target.type === 'name') {
      if (env.globals?.has(target.name)) {
        globalEnv.vars.set(target.name, value);
      } else {
        env.vars.set(target.name, value);
      }
      if (value.kind === 'instance') {
        const tkId = value.attrs.get('__tk_id__');
        if (tkId && tkId.kind === 'str') {
          const w = tkWidgets.get(tkId.value);
          if (w && !w.variableName) {
            w.variableName = target.name;
          }
        }
      }
      return `${target.name} = ${pyRepr(value, false)}`;
    }
    if (target.type === 'attr') {
      const obj = evalExpr(target.object, env);
      if (obj.kind === 'instance') {
        obj.attrs.set(target.attr, value);
        return `${obj.cls.name}.${target.attr} = ${pyRepr(value, false)}`;
      }
      if (obj.kind === 'class') {
        obj.classAttrs.set(target.attr, value);
        return `${obj.name}.${target.attr} = ${pyRepr(value, false)}`;
      }
      throw new PyRuntimeError(
        `AttributeError: '${obj.kind}' object attribute '${target.attr}' cannot be set`,
        target.line,
        activeModuleFile
      );
    }
    if (target.type === 'subscript') {
      const obj = evalExpr(target.object, env);
      const idxVal = evalExpr(target.index, env);
      if (obj.kind === 'instance') {
        const setter = obj.attrs.get('__setitem__');
        if (setter && setter.kind === 'native_func') {
          setter.fn([idxVal, value], new Map(), target.line);
          return `${obj.cls.name}[${pyRepr(idxVal, false)}] = ${pyRepr(value, false)}`;
        }
      }
      if (obj.kind === 'list') {
        let idx = Math.trunc(toNumber(idxVal, target.line));
        if (idx < 0) idx += obj.items.length;
        if (idx < 0 || idx >= obj.items.length) {
          throw new PyRuntimeError('IndexError: list assignment index out of range', target.line, activeModuleFile);
        }
        obj.items[idx] = value;
        return `Met à jour l’élément [${idx}] → ${pyRepr(value, false)}`;
      }
      if (obj.kind === 'dict') {
        obj.entries.set(dictKeyHash(idxVal), { key: idxVal, value });
        return `Enregistre la clé ${pyRepr(idxVal, false)} → ${pyRepr(value, false)}`;
      }
      throw new PyRuntimeError(
        `TypeError: '${obj.kind}' object does not support item assignment`,
        target.line,
        activeModuleFile
      );
    }
    throw new PyRuntimeError('SyntaxError: cannot assign to expression', target.line, activeModuleFile);
  };

  const execBlock = (stmts: StmtNode[], env: EnvFrame): void => {
    for (const stmt of stmts) {
      execStmt(stmt, env);
    }
  };

  const execStmt = (stmt: StmtNode, env: EnvFrame): void => {
    switch (stmt.type) {
      case 'assign': {
        const val = evalExpr(stmt.value, env);
        if (stmt.targets.length === 1) {
          const desc = assignTarget(stmt.targets[0], val, env);
          recordStep(stmt.line, `Affecte ${desc}`, env);
        } else {
          const unpacked = toIterable(val, stmt.line);
          if (unpacked.length !== stmt.targets.length) {
            throw new PyRuntimeError(
              `ValueError: expected ${stmt.targets.length} values to unpack, got ${unpacked.length}`,
              stmt.line,
              activeModuleFile
            );
          }
          const parts = stmt.targets.map((t, i) => assignTarget(t, unpacked[i], env));
          recordStep(stmt.line, `Affectation multiple : ${parts.join(', ')}`, env);
        }
        break;
      }
      case 'augassign': {
        const current = evalExpr(stmt.target, env);
        const right = evalExpr(stmt.value, env);
        const baseOp = stmt.op.slice(0, -1);
        const updated = applyBinOp(baseOp, current, right, stmt.line);
        const desc = assignTarget(stmt.target, updated, env);
        recordStep(stmt.line, `Met à jour ${desc}`, env);
        break;
      }
      case 'expr': {
        const prevOutputLen = output.length;
        const val = evalExpr(stmt.expr, env);
        if (output.length > prevOutputLen) {
          const lastPrinted = output[output.length - 1];
          recordStep(stmt.line, `Affiche dans la console : « ${lastPrinted} »`, env);
        } else if (stmt.expr.type === 'call') {
          recordStep(stmt.line, `Exécute l’appel de fonction (résultat : ${pyRepr(val, false)})`, env);
        } else {
          recordStep(stmt.line, `Évalue l’expression → ${pyRepr(val, false)}`, env);
        }
        break;
      }
      case 'if': {
        let matched = false;
        for (const branch of stmt.branches) {
          const condVal = evalExpr(branch.test, env);
          const truthy = isTruthy(condVal);
          recordStep(
            branch.line,
            truthy
              ? 'Condition vraie (True) → entre dans ce bloc'
              : 'Condition fausse (False) → passe à la suite',
            env
          );
          if (truthy) {
            matched = true;
            execBlock(branch.body, env);
            break;
          }
        }
        if (!matched && stmt.elseBody) {
          execBlock(stmt.elseBody, env);
        }
        break;
      }
      case 'for': {
        const iterable = toIterable(evalExpr(stmt.iter, env), stmt.line);
        if (iterable.length === 0) {
          recordStep(stmt.line, 'Boucle for : la séquence est vide (0 tour)', env);
          break;
        }
        for (let idx = 0; idx < iterable.length; idx++) {
          const item = iterable[idx];
          if (stmt.targetNames.length === 1) {
            env.vars.set(stmt.targetNames[0], item);
            recordStep(
              stmt.line,
              `Tour ${idx + 1}/${iterable.length} : ${stmt.targetNames[0]} = ${pyRepr(item, false)}`,
              env
            );
          } else {
            const unpacked = toIterable(item, stmt.line);
            const assigns = stmt.targetNames.map((n, i) => {
              const v = unpacked[i] ?? PY_NONE;
              env.vars.set(n, v);
              return `${n} = ${pyRepr(v, false)}`;
            });
            recordStep(stmt.line, `Tour ${idx + 1}/${iterable.length} : ${assigns.join(', ')}`, env);
          }
          try {
            execBlock(stmt.body, env);
          } catch (sig) {
            if (sig instanceof BreakSignal) break;
            if (sig instanceof ContinueSignal) continue;
            throw sig;
          }
        }
        break;
      }
      case 'while': {
        let iterCount = 0;
        while (true) {
          const cond = isTruthy(evalExpr(stmt.test, env));
          iterCount++;
          recordStep(
            stmt.line,
            cond
              ? `Boucle while (tour ${iterCount}) : condition vraie → continue`
              : 'Boucle while : condition fausse → fin de la boucle',
            env
          );
          if (!cond) break;
          try {
            execBlock(stmt.body, env);
          } catch (sig) {
            if (sig instanceof BreakSignal) break;
            if (sig instanceof ContinueSignal) continue;
            throw sig;
          }
        }
        break;
      }
      case 'def': {
        const fn: PyFunction = {
          kind: 'function',
          name: stmt.name,
          params: stmt.params,
          body: stmt.body,
          closure: env,
          line: stmt.line,
          moduleFile: activeModuleFile,
          sourceLines: activeSourceLines,
        };
        env.vars.set(stmt.name, fn);
        const paramNames = stmt.params.map((p) => p.name).join(', ');
        recordStep(stmt.line, `Définit la fonction ${stmt.name}(${paramNames})`, env);
        break;
      }
      case 'class': {
        let baseClass: PyClass | undefined;
        if (stmt.base) {
          const evaluatedBase = evalExpr(stmt.base, env);
          if (evaluatedBase.kind !== 'class') {
            throw new PyRuntimeError('TypeError: base class must be a class', stmt.line, activeModuleFile);
          }
          baseClass = evaluatedBase;
        }
        const classEnv: EnvFrame = { name: `class ${stmt.name}`, vars: new Map(), parent: env };
        const methods = new Map<string, PyFunction>();
        const classAttrs = new Map<string, PyValue>();

        for (const member of stmt.body) {
          if (member.type === 'def') {
            const methodFn: PyFunction = {
              kind: 'function',
              name: member.name,
              params: member.params,
              body: member.body,
              closure: env,
              line: member.line,
              moduleFile: activeModuleFile,
              sourceLines: activeSourceLines,
            };
            methods.set(member.name, methodFn);
            classEnv.vars.set(member.name, methodFn);
          } else if (member.type === 'assign') {
            const val = evalExpr(member.value, classEnv);
            for (const t of member.targets) {
              if (t.type === 'name') {
                classAttrs.set(t.name, val);
                classEnv.vars.set(t.name, val);
              }
            }
          } else if (member.type === 'pass' || member.type === 'expr') {
            // Docstring or pass inside class body
          } else {
            execStmt(member, classEnv);
          }
        }

        const cls: PyClass = {
          kind: 'class',
          name: stmt.name,
          base: baseClass,
          methods,
          classAttrs,
          line: stmt.line,
        };
        env.vars.set(stmt.name, cls);
        const inheritNote = baseClass ? ` (hérite de ${baseClass.name})` : '';
        recordStep(stmt.line, `Définit la classe ${stmt.name}${inheritNote}`, env);
        break;
      }
      case 'try': {
        recordStep(stmt.line, 'Entre dans le bloc protégé try:', env);
        let caught = false;
        try {
          try {
            execBlock(stmt.body, env);
          } catch (err) {
            if (err instanceof ReturnSignal || err instanceof BreakSignal || err instanceof ContinueSignal) {
              throw err;
            }
            const pyErr =
              err instanceof PyRuntimeError
                ? err
                : new PyRuntimeError(String(err), stmt.line, activeModuleFile);
            // Do not swallow TimeoutError so infinite loops remain safely capped
            if (pyErr.errorType === 'TimeoutError') throw pyErr;

            let handled = false;
            for (const handler of stmt.handlers) {
              const matches =
                !handler.errorType ||
                handler.errorType === 'Exception' ||
                handler.errorType === pyErr.errorType;
              if (matches) {
                handled = true;
                caught = true;
                const prevErr = lastCaughtError;
                lastCaughtError = pyErr;
                if (handler.alias) {
                  env.vars.set(handler.alias, {
                    kind: 'exception',
                    errorType: pyErr.errorType,
                    message: pyErr.errorDetail || pyErr.message,
                  });
                }
                recordStep(
                  handler.line,
                  `Intercepte ${pyErr.errorType} dans except${handler.errorType ? ` ${handler.errorType}` : ''}:`,
                  env
                );
                try {
                  execBlock(handler.body, env);
                } finally {
                  lastCaughtError = prevErr;
                }
                break;
              }
            }
            if (!handled) throw pyErr;
          }
          if (!caught && stmt.elseBody) {
            execBlock(stmt.elseBody, env);
          }
        } finally {
          if (stmt.finallyBody) {
            execBlock(stmt.finallyBody, env);
          }
        }
        break;
      }
      case 'raise': {
        if (!stmt.expr) {
          if (lastCaughtError) throw lastCaughtError;
          throw new PyRuntimeError('RuntimeError: No active exception to reraise', stmt.line, activeModuleFile);
        }
        const val = evalExpr(stmt.expr, env);
        if (val.kind === 'exception') {
          const full = val.message ? `${val.errorType}: ${val.message}` : val.errorType;
          recordStep(stmt.line, `Déclenche l’exception ${full}`, env);
          throw new PyRuntimeError(full, stmt.line, activeModuleFile);
        }
        if (val.kind === 'builtin' && EXCEPTION_BUILTINS.includes(val.name)) {
          recordStep(stmt.line, `Déclenche l’exception ${val.name}`, env);
          throw new PyRuntimeError(val.name, stmt.line, activeModuleFile);
        }
        throw new PyRuntimeError(`Exception: ${pyRepr(val, true)}`, stmt.line, activeModuleFile);
      }
      case 'assert': {
        const passed = isTruthy(evalExpr(stmt.test, env));
        if (passed) {
          recordStep(stmt.line, 'Test assert validé (True)', env);
        } else {
          const msg = stmt.message ? formatForPrint(evalExpr(stmt.message, env), stmt.line) : '';
          const full = msg ? `AssertionError: ${msg}` : 'AssertionError: condition fausse';
          recordStep(stmt.line, `Échec du test assert (${msg || 'False'})`, env);
          throw new PyRuntimeError(full, stmt.line, activeModuleFile);
        }
        break;
      }
      case 'import': {
        for (const item of stmt.names) {
          const mod = loadModule(item.name, stmt.line);
          const bindName = item.alias ?? item.name;
          env.vars.set(bindName, mod);
        }
        const list = stmt.names.map((n) => (n.alias ? `${n.name} as ${n.alias}` : n.name)).join(', ');
        recordStep(stmt.line, `Importe le module ${list}`, env);
        break;
      }
      case 'from_import': {
        const mod = loadModule(stmt.moduleName, stmt.line);
        const importedNames: string[] = [];
        for (const item of stmt.names) {
          if (item.name === '*') {
            for (const [k, v] of mod.attrs.entries()) {
              env.vars.set(k, v);
              importedNames.push(k);
            }
          } else {
            if (!mod.attrs.has(item.name)) {
              throw new PyRuntimeError(
                `ImportError: cannot import name '${item.name}' from '${stmt.moduleName}'`,
                stmt.line,
                activeModuleFile
              );
            }
            const bindName = item.alias ?? item.name;
            env.vars.set(bindName, mod.attrs.get(item.name)!);
            importedNames.push(bindName);
          }
        }
        recordStep(
          stmt.line,
          `Importe ${importedNames.join(', ')} depuis ${stmt.moduleName}`,
          env
        );
        break;
      }
      case 'global': {
        if (!env.globals) env.globals = new Set();
        for (const n of stmt.names) env.globals.add(n);
        recordStep(stmt.line, `Déclare ${stmt.names.join(', ')} comme variable globale`, env);
        break;
      }
      case 'return': {
        const val = stmt.value ? evalExpr(stmt.value, env) : PY_NONE;
        recordStep(stmt.line, `Renvoie la valeur ${pyRepr(val, false)}`, env);
        throw new ReturnSignal(val);
      }
      case 'break':
        recordStep(stmt.line, 'Quitte immédiatement la boucle (break)', env);
        throw new BreakSignal();
      case 'continue':
        recordStep(stmt.line, 'Passe directement au tour suivant (continue)', env);
        throw new ContinueSignal();
      case 'pass':
        recordStep(stmt.line, 'Instruction vide (pass)', env);
        break;
    }
  };

  let lastError: TranslatedError | undefined;

  const makeResult = (ok: boolean): PythonExecutionResult => ({
    ok,
    output: [...output],
    outputEntries: [...outputEntries],
    steps: [...steps],
    finalVariables: collectVisibleVars(globalEnv),
    inputPrompts: [...inputPrompts],
    guiSnapshot: buildGuiSnapshot(),
    ...(lastError ? { error: lastError } : {}),
  });

  const runSafely = (action: () => void): PythonExecutionResult => {
    stepCounter = 0;
    lastError = undefined;
    try {
      action();
      return makeResult(true);
    } catch (err) {
      const pyErr = err instanceof PyRuntimeError ? err : new PyRuntimeError(String(err));
      const translated = translateErrorToFrench(pyErr.message, 'python', pyErr.line);
      if (pyErr.moduleFile) {
        translated.title = `[${pyErr.moduleFile}] ${translated.title}`;
      }
      lastError = translated;
      return makeResult(false);
    }
  };

  let currentResult = runSafely(() => {
    const tokens = lexPython(code);
    const parser = new Parser(tokens);
    const ast = parser.parseProgram();
    execBlock(ast, globalEnv);
  });
  interactiveMode = true;

  return {
    getResult: () => currentResult,
    getSnapshot: () => currentResult.guiSnapshot ?? null,
    clickButton: (widgetId: string) => {
      const w = tkWidgets.get(widgetId);
      if (!w || w.props.state === 'disabled' || !w.command) {
        return currentResult;
      }
      currentResult = runSafely(() => {
        invokeCallable(w.command!, [], new Map(), w.sourceLine);
      });
      return currentResult;
    },
    setEntryValue: (widgetId: string, value: string) => {
      const w = tkWidgets.get(widgetId);
      if (!w) return currentResult;
      w.props.value = value;
      if (w.textVar) {
        w.textVar.value = { kind: 'str', value };
      }
      currentResult = makeResult(currentResult.ok);
      return currentResult;
    },
    toggleCheckbutton: (widgetId: string, checked: boolean) => {
      const w = tkWidgets.get(widgetId);
      if (!w) return currentResult;
      w.props.checked = checked;
      if (w.checkVar) {
        w.checkVar.value =
          w.checkVar.varType === 'int'
            ? { kind: 'int', value: checked ? 1 : 0 }
            : { kind: 'bool', value: checked };
      }
      if (w.command) {
        currentResult = runSafely(() => {
          invokeCallable(w.command!, [], new Map(), w.sourceLine);
        });
      } else {
        currentResult = makeResult(currentResult.ok);
      }
      return currentResult;
    },
    setScaleValue: (widgetId: string, value: number) => {
      const w = tkWidgets.get(widgetId);
      if (!w) return currentResult;
      w.props.numericValue = value;
      if (w.command) {
        currentResult = runSafely(() => {
          invokeCallable(w.command!, [{ kind: 'str', value: String(value) }], new Map(), w.sourceLine);
        });
      } else {
        currentResult = makeResult(currentResult.ok);
      }
      return currentResult;
    },
    tickTimers: (nowMs?: number) => {
      if (tkTimers.length === 0) {
        return { fired: false, result: currentResult };
      }
      const nextDue = Math.min(...tkTimers.map((t) => t.dueAt));
      tkSimNow = nowMs !== undefined ? Math.max(tkSimNow, nowMs) : nextDue;
      const due = tkTimers.filter((t) => t.dueAt <= tkSimNow);
      if (due.length === 0) {
        return { fired: false, result: currentResult };
      }
      tkTimers = tkTimers.filter((t) => t.dueAt > tkSimNow);
      currentResult = runSafely(() => {
        for (const t of due) {
          invokeCallable(t.callback, [], new Map(), t.line);
        }
      });
      return { fired: true, result: currentResult };
    },
    hasPendingTimers: () => tkTimers.length > 0,
    getNextTimerDelay: () => {
      if (tkTimers.length === 0) return null;
      const nextDue = Math.min(...tkTimers.map((t) => t.dueAt));
      return Math.max(30, nextDue - tkSimNow);
    },
    clearTimers: () => {
      tkTimers = [];
    },
  };
}

export function runPythonProgram(
  code: string,
  userInputs: string[] = [],
  modules: Record<string, string> = {}
): PythonExecutionResult {
  return createPythonGuiSession(code, userInputs, modules).getResult();
}

/**
 * Quickly scans a Python source string to detect input("...") prompts statically
 * so the UI can display interactive input boxes before execution if needed.
 */
export function detectPythonInputPrompts(code: string): string[] {
  const prompts: string[] = [];
  const regex = /\binput\s*\(\s*(?:(?:f|F)?["']([^"']*)["'])?\s*\)/g;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(code)) !== null) {
    prompts.push(m[1] ?? 'Valeur saisie');
  }
  return prompts;
}
