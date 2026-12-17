import assert from 'node:assert/strict';
import test from 'node:test';
import { LEARNING_CHALLENGES } from '../data/challenges';
import { SAMPLE_PROGRAMS } from '../data/programs';
import { verifyChallenge } from './challengeVerifier';
import { parsePastedProgram } from './codeRunner';
import { analyzeProgram } from './programAnalyzer';

test('verifyChallenge fails on starter code and passes on every Python solution snippet (Chapters 1-8)', () => {
  const pythonChallenges = LEARNING_CHALLENGES.filter((c) => c.language === 'python');
  assert.ok(pythonChallenges.length >= 14, `Expected >= 14 Python challenges, got ${pythonChallenges.length}`);

  for (const challenge of pythonChallenges) {
    const starter = SAMPLE_PROGRAMS.find((p) => p.id === challenge.programId);
    assert.ok(starter, `Missing starter program for ${challenge.id}`);

    const starterResult = verifyChallenge(challenge.id, starter.files);
    assert.equal(
      starterResult.passed,
      false,
      `Starter code should NOT already pass challenge ${challenge.id}`
    );

    const solvedFiles =
      challenge.solutionModuleFile && challenge.solutionModuleFile !== 'main.py'
        ? {
            ...starter.files,
            pythonModules: {
              ...(starter.files.pythonModules ?? {}),
              [challenge.solutionModuleFile]: challenge.solutionSnippet,
            },
          }
        : {
            ...starter.files,
            python: challenge.solutionSnippet,
          };

    const solvedResult = verifyChallenge(challenge.id, solvedFiles);
    assert.equal(
      solvedResult.passed,
      true,
      `Solution for ${challenge.id} should pass: ${solvedResult.summary} (${JSON.stringify(solvedResult.checks)})`
    );
  }
});

test('verifyChallenge checks JS algorithm challenge correctly', () => {
  const jsAlgoStarter = SAMPLE_PROGRAMS.find((p) => p.id === 'algo-js-pur')!;
  const challenge = LEARNING_CHALLENGES.find((c) => c.id === 'js-algo-note-20')!;

  assert.equal(verifyChallenge(challenge.id, jsAlgoStarter.files).passed, false);
  assert.equal(
    verifyChallenge(challenge.id, {
      ...jsAlgoStarter.files,
      js: challenge.solutionSnippet,
    }).passed,
    true
  );
});

test('parsePastedProgram automatically detects Python scripts', () => {
  const pasted = `def saluer(nom):
    print(f"Bonjour {nom}")

saluer("Camille")`;

  const parsed = parsePastedProgram(pasted);
  assert.equal(parsed.mode, 'python');
  assert.equal(parsed.defaultFile, 'python');
  assert.equal(parsed.files.python, pasted);
});

test('analyzeProgram builds clickable Python symbols, occurrences, interactions, and multi-file modules', () => {
  const bulletin = SAMPLE_PROGRAMS.find((p) => p.id === 'py-fonctions-bulletin')!;
  const analysis = analyzeProgram(bulletin.files);

  assert.ok(analysis.fileSegments.python.length > 0);

  const calcFn = analysis.symbols.find((s) => s.id === 'py:fn:calculer_moyenne');
  assert.ok(calcFn, 'Expected calculer_moyenne function symbol');
  assert.equal(calcFn.kind, 'py-function');
  assert.ok(calcFn.occurrences.length >= 2, 'Expected definition + call occurrences');
  assert.ok(calcFn.interactions.length > 0, 'Expected interactions for calculer_moyenne');

  const classeVar = analysis.symbols.find((s) => s.id === 'py:var:classe');
  assert.ok(classeVar, 'Expected classe variable symbol');
  assert.ok(classeVar.occurrences.length >= 2);

  // Multi-file Python project (Chapter 8)
  const multi = SAMPLE_PROGRAMS.find((p) => p.id === 'py-projet-multifichiers')!;
  assert.ok(multi, 'Expected py-projet-multifichiers sample program');
  const multiAnalysis = analyzeProgram(multi.files);

  assert.ok(multiAnalysis.pythonModuleSegments?.['main.py']?.length);
  assert.ok(multiAnalysis.pythonModuleSegments?.['models.py']?.length);
  assert.ok(multiAnalysis.pythonModuleSegments?.['tests.py']?.length);

  const produitClass = multiAnalysis.symbols.find((s) => s.id === 'py:class:Produit');
  assert.ok(produitClass, 'Expected py:class:Produit symbol');
  assert.equal(produitClass.kind, 'py-class');
  const modFiles = new Set(produitClass.occurrences.map((o) => o.moduleFile));
  assert.ok(modFiles.has('models.py'), 'Produit should appear in models.py');
  assert.ok(modFiles.has('main.py'), 'Produit should appear in main.py');
});

