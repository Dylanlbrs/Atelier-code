import assert from 'node:assert/strict';
import test from 'node:test';
import { PREDICTION_QUESTIONS } from '../data/predictions';
import { SAMPLE_PROGRAMS } from '../data/programs';
import {
  createPythonGuiSession,
  detectPythonInputPrompts,
  runPythonProgram,
} from './pythonEngine';

test('runPythonProgram executes arithmetic, f-strings, and captures step-by-step variables', () => {
  const code = `prenom = "Camille"
a = 7
b = 2
quotient = a // b
reste = a % b
puissance = b ** 3
ratio = a / b
print(f"{prenom} -> {quotient}, {reste}, {puissance}, {ratio:.2f}")`;

  const result = runPythonProgram(code);
  assert.equal(result.ok, true, result.error?.rawMessage);
  assert.deepEqual(result.output, ['Camille -> 3, 1, 8, 3.50']);

  const ratioVar = result.finalVariables.find((v) => v.name === 'ratio');
  assert.equal(ratioVar?.value, '3.5');
  assert.equal(ratioVar?.typeLabel, 'float (décimal)');

  assert.ok(result.steps.length >= 7);
  // First step defines prenom as new
  assert.equal(result.steps[0].variables.find((v) => v.name === 'prenom')?.isNew, true);
});

test('runPythonProgram handles loops, lists, slicing, list comprehensions, and break/continue', () => {
  const code = `nombres = [1, 2, 3, 4, 5, 6]
pairs = [x * 2 for x in nombres if x % 2 == 0]
extrait = nombres[1:4]
somme = 0
for n in range(1, 10):
    if n == 2:
        continue
    if n == 5:
        break
    somme += n
print(pairs)
print(extrait)
print(somme)`;

  const result = runPythonProgram(code);
  assert.equal(result.ok, true, result.error?.rawMessage);
  assert.deepEqual(result.output, ['[4, 8, 12]', '[2, 3, 4]', '8']);
});

test('runPythonProgram supports def, recursion, dicts, and tracks call stack in steps', () => {
  const code = `def factorielle(n):
    if n <= 1:
        return 1
    return n * factorielle(n - 1)

scores = {"Lina": 15, "Noah": 12}
scores["Maya"] = 18
res = factorielle(4)
print(f"4! = {res}, max = {max(scores.values())}")`;

  const result = runPythonProgram(code);
  assert.equal(result.ok, true, result.error?.rawMessage);
  assert.deepEqual(result.output, ['4! = 24, max = 18']);
  assert.ok(
    result.steps.some((step) => step.callStack.includes('factorielle()')),
    'Expected callStack to include factorielle()'
  );
});

test('detectPythonInputPrompts and runPythonProgram support interactive input()', () => {
  const code = `nom = input("Votre prénom : ")
age = int(input("Votre âge : "))
print(f"Salut {nom}, dans 1 an tu auras {age + 1} ans.")`;

  const prompts = detectPythonInputPrompts(code);
  assert.deepEqual(prompts, ['Votre prénom : ', 'Votre âge : ']);

  const result = runPythonProgram(code, ['Lina', '19']);
  assert.equal(result.ok, true, result.error?.rawMessage);
  assert.deepEqual(result.output, ['Salut Lina, dans 1 an tu auras 20 ans.']);
});

test('runPythonProgram protects against infinite while loops with French TimeoutError', () => {
  const code = `x = 0
while True:
    x += 1`;

  const result = runPythonProgram(code);
  assert.equal(result.ok, false);
  assert.equal(result.error?.errorType, 'TimeoutError');
  assert.match(result.error?.title ?? '', /boucle/i);
});

test('runPythonProgram translates NameError and ZeroDivisionError with line numbers', () => {
  const resName = runPythonProgram('a = 10\nprint(variable_inconnue)');
  assert.equal(resName.ok, false);
  assert.equal(resName.error?.errorType, 'NameError');
  assert.equal(resName.error?.line, 2);

  const resZero = runPythonProgram('x = 10 / 0');
  assert.equal(resZero.ok, false);
  assert.equal(resZero.error?.errorType, 'ZeroDivisionError');
  assert.equal(resZero.error?.line, 1);
});

test('runPythonProgram supports OOP classes, inheritance, super(), __str__, isinstance, and getattr', () => {
  const code = `class Animal:
    def __init__(self, nom):
        self.nom = nom

    def parler(self):
        return f"{self.nom} fait un bruit"

    def __str__(self):
        return f"Animal({self.nom})"

class Chien(Animal):
    def __init__(self, nom, race):
        super().__init__(nom)
        self.race = race

    def parler(self):
        base = super().parler()
        return f"{base} : Ouaf !"

rex = Chien("Rex", "Berger")
print(rex)
print(rex.parler())
print(isinstance(rex, Animal), isinstance(rex, Chien))
print(hasattr(rex, "race"), getattr(rex, "race"))`;

  const result = runPythonProgram(code);
  assert.equal(result.ok, true, result.error?.rawMessage);
  assert.deepEqual(result.output, [
    'Animal(Rex)',
    'Rex fait un bruit : Ouaf !',
    'True True',
    'True Berger',
  ]);
});

test('runPythonProgram supports try/except/else/finally, raise, and assert', () => {
  const code = `def verifier_age(age):
    if age < 0:
        raise ValueError("Age negatif interdit")
    return age

etapes = []
try:
    verifier_age(-3)
except ValueError as err:
    etapes.append(f"capture:{err}")
else:
    etapes.append("else")
finally:
    etapes.append("finally")

try:
    val = verifier_age(20)
except ValueError:
    etapes.append("erreur")
else:
    etapes.append(f"ok:{val}")
finally:
    etapes.append("fin2")

assert len(etapes) == 4, "Doit contenir 4 etapes"
print(" | ".join(etapes))`;

  const result = runPythonProgram(code);
  assert.equal(result.ok, true, result.error?.rawMessage);
  assert.deepEqual(result.output, [
    'capture:Age negatif interdit | finally | ok:20 | fin2',
  ]);

  const failAssert = runPythonProgram('assert 2 + 2 == 5, "Calcul faux"');
  assert.equal(failAssert.ok, false);
  assert.equal(failAssert.error?.errorType, 'AssertionError');
  assert.match(failAssert.error?.rawMessage ?? '', /Calcul faux/);
});

test('runPythonProgram supports lambda, sorted(key=...), and stdlib modules (math, json, statistics, random, datetime)', () => {
  const code = `import math
import json
import statistics
import random
from datetime import date

donnees = json.loads('[{"nom": "B", "score": 12}, {"nom": "A", "score": 18}, {"nom": "C", "score": 15}]')
tries = sorted(donnees, key=lambda d: d["score"], reverse=True)
scores = [d["score"] for d in tries]
print(tries[0]["nom"], math.ceil(math.sqrt(20)), statistics.mean(scores), statistics.median(scores))
random.seed(42)
print(random.randint(1, 10) >= 1)
d = date(2026, 5, 1)
print(d.isoformat())`;

  const result = runPythonProgram(code);
  assert.equal(result.ok, true, result.error?.rawMessage);
  assert.deepEqual(result.output, ['A 5 15.0 15', 'True', '2026-05-01']);
});

test('runPythonProgram supports local multi-file Python module imports', () => {
  const modules = {
    'outils.py': `TVA = 0.2
def prix_ttc(ht):
    return round(ht * (1 + TVA), 2)
`,
  };
  const mainCode = `from outils import prix_ttc, TVA
import outils
print(prix_ttc(100), outils.TVA)`;

  const result = runPythonProgram(mainCode, [], modules);
  assert.equal(result.ok, true, result.error?.rawMessage);
  assert.deepEqual(result.output, ['120.0 0.2']);
});

test('all built-in Python PREDICTION_QUESTIONS execute cleanly and match their correct answer', () => {
  const pyPreds = PREDICTION_QUESTIONS.filter((q) => q.language === 'python');
  assert.ok(pyPreds.length >= 10, `Expected >= 10 Python predictions, got ${pyPreds.length}`);

  for (const q of pyPreds) {
    const res = runPythonProgram(q.code);
    assert.equal(res.ok, true, `Prediction ${q.id} failed: ${res.error?.rawMessage}`);
    const expected = q.options[q.correctIndex].trim();
    const newlineOut = res.output.join('\n').trim();
    const pipeOut = res.output.join(' | ').trim();
    assert.ok(
      newlineOut === expected || pipeOut === expected,
      `Prediction ${q.id} output mismatch: expected "${expected}", got "${newlineOut}"`
    );
  }
});

test('all Python curriculum programs (Chapters 1-8) execute cleanly without errors', () => {
  const pythonPrograms = SAMPLE_PROGRAMS.filter((p) => p.mode === 'python');
  assert.ok(pythonPrograms.length >= 8, `Expected at least 8 Python chapters, got ${pythonPrograms.length}`);

  for (const program of pythonPrograms) {
    const res = runPythonProgram(
      program.files.python ?? '',
      program.defaultPythonInputs ?? [],
      program.files.pythonModules ?? {}
    );
    assert.equal(res.ok, true, `Program ${program.id} failed: ${res.error?.rawMessage}`);
    assert.ok(res.output.length > 0, `Program ${program.id} should produce output`);
    assert.ok(res.steps.length > 0, `Program ${program.id} should capture execution steps`);
    assert.equal(
      res.outputEntries?.length,
      res.output.length,
      `Program ${program.id} outputEntries should match output count`
    );
  }
});

test('runPythonProgram tracks exact source line and moduleFile for print() outputs and input() prompts', () => {
  // Multi-file Chapter 8: main.py prints lines 1-3, tests.py prints line 4 inside lancer_tests()
  const multi = SAMPLE_PROGRAMS.find((p) => p.id === 'py-projet-multifichiers')!;
  const multiRes = runPythonProgram(
    multi.files.python ?? '',
    multi.defaultPythonInputs ?? [],
    multi.files.pythonModules ?? {}
  );
  assert.equal(multiRes.ok, true);
  assert.ok(multiRes.outputEntries && multiRes.outputEntries.length >= 4);
  assert.equal(multiRes.outputEntries[0].moduleFile, 'main.py');
  assert.ok(multiRes.outputEntries[0].line > 0);
  const testLineEntry = multiRes.outputEntries.find((e) =>
    e.text.includes('Tous les tests unitaires ont réussi')
  );
  assert.ok(testLineEntry, 'Expected outputEntry from tests.py');
  assert.equal(testLineEntry.moduleFile, 'tests.py');
  assert.ok(testLineEntry.line > 0);

  // Input prompt line tracking in interactive input() chapter
  const ch2 = SAMPLE_PROGRAMS.find(
    (p) => p.mode === 'python' && (p.defaultPythonInputs?.length ?? 0) > 0
  )!;
  assert.ok(ch2, 'Expected a Python program with defaultPythonInputs');
  const ch2Res = runPythonProgram(ch2.files.python ?? '', ch2.defaultPythonInputs ?? []);
  assert.equal(ch2Res.ok, true);
  assert.ok(ch2Res.inputPrompts.length >= 1);
  assert.equal(ch2Res.inputPrompts[0].moduleFile, 'main.py');
  assert.ok((ch2Res.inputPrompts[0].line ?? 0) > 0);
});

test('runPythonProgram supports global keyword inside functions', () => {
  const code = `compteur = 0
def incrementer():
    global compteur
    compteur += 5

incrementer()
incrementer()
print(compteur)`;
  const res = runPythonProgram(code);
  assert.equal(res.ok, true, res.error?.rawMessage);
  assert.deepEqual(res.output, ['10']);
});

test('createPythonGuiSession drives Chapter 9 tkinter widgets (Entry, Button, Listbox, Label)', () => {
  const ch9 = SAMPLE_PROGRAMS.find((p) => p.id === 'py-tkinter-bases')!;
  assert.ok(ch9, 'Expected py-tkinter-bases chapter');

  const session = createPythonGuiSession(ch9.files.python ?? '');
  const initial = session.getResult();
  assert.equal(initial.ok, true, initial.error?.rawMessage);
  assert.ok(initial.guiSnapshot, 'Expected guiSnapshot for Chapter 9');
  assert.equal(initial.guiSnapshot.title, 'Mes tâches · Atelier Python');

  const findByVar = (name: string) => {
    const queue = [session.getSnapshot()!.root];
    while (queue.length > 0) {
      const cur = queue.shift()!;
      if (cur.variableName === name) return cur;
      queue.push(...cur.children);
    }
    return undefined;
  };

  const entry = findByVar('champ_tache');
  const btnAdd = findByVar('btn_ajouter');
  const btnRemove = findByVar('btn_retirer');
  assert.ok(entry && btnAdd && btnRemove, 'Expected Entry and Buttons in widget tree');
  assert.equal(findByVar('liste_taches')?.props.items?.length, 2);

  // Type a new task and click Ajouter
  session.setEntryValue(entry.id, 'Créer une courbe Canvas');
  const afterAdd = session.clickButton(btnAdd.id);
  assert.equal(afterAdd.ok, true, afterAdd.error?.rawMessage);
  assert.equal(findByVar('liste_taches')?.props.items?.length, 3);
  assert.equal(findByVar('liste_taches')?.props.items?.[2], 'Créer une courbe Canvas');
  assert.equal(findByVar('compteur_lbl')?.props.text, '3 tâches en cours');
  assert.equal(findByVar('champ_tache')?.props.value, '');

  // Click Retirer la dernière
  const afterRemove = session.clickButton(btnRemove.id);
  assert.equal(afterRemove.ok, true, afterRemove.error?.rawMessage);
  assert.equal(findByVar('liste_taches')?.props.items?.length, 2);
});

test('createPythonGuiSession drives Chapter 10 Canvas, Scale, Button, and after() animation timers', () => {
  const ch10 = SAMPLE_PROGRAMS.find((p) => p.id === 'py-tkinter-dashboard')!;
  assert.ok(ch10, 'Expected py-tkinter-dashboard chapter');

  const session = createPythonGuiSession(ch10.files.python ?? '');
  const initial = session.getResult();
  assert.equal(initial.ok, true, initial.error?.rawMessage);
  assert.ok(initial.guiSnapshot, 'Expected guiSnapshot for Chapter 10');
  assert.equal(session.hasPendingTimers(), true, 'Expected pending after() animation timer');

  const findByVar = (name: string) => {
    const queue = [session.getSnapshot()!.root];
    while (queue.length > 0) {
      const cur = queue.shift()!;
      if (cur.variableName === name) return cur;
      queue.push(...cur.children);
    }
    return undefined;
  };

  const canvas = findByVar('canvas');
  const scale = findByVar('curseur_seuil');
  const btnPic = findByVar('btn_pic');
  assert.ok(canvas && scale && btnPic, 'Expected canvas, scale, and btn_pic widgets');
  assert.ok((canvas.canvasItems?.length ?? 0) >= 15, 'Expected Canvas bars, curve lines, oval, and texts');
  assert.ok(canvas.canvasItems?.some((it) => it.kind === 'rectangle'));
  assert.ok(canvas.canvasItems?.some((it) => it.kind === 'line'));
  assert.ok(canvas.canvasItems?.some((it) => it.kind === 'oval'));

  // Simulate spike -> should push temperature above 27.0 and trigger ALERTE SEUIL
  const afterSpike = session.clickButton(btnPic.id);
  assert.equal(afterSpike.ok, true, afterSpike.error?.rawMessage);
  assert.match(findByVar('lbl_valeur')?.props.text ?? '', /ALERTE SEUIL/);

  // Raise threshold via Scale above spiked temp -> back to NORMAL
  const afterScale = session.setScaleValue(scale.id, 33);
  assert.equal(afterScale.ok, true, afterScale.error?.rawMessage);
  assert.match(findByVar('lbl_valeur')?.props.text ?? '', /NORMAL/);

  // Fire scheduled after() animation timer
  const ticked = session.tickTimers(Date.now() + 2000);
  assert.equal(ticked.fired, true, 'Expected after() timer to fire');
  assert.equal(ticked.result.ok, true, ticked.result.error?.rawMessage);
  assert.equal(session.hasPendingTimers(), true, 'Expected animation to reschedule itself');
});



