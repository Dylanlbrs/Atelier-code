import test from 'node:test';
import assert from 'node:assert/strict';
import {
  executeSnippetOutput,
  filterValidGeneratedChallenges,
  generateProceduralChallenge,
  generateProceduralPredictions,
  generateProceduralProgram,
  verifyPredictionWithEngine,
} from './exerciseGenerator';
import { verifyChallenge, verifyGeneratedChallengeIntegrity } from './challengeVerifier';
import { runPythonProgram } from './pythonEngine';
import { traceJavaScriptScript } from './jsStepTracer';
import {
  parseGeneratedChallengeJson,
  parseGeneratedPredictionsJson,
  parseGeneratedProgramJson,
} from '../../server/geminiService';
import type { CodeFiles } from '../types/studio';

function makeSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

test('generateProceduralPredictions produces engine-verified unique Python and JS questions', () => {
  const rng = makeSeededRng(42);
  const batch = generateProceduralPredictions({
    language: 'all',
    topic: 'aleatoire',
    difficulty: 'all',
    count: 10,
    rng,
  });

  assert.equal(batch.length, 10);

  for (const q of batch) {
    assert.equal(q.verifiedByEngine, true);
    assert.equal(q.source, 'procedural');
    assert.equal(q.options.length, 4);
    assert.equal(new Set(q.options).size, 4, `Options must be unique for ${q.id}`);
    assert.ok(q.correctIndex >= 0 && q.correctIndex < 4);

    const exec = executeSnippetOutput(q.language, q.code);
    assert.equal(exec.ok, true, `Snippet should run cleanly: ${q.code}`);
    if (exec.ok) {
      assert.equal(q.options[q.correctIndex], exec.output.trim());
    }
  }

  // Excluding already seen codes prevents duplicates in the next batch
  const existingCodes = batch.map((q) => q.code);
  const nextBatch = generateProceduralPredictions({
    language: 'python',
    topic: 'variables',
    difficulty: 'Débutant',
    count: 4,
    excludeCodes: existingCodes,
    rng: makeSeededRng(99),
  });
  assert.ok(nextBatch.length > 0);
  for (const q of nextBatch) {
    assert.equal(existingCodes.includes(q.code), false);
    assert.equal(q.language, 'python');
  }
});

test('verifyPredictionWithEngine overrides wrong LLM answer with real Python/JS execution output', () => {
  const rng = makeSeededRng(7);
  const fixedPython = verifyPredictionWithEngine(
    {
      id: 'ai-test-1',
      language: 'python',
      difficulty: 'Débutant',
      topic: 'Variables',
      title: 'Test de correction moteur',
      code: 'x = 7\ny = x * 3 + 2\nprint(y)',
      question: 'Qu’affiche ce code ?',
      // Intentionally wrong options & wrong correctIndex from an LLM
      options: ['21', '25', '19', '99'],
      correctIndex: 0,
      explanation: '7 * 3 + 2 vaut 23.',
      source: 'gemini',
    },
    rng
  );

  assert.ok(fixedPython);
  assert.equal(fixedPython.verifiedByEngine, true);
  assert.equal(fixedPython.options.length, 4);
  assert.equal(fixedPython.options[fixedPython.correctIndex], '23');

  const fixedJs = verifyPredictionWithEngine(
    {
      id: 'ai-test-2',
      language: 'js',
      difficulty: 'Débutant',
      topic: 'Chaînes',
      title: 'Concaténation JS',
      code: 'const a = "4";\nconst b = 5;\nconsole.log(a + b);',
      question: 'Qu’affiche console.log ?',
      options: ['9', '20', 'NaN', 'error'],
      correctIndex: 0,
      explanation: 'Concaténation texte.',
      source: 'gemini',
    },
    rng
  );

  assert.ok(fixedJs);
  assert.equal(fixedJs.options[fixedJs.correctIndex], '45');

  // Broken syntax or unsupported import is rejected cleanly
  const broken = verifyPredictionWithEngine({
    id: 'ai-broken',
    language: 'python',
    difficulty: 'Débutant',
    topic: 'Erreur',
    title: 'Code cassé',
    code: 'if True\nprint(1)',
    question: '?',
    options: ['1', '2', '3', '4'],
    correctIndex: 0,
    explanation: '',
    source: 'gemini',
  });
  assert.equal(broken, null);
});

test('generateProceduralChallenge creates verifiable Python and JS challenges where starter fails and solution passes', () => {
  const topics = [
    'variables',
    'conditions',
    'boucles',
    'listes',
    'fonctions',
    'classes',
    'exceptions',
    'modules',
  ] as const;

  for (const topic of topics) {
    const ch = generateProceduralChallenge({
      language: 'python',
      topic,
      difficulty: 'Intermédiaire',
      programId: 'py-test-prog',
      rng: makeSeededRng(100 + topics.indexOf(topic)),
    });

    assert.ok(ch.starterCode, `Starter code missing for topic ${topic}`);
    assert.ok(ch.assertions && ch.assertions.length >= 2);

    const starterFiles: CodeFiles = { html: '', css: '', js: '', python: ch.starterCode };
    const starterCheck = verifyChallenge(ch.id, starterFiles, ch);
    assert.equal(starterCheck.passed, false, `Starter code should fail for Python topic ${topic}`);

    assert.equal(
      verifyGeneratedChallengeIntegrity(ch, starterFiles),
      true,
      `Solution must pass declarative assertions for Python topic ${topic}`
    );

    // Also verify procedural predictions for each intermediate topic
    const preds = generateProceduralPredictions({
      language: 'python',
      topic,
      difficulty: 'all',
      count: 2,
      rng: makeSeededRng(300 + topics.indexOf(topic)),
    });
    assert.ok(preds.length > 0, `Expected procedural predictions for topic ${topic}`);
    for (const q of preds) {
      const exec = executeSnippetOutput('python', q.code);
      assert.equal(exec.ok, true, `Prediction failed for topic ${topic}: ${q.code}`);
      if (exec.ok) {
        assert.equal(q.options[q.correctIndex], exec.output.trim());
      }
    }
  }

  // JS procedural challenge
  const jsCh = generateProceduralChallenge({
    language: 'js',
    topic: 'listes',
    difficulty: 'Débutant',
    programId: 'js-test-prog',
    rng: makeSeededRng(55),
  });
  const jsStarterFiles: CodeFiles = { html: '', css: '', js: jsCh.starterCode ?? '', python: '' };
  assert.equal(verifyChallenge(jsCh.id, jsStarterFiles, jsCh).passed, false);
  assert.equal(verifyGeneratedChallengeIntegrity(jsCh, jsStarterFiles), true);

  // filterValidGeneratedChallenges keeps valid challenges and rejects invalid ones
  const brokenChallenge = {
    ...jsCh,
    id: 'ch-broken',
    solutionSnippet: 'console.log("wrong");',
  };
  const filtered = filterValidGeneratedChallenges([jsCh, brokenChallenge], jsStarterFiles);
  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].id, jsCh.id);
});

test('generateProceduralProgram generates runnable Python & JS programs with passing paired challenges', () => {
  // Run several seeds to cover all 3 Python scenarios
  const seenTitles = new Set<string>();
  for (let seed = 1; seed <= 12; seed++) {
    const { program, challenges } = generateProceduralProgram({
      language: 'python',
      difficulty: 'Débutant',
      rng: makeSeededRng(seed * 17),
    });
    seenTitles.add(program.title.split('(')[0].trim());

    const run = runPythonProgram(program.files.python ?? '', program.defaultPythonInputs ?? []);
    assert.equal(run.ok, true, `Generated Python program failed: ${program.title}`);
    assert.ok(run.output.length > 0);
    assert.ok(challenges.length >= 1);

    for (const ch of challenges) {
      assert.equal(
        verifyChallenge(ch.id, program.files, ch).passed,
        false,
        `Challenge ${ch.title} should fail on initial code`
      );
      assert.equal(
        verifyGeneratedChallengeIntegrity(ch, program.files),
        true,
        `Challenge ${ch.title} should pass on solutionSnippet`
      );
    }
  }
  assert.ok(seenTitles.size >= 2, 'Should cover multiple Python scenarios');

  // JS generated program
  const jsGen = generateProceduralProgram({
    language: 'js',
    difficulty: 'Intermédiaire',
    rng: makeSeededRng(2025),
  });
  const jsRun = traceJavaScriptScript(jsGen.program.files.js);
  assert.equal(jsRun.ok, true);
  assert.ok(jsRun.output.length > 0);
  assert.equal(verifyChallenge(jsGen.challenges[0].id, jsGen.program.files, jsGen.challenges[0]).passed, false);
  assert.equal(verifyGeneratedChallengeIntegrity(jsGen.challenges[0], jsGen.program.files), true);
});

test('Gemini structured JSON parsers validate predictions, challenges, and programs safely', () => {
  const preds = parseGeneratedPredictionsJson(
    JSON.stringify({
      items: [
        {
          title: 'Boucle simple',
          topic: 'Boucles',
          difficulty: 'Débutant',
          language: 'python',
          code: 'print(2 + 3)',
          question: 'Qu’affiche print ?',
          options: ['5', '6', '23', 'Erreur'],
          correctIndex: 0,
          explanation: '2 + 3 = 5.',
        },
        {
          // Invalid item missing options should be skipped
          title: 'Incomplet',
          code: 'print(1)',
        },
      ],
    }),
    'python',
    'Débutant'
  );
  assert.equal(preds.length, 1);
  assert.equal(preds[0].title, 'Boucle simple');

  const ch = parseGeneratedChallengeJson(
    JSON.stringify({
      title: 'Ajouter un bonus',
      objective: 'Ajoutez bonus = 10.',
      hints: ['Créez bonus = 10'],
      solutionSnippet: 'bonus = 10\nprint(bonus)',
      assertions: [
        { type: 'variable-equals', label: 'bonus == 10', variableName: 'bonus', expected: '10' },
      ],
    })
  );
  assert.ok(ch);
  assert.equal(ch.assertions.length, 1);
  assert.equal(ch.assertions[0].type, 'variable-equals');

  const prog = parseGeneratedProgramJson(
    JSON.stringify({
      title: 'Python · Budget vacances',
      summary: 'Calcule un budget simple.',
      difficulty: 'Débutant',
      python: 'budget = 300\nprint(budget)',
      challenges: [
        {
          title: 'Passer à 450',
          objective: 'Passez budget à 450.',
          hints: ['Modifiez budget'],
          solutionSnippet: 'budget = 450\nprint(budget)',
          assertions: [
            { type: 'variable-equals', label: 'budget == 450', variableName: 'budget', expected: '450' },
          ],
        },
      ],
    }),
    'python',
    'Débutant'
  );
  assert.ok(prog);
  assert.equal(prog.mode, 'python');
  assert.equal(prog.challenges.length, 1);
});
