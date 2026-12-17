import type { CodeFiles, CodeLanguage, WorkspaceMode } from '../types/studio';

export interface PastedProgramResult {
  mode: WorkspaceMode;
  files: CodeFiles;
  detectedType: string;
  defaultFile: CodeLanguage;
}

export interface SyntaxToken {
  type:
    | 'comment'
    | 'tag'
    | 'attr'
    | 'string'
    | 'keyword'
    | 'number'
    | 'property'
    | 'punctuation'
    | 'plain';
  text: string;
}

/**
 * Instruments `console.log/info/warn/error(...)` and `afficher(...)` calls on each line
 * with their 1-based source line number while keeping exact 1:1 line mapping and
 * ignoring comments and string literals.
 */
export function instrumentScriptLogLines(jsCode: string): string {
  if (!jsCode) return '';
  return jsCode
    .split('\n')
    .map((line, idx) => {
      const lineNo = idx + 1;
      const tokens = tokenizeLine(line, 'js');
      const out: string[] = [];

      const findNextNonSpace = (start: number): number => {
        let j = start;
        while (j < tokens.length && /^\s+$/.test(tokens[j].text)) j++;
        return j;
      };
      const findPrevNonSpace = (start: number): number => {
        let j = start;
        while (j >= 0 && /^\s+$/.test(tokens[j].text)) j--;
        return j;
      };

      for (let i = 0; i < tokens.length; i++) {
        const tok = tokens[i];
        const prevIdx = findPrevNonSpace(i - 1);
        const prevText = prevIdx >= 0 ? tokens[prevIdx].text : '';

        if (tok.type === 'plain' && tok.text === 'console' && prevText !== '.') {
          const dotIdx = findNextNonSpace(i + 1);
          const methodIdx = dotIdx < tokens.length ? findNextNonSpace(dotIdx + 1) : -1;
          const parenIdx = methodIdx !== -1 ? findNextNonSpace(methodIdx + 1) : -1;
          if (
            dotIdx < tokens.length &&
            tokens[dotIdx].text === '.' &&
            methodIdx !== -1 &&
            tokens[methodIdx].type === 'plain' &&
            ['log', 'info', 'warn', 'error'].includes(tokens[methodIdx].text) &&
            parenIdx !== -1 &&
            tokens[parenIdx].text === '('
          ) {
            const level = tokens[methodIdx].text;
            out.push(`window.__atelierLog(${lineNo},'${level}')`);
            i = methodIdx;
            continue;
          }
        }

        if (
          tok.type === 'plain' &&
          tok.text === 'afficher' &&
          prevText !== '.' &&
          prevText !== 'function'
        ) {
          const parenIdx = findNextNonSpace(i + 1);
          if (parenIdx < tokens.length && tokens[parenIdx].text === '(') {
            out.push(`window.__atelierLog(${lineNo},'log')`);
            continue;
          }
        }

        out.push(tok.text);
      }

      return out.join('');
    })
    .join('\n');
}

/**
 * Builds an isolated HTML document string suitable for <iframe sandbox="allow-scripts" srcDoc={...}>.
 * Intercepts console methods, runtime errors, and summarizes rendered DOM metrics via postMessage.
 */
export function buildPreviewDocument(
  files: CodeFiles,
  mode: WorkspaceMode,
  runId: string
): string {
  const safeRunId = JSON.stringify(runId);

  const instrumentationScript = `
<script>
(function() {
  var RUN_ID = ${safeRunId};
  function formatArg(val) {
    if (val === null) return 'null';
    if (val === undefined) return 'undefined';
    if (typeof val === 'string') return val;
    if (typeof val === 'number' || typeof val === 'boolean') return String(val);
    if (val instanceof Error) return val.name + ': ' + val.message;
    try {
      return JSON.stringify(val);
    } catch (e) {
      return String(val);
    }
  }

  function send(type, payload) {
    try {
      window.parent.postMessage(
        Object.assign({ source: 'atelier-code-preview', runId: RUN_ID, type: type }, payload),
        '*'
      );
    } catch (e) {}
  }
  window.__atelierSend = send;

  var origConsole = {};
  ['log', 'info', 'warn', 'error'].forEach(function(level) {
    origConsole[level] = console[level];
    console[level] = function() {
      var args = Array.prototype.slice.call(arguments);
      var message = args.map(formatArg).join(' ');
      send('console', { level: level, message: message });
      if (typeof window.__atelierAppendOutput === 'function') {
        window.__atelierAppendOutput(level, message, undefined);
      }
      if (origConsole[level]) {
        try { origConsole[level].apply(console, arguments); } catch (e) {}
      }
    };
  });

  window.__atelierLog = function(lineNo, level) {
    return function() {
      var args = Array.prototype.slice.call(arguments);
      var message = args.map(formatArg).join(' ');
      send('console', { level: level, message: message, line: lineNo });
      if (typeof window.__atelierAppendOutput === 'function') {
        window.__atelierAppendOutput(level, message, lineNo);
      }
      if (origConsole[level]) {
        try { origConsole[level].apply(console, arguments); } catch (e) {}
      }
    };
  };

  window.onerror = function(message, source, lineno) {
    send('console', {
      level: 'error',
      message: String(message),
      line: typeof lineno === 'number' ? lineno : undefined
    });
    if (typeof window.__atelierAppendOutput === 'function') {
      window.__atelierAppendOutput('error', String(message), typeof lineno === 'number' ? lineno : undefined);
    }
    return false;
  };

  window.addEventListener('unhandledrejection', function(event) {
    var msg = event && event.reason ? formatArg(event.reason) : 'Promesse rejetée non gérée';
    send('console', { level: 'error', message: msg });
  });

  window.afficher = function() {
    var args = Array.prototype.slice.call(arguments);
    console.log.apply(console, args);
  };

  window.__atelierInspectOnly = false;
  window.__atelierInspectionEnabled = true;

  function serializeElement(el) {
    var ancestors = [];
    var cur = el.parentElement;
    while (cur && cur.tagName && cur.tagName.toLowerCase() !== 'html') {
      ancestors.push({
        tagName: cur.tagName.toLowerCase(),
        id: cur.id || undefined,
        classList: cur.className && typeof cur.className === 'string'
          ? cur.className.trim().split(/\\s+/).filter(Boolean)
          : []
      });
      cur = cur.parentElement;
    }
    return {
      tagName: el.tagName.toLowerCase(),
      id: el.id || undefined,
      classList: el.className && typeof el.className === 'string'
        ? el.className.trim().split(/\\s+/).filter(Boolean)
        : [],
      forAttr: el.getAttribute ? (el.getAttribute('for') || undefined) : undefined,
      textContent: (el.innerText || el.textContent || '').trim().slice(0, 80),
      ancestors: ancestors
    };
  }

  function applyHighlight(selectors) {
    var prev = document.querySelectorAll('[data-atelier-highlighted="true"]');
    for (var i = 0; i < prev.length; i++) {
      prev[i].removeAttribute('data-atelier-highlighted');
    }
    if (!Array.isArray(selectors)) return;
    var firstFound = null;
    for (var s = 0; s < selectors.length; s++) {
      var sel = selectors[s];
      if (!sel) continue;
      try {
        var found = document.querySelectorAll(sel);
        for (var j = 0; j < found.length; j++) {
          if (found[j].getAttribute('data-atelier-internal') === 'true') continue;
          found[j].setAttribute('data-atelier-highlighted', 'true');
          if (!firstFound) firstFound = found[j];
        }
      } catch (e) {}
    }
    if (firstFound && typeof firstFound.scrollIntoView === 'function') {
      firstFound.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }

  function applyScriptLineHighlight(lines) {
    var prev = document.querySelectorAll('.sortie-ligne[data-atelier-highlighted="true"]');
    for (var i = 0; i < prev.length; i++) {
      prev[i].removeAttribute('data-atelier-highlighted');
    }
    if (!Array.isArray(lines) || lines.length === 0) return;
    var wanted = {};
    for (var k = 0; k < lines.length; k++) {
      wanted[String(lines[k])] = true;
    }
    var rows = document.querySelectorAll('.sortie-ligne[data-js-line]');
    var firstMatch = null;
    for (var j = 0; j < rows.length; j++) {
      var ln = rows[j].getAttribute('data-js-line');
      if (ln && wanted[ln]) {
        rows[j].setAttribute('data-atelier-highlighted', 'true');
        if (!firstMatch) firstMatch = rows[j];
      }
    }
    if (firstMatch && typeof firstMatch.scrollIntoView === 'function') {
      firstMatch.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }

  document.addEventListener('click', function(e) {
    if (!window.__atelierInspectionEnabled) return;
    var target = e.target;
    if (!target || !target.tagName) return;
    if (target.getAttribute && target.getAttribute('data-atelier-internal') === 'true') return;
    if (target.tagName.toLowerCase() === 'html' || target.tagName.toLowerCase() === 'body') return;

    send('element-clicked', { element: serializeElement(target) });

    if (window.__atelierInspectOnly) {
      e.preventDefault();
      e.stopPropagation();
    }
  }, true);

  document.addEventListener('mouseover', function(e) {
    if (!window.__atelierInspectionEnabled || !window.__atelierInspectOnly) return;
    var target = e.target;
    var prev = document.querySelectorAll('[data-atelier-hover="true"]');
    for (var i = 0; i < prev.length; i++) prev[i].removeAttribute('data-atelier-hover');
    if (target && target.setAttribute && target.tagName && target.tagName.toLowerCase() !== 'body' && target.tagName.toLowerCase() !== 'html') {
      target.setAttribute('data-atelier-hover', 'true');
    }
  }, true);

  window.addEventListener('message', function(ev) {
    var d = ev && ev.data;
    if (!d || d.source !== 'atelier-code-host') return;
    if (d.type === 'highlight-selectors') {
      applyHighlight(d.selectors || []);
    } else if (d.type === 'highlight-script-lines') {
      applyScriptLineHighlight(d.lines || []);
    } else if (d.type === 'set-inspect-mode') {
      window.__atelierInspectOnly = Boolean(d.enabled);
      if (!window.__atelierInspectOnly) {
        var prev = document.querySelectorAll('[data-atelier-hover="true"]');
        for (var i = 0; i < prev.length; i++) prev[i].removeAttribute('data-atelier-hover');
      }
    } else if (d.type === 'set-inspection-enabled') {
      window.__atelierInspectionEnabled = Boolean(d.enabled);
      if (document.body) {
        document.body.classList.toggle('atelier-no-inspect', !window.__atelierInspectionEnabled);
      }
      if (!window.__atelierInspectionEnabled) {
        applyHighlight([]);
        applyScriptLineHighlight([]);
      }
    }
  });

  window.__atelierReportDom = function() {
    try {
      var body = document.body;
      var tags = {};
      var ids = [];
      if (body) {
        var all = body.querySelectorAll('*');
        for (var i = 0; i < all.length; i++) {
          var el = all[i];
          if (el.getAttribute('data-atelier-internal') === 'true') continue;
          var t = el.tagName.toLowerCase();
          tags[t] = (tags[t] || 0) + 1;
          if (el.id) ids.push(el.id);
        }
      }
      var bodyBg = body ? getComputedStyle(body).backgroundColor : '';
      send('dom-ready', {
        metrics: {
          bodyText: body ? (body.innerText || '').trim() : '',
          tags: tags,
          elementIds: ids,
          buttonCount: tags['button'] || 0,
          hasStyledBox: Boolean(body && body.querySelector('[class], [style]')),
          backgroundColor: bodyBg
        }
      });
    } catch (e) {}
  };
})();
</script>
<style data-atelier-internal="true">
  [data-atelier-highlighted="true"] {
    outline: 3px solid #2563eb !important;
    outline-offset: 2px !important;
    box-shadow: 0 0 0 5px rgba(37, 99, 235, 0.22) !important;
  }
  [data-atelier-hover="true"] {
    outline: 1.5px dashed #0284c7 !important;
    outline-offset: 2px !important;
    cursor: crosshair !important;
  }
</style>`;

  // Instrument console.log/afficher with exact 1-based line numbers & escape </script>
  const instrumentedJs = instrumentScriptLogLines(files.js || '');
  const safeJs = instrumentedJs.replace(/<\/script>/gi, '<\\/script>');

  if (mode === 'script') {
    return `<!doctype html>
<html lang="fr">
<head>
  <meta charset="UTF-8" />
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 20px;
      font-family: "DM Sans", system-ui, -apple-system, sans-serif;
      background: #f8fafc;
      color: #0f172a;
      line-height: 1.5;
    }
    .script-stage {
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 10px;
      overflow: hidden;
    }
    .script-stage-head {
      padding: 10px 14px;
      border-bottom: 1px solid #e2e8f0;
      font-size: 12px;
      font-weight: 600;
      color: #475569;
      background: #f8fafc;
    }
    #sortie {
      padding: 14px;
      font-family: "JetBrains Mono", ui-monospace, monospace;
      font-size: 13px;
      display: flex;
      flex-direction: column;
      gap: 6px;
      min-height: 120px;
    }
    .sortie-ligne {
      padding: 7px 10px;
      border-radius: 6px;
      background: #f1f5f9;
      color: #0f172a;
      white-space: pre-wrap;
      word-break: break-word;
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 10px;
      border: 1px solid transparent;
      transition: background-color 120ms ease, border-color 120ms ease, box-shadow 120ms ease;
    }
    .sortie-ligne[data-js-line] {
      cursor: pointer;
    }
    .sortie-ligne[data-js-line]:hover {
      background: #e0f2fe;
      border-color: #7dd3fc;
    }
    body.atelier-no-inspect .sortie-ligne[data-js-line] {
      cursor: default;
    }
    body.atelier-no-inspect .sortie-ligne[data-js-line]:hover {
      background: #f1f5f9;
      border-color: transparent;
    }
    .sortie-ligne[data-atelier-highlighted="true"] {
      background: #dbeafe !important;
      border-color: #2563eb !important;
      outline: 2px solid #2563eb !important;
      outline-offset: 1px !important;
      box-shadow: 0 0 0 4px rgba(37, 99, 235, 0.18) !important;
    }
    .sortie-tag {
      font-size: 11px;
      color: #64748b;
      flex-shrink: 0;
      user-select: none;
    }
    .sortie-ligne[data-atelier-highlighted="true"] .sortie-tag {
      color: #1d4ed8;
      font-weight: 700;
    }
    .sortie-ligne.warn { background: #fef3c7; color: #92400e; }
    .sortie-ligne.error { background: #fee2e2; color: #991b1b; }
    .sortie-vide {
      color: #64748b;
      font-family: "DM Sans", system-ui, sans-serif;
      font-size: 13px;
    }
  </style>
  ${instrumentationScript}
</head>
<body>
  <div class="script-stage" data-atelier-internal="true">
    <div class="script-stage-head" data-atelier-internal="true">Sortie du script JavaScript · cliquable</div>
    <div id="sortie" data-atelier-internal="true">
      <div class="sortie-vide" id="sortie-vide" data-atelier-internal="true">Utilisez console.log(...) ou afficher(...) pour voir le résultat ici.</div>
    </div>
  </div>
  <div id="app"></div>
  <script data-atelier-internal="true">
    window.__atelierAppendOutput = function(level, text, lineNo) {
      var empty = document.getElementById('sortie-vide');
      if (empty) empty.remove();
      var box = document.getElementById('sortie');
      if (!box) return;
      var line = document.createElement('div');
      line.setAttribute('data-atelier-internal', 'true');
      line.className = 'sortie-ligne ' + (level === 'error' ? 'error' : level === 'warn' ? 'warn' : '');
      var content = document.createElement('span');
      content.setAttribute('data-atelier-internal', 'true');
      content.textContent = text;
      line.appendChild(content);
      if (typeof lineNo === 'number' && lineNo > 0) {
        line.setAttribute('data-js-line', String(lineNo));
        line.setAttribute('title', 'Cliquer pour surligner la ligne ' + lineNo + ' dans script.js');
        var tag = document.createElement('span');
        tag.setAttribute('data-atelier-internal', 'true');
        tag.className = 'sortie-tag';
        tag.textContent = 'L' + lineNo;
        line.appendChild(tag);
        line.addEventListener('click', function(ev) {
          if (!window.__atelierInspectionEnabled) return;
          ev.stopPropagation();
          if (typeof window.__atelierSend === 'function') {
            window.__atelierSend('script-output-clicked', { line: lineNo });
          }
        });
      }
      box.appendChild(line);
    };
  </script>
  <script>
    try {
      ${safeJs}
    } catch (err) {
      console.error(err && err.message ? err.message : String(err));
    }
    if (typeof window.__atelierReportDom === 'function') {
      window.__atelierReportDom();
    }
  </script>
</body>
</html>`;
  }

  return `<!doctype html>
<html lang="fr">
<head>
  <meta charset="UTF-8" />
  <style>
    *, *::before, *::after { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 20px;
      font-family: "DM Sans", system-ui, -apple-system, sans-serif;
      color: #0f172a;
      background: #ffffff;
      line-height: 1.55;
    }
    ${files.css || ''}
  </style>
  ${instrumentationScript}
</head>
<body>
  ${files.html || ''}
  <script>
    try {
      ${safeJs}
    } catch (err) {
      console.error(err && err.message ? err.message : String(err));
    }
    setTimeout(function() {
      if (typeof window.__atelierReportDom === 'function') {
        window.__atelierReportDom();
      }
    }, 30);
  </script>
</body>
</html>`;
}

/**
 * Parses a raw pasted program (full HTML page, HTML fragment, CSS stylesheet, or JS script)
 * into structured Atelier Code files.
 */
export function parsePastedProgram(
  rawInput: string,
  fallbackFiles?: CodeFiles
): PastedProgramResult {
  const trimmed = rawInput.trim();
  const baseHtml = fallbackFiles?.html ?? '<h1>Aperçu CSS</h1>\n<p class="texte">Modifiez ce texte ou ce style.</p>';

  if (!trimmed) {
    return {
      mode: 'web',
      files: { html: '', css: '', js: '' },
      detectedType: 'Vide',
      defaultFile: 'html',
    };
  }

  const looksLikeHtml =
    /<!doctype\s+html/i.test(trimmed) ||
    /<html[\s>]/i.test(trimmed) ||
    /<(div|p|h1|h2|h3|section|main|header|footer|ul|ol|li|button|form|input|span|a|img|style|script)[\s>]/i.test(
      trimmed
    );

  if (looksLikeHtml) {
    const styles: string[] = [];
    const scripts: string[] = [];

    let working = trimmed;

    working = working.replace(/<style\b[^>]*>([\s\S]*?)<\/style>/gi, (_m, inner: string) => {
      if (inner.trim()) styles.push(inner.trim());
      return '';
    });

    working = working.replace(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi, (full, attrs: string, inner: string) => {
      if (/\bsrc\s*=/.test(attrs)) {
        return full;
      }
      if (inner.trim()) scripts.push(inner.trim());
      return '';
    });

    const bodyMatch = working.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i);
    if (bodyMatch) {
      working = bodyMatch[1];
    } else {
      working = working
        .replace(/<!doctype[^>]*>/gi, '')
        .replace(/<head\b[^>]*>[\s\S]*?<\/head>/gi, '')
        .replace(/<\/?html[^>]*>/gi, '')
        .replace(/<\/?body[^>]*>/gi, '');
    }

    const cleanHtml = working.trim();
    const cleanCss = styles.join('\n\n').trim();
    const cleanJs = scripts.join('\n\n').trim();

    const defaultFile: CodeLanguage = cleanHtml
      ? 'html'
      : cleanCss
      ? 'css'
      : 'js';

    return {
      mode: 'web',
      files: {
        html: cleanHtml,
        css: cleanCss,
        js: cleanJs,
      },
      detectedType: /<!doctype|<html/i.test(trimmed)
        ? 'Document HTML complet'
        : 'Code Web (HTML / CSS / JS)',
      defaultFile,
    };
  }

  const hasJsSignals =
    /\b(const|let|var|function|return|console\.log|document\.|window\.|for\s*\(|while\s*\(|if\s*\(|=>)\b/.test(
      trimmed
    );
  const looksLikeCss =
    !hasJsSignals &&
    /[a-zA-Z0-9.#*\[\]:\s,-]+\{[\s\S]*?:[\s\S]*?\}/.test(trimmed);

  if (looksLikeCss) {
    return {
      mode: 'web',
      files: {
        html: baseHtml,
        css: trimmed,
        js: '',
      },
      detectedType: 'Feuille de style CSS',
      defaultFile: 'css',
    };
  }

  const looksLikePython =
    !hasJsSignals &&
    (/(?:^|\n)\s*def\s+[a-zA-Z_][a-zA-Z0-9_]*\s*\([^)]*\)\s*:/.test(trimmed) ||
      /(?:^|\n)\s*class\s+[a-zA-Z_][a-zA-Z0-9_]*\s*(\([^)]*\))?\s*:/.test(trimmed) ||
      /(?:^|\n)\s*(?:if|elif|while)\s+.+:\s*(?:#.*)?(?:\n|$)/.test(trimmed) ||
      /(?:^|\n)\s*for\s+[a-zA-Z_][a-zA-Z0-9_,\s]*\s+in\s+.+:\s*(?:#.*)?(?:\n|$)/.test(trimmed) ||
      /(?:^|\n)\s*print\s*\(/.test(trimmed) ||
      /(?:^|\n)\s*import\s+[a-zA-Z0-9_.]+/.test(trimmed) ||
      /(?:^|\n)\s*from\s+[a-zA-Z0-9_.]+\s+import\s+/.test(trimmed));

  if (looksLikePython) {
    return {
      mode: 'python',
      files: {
        html: '',
        css: '',
        js: '',
        python: trimmed,
      },
      detectedType: 'Script Python',
      defaultFile: 'python',
    };
  }

  return {
    mode: 'script',
    files: {
      html: '',
      css: '',
      js: trimmed,
      python: '',
    },
    detectedType: 'Script JavaScript autonome',
    defaultFile: 'js',
  };
}

const PY_KEYWORDS = new Set([
  'def',
  'return',
  'if',
  'elif',
  'else',
  'for',
  'in',
  'while',
  'break',
  'continue',
  'pass',
  'and',
  'or',
  'not',
  'is',
  'True',
  'False',
  'None',
  'import',
  'from',
  'as',
  'class',
  'try',
  'except',
  'finally',
  'raise',
  'assert',
  'with',
  'lambda',
  'global',
]);

const JS_KEYWORDS = new Set([
  'const',
  'let',
  'var',
  'function',
  'return',
  'if',
  'else',
  'for',
  'while',
  'do',
  'switch',
  'case',
  'break',
  'continue',
  'true',
  'false',
  'null',
  'undefined',
  'new',
  'try',
  'catch',
  'throw',
  'async',
  'await',
  'class',
  'import',
  'export',
  'from',
  'typeof',
  'of',
  'in',
]);

/**
 * Lightweight line tokenizer for clean syntax coloring in the editor overlay.
 */
export function tokenizeLine(line: string, lang: CodeLanguage): SyntaxToken[] {
  if (!line) return [{ type: 'plain', text: '' }];

  const tokens: SyntaxToken[] = [];
  let i = 0;

  if (lang === 'html') {
    while (i < line.length) {
      if (line.startsWith('<!--', i)) {
        const end = line.indexOf('-->', i + 4);
        const sliceEnd = end === -1 ? line.length : end + 3;
        tokens.push({ type: 'comment', text: line.slice(i, sliceEnd) });
        i = sliceEnd;
        continue;
      }
      if (line[i] === '<') {
        const tagMatch = line.slice(i).match(/^<\/?[a-zA-Z0-9-]+/);
        if (tagMatch) {
          tokens.push({ type: 'tag', text: tagMatch[0] });
          i += tagMatch[0].length;
          continue;
        }
      }
      if (line[i] === '>' || line.startsWith('/>', i)) {
        const p = line.startsWith('/>', i) ? '/>' : '>';
        tokens.push({ type: 'tag', text: p });
        i += p.length;
        continue;
      }
      if (line[i] === '"' || line[i] === "'") {
        const quote = line[i];
        let j = i + 1;
        while (j < line.length && line[j] !== quote) j++;
        if (j < line.length) j++;
        tokens.push({ type: 'string', text: line.slice(i, j) });
        i = j;
        continue;
      }
      const attrMatch = line.slice(i).match(/^([a-zA-Z-]+)(?=\s*=)/);
      if (attrMatch) {
        tokens.push({ type: 'attr', text: attrMatch[1] });
        i += attrMatch[1].length;
        continue;
      }
      const spaceMatch = line.slice(i).match(/^\s+/);
      if (spaceMatch) {
        tokens.push({ type: 'plain', text: spaceMatch[0] });
        i += spaceMatch[0].length;
        continue;
      }
      const plainMatch = line.slice(i).match(/^[^<>"'\s]+/);
      if (plainMatch) {
        tokens.push({ type: 'plain', text: plainMatch[0] });
        i += plainMatch[0].length;
      } else {
        tokens.push({ type: 'plain', text: line[i] });
        i++;
      }
    }
    return tokens;
  }

  if (lang === 'css') {
    while (i < line.length) {
      if (line.startsWith('/*', i)) {
        const end = line.indexOf('*/', i + 2);
        const sliceEnd = end === -1 ? line.length : end + 2;
        tokens.push({ type: 'comment', text: line.slice(i, sliceEnd) });
        i = sliceEnd;
        continue;
      }
      if (line[i] === '"' || line[i] === "'") {
        const quote = line[i];
        let j = i + 1;
        while (j < line.length && line[j] !== quote) j++;
        if (j < line.length) j++;
        tokens.push({ type: 'string', text: line.slice(i, j) });
        i = j;
        continue;
      }
      const propMatch = line.slice(i).match(/^([a-z-]+)(?=\s*:)/);
      if (propMatch) {
        tokens.push({ type: 'property', text: propMatch[1] });
        i += propMatch[1].length;
        continue;
      }
      const numMatch = line.slice(i).match(/^(#[0-9a-fA-F]{3,8}|\d+(\.\d+)?(px|rem|em|%|vh|vw|ms|s)?)/);
      if (numMatch) {
        tokens.push({ type: 'number', text: numMatch[0] });
        i += numMatch[0].length;
        continue;
      }
      if ('{};:(),'.includes(line[i])) {
        tokens.push({ type: 'punctuation', text: line[i] });
        i++;
        continue;
      }
      const wordMatch = line.slice(i).match(/^[a-zA-Z0-9_.#@-]+|\s+|./);
      if (wordMatch) {
        tokens.push({
          type: wordMatch[0].startsWith('.') || wordMatch[0].startsWith('#') ? 'tag' : 'plain',
          text: wordMatch[0],
        });
        i += wordMatch[0].length;
      }
    }
    return tokens;
  }

  if (lang === 'python') {
    while (i < line.length) {
      if (line[i] === '#') {
        tokens.push({ type: 'comment', text: line.slice(i) });
        break;
      }
      if (
        (line[i] === 'f' || line[i] === 'F') &&
        (line[i + 1] === '"' || line[i + 1] === "'")
      ) {
        const quote = line[i + 1];
        let j = i + 2;
        while (j < line.length) {
          if (line[j] === '\\') {
            j += 2;
            continue;
          }
          if (line[j] === quote) {
            j++;
            break;
          }
          j++;
        }
        tokens.push({ type: 'string', text: line.slice(i, j) });
        i = j;
        continue;
      }
      if (line[i] === '"' || line[i] === "'") {
        const quote = line[i];
        let j = i + 1;
        while (j < line.length) {
          if (line[j] === '\\') {
            j += 2;
            continue;
          }
          if (line[j] === quote) {
            j++;
            break;
          }
          j++;
        }
        tokens.push({ type: 'string', text: line.slice(i, j) });
        i = j;
        continue;
      }
      const numMatch = line.slice(i).match(/^\b\d+(\.\d+)?\b/);
      if (numMatch) {
        tokens.push({ type: 'number', text: numMatch[0] });
        i += numMatch[0].length;
        continue;
      }
      const wordMatch = line.slice(i).match(/^[a-zA-Z_\u00C0-\u024F][a-zA-Z0-9_\u00C0-\u024F]*/);
      if (wordMatch) {
        const word = wordMatch[0];
        tokens.push({
          type: PY_KEYWORDS.has(word) ? 'keyword' : 'plain',
          text: word,
        });
        i += word.length;
        continue;
      }
      const multiOp = line.slice(i).match(/^(==|!=|<=|>=|\/\/|\*\*|\+=|-=|\*=|\/=|%=)/);
      if (multiOp) {
        tokens.push({ type: 'punctuation', text: multiOp[0] });
        i += multiOp[0].length;
        continue;
      }
      if ('{}[]();,.=+-*/<>!:%@'.includes(line[i])) {
        tokens.push({ type: 'punctuation', text: line[i] });
        i++;
        continue;
      }
      const spaceMatch = line.slice(i).match(/^\s+|./);
      if (spaceMatch) {
        tokens.push({ type: 'plain', text: spaceMatch[0] });
        i += spaceMatch[0].length;
      }
    }
    return tokens;
  }

  // JavaScript tokenizer
  while (i < line.length) {
    if (line.startsWith('//', i)) {
      tokens.push({ type: 'comment', text: line.slice(i) });
      break;
    }
    if (line[i] === '"' || line[i] === "'" || line[i] === '`') {
      const quote = line[i];
      let j = i + 1;
      while (j < line.length) {
        if (line[j] === '\\') {
          j += 2;
          continue;
        }
        if (line[j] === quote) {
          j++;
          break;
        }
        j++;
      }
      tokens.push({ type: 'string', text: line.slice(i, j) });
      i = j;
      continue;
    }
    const numMatch = line.slice(i).match(/^\b\d+(\.\d+)?\b/);
    if (numMatch) {
      tokens.push({ type: 'number', text: numMatch[0] });
      i += numMatch[0].length;
      continue;
    }
    const wordMatch = line.slice(i).match(/^[a-zA-Z_$][a-zA-Z0-9_$]*/);
    if (wordMatch) {
      const word = wordMatch[0];
      tokens.push({
        type: JS_KEYWORDS.has(word) ? 'keyword' : 'plain',
        text: word,
      });
      i += word.length;
      continue;
    }
    if ('{}[]();,.=+-*/<>!&|?:'.includes(line[i])) {
      tokens.push({ type: 'punctuation', text: line[i] });
      i++;
      continue;
    }
    const spaceMatch = line.slice(i).match(/^\s+|./);
    if (spaceMatch) {
      tokens.push({ type: 'plain', text: spaceMatch[0] });
      i += spaceMatch[0].length;
    }
  }
  return tokens;
}
