import test from 'node:test';
import assert from 'node:assert/strict';
import { SAMPLE_PROGRAMS } from '../data/programs';
import { analyzeProgram } from './programAnalyzer';
import { createPythonGuiSession } from './pythonEngine';
import { instrumentScriptLogLines } from './codeRunner';
import {
  computeCodeZoneLines,
  findCssRuleRange,
  findHtmlBlockRange,
  findPythonBlockRange,
  resolveJsScriptHighlightLines,
  resolvePythonConsoleTargetsForCodeSelection,
  resolveTkinterTargetsForCodeSelection,
  resolveWebPreviewSelectors,
} from './visualCodeBridge';

test('computeCodeZoneLines highlights full multi-line Tkinter widget block (Ch 9)', () => {
  const ch9 = SAMPLE_PROGRAMS.find((p) => p.id === 'py-tkinter-bases');
  assert.ok(ch9 && ch9.files.python, 'Ch 9 Tkinter program exists');
  const pyCode = ch9.files.python;
  const lines = pyCode.split('\n');
  const btnLine = lines.findIndex((l) => l.includes('btn_retirer = tk.Button(')) + 1;
  assert.ok(btnLine > 0, 'btn_retirer line found');

  const zone = computeCodeZoneLines(pyCode, 'python', 'main.py', null, {
    file: 'python',
    moduleFile: 'main.py',
    line: btnLine,
  });

  assert.equal(zone.startLine, btnLine);
  assert.ok(zone.endLine > btnLine + 2, `Expected multi-line block, got ${zone.startLine}-${zone.endLine}`);
  assert.ok(zone.zoneLines.has(btnLine));
  assert.ok(zone.zoneLines.has(zone.endLine));

  // Clicking an option line INSIDE the tk.Button(...) call also highlights the full block
  const innerZone = computeCodeZoneLines(pyCode, 'python', 'main.py', null, {
    file: 'python',
    moduleFile: 'main.py',
    line: btnLine + 2,
  });
  assert.equal(innerZone.startLine, zone.startLine);
  assert.equal(innerZone.endLine, zone.endLine);
});

test('findPythonBlockRange captures full indented def block', () => {
  const code = `def ajouter():\n    x = 1\n    y = 2\n    return x + y\n\nprint(ajouter())`;
  const range = findPythonBlockRange(code, 1);
  assert.deepEqual(range, { startLine: 1, endLine: 4 });
});

test('resolveTkinterTargetsForCodeSelection resolves widgets from creation block, pack/config, and command= callback', () => {
  const ch9 = SAMPLE_PROGRAMS.find((p) => p.id === 'py-tkinter-bases')!;
  const pyCode = ch9.files.python!;
  const session = createPythonGuiSession(pyCode, [], {});
  const snapshot = session.getResult().guiSnapshot!;
  assert.ok(snapshot, 'Tkinter snapshot created');

  const lines = pyCode.split('\n');

  // 1. Clicking an inner option line of btn_retirer = tk.Button(...) highlights btn_retirer
  const btnRetirerStart = lines.findIndex((l) => l.includes('btn_retirer = tk.Button(')) + 1;
  const fromOption = resolveTkinterTargetsForCodeSelection(
    pyCode,
    snapshot,
    { file: 'python', moduleFile: 'main.py', line: btnRetirerStart + 2 },
    null
  );
  const btnRetirerNode = findWidgetByVar(snapshot.root, 'btn_retirer');
  assert.ok(btnRetirerNode, 'btn_retirer node exists');
  assert.ok(fromOption.widgetIds.has(btnRetirerNode.id));

  // 2. Clicking inside def ajouter_tache(): highlights btn_ajouter (via command=ajouter_tache)
  const defAjouterLine = lines.findIndex((l) => l.includes('def ajouter_tache():')) + 1;
  const fromCallback = resolveTkinterTargetsForCodeSelection(
    pyCode,
    snapshot,
    { file: 'python', moduleFile: 'main.py', line: defAjouterLine + 1 },
    null
  );
  const btnAjouterNode = findWidgetByVar(snapshot.root, 'btn_ajouter');
  assert.ok(btnAjouterNode, 'btn_ajouter node exists');
  assert.ok(fromCallback.widgetIds.has(btnAjouterNode.id));
});

test('resolveTkinterTargetsForCodeSelection resolves Canvas SVG items in Ch 10', () => {
  const ch10 = SAMPLE_PROGRAMS.find((p) => p.id === 'py-tkinter-dashboard')!;
  const pyCode = ch10.files.python!;
  const session = createPythonGuiSession(pyCode, [], {});
  const snapshot = session.getResult().guiSnapshot!;
  assert.ok(snapshot, 'Ch 10 Tkinter snapshot created');

  const lines = pyCode.split('\n');
  const createLine = lines.findIndex((l) => l.includes('canvas.create_line(')) + 1;
  assert.ok(createLine > 0, 'canvas.create_line found');

  const res = resolveTkinterTargetsForCodeSelection(
    pyCode,
    snapshot,
    { file: 'python', moduleFile: 'main.py', line: createLine },
    null
  );
  assert.ok(res.canvasItemIds.size > 0, 'Expected matching Canvas SVG items to be highlighted');
});

test('resolvePythonConsoleTargetsForCodeSelection highlights variables and print outputs in Ch 1', () => {
  const ch1 = SAMPLE_PROGRAMS.find((p) => p.id === 'py-bases-variables')!;
  const pyCode = ch1.files.python!;
  const session = createPythonGuiSession(pyCode, ch1.defaultPythonInputs ?? [], {});
  const result = session.getResult();
  const lines = pyCode.split('\n');

  const calcLine = lines.findIndex((l) => l.includes('total =')) + 1;
  assert.ok(calcLine > 0, 'total assignment line found');

  const fromCalc = resolvePythonConsoleTargetsForCodeSelection(
    pyCode,
    result,
    { file: 'python', moduleFile: 'main.py', line: calcLine },
    null
  );
  assert.ok(fromCalc.variableNames.has('total'), 'total variable highlighted');

  const printLine = lines.findIndex((l) => l.trim().startsWith('print(')) + 1;
  assert.ok(printLine > 0, 'print line found');
  const fromPrint = resolvePythonConsoleTargetsForCodeSelection(
    pyCode,
    result,
    { file: 'python', moduleFile: 'main.py', line: printLine },
    null
  );
  assert.ok(fromPrint.outputIndices.size > 0, 'print output highlighted');
});

test('resolveWebPreviewSelectors resolves selectors from HTML blocks, CSS properties (including :hover), and JS DOM lines', () => {
  const webProg = SAMPLE_PROGRAMS.find((p) => p.id === 'mini-site-fenetre')!;
  const analysis = analyzeProgram(webProg.files);

  // HTML block range for <section class="carte">
  const htmlLines = webProg.files.html.split('\n');
  const carteLine = htmlLines.findIndex((l) => l.includes('class="carte"')) + 1;
  assert.ok(carteLine > 0);
  const htmlBlock = findHtmlBlockRange(webProg.files.html, carteLine);
  assert.ok(htmlBlock.endLine > htmlBlock.startLine, 'HTML <section> spans multiple lines');

  // CSS property line inside .btn-primaire (or :hover rule)
  const cssLines = webProg.files.css.split('\n');
  const btnRuleStart = cssLines.findIndex((l) => l.includes('.btn-primaire')) + 1;
  assert.ok(btnRuleStart > 0);
  const cssRange = findCssRuleRange(webProg.files.css, btnRuleStart + 1);
  assert.ok(cssRange && cssRange.endLine > cssRange.startLine);

  const fromCssProp = resolveWebPreviewSelectors(
    webProg.files,
    analysis,
    null,
    { file: 'css', line: btnRuleStart + 1 }
  );
  assert.ok(
    fromCssProp.some((s) => s.includes('.btn-primaire')),
    `Expected .btn-primaire selector, got ${JSON.stringify(fromCssProp)}`
  );

  // CSS pseudo-class rule strips :hover cleanly
  const hoverFiles = { ...webProg.files, css: `.btn-primaire:hover {\n  opacity: 0.9;\n}` };
  const fromHover = resolveWebPreviewSelectors(
    hoverFiles,
    analyzeProgram(hoverFiles),
    null,
    { file: 'css', line: 2 }
  );
  assert.deepEqual(fromHover, ['.btn-primaire']);

  // JS DOM reference line resolves #btn-plus or #compteur
  const jsLines = webProg.files.js.split('\n');
  const listenerLine = jsLines.findIndex((l) => l.includes('addEventListener')) + 1;
  assert.ok(listenerLine > 0);
  const fromJs = resolveWebPreviewSelectors(
    webProg.files,
    analysis,
    null,
    { file: 'js', line: listenerLine }
  );
  assert.ok(fromJs.length > 0, `Expected JS DOM selectors, got ${JSON.stringify(fromJs)}`);
});

test('instrumentScriptLogLines preserves exact 1:1 line numbers and ignores comments/strings', () => {
  const src = [
    '// console.log("comment")',
    'const msg = "afficher(1)";',
    'console.log("Résultat :", msg);',
    'afficher(msg);',
    'console.warn();',
  ].join('\n');

  const out = instrumentScriptLogLines(src);
  const outLines = out.split('\n');
  assert.equal(outLines.length, 5);
  assert.equal(outLines[0], '// console.log("comment")');
  assert.equal(outLines[1], 'const msg = "afficher(1)";');
  assert.equal(outLines[2], `window.__atelierLog(3,'log')("Résultat :", msg);`);
  assert.equal(outLines[3], `window.__atelierLog(4,'log')(msg);`);
  assert.equal(outLines[4], `window.__atelierLog(5,'warn')();`);
});

test('resolveJsScriptHighlightLines highlights console.log lines directly and via declared variable', () => {
  const jsProg = SAMPLE_PROGRAMS.find((p) => p.id === 'algo-js-pur')!;
  const jsCode = jsProg.files.js;
  const lines = jsCode.split('\n');

  const logLine = lines.findIndex((l) => l.includes('console.log(')) + 1;
  assert.ok(logLine > 0);
  const direct = resolveJsScriptHighlightLines(jsCode, { file: 'js', line: logLine }, null);
  assert.ok(direct.includes(logLine));

  const resDeclLine = lines.findIndex((l) => /const\s+\w+\s*=/.test(l)) + 1;
  assert.ok(resDeclLine > 0);
  const varName = lines[resDeclLine - 1].match(/const\s+(\w+)\s*=/)![1];
  const anyLogUsesVar = lines.some((l) => l.includes('console.log(') && new RegExp(`\\b${varName}\\b`).test(l));
  if (anyLogUsesVar) {
    const fromDecl = resolveJsScriptHighlightLines(jsCode, { file: 'js', line: resDeclLine }, null);
    assert.ok(fromDecl.length > 0, 'Clicking const declaration highlights console.log printing it');
  }
});

function findWidgetByVar(
  root: { id: string; variableName?: string; children: Array<any> },
  name: string
): { id: string; variableName?: string } | null {
  if (root.variableName === name) return root;
  for (const child of root.children) {
    const found = findWidgetByVar(child, name);
    if (found) return found;
  }
  return null;
}
