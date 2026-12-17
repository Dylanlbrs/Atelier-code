import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GEMINI_FALLBACK_MODEL,
  GEMINI_MODEL,
  buildTutorSystemInstruction,
  createGeminiClient,
  extractRetryDelayMs,
  mapGeminiError,
  normalizeTutorContents,
  parseGeneratedDescriptions,
  runWithGeminiResilience,
} from './geminiService.ts';

test('uses gemini-4-hydrogen as the integrated text and Q&A model', () => {
  assert.equal(GEMINI_MODEL, 'gemini-4-hydrogen');
  assert.equal(GEMINI_FALLBACK_MODEL, 'gemini-3.5-flash-lite');
});

test('createGeminiClient throws GEMINI_API_KEY_MISSING when key is empty', () => {
  assert.throws(
    () => createGeminiClient(''),
    (err: unknown) =>
      err instanceof Error &&
      err.message === 'GEMINI_API_KEY_MISSING' &&
      (err as Error & { status?: number }).status === 503
  );
});

test('buildTutorSystemInstruction includes code files, selected element, and console logs', () => {
  const prompt = buildTutorSystemInstruction({
    mode: 'web',
    activeFile: 'js',
    programTitle: 'Calculateur de pourboire',
    files: {
      html: '<button id="btn">Calculer</button>',
      css: '#btn { color: blue; }',
      js: 'function calculer() { console.log("ok"); }',
    },
    selectedSymbol: {
      id: 'js-fn:calculer',
      name: 'calculer',
      kindLabel: 'Fonction JS',
      primaryFile: 'js',
      primaryLine: 1,
      codePreview: 'function calculer() {',
      summary: 'Calcule le montant',
    },
    consoleLogs: [
      { level: 'error', message: 'ReferenceError: total is not defined', line: 4 },
    ],
  });

  assert.match(prompt, /Calculateur de pourboire/);
  assert.match(prompt, /<button id="btn">Calculer<\/button>/);
  assert.match(prompt, /#btn \{ color: blue; \}/);
  assert.match(prompt, /function calculer\(\)/);
  assert.match(prompt, /Nom : calculer \(Fonction JS\)/);
  assert.match(prompt, /ReferenceError: total is not defined/);
});

test('parseGeneratedDescriptions parses valid JSON schema payloads and ignores malformed items', () => {
  const parsed = parseGeneratedDescriptions(
    JSON.stringify({
      items: [
        {
          id: 'js-fn:calculer',
          summary: 'Calcule le total final',
          explanation: 'Lit les champs saisis et met à jour le résultat affiché.',
        },
        {
          id: 'missing-explanation',
          summary: 'Incomplet',
        },
      ],
    })
  );

  assert.deepEqual(parsed, {
    'js-fn:calculer': {
      summary: 'Calcule le total final',
      explanation: 'Lit les champs saisis et met à jour le résultat affiché.',
    },
  });
  assert.deepEqual(parseGeneratedDescriptions(''), {});
});

test('mapGeminiError maps missing key, auth failure, quota limit, and upstream errors cleanly', () => {
  assert.equal(mapGeminiError(new Error('GEMINI_API_KEY_MISSING')).status, 503);
  assert.equal(mapGeminiError(new Error('403 API_KEY_INVALID')).status, 403);
  assert.equal(mapGeminiError(new Error('429 RESOURCE_EXHAUSTED')).status, 429);
  assert.equal(mapGeminiError(new Error('Network timeout')).status, 502);
});

test('runWithGeminiResilience recovers automatically from transient 429 quota error on first attempt', async () => {
  const calls: string[] = [];
  const waits: number[] = [];

  const result = await runWithGeminiResilience(
    async (model) => {
      calls.push(model);
      if (calls.length === 1) {
        throw new Error('429 RESOURCE_EXHAUSTED: Please retry in 1.5s');
      }
      return 'réponse réussie';
    },
    {
      delaysMs: [1000, 1800, 2200],
      sleepFn: async (ms) => {
        waits.push(ms);
      },
    }
  );

  assert.equal(result, 'réponse réussie');
  assert.deepEqual(calls, [GEMINI_MODEL, GEMINI_MODEL]);
  assert.deepEqual(waits, [1500]);
  assert.equal(extractRetryDelayMs(new Error('Please retry in 1.5s')), 1500);
});

test('runWithGeminiResilience falls back to gemini-3.5-flash-lite if primary keeps hitting 429', async () => {
  const calls: { model: string; isFallback: boolean }[] = [];

  const result = await runWithGeminiResilience(
    async (model, isFallback) => {
      calls.push({ model, isFallback });
      if (!isFallback) {
        throw new Error('429 RESOURCE_EXHAUSTED');
      }
      return 'réponse fallback';
    },
    {
      delaysMs: [10, 20, 30],
      sleepFn: async () => {},
    }
  );

  assert.equal(result, 'réponse fallback');
  assert.equal(calls.length, 3);
  assert.equal(calls[2].model, GEMINI_FALLBACK_MODEL);
  assert.equal(calls[2].isFallback, true);
});

test('runWithGeminiResilience fails fast on 403 auth errors without retrying', async () => {
  let attempts = 0;
  await assert.rejects(
    () =>
      runWithGeminiResilience(
        async () => {
          attempts++;
          throw new Error('403 PERMISSION_DENIED');
        },
        { sleepFn: async () => {} }
      ),
    /PERMISSION_DENIED/
  );
  assert.equal(attempts, 1);
});

test('normalizeTutorContents deduplicates consecutive identical user turns cleanly', () => {
  const contents = normalizeTutorContents(
    [
      { role: 'user', text: 'Explique la ligne 10' },
      { role: 'model', text: 'La ligne 10 affiche le message.' },
      { role: 'user', text: 'Et la fonction ajouter ?' },
    ],
    'Et la fonction ajouter ?'
  );

  assert.equal(contents.length, 3);
  assert.equal(contents[2].role, 'user');
  assert.equal(contents[2].parts[0].text, 'Et la fonction ajouter ?');
});
