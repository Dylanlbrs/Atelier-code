import type {
  CodeFiles,
  CodeLanguage,
  ProgramAnalysis,
  ProgramSymbol,
  PythonExecutionResult,
  PythonGuiSnapshot,
  TkWidgetNode,
} from '../types/studio';
import { tokenizeLine } from './codeRunner';

const VOID_HTML_TAGS = new Set([
  'area',
  'base',
  'br',
  'col',
  'embed',
  'hr',
  'img',
  'input',
  'link',
  'meta',
  'param',
  'source',
  'track',
  'wbr',
]);

export interface CodeZoneResult {
  primaryLines: Set<number>;
  zoneLines: Set<number>;
  startLine: number;
  endLine: number;
}

function getIndent(raw: string): number {
  let count = 0;
  for (const ch of raw) {
    if (ch === ' ') count++;
    else if (ch === '\t') count += 4;
    else break;
  }
  return count;
}

function parenDelta(line: string): number {
  const tokens = tokenizeLine(line, 'python');
  let delta = 0;
  for (const t of tokens) {
    if (t.type === 'comment' || t.type === 'string') continue;
    for (const ch of t.text) {
      if (ch === '(' || ch === '[' || ch === '{') delta++;
      else if (ch === ')' || ch === ']' || ch === '}') delta--;
    }
  }
  return delta;
}

/**
 * Finds the start/end 1-based lines of a multi-line Python statement (e.g. tk.Button(...))
 * or indented block (def, class, if, for, while, try) containing or starting at `lineNum`.
 */
export function findPythonBlockRange(
  pythonCode: string,
  lineNum: number
): { startLine: number; endLine: number } {
  const lines = pythonCode.split('\n');
  if (lineNum < 1 || lineNum > lines.length) {
    return { startLine: lineNum, endLine: lineNum };
  }

  // First check if lineNum is inside a multi-line parenthesized expression
  let runningDepth = 0;
  let openStart: number | null = null;
  for (let i = 0; i < lines.length; i++) {
    const ln = i + 1;
    const prevDepth = runningDepth;
    const delta = parenDelta(lines[i]);
    if (prevDepth === 0 && delta > 0) {
      openStart = ln;
    }
    runningDepth = Math.max(0, runningDepth + delta);
    if (openStart !== null && runningDepth === 0) {
      if (lineNum >= openStart && lineNum <= ln) {
        return { startLine: openStart, endLine: ln };
      }
      openStart = null;
    }
  }

  const raw = lines[lineNum - 1];
  const trimmed = raw.trim();
  if (!trimmed || trimmed.startsWith('#')) {
    return { startLine: lineNum, endLine: lineNum };
  }

  // Indented block headers (def, class, for, while, if, elif, else, try, except, finally)
  if (
    /^(def|class|for|while|if|elif|else|try|except|finally|with)\b/.test(trimmed) &&
    trimmed.endsWith(':')
  ) {
    const baseIndent = getIndent(raw);
    let endLine = lineNum;
    for (let i = lineNum; i < lines.length; i++) {
      const t = lines[i].trim();
      if (!t || t.startsWith('#')) continue;
      if (getIndent(lines[i]) <= baseIndent) break;
      endLine = i + 1;
    }
    return { startLine: lineNum, endLine };
  }

  return { startLine: lineNum, endLine: lineNum };
}

/**
 * Finds the enclosing Python function name (if any) for a given 1-based line number.
 */
export function findEnclosingPythonFunction(
  pythonCode: string,
  lineNum: number
): string | null {
  const lines = pythonCode.split('\n');
  if (lineNum < 1 || lineNum > lines.length) return null;

  for (let i = lineNum - 1; i >= 0; i--) {
    const raw = lines[i];
    const trimmed = raw.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const fnMatch = trimmed.match(
      /^def\s+([a-zA-Z_\u00C0-\u024F][a-zA-Z0-9_\u00C0-\u024F]*)\s*\(/
    );
    if (fnMatch) {
      const defLine = i + 1;
      const range = findPythonBlockRange(pythonCode, defLine);
      if (lineNum >= range.startLine && lineNum <= range.endLine) {
        return fnMatch[1];
      }
    }
  }
  return null;
}

/**
 * Finds the start/end 1-based lines of the HTML element starting at or enclosing `lineNum`.
 */
export function findHtmlBlockRange(
  htmlCode: string,
  lineNum: number
): { startLine: number; endLine: number; tagName?: string; id?: string; classes: string[] } {
  const lines = htmlCode.split('\n');
  if (lineNum < 1 || lineNum > lines.length) {
    return { startLine: lineNum, endLine: lineNum, classes: [] };
  }

  interface OpenTag {
    tagName: string;
    id?: string;
    classes: string[];
    startLine: number;
    endLine: number;
  }

  const stack: OpenTag[] = [];
  const elements: OpenTag[] = [];
  const tagRegex = /<(\/?)([a-zA-Z][a-zA-Z0-9-]*)([^>]*)>/g;

  lines.forEach((raw, idx) => {
    const ln = idx + 1;
    let m: RegExpExecArray | null;
    tagRegex.lastIndex = 0;
    while ((m = tagRegex.exec(raw)) !== null) {
      const isClose = m[1] === '/';
      const tagName = m[2].toLowerCase();
      const attrs = m[3] || '';
      const selfClosing = attrs.trim().endsWith('/') || VOID_HTML_TAGS.has(tagName);

      if (!isClose) {
        const idMatch = attrs.match(/\bid\s*=\s*["']([^"']+)["']/i);
        const classMatch = attrs.match(/\bclass\s*=\s*["']([^"']+)["']/i);
        const entry: OpenTag = {
          tagName,
          id: idMatch?.[1],
          classes: classMatch ? classMatch[1].trim().split(/\s+/).filter(Boolean) : [],
          startLine: ln,
          endLine: ln,
        };
        if (selfClosing) {
          elements.push(entry);
        } else {
          stack.push(entry);
        }
      } else {
        for (let s = stack.length - 1; s >= 0; s--) {
          if (stack[s].tagName === tagName) {
            const popped = stack.splice(s, 1)[0];
            popped.endLine = ln;
            elements.push(popped);
            break;
          }
        }
      }
    }
  });

  while (stack.length > 0) {
    const unclosed = stack.pop()!;
    unclosed.endLine = lines.length;
    elements.push(unclosed);
  }

  // 1. Prefer an element starting on `lineNum` (smallest span if multiple tags on same line)
  const startingHere = elements
    .filter((el) => el.startLine === lineNum)
    .sort((a, b) => a.endLine - a.startLine - (b.endLine - b.startLine));
  if (startingHere.length > 0) {
    return startingHere[0];
  }

  // 2. Otherwise prefer the innermost element enclosing `lineNum`
  const enclosing = elements
    .filter((el) => el.startLine <= lineNum && lineNum <= el.endLine)
    .sort((a, b) => a.endLine - a.startLine - (b.endLine - b.startLine));
  if (enclosing.length > 0) {
    return enclosing[0];
  }

  return { startLine: lineNum, endLine: lineNum, classes: [] };
}

/**
 * Finds the CSS rule block (`selector { ... }`) containing `lineNum`.
 */
export function findCssRuleRange(
  cssCode: string,
  lineNum: number
): { startLine: number; endLine: number; selectors: string[] } | null {
  const lines = cssCode.split('\n');
  if (lineNum < 1 || lineNum > lines.length) return null;

  let ruleStart: number | null = null;
  let selectorBuf = '';
  let depth = 0;

  for (let i = 0; i < lines.length; i++) {
    const ln = i + 1;
    const raw = lines[i];
    const clean = raw.replace(/\/\*[\s\S]*?\*\//g, '');

    if (depth === 0) {
      const openIdx = clean.indexOf('{');
      if (openIdx !== -1) {
        if (ruleStart === null) ruleStart = ln;
        selectorBuf += ' ' + clean.slice(0, openIdx);
        depth++;
        const closeAfter = clean.indexOf('}', openIdx + 1);
        if (closeAfter !== -1) {
          depth--;
          if (lineNum >= ruleStart && lineNum <= ln) {
            const selectors = selectorBuf
              .split(',')
              .map((s) => s.trim())
              .filter((s) => s && !s.startsWith('@'));
            return { startLine: ruleStart, endLine: ln, selectors };
          }
          ruleStart = null;
          selectorBuf = '';
        }
      } else if (clean.trim()) {
        if (ruleStart === null) ruleStart = ln;
        selectorBuf += ' ' + clean.trim();
      }
    } else {
      for (const ch of clean) {
        if (ch === '{') depth++;
        else if (ch === '}') {
          depth--;
          if (depth === 0 && ruleStart !== null) {
            if (lineNum >= ruleStart && lineNum <= ln) {
              const selectors = selectorBuf
                .split(',')
                .map((s) => s.trim())
                .filter((s) => s && !s.startsWith('@'));
              return { startLine: ruleStart, endLine: ln, selectors };
            }
            ruleStart = null;
            selectorBuf = '';
          }
        }
      }
    }
  }
  return null;
}

/**
 * Finds the JS brace block (`function ... { ... }`, `if (...) { ... }`, `for (...) { ... }`)
 * starting at `lineNum`.
 */
export function findJsBlockRange(
  jsCode: string,
  lineNum: number
): { startLine: number; endLine: number } {
  const lines = jsCode.split('\n');
  if (lineNum < 1 || lineNum > lines.length) {
    return { startLine: lineNum, endLine: lineNum };
  }
  const raw = lines[lineNum - 1];
  const openCount = (raw.match(/\{/g) ?? []).length;
  const closeCount = (raw.match(/\}/g) ?? []).length;
  if (openCount > closeCount) {
    let depth = openCount - closeCount;
    for (let i = lineNum; i < lines.length; i++) {
      depth += (lines[i].match(/\{/g) ?? []).length;
      depth -= (lines[i].match(/\}/g) ?? []).length;
      if (depth <= 0) {
        return { startLine: lineNum, endLine: i + 1 };
      }
    }
  }
  return { startLine: lineNum, endLine: lineNum };
}

/**
 * Computes the complete highlighted zone (primary line + full enclosing/multi-line block lines)
 * in the Code pane for any selected symbol or focused line.
 */
export function computeCodeZoneLines(
  code: string,
  file: CodeLanguage,
  currentModuleFile: string,
  selectedSymbol: ProgramSymbol | null,
  focusedLine: { file: CodeLanguage; moduleFile?: string; line: number } | null
): CodeZoneResult {
  const primaryLines = new Set<number>();
  const zoneLines = new Set<number>();

  if (selectedSymbol) {
    selectedSymbol.occurrences.forEach((occ) => {
      if (occ.file !== file) return;
      if (file === 'python' && (occ.moduleFile ?? 'main.py') !== currentModuleFile) return;
      primaryLines.add(occ.line);
    });
  }

  const targetLine =
    focusedLine &&
    focusedLine.file === file &&
    (file !== 'python' || (focusedLine.moduleFile ?? 'main.py') === currentModuleFile)
      ? focusedLine.line
      : selectedSymbol &&
        selectedSymbol.primaryFile === file &&
        (file !== 'python' || (selectedSymbol.primaryModuleFile ?? 'main.py') === currentModuleFile)
      ? selectedSymbol.primaryLine
      : null;

  if (targetLine === null) {
    const all = Array.from(primaryLines);
    return {
      primaryLines,
      zoneLines,
      startLine: all.length > 0 ? Math.min(...all) : 0,
      endLine: all.length > 0 ? Math.max(...all) : 0,
    };
  }

  primaryLines.add(targetLine);
  let startLine = targetLine;
  let endLine = targetLine;

  if (file === 'python') {
    const range = findPythonBlockRange(code, targetLine);
    startLine = range.startLine;
    endLine = range.endLine;
  } else if (file === 'html') {
    const range = findHtmlBlockRange(code, targetLine);
    startLine = range.startLine;
    endLine = range.endLine;
  } else if (file === 'css') {
    const range = findCssRuleRange(code, targetLine);
    if (range) {
      startLine = range.startLine;
      endLine = range.endLine;
    }
  } else if (file === 'js') {
    const range = findJsBlockRange(code, targetLine);
    startLine = range.startLine;
    endLine = range.endLine;
  }

  for (let ln = startLine; ln <= endLine; ln++) {
    zoneLines.add(ln);
  }

  return { primaryLines, zoneLines, startLine, endLine };
}

/**
 * Extracts a map of JS variable name -> CSS selector from `document.getElementById("...")`
 * and `document.querySelector("...")` declarations.
 */
function extractJsDomVarSelectors(jsCode: string): Map<string, string> {
  const map = new Map<string, string>();
  const lines = jsCode.split('\n');
  for (const raw of lines) {
    const byId = raw.match(
      /\b(?:const|let|var)\s+([a-zA-Z_$][a-zA-Z0-9_$]*)\s*=\s*document\.getElementById\s*\(\s*["'`]([^"'`]+)["'`]\s*\)/
    );
    if (byId) {
      map.set(byId[1], `#${byId[2]}`);
      continue;
    }
    const byQs = raw.match(
      /\b(?:const|let|var)\s+([a-zA-Z_$][a-zA-Z0-9_$]*)\s*=\s*document\.querySelector(?:All)?\s*\(\s*["'`]([^"'`]+)["'`]\s*\)/
    );
    if (byQs) {
      map.set(byQs[1], byQs[2]);
    }
  }
  return map;
}

/**
 * Resolves CSS selectors to highlight in the live Web preview iframe for ANY selection
 * in HTML, CSS, or JS (including single lines, attributes, CSS properties, and JS callbacks).
 */
export function resolveWebPreviewSelectors(
  files: CodeFiles,
  analysis: ProgramAnalysis,
  selectedSymbol: ProgramSymbol | null,
  focusedLine: { file: CodeLanguage; moduleFile?: string; line: number } | null
): string[] {
  const selectors = new Set<string>();

  if (selectedSymbol) {
    selectedSymbol.previewSelectors.forEach((s) => {
      if (s && s !== 'body' && s !== 'html') selectors.add(s);
    });

    // Follow direct interactions (e.g. JS function -> button/element it updates or listens to)
    if (selectors.size === 0) {
      for (const inter of selectedSymbol.interactions) {
        const target = analysis.symbols.find((s) => s.id === inter.targetSymbolId);
        target?.previewSelectors.forEach((s) => {
          if (s && s !== 'body' && s !== 'html') selectors.add(s);
        });
      }
    }
  }

  if (selectors.size > 0) {
    return Array.from(selectors);
  }

  if (!focusedLine) return [];

  if (focusedLine.file === 'html') {
    const block = findHtmlBlockRange(files.html, focusedLine.line);
    if (block.id) {
      selectors.add(`#${block.id}`);
    } else if (block.classes.length > 0) {
      selectors.add(`.${block.classes.join('.')}`);
    } else if (block.tagName && block.tagName !== 'html' && block.tagName !== 'body') {
      selectors.add(block.tagName);
    }
  } else if (focusedLine.file === 'css') {
    const rule = findCssRuleRange(files.css, focusedLine.line);
    if (rule) {
      rule.selectors.forEach((rawSel) => {
        const sel = rawSel
          .replace(/::?[a-zA-Z-]+(?:\([^)]*\))?/g, '')
          .trim();
        if (sel && sel !== 'body' && sel !== 'html' && sel !== '*') {
          selectors.add(sel);
        }
      });
    }
  } else if (focusedLine.file === 'js') {
    const domVars = extractJsDomVarSelectors(files.js);
    const lines = files.js.split('\n');
    const range = findJsBlockRange(files.js, focusedLine.line);
    const snippet = lines.slice(range.startLine - 1, range.endLine).join('\n');

    domVars.forEach((sel, varName) => {
      const re = new RegExp(`\\b${varName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`);
      if (re.test(snippet)) {
        selectors.add(sel);
      }
    });

    // Also match direct getElementById("...") or querySelector("...") on the focused snippet
    const directId = snippet.matchAll(/getElementById\s*\(\s*["'`]([^"'`]+)["'`]\s*\)/g);
    for (const m of directId) selectors.add(`#${m[1]}`);
    const directQs = snippet.matchAll(/querySelector(?:All)?\s*\(\s*["'`]([^"'`]+)["'`]\s*\)/g);
    for (const m of directQs) selectors.add(m[1]);
  }

  return Array.from(selectors);
}

/**
 * Resolves which Tkinter widgets and/or Canvas SVG items should be highlighted
 * when the user clicks any line or symbol in Python code.
 */
export function resolveTkinterTargetsForCodeSelection(
  pythonCode: string,
  snapshot: PythonGuiSnapshot | null,
  focusedLine: { file: CodeLanguage; moduleFile?: string; line: number } | null,
  selectedSymbol: ProgramSymbol | null
): { widgetIds: Set<string>; canvasItemIds: Set<number> } {
  const widgetIds = new Set<string>();
  const canvasItemIds = new Set<number>();
  if (!snapshot) return { widgetIds, canvasItemIds };

  const targetLine =
    focusedLine?.file === 'python'
      ? focusedLine.line
      : selectedSymbol?.primaryFile === 'python'
      ? selectedSymbol.primaryLine
      : null;
  const targetMod =
    focusedLine?.file === 'python'
      ? focusedLine.moduleFile ?? 'main.py'
      : selectedSymbol?.primaryModuleFile ?? 'main.py';

  const lines = pythonCode.split('\n');
  const lineText =
    targetLine !== null && targetMod === 'main.py' ? lines[targetLine - 1] ?? '' : '';
  const lineBlock =
    targetLine !== null && targetMod === 'main.py'
      ? findPythonBlockRange(pythonCode, targetLine)
      : null;
  const enclosingFn =
    targetLine !== null && targetMod === 'main.py'
      ? findEnclosingPythonFunction(pythonCode, targetLine)
      : null;
  const selectedFnName =
    selectedSymbol?.kind === 'py-function'
      ? selectedSymbol.id.replace(/^py:fn:/, '')
      : null;
  const selectedVarName =
    selectedSymbol?.kind === 'py-variable'
      ? selectedSymbol.name
      : null;

  const walk = (node: TkWidgetNode) => {
    // 1. Check Canvas items first (most specific)
    if (node.canvasItems && targetLine !== null) {
      for (const item of node.canvasItems) {
        if (item.moduleFile !== targetMod) continue;
        if (
          item.sourceLine === targetLine ||
          (lineBlock &&
            lineBlock.endLine > lineBlock.startLine &&
            item.sourceLine >= lineBlock.startLine &&
            item.sourceLine <= lineBlock.endLine)
        ) {
          canvasItemIds.add(item.id);
        }
      }
    }

    // 2. Match widget creation block (handles multi-line tk.Button(\n ... \n))
    if (targetLine !== null && node.moduleFile === targetMod) {
      const creationRange =
        targetMod === 'main.py'
          ? findPythonBlockRange(pythonCode, node.sourceLine)
          : { startLine: node.sourceLine, endLine: node.sourceLine };

      if (targetLine >= creationRange.startLine && targetLine <= creationRange.endLine) {
        widgetIds.add(node.id);
      }
    }

    // 3. Match widget variable name used on focused line (e.g. btn.pack(), lbl.config(), fenetre.title())
    if (node.variableName) {
      if (selectedVarName && selectedVarName === node.variableName) {
        widgetIds.add(node.id);
      }
      if (lineText) {
        const escaped = node.variableName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        // Don't highlight a parent container (window or frame) just because a child widget passes it as parent arg
        const isContainerParentArgOnly =
          (node.kind === 'window' || node.kind === 'frame') &&
          new RegExp(`tk\\.(Frame|Label|Button|Entry|Checkbutton|Scale|Canvas|Listbox)\\s*\\(\\s*${escaped}\\b`).test(
            lineText
          ) &&
          !new RegExp(`^\\s*${escaped}\\s*(?:=|\\.)`).test(lineText);
        if (!isContainerParentArgOnly && new RegExp(`\\b${escaped}\\b`).test(lineText)) {
          widgetIds.add(node.id);
        }
      }
    }

    // 4. Match widget wired via command= to the selected/enclosing Python function
    if (node.commandName) {
      if (
        (selectedFnName && node.commandName === selectedFnName) ||
        (enclosingFn && node.commandName === enclosingFn)
      ) {
        widgetIds.add(node.id);
      }
    }

    for (const child of node.children) {
      walk(child);
    }
  };

  walk(snapshot.root);

  // If specific Canvas items matched, avoid also highlighting the whole parent Canvas unless clicked directly
  if (canvasItemIds.size > 0 && targetLine !== null) {
    const canvasNodes: TkWidgetNode[] = [];
    const collectCanvas = (n: TkWidgetNode) => {
      if (n.kind === 'canvas') canvasNodes.push(n);
      n.children.forEach(collectCanvas);
    };
    collectCanvas(snapshot.root);
    for (const cNode of canvasNodes) {
      if (cNode.sourceLine !== targetLine && !/\bpack\s*\(|\bgrid\s*\(/.test(lineText)) {
        widgetIds.delete(cNode.id);
      }
    }
  }

  return { widgetIds, canvasItemIds };
}

/**
 * Resolves which Python console print() outputs, final variables, and input() prompts
 * should be highlighted when clicking any line or symbol in Python code.
 */
export function resolvePythonConsoleTargetsForCodeSelection(
  pythonCode: string,
  result: PythonExecutionResult | null,
  focusedLine: { file: CodeLanguage; moduleFile?: string; line: number } | null,
  selectedSymbol: ProgramSymbol | null
): {
  outputIndices: Set<number>;
  variableNames: Set<string>;
  inputIndices: Set<number>;
} {
  const outputIndices = new Set<number>();
  const variableNames = new Set<string>();
  const inputIndices = new Set<number>();
  if (!result) return { outputIndices, variableNames, inputIndices };

  const targetLine =
    focusedLine?.file === 'python'
      ? focusedLine.line
      : selectedSymbol?.primaryFile === 'python'
      ? selectedSymbol.primaryLine
      : null;
  const targetMod =
    focusedLine?.file === 'python'
      ? focusedLine.moduleFile ?? 'main.py'
      : selectedSymbol?.primaryModuleFile ?? 'main.py';

  const blockRange =
    targetLine !== null && targetMod === 'main.py'
      ? findPythonBlockRange(pythonCode, targetLine)
      : targetLine !== null
      ? { startLine: targetLine, endLine: targetLine }
      : null;

  // 1. Highlight print() outputs emitted by the selected line or anywhere inside the selected block
  const entries = result.outputEntries ?? [];
  for (const entry of entries) {
    if (entry.line <= 0) continue;
    if (
      blockRange &&
      entry.moduleFile === targetMod &&
      entry.line >= blockRange.startLine &&
      entry.line <= blockRange.endLine
    ) {
      outputIndices.add(entry.index);
    }
  }

  // 2. Highlight input() prompts on the selected line or inside the selected block
  result.inputPrompts.forEach((prompt, idx) => {
    const pLine = prompt.line ?? 0;
    const pMod = prompt.moduleFile ?? 'main.py';
    if (
      blockRange &&
      pLine > 0 &&
      pMod === targetMod &&
      pLine >= blockRange.startLine &&
      pLine <= blockRange.endLine
    ) {
      inputIndices.add(idx);
    }
  });

  // 3. Highlight final variables matching selectedSymbol or referenced on the focused line
  const lines = pythonCode.split('\n');
  const focusedLineText =
    targetLine !== null && targetMod === 'main.py' ? lines[targetLine - 1] ?? '' : '';

  for (const v of result.finalVariables) {
    if (
      selectedSymbol?.primaryFile === 'python' &&
      (selectedSymbol.id === `py:var:${v.name}` ||
        selectedSymbol.id === `py:fn:${v.name}` ||
        selectedSymbol.id === `py:class:${v.name}` ||
        selectedSymbol.id === `py:module:${v.name}` ||
        selectedSymbol.name === v.name)
    ) {
      variableNames.add(v.name);
      continue;
    }
    if (focusedLineText) {
      const escaped = v.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      if (new RegExp(`\\b${escaped}\\b`).test(focusedLineText)) {
        variableNames.add(v.name);
      }
    }
  }

  return { outputIndices, variableNames, inputIndices };
}

/**
 * Resolves which JS lines in `mode === 'script'` should highlight matching output lines
 * in the Script JS preview & Console pane.
 */
export function resolveJsScriptHighlightLines(
  jsCode: string,
  focusedLine: { file: CodeLanguage; moduleFile?: string; line: number } | null,
  selectedSymbol: ProgramSymbol | null
): number[] {
  const lines = jsCode.split('\n');
  const matched = new Set<number>();

  const targetLine =
    focusedLine?.file === 'js'
      ? focusedLine.line
      : selectedSymbol?.primaryFile === 'js'
      ? selectedSymbol.primaryLine
      : null;

  if (targetLine !== null) {
    const range = findJsBlockRange(jsCode, targetLine);
    for (let ln = range.startLine; ln <= range.endLine; ln++) {
      const text = lines[ln - 1] ?? '';
      if (/\b(?:console\.(?:log|info|warn|error)|afficher)\s*\(/.test(text)) {
        matched.add(ln);
      }
    }
  }

  // If the user clicked a variable/function symbol OR a declaration line (const x = ... / function f(...)),
  // also highlight any console.log/afficher line that references it
  let varOrFnName =
    selectedSymbol &&
    selectedSymbol.primaryFile === 'js' &&
    (selectedSymbol.kind === 'js-variable' || selectedSymbol.kind === 'js-function')
      ? selectedSymbol.name.split('(')[0].trim()
      : null;

  if (!varOrFnName && targetLine !== null) {
    const rawLine = (lines[targetLine - 1] ?? '').trim();
    const declMatch =
      rawLine.match(/^(?:const|let|var)\s+([a-zA-Z_$][a-zA-Z0-9_$]*)\b/) ??
      rawLine.match(/^function\s+([a-zA-Z_$][a-zA-Z0-9_$]*)\s*\(/);
    if (declMatch) {
      varOrFnName = declMatch[1];
    }
  }

  if (varOrFnName) {
    const escaped = varOrFnName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`\\b${escaped}\\b`);
    lines.forEach((raw, idx) => {
      if (/\b(?:console\.(?:log|info|warn|error)|afficher)\s*\(/.test(raw) && re.test(raw)) {
        matched.add(idx + 1);
      }
    });
  }

  return Array.from(matched);
}
