import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeProgram,
  findSymbolForPreviewElement,
  findSymbolForPythonLine,
  findSymbolForPythonVariable,
} from './programAnalyzer';
import { SAMPLE_PROGRAMS } from '../data/programs';
import type { CodeFiles, CodeLanguage } from '../types/studio';

const SAMPLE_FILES: CodeFiles = {
  html: `<div class="carte">
  <label for="prenom">Votre prénom</label>
  <input id="prenom" type="text" value="Camille" />
  <button id="btn-saluer">Saluer</button>
  <p id="message">En attente</p>
</div>`,
  css: `.carte {
  padding: 20px;
  border-radius: 12px;
}
#btn-saluer {
  background: #2563eb;
}`,
  js: `const champ = document.getElementById("prenom");
const bouton = document.getElementById("btn-saluer");
const msg = document.getElementById("message");

function afficherMessage() {
  msg.textContent = "Bonjour " + champ.value;
}

bouton.addEventListener("click", afficherMessage);`,
};

test('analyzeProgram detects HTML elements, labels, CSS rules, JS functions, vars, and events', () => {
  const analysis = analyzeProgram(SAMPLE_FILES);

  const label = analysis.symbols.find((s) => s.kind === 'html-label');
  assert.ok(label, 'Should detect <label>');
  assert.ok(
    label.interactions.some((i) => i.targetSymbolId === 'html:id:prenom'),
    'Label should link to #prenom input'
  );

  const btn = analysis.symbols.find((s) => s.id === 'html:id:btn-saluer');
  assert.ok(btn, 'Should detect button #btn-saluer');
  assert.ok(
    btn.occurrences.some((o) => o.file === 'css') &&
      btn.occurrences.some((o) => o.file === 'js'),
    'Button should list occurrences across HTML, CSS, and JS'
  );
  assert.ok(
    btn.interactions.some((i) => i.targetSymbolId === 'js:fn:afficherMessage'),
    'Button should link to handler function afficherMessage'
  );

  const fn = analysis.symbols.find((s) => s.id === 'js:fn:afficherMessage');
  assert.ok(fn, 'Should detect JS function afficherMessage');
  assert.equal(fn.occurrences.length, 2, 'Function appears at declaration and addEventListener');
});

test('findSymbolForPreviewElement matches clicked preview DOM element to code symbol', () => {
  const analysis = analyzeProgram(SAMPLE_FILES);

  const clickedBtn = findSymbolForPreviewElement(analysis, {
    tagName: 'button',
    id: 'btn-saluer',
    classList: [],
    textContent: 'Saluer',
    ancestors: [{ tagName: 'div', classList: ['carte'] }],
  });
  assert.equal(clickedBtn?.id, 'html:id:btn-saluer');

  const clickedLabel = findSymbolForPreviewElement(analysis, {
    tagName: 'label',
    classList: [],
    forAttr: 'prenom',
    textContent: 'Votre prénom',
    ancestors: [{ tagName: 'div', classList: ['carte'] }],
  });
  assert.equal(clickedLabel?.kind, 'html-label');
});

test('every non-whitespace code token across all sample programs resolves both lineSymbolId and symbolId', () => {
  for (const prog of SAMPLE_PROGRAMS) {
    const analysis = analyzeProgram(prog.files);
    const symbolIds = new Set(analysis.symbols.map((s) => s.id));

    (['html', 'css', 'js', 'python'] as CodeLanguage[]).forEach((lang) => {
      const code = prog.files[lang] ?? '';
      if (!code.trim()) return;
      analysis.fileSegments[lang].forEach((lineSegs, idx) => {
        lineSegs.forEach((seg) => {
          if (!seg.text.trim() || seg.tokenType === 'comment') return;
          assert.ok(
            seg.symbolId && symbolIds.has(seg.symbolId),
            `Unclickable token "${seg.text}" (${seg.tokenType}) in ${prog.id}/${lang} line ${idx + 1}`
          );
          assert.ok(
            seg.lineSymbolId && symbolIds.has(seg.lineSymbolId),
            `Missing lineSymbolId for token "${seg.text}" in ${prog.id}/${lang} line ${idx + 1}`
          );
        });
      });
    });
  }
});

test('single-click lineSymbolId explains the full line while double-click symbolId explains the exact token', () => {
  const analysis = analyzeProgram(SAMPLE_FILES);
  const fnLines = analysis.fileSegments.js;

  // Line 5 in SAMPLE_FILES.js: "function afficherMessage() {"
  const declLine = fnLines[4];
  const fnTokens = declLine.filter(
    (seg) => seg.symbolId === 'js:fn:afficherMessage'
  );
  assert.deepEqual(
    fnTokens.map((t) => t.text),
    ['afficherMessage']
  );
  // Single-clicking any token on line 5 resolves to the function declaration lineSymbolId
  assert.ok(
    declLine
      .filter((s) => s.text.trim())
      .every((s) => s.lineSymbolId === 'js:fn:afficherMessage')
  );

  // Line 6 inside function body: `  msg.textContent = "Bonjour " + champ.value;`
  const bodyLine = fnLines[5];
  assert.ok(
    bodyLine
      .filter((s) => s.text.trim())
      .every((s) => s.lineSymbolId === 'js:line:6')
  );
  assert.equal(bodyLine.find((s) => s.text === '=')?.symbolId, 'js:op:=');
  assert.equal(bodyLine.find((s) => s.text === '+')?.symbolId, 'js:op:+');
  assert.equal(bodyLine.find((s) => s.text === 'textContent')?.symbolId, 'js:api:textContent');

  // Line 9: addEventListener resolves to js:event on single-click and js:api:addEventListener on double-click
  const eventLine = fnLines[8];
  const addEvToken = eventLine.find((s) => s.text === 'addEventListener');
  assert.equal(addEvToken?.symbolId, 'js:api:addEventListener');
  assert.ok(addEvToken?.lineSymbolId?.startsWith('js:event:bouton:click:9'));

  // Button with an ID must target only #btn-saluer in previewSelectors
  const btn = analysis.symbols.find((s) => s.id === 'html:id:btn-saluer');
  assert.deepEqual(btn?.previewSelectors, ['#btn-saluer']);

  // Dashboard JS line 16: `  compteur = compteur + 1;`
  const dashboardProgram = SAMPLE_PROGRAMS.find((p) => p.id === 'mini-site-fenetre');
  assert.ok(dashboardProgram);
  const dashAnalysis = analyzeProgram(dashboardProgram.files);
  const line16 = dashAnalysis.fileSegments.js[15];
  assert.ok(
    line16.filter((s) => s.text.trim()).every((s) => s.lineSymbolId === 'js:line:16')
  );
  assert.equal(line16.find((s) => s.text === 'compteur')?.symbolId, 'js:var:compteur');
  assert.equal(line16.find((s) => s.text === '=')?.symbolId, 'js:op:=');
  assert.equal(line16.find((s) => s.text === '+')?.symbolId, 'js:op:+');
  assert.equal(line16.find((s) => s.text === '1')?.symbolId, 'js:lit:num:1');

  const compteurSym = dashAnalysis.symbols.find((s) => s.id === 'js:var:compteur');
  assert.ok(compteurSym);
  assert.deepEqual(
    compteurSym.occurrences.map((o) => o.line),
    [1, 16, 17, 18]
  );
});

test('findSymbolForPythonLine and findSymbolForPythonVariable resolve clickable Python runtime items', () => {
  const multi = SAMPLE_PROGRAMS.find((p) => p.id === 'py-projet-multifichiers')!;
  const analysis = analyzeProgram(multi.files);

  // Clicking a class variable in "Variables en fin d'exécution" resolves to models.py class Produit
  const produitSym = findSymbolForPythonVariable(analysis, 'Produit');
  assert.ok(produitSym, 'Should find Produit symbol');
  assert.equal(produitSym.id, 'py:class:Produit');
  assert.equal(produitSym.primaryModuleFile, 'models.py');

  // Clicking a runtime variable resolves to main.py total_ht
  const totalSym = findSymbolForPythonVariable(analysis, 'total_ht');
  assert.ok(totalSym, 'Should find total_ht variable symbol');
  assert.equal(totalSym.id, 'py:var:total_ht');
  assert.equal(totalSym.primaryModuleFile, 'main.py');

  // Clicking the print() output from tests.py resolves to the exact print line in tests.py
  const testsLines = (multi.files.pythonModules?.['tests.py'] ?? '').split('\n');
  const printIdx = testsLines.findIndex((l) => l.includes('print(')) + 1;
  assert.ok(printIdx > 0);
  const printSym = findSymbolForPythonLine(analysis, printIdx, 'tests.py');
  assert.ok(printSym, 'Should resolve print() line in tests.py');
  assert.equal(printSym.primaryModuleFile, 'tests.py');
  assert.equal(printSym.primaryLine, printIdx);
});

test('analyzeProgram links tkinter Button/Scale widgets with command= to their Python callback function', () => {
  const ch9 = SAMPLE_PROGRAMS.find((p) => p.id === 'py-tkinter-bases')!;
  const analysis = analyzeProgram(ch9.files);

  const btnSym = analysis.symbols.find((s) => s.id === 'py:var:btn_ajouter');
  assert.ok(btnSym, 'Expected py:var:btn_ajouter symbol');
  assert.ok(
    btnSym.interactions.some((i) => i.targetSymbolId === 'py:fn:ajouter_tache'),
    'btn_ajouter should link to ajouter_tache via command='
  );

  const fnSym = analysis.symbols.find((s) => s.id === 'py:fn:ajouter_tache');
  assert.ok(fnSym, 'Expected py:fn:ajouter_tache symbol');
  assert.ok(
    fnSym.interactions.some((i) => i.targetSymbolId === 'py:var:btn_ajouter'),
    'ajouter_tache should link back to btn_ajouter'
  );
});


