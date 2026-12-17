import type { ExecutionStep, TracedVariable } from '../types/studio';
import { translateErrorToFrench } from './errorTranslator';

export interface JsTraceResult {
  ok: boolean;
  output: string[];
  steps: ExecutionStep[];
  error?: ReturnType<typeof translateErrorToFrench>;
}

function formatJsVal(v: unknown): { value: string; typeLabel: string } {
  if (v === null) return { value: 'null', typeLabel: 'null' };
  if (v === undefined) return { value: 'undefined', typeLabel: 'undefined' };
  if (typeof v === 'string') return { value: JSON.stringify(v), typeLabel: 'string (texte)' };
  if (typeof v === 'number') return { value: String(v), typeLabel: 'number (nombre)' };
  if (typeof v === 'boolean') return { value: String(v), typeLabel: 'boolean' };
  if (typeof v === 'function') return { value: `${v.name || 'anonyme'}()`, typeLabel: 'fonction' };
  if (Array.isArray(v)) {
    try {
      return { value: JSON.stringify(v), typeLabel: `Array (${v.length})` };
    } catch {
      return { value: `[Array(${v.length})]`, typeLabel: `Array (${v.length})` };
    }
  }
  try {
    return { value: JSON.stringify(v), typeLabel: 'Object' };
  } catch {
    return { value: String(v), typeLabel: 'Object' };
  }
}

/**
 * Lightweight line-by-line execution tracer for standalone JavaScript scripts.
 * Instruments top-level and function-body statements to capture live variable
 * values and console outputs safely with a step cap.
 */
export function traceJavaScriptScript(code: string): JsTraceResult {
  const lines = code.replace(/\r\n/g, '\n').split('\n');
  const output: string[] = [];
  const steps: ExecutionStep[] = [];
  const declaredVars = new Set<string>();

  // Discover variable names declared via const/let/var or function params
  const varRegex = /\b(?:const|let|var)\s+([a-zA-Z_$][a-zA-Z0-9_$]*)/g;
  let m: RegExpExecArray | null;
  while ((m = varRegex.exec(code)) !== null) {
    declaredVars.add(m[1]);
  }
  const fnParamRegex = /\bfunction\s+[a-zA-Z_$][a-zA-Z0-9_$]*\s*\(([^)]*)\)/g;
  while ((m = fnParamRegex.exec(code)) !== null) {
    m[1]
      .split(',')
      .map((s) => s.trim())
      .filter((s) => /^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(s))
      .forEach((p) => declaredVars.add(p));
  }

  const varList = Array.from(declaredVars);
  const captureExpr = `({${varList
    .map((v) => `${v}: (typeof ${v} !== 'undefined' ? ${v} : '__ATELIER_UNDEF__')`)
    .join(', ')}})`;

  // Instrument safe lines (variable declarations, assignments, console.log, return)
  const instrumentedLines: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    const trimmed = raw.trim();
    const lineNum = i + 1;

    if (!trimmed || trimmed.startsWith('//') || trimmed.startsWith('/*') || trimmed.startsWith('*')) {
      instrumentedLines.push(raw);
      continue;
    }

    if (/^return\b/.test(trimmed)) {
      instrumentedLines.push(
        `__trace(${lineNum}, ${JSON.stringify('Renvoie une valeur (return)')}, () => ${captureExpr});`
      );
      instrumentedLines.push(raw);
      continue;
    }

    if (/^for\s*\(/.test(trimmed) && trimmed.endsWith('{')) {
      instrumentedLines.push(raw);
      instrumentedLines.push(
        `__trace(${lineNum}, ${JSON.stringify('Nouveau tour de boucle for')}, () => ${captureExpr});`
      );
      continue;
    }

    if (/^while\s*\(/.test(trimmed) && trimmed.endsWith('{')) {
      instrumentedLines.push(raw);
      instrumentedLines.push(
        `__trace(${lineNum}, ${JSON.stringify('Tour de boucle while')}, () => ${captureExpr});`
      );
      continue;
    }

    if (/^function\s+([a-zA-Z_$][a-zA-Z0-9_$]*)/.test(trimmed) && trimmed.endsWith('{')) {
      const fnName = trimmed.match(/^function\s+([a-zA-Z_$][a-zA-Z0-9_$]*)/)?.[1] ?? '';
      instrumentedLines.push(raw);
      instrumentedLines.push(
        `__trace(${lineNum}, ${JSON.stringify(`Entre dans la fonction ${fnName}()`)}, () => ${captureExpr});`
      );
      continue;
    }

    instrumentedLines.push(raw);
    if (trimmed.endsWith(';') && !trimmed.startsWith('}') && !trimmed.startsWith('else')) {
      const action = trimmed.startsWith('console.log')
        ? 'Affiche un message dans la console'
        : /^(const|let|var)\s+/.test(trimmed)
        ? `Déclare ${trimmed.match(/^(?:const|let|var)\s+([a-zA-Z_$][a-zA-Z0-9_$]*)/)?.[1] ?? 'une variable'}`
        : `Exécute : ${trimmed.slice(0, 48)}`;
      instrumentedLines.push(
        `__trace(${lineNum}, ${JSON.stringify(action)}, () => ${captureExpr});`
      );
    }
  }

  let prevSnap = new Map<string, string>();
  const MAX_STEPS = 250;

  const __trace = (line: number, action: string, getter: () => Record<string, unknown>) => {
    if (steps.length >= MAX_STEPS) {
      throw new Error('RangeError: Trop d’étapes exécutées (boucle infinie ?)');
    }
    let varsObj: Record<string, unknown> = {};
    try {
      varsObj = getter();
    } catch {
      varsObj = {};
    }

    const variables: TracedVariable[] = [];
    const nextSnap = new Map<string, string>();

    for (const [name, rawVal] of Object.entries(varsObj)) {
      if (rawVal === '__ATELIER_UNDEF__') continue;
      const formatted = formatJsVal(rawVal);
      const prev = prevSnap.get(name);
      variables.push({
        name,
        value: formatted.value,
        typeLabel: formatted.typeLabel,
        changed: prev !== undefined && prev !== formatted.value,
        isNew: prev === undefined,
        scope: 'script',
      });
      nextSnap.set(name, formatted.value);
    }
    prevSnap = nextSnap;

    steps.push({
      stepIndex: steps.length,
      line,
      lineText: (lines[line - 1] ?? '').trim(),
      action,
      variables,
      callStack: ['script.js'],
      output: [...output],
    });
  };

  const mockConsole = {
    log: (...args: unknown[]) => {
      output.push(args.map((a) => (typeof a === 'string' ? a : formatJsVal(a).value)).join(' '));
    },
    info: (...args: unknown[]) => {
      output.push(args.map((a) => (typeof a === 'string' ? a : formatJsVal(a).value)).join(' '));
    },
    warn: (...args: unknown[]) => {
      output.push(args.map((a) => (typeof a === 'string' ? a : formatJsVal(a).value)).join(' '));
    },
    error: (...args: unknown[]) => {
      output.push(args.map((a) => (typeof a === 'string' ? a : formatJsVal(a).value)).join(' '));
    },
  };

  try {
    const fn = new Function('console', 'afficher', '__trace', instrumentedLines.join('\n'));
    fn(mockConsole, mockConsole.log, __trace);
    return { ok: true, output, steps };
  } catch (err) {
    const rawMsg = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
    return {
      ok: false,
      output,
      steps,
      error: translateErrorToFrench(rawMsg, 'js'),
    };
  }
}
