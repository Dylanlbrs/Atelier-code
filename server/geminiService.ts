import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import type { CodeFiles, CodeLanguage, ConsoleEntry, WorkspaceMode } from '../src/types/studio.ts';

export const GEMINI_MODEL = 'gemini-4-hydrogen';
export const GEMINI_FALLBACK_MODEL = 'gemini-3.5-flash-lite';

export interface TutorChatTurn {
  role: 'user' | 'model';
  text: string;
}

export interface TutorContextPayload {
  mode: WorkspaceMode;
  activeFile: CodeLanguage;
  programTitle?: string;
  files: CodeFiles;
  selectedSymbol?: {
    id: string;
    name: string;
    kindLabel: string;
    primaryFile: CodeLanguage;
    primaryLine: number;
    codePreview: string;
    summary: string;
  } | null;
  consoleLogs?: Pick<ConsoleEntry, 'level' | 'message' | 'line'>[];
}

export interface DescribeSymbolInput {
  id: string;
  name: string;
  kindLabel: string;
  primaryFile: CodeLanguage;
  primaryLine: number;
  codePreview: string;
}

export interface GeneratedSymbolDescription {
  summary: string;
  explanation: string;
}

export interface GeminiErrorInfo {
  status: number;
  code: string;
  message: string;
}

export function createGeminiClient(apiKey: string | undefined = process.env.GEMINI_API_KEY): GoogleGenAI {
  if (!apiKey || !apiKey.trim()) {
    const err = new Error('GEMINI_API_KEY_MISSING');
    (err as Error & { status?: number; code?: string }).status = 503;
    (err as Error & { status?: number; code?: string }).code = 'GEMINI_API_KEY_MISSING';
    throw err;
  }

  return new GoogleGenAI({
    apiKey: apiKey.trim(),
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function truncateCode(code: string, maxChars = 4500): string {
  const trimmed = (code || '').trim();
  if (!trimmed) return '(vide)';
  if (trimmed.length <= maxChars) return trimmed;
  return `${trimmed.slice(0, maxChars)}\n... (tronqué)`;
}

export function buildTutorSystemInstruction(ctx: TutorContextPayload): string {
  const parts: string[] = [
    'Tu es le tuteur de programmation intégré dans Atelier Code.',
    'Réponds toujours en français, de manière claire, pédagogique, concise et directement utile pour quelqu’un qui apprend à programmer.',
    'Appuie-toi exclusivement sur le code réel de l’utilisateur ci-dessous pour expliquer, déboguer ou proposer des améliorations.',
    'Utilise des phrases courtes, cite les noms exacts de fonctions, balises ou variables avec des backticks (`nom`), et évite le jargon inutile.',
    '',
    `Mode actuel : ${
      ctx.mode === 'python'
        ? 'Python (main.py)'
        : ctx.mode === 'script'
        ? 'Script JavaScript autonome'
        : 'Web (HTML / CSS / JS)'
    }`,
    `Onglet actif à l’écran : ${ctx.activeFile}`,
  ];

  if (ctx.programTitle) {
    parts.push(`Programme ouvert : ${ctx.programTitle}`);
  }

  if (ctx.mode === 'python') {
    parts.push('', '--- main.py ---', truncateCode(ctx.files.python || '', 4500));
    if (ctx.files.pythonModules) {
      for (const [modName, modCode] of Object.entries(ctx.files.pythonModules)) {
        parts.push('', `--- ${modName} ---`, truncateCode(modCode || '', 2500));
      }
    }
  } else {
    if (ctx.mode === 'web') {
      parts.push(
        '',
        '--- index.html ---',
        truncateCode(ctx.files.html, 3500),
        '',
        '--- style.css ---',
        truncateCode(ctx.files.css, 3500)
      );
    }

    parts.push('', '--- script.js ---', truncateCode(ctx.files.js, 4500));
  }

  if (ctx.selectedSymbol) {
    parts.push(
      '',
      '--- Élément actuellement sélectionné par l’apprenant ---',
      `Nom : ${ctx.selectedSymbol.name} (${ctx.selectedSymbol.kindLabel})`,
      `Fichier : ${ctx.selectedSymbol.primaryFile}, ligne ${ctx.selectedSymbol.primaryLine}`,
      `Extrait : ${ctx.selectedSymbol.codePreview}`
    );
  }

  if (ctx.consoleLogs && ctx.consoleLogs.length > 0) {
    const recent = ctx.consoleLogs.slice(-8).map((entry) => {
      const lineSuffix = entry.line ? ` (L${entry.line})` : '';
      return `[${entry.level}]${lineSuffix} ${entry.message}`;
    });
    parts.push('', '--- Derniers messages de la console ---', recent.join('\n'));
  }

  return parts.join('\n');
}

export function mapGeminiError(err: unknown): GeminiErrorInfo {
  const rawMessage = err instanceof Error ? err.message : String(err ?? 'Erreur inconnue');
  const lower = rawMessage.toLowerCase();

  if (rawMessage === 'GEMINI_API_KEY_MISSING' || lower.includes('api_key_missing')) {
    return {
      status: 503,
      code: 'GEMINI_API_KEY_MISSING',
      message:
        'La clé API Gemini n’est pas configurée sur le serveur. Vérifiez votre clé dans Settings > Secrets.',
    };
  }

  if (
    lower.includes('api_key_invalid') ||
    lower.includes('permission_denied') ||
    lower.includes('403') ||
    lower.includes('unauthorized')
  ) {
    return {
      status: 403,
      code: 'GEMINI_AUTH_ERROR',
      message:
        'La clé API Gemini a été refusée ou est invalide. Vérifiez votre clé dans Settings > Secrets.',
    };
  }

  if (lower.includes('resource_exhausted') || lower.includes('429') || lower.includes('quota')) {
    return {
      status: 429,
      code: 'GEMINI_QUOTA_EXCEEDED',
      message:
        'Le quota Gemini est temporairement atteint. Réessayez dans quelques instants.',
    };
  }

  return {
    status: 502,
    code: 'GEMINI_UPSTREAM_ERROR',
    message: `Le moteur Gemini n’a pas pu répondre pour le moment (${rawMessage}).`,
  };
}

export function extractRetryDelayMs(err: unknown): number | null {
  const raw = err instanceof Error ? err.message : String(err ?? '');
  const match = raw.match(/retry(?:\s+in|\s*delay[^0-9]*)\s*([0-9]+(?:\.[0-9]+)?)\s*(ms|s)?/i);
  if (!match) return null;
  const val = Number(match[1]);
  if (!Number.isFinite(val) || val <= 0) return null;
  const unit = (match[2] || 's').toLowerCase();
  const ms = unit === 'ms' ? val : Math.round(val * 1000);
  return Math.min(Math.max(ms, 900), 3500);
}

export function isRetryableGeminiError(err: unknown): boolean {
  const mapped = mapGeminiError(err);
  if (mapped.status === 403 || mapped.status === 503) {
    // 503 GEMINI_API_KEY_MISSING is non-retryable, while upstream 503 UNAVAILABLE is retryable
    if (mapped.code === 'GEMINI_API_KEY_MISSING' || mapped.code === 'GEMINI_AUTH_ERROR') {
      return false;
    }
  }
  const raw = (err instanceof Error ? err.message : String(err ?? '')).toLowerCase();
  if (raw.includes('invalid_argument') || raw.includes('400 ')) return false;
  return (
    mapped.status === 429 ||
    mapped.status === 502 ||
    raw.includes('unavailable') ||
    raw.includes('overloaded') ||
    raw.includes('503') ||
    raw.includes('504') ||
    raw.includes('timeout') ||
    raw.includes('econnreset')
  );
}

export interface ResilienceOptions {
  delaysMs?: number[];
  sleepFn?: (ms: number) => Promise<void>;
}

const DEFAULT_RETRY_DELAYS_MS = [1200, 2000, 2400];

export async function runWithGeminiResilience<T>(
  callModel: (model: string, isFallback: boolean) => Promise<T>,
  options: ResilienceOptions = {}
): Promise<T> {
  const delays = options.delaysMs ?? DEFAULT_RETRY_DELAYS_MS;
  const sleep =
    options.sleepFn ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));

  const plan: { model: string; isFallback: boolean }[] = [
    { model: GEMINI_MODEL, isFallback: false },
    { model: GEMINI_MODEL, isFallback: false },
    { model: GEMINI_FALLBACK_MODEL, isFallback: true },
    { model: GEMINI_MODEL, isFallback: false },
  ];

  let lastError: unknown;
  for (let i = 0; i < plan.length; i++) {
    const step = plan[i];
    try {
      return await callModel(step.model, step.isFallback);
    } catch (err) {
      lastError = err;
      const isLast = i === plan.length - 1;
      if (isLast || !isRetryableGeminiError(err)) {
        throw err;
      }
      const hintedDelay = extractRetryDelayMs(err);
      const baseDelay = delays[i] ?? delays[delays.length - 1] ?? 1500;
      const waitMs = hintedDelay !== null ? Math.max(baseDelay, hintedDelay) : baseDelay;
      await sleep(waitMs);
    }
  }
  throw lastError;
}

export function normalizeTutorContents(
  history: TutorChatTurn[],
  message: string
): { role: 'user' | 'model'; parts: { text: string }[] }[] {
  const rawTurns: TutorChatTurn[] = [
    ...history.filter((h) => h.text.trim().length > 0).slice(-12),
    { role: 'user', text: message.trim() },
  ];

  const merged: { role: 'user' | 'model'; parts: { text: string }[] }[] = [];
  for (const turn of rawTurns) {
    const text = turn.text.trim();
    if (!text) continue;
    const prev = merged[merged.length - 1];
    if (prev && prev.role === turn.role) {
      // Avoid duplicate consecutive user messages (e.g. after a failed attempt)
      if (prev.parts[0].text !== text) {
        prev.parts[0].text = `${prev.parts[0].text}\n\n${text}`;
      }
    } else {
      merged.push({ role: turn.role, parts: [{ text }] });
    }
  }
  return merged;
}

export async function askGeminiTutor(params: {
  message: string;
  history: TutorChatTurn[];
  context: TutorContextPayload;
}): Promise<string> {
  const ai = createGeminiClient();
  const systemInstruction = buildTutorSystemInstruction(params.context);
  const contents = normalizeTutorContents(params.history, params.message);

  const response = await runWithGeminiResilience((model, isFallback) =>
    ai.models.generateContent({
      model,
      contents,
      config: {
        systemInstruction,
        ...(isFallback ? {} : { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }),
      },
    })
  );

  const reply = (response.text ?? '').trim();
  if (!reply) {
    throw new Error('Réponse vide renvoyée par Gemini.');
  }
  return reply;
}

export function parseGeneratedDescriptions(
  rawJson: string
): Record<string, GeneratedSymbolDescription> {
  const cleaned = (rawJson || '').trim();
  if (!cleaned) return {};

  const parsed = JSON.parse(cleaned) as {
    items?: { id?: string; summary?: string; explanation?: string }[];
  };
  const out: Record<string, GeneratedSymbolDescription> = {};
  if (!parsed || !Array.isArray(parsed.items)) return out;

  for (const item of parsed.items) {
    if (!item?.id || !item.explanation) continue;
    out[item.id] = {
      summary: (item.summary || '').trim(),
      explanation: item.explanation.trim(),
    };
  }
  return out;
}

export async function generateGeminiSymbolDescriptions(params: {
  mode: WorkspaceMode;
  files: CodeFiles;
  symbols: DescribeSymbolInput[];
}): Promise<Record<string, GeneratedSymbolDescription>> {
  const ai = createGeminiClient();
  const targetSymbols = params.symbols.slice(0, 16);

  const systemInstruction = [
    'Tu es le moteur pédagogique d’Atelier Code.',
    'Pour chaque élément de code fourni, génère en français :',
    '- "summary" : un titre de rôle très court (4 à 8 mots maximum, sans point final).',
    '- "explanation" : une explication claire et concrète en 2 à 3 phrases de ce que fait précisément cet élément dans CE programme et avec quoi il interagit.',
    'Ne réutilise pas les identifiants techniques bruts dans "summary", mais cite les noms exacts du programme dans "explanation" si c’est utile.',
  ].join('\n');

  const pyModulesPrompt =
    params.mode === 'python' && params.files.pythonModules
      ? Object.entries(params.files.pythonModules)
          .map(([name, src]) => `Module Python (${name}) :\n${truncateCode(src, 2200)}`)
          .join('\n\n')
      : '';

  const promptParts: string[] = [
    'Voici le code complet du programme :',
    params.mode === 'python' ? `Python (main.py) :\n${truncateCode(params.files.python || '', 3500)}` : '',
    pyModulesPrompt,
    params.mode === 'web' ? `HTML :\n${truncateCode(params.files.html, 2500)}` : '',
    params.mode === 'web' ? `CSS :\n${truncateCode(params.files.css, 2500)}` : '',
    params.mode !== 'python' ? `JavaScript :\n${truncateCode(params.files.js, 3000)}` : '',
    '',
    'Éléments à décrire (respecte exactement chaque "id") :',
    JSON.stringify(targetSymbols, null, 2),
  ].filter(Boolean);

  const response = await runWithGeminiResilience((model, isFallback) =>
    ai.models.generateContent({
      model,
      contents: promptParts.join('\n\n'),
      config: {
        systemInstruction,
        ...(isFallback ? {} : { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }),
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            items: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  id: {
                    type: Type.STRING,
                    description: 'Exact symbol id provided in input.',
                  },
                  summary: {
                    type: Type.STRING,
                    description: 'Short French role summary (4-8 words).',
                  },
                  explanation: {
                    type: Type.STRING,
                    description: 'Clear 2-3 sentence French explanation specific to this program.',
                  },
                },
                required: ['id', 'summary', 'explanation'],
              },
            },
          },
          required: ['items'],
        },
      },
    })
  );

  return parseGeneratedDescriptions(response.text ?? '{}');
}

// ============================================================================
// Structured Content Generators (Predictions, Verifiable Challenges, Programs)
// ============================================================================

export interface RawGeneratedPrediction {
  title: string;
  topic: string;
  difficulty: 'Débutant' | 'Intermédiaire';
  language: 'python' | 'js';
  code: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface RawGeneratedAssertion {
  type: 'output-contains' | 'output-equals' | 'variable-equals' | 'code-matches';
  label: string;
  expected?: string;
  variableName?: string;
  pattern?: string;
  inputs?: string[];
}

export interface RawGeneratedChallenge {
  title: string;
  objective: string;
  hints: string[];
  starterCode?: string;
  solutionSnippet: string;
  assertions: RawGeneratedAssertion[];
}

export interface RawGeneratedProgram {
  title: string;
  summary: string;
  difficulty: 'Débutant' | 'Intermédiaire';
  mode: WorkspaceMode;
  files: CodeFiles;
  defaultPythonInputs?: string[];
  challenges: RawGeneratedChallenge[];
}

export function parseGeneratedPredictionsJson(
  rawJson: string,
  fallbackLanguage: 'python' | 'js',
  fallbackDifficulty: 'Débutant' | 'Intermédiaire'
): RawGeneratedPrediction[] {
  const cleaned = (rawJson || '').trim();
  if (!cleaned) return [];
  const parsed = JSON.parse(cleaned) as { items?: Partial<RawGeneratedPrediction>[] };
  if (!parsed || !Array.isArray(parsed.items)) return [];

  const out: RawGeneratedPrediction[] = [];
  for (const item of parsed.items) {
    if (!item?.code || !item.title || !Array.isArray(item.options) || item.options.length < 2) {
      continue;
    }
    const language: 'python' | 'js' =
      item.language === 'js' || item.language === 'python'
        ? item.language
        : fallbackLanguage;
    const difficulty: 'Débutant' | 'Intermédiaire' =
      item.difficulty === 'Intermédiaire' ? 'Intermédiaire' : fallbackDifficulty;
    out.push({
      title: String(item.title).trim(),
      topic: String(item.topic || 'Logique').trim(),
      difficulty,
      language,
      code: String(item.code).trim(),
      question: String(
        item.question ||
          (language === 'python'
            ? 'Qu’affiche ce programme Python dans la console ?'
            : 'Qu’affiche ce script JavaScript dans la console ?')
      ).trim(),
      options: item.options.map((o) => String(o).trim()).filter(Boolean).slice(0, 4),
      correctIndex:
        typeof item.correctIndex === 'number' &&
        item.correctIndex >= 0 &&
        item.correctIndex < item.options.length
          ? item.correctIndex
          : 0,
      explanation: String(item.explanation || '').trim(),
    });
  }
  return out;
}

export function parseGeneratedChallengeJson(rawJson: string): RawGeneratedChallenge | null {
  const cleaned = (rawJson || '').trim();
  if (!cleaned) return null;
  const item = JSON.parse(cleaned) as Partial<RawGeneratedChallenge>;
  if (!item?.title || !item.objective || !item.solutionSnippet) return null;

  const assertions: RawGeneratedAssertion[] = Array.isArray(item.assertions)
    ? item.assertions
        .filter((a) => a && typeof a.label === 'string' && typeof a.type === 'string')
        .map((a) => ({
          type:
            a.type === 'output-equals' ||
            a.type === 'variable-equals' ||
            a.type === 'code-matches'
              ? a.type
              : 'output-contains',
          label: String(a.label).trim(),
          expected: a.expected !== undefined ? String(a.expected) : undefined,
          variableName: a.variableName !== undefined ? String(a.variableName) : undefined,
          pattern: a.pattern !== undefined ? String(a.pattern) : undefined,
          inputs: Array.isArray(a.inputs) ? a.inputs.map(String) : undefined,
        }))
    : [];

  return {
    title: String(item.title).trim(),
    objective: String(item.objective).trim(),
    hints: Array.isArray(item.hints)
      ? item.hints.map((h) => String(h).trim()).filter(Boolean).slice(0, 3)
      : ['Relisez attentivement les variables et conditions du script.'],
    starterCode: typeof item.starterCode === 'string' ? item.starterCode.trim() : undefined,
    solutionSnippet: String(item.solutionSnippet).trim(),
    assertions,
  };
}

export function parseGeneratedProgramJson(
  rawJson: string,
  requestedMode: WorkspaceMode,
  fallbackDifficulty: 'Débutant' | 'Intermédiaire'
): RawGeneratedProgram | null {
  const cleaned = (rawJson || '').trim();
  if (!cleaned) return null;
  const parsed = JSON.parse(cleaned) as {
    title?: string;
    summary?: string;
    difficulty?: string;
    python?: string;
    html?: string;
    css?: string;
    js?: string;
    defaultPythonInputs?: string[];
    challenges?: Partial<RawGeneratedChallenge>[];
  };
  if (!parsed?.title) return null;

  const files: CodeFiles = {
    html: typeof parsed.html === 'string' ? parsed.html.trim() : '',
    css: typeof parsed.css === 'string' ? parsed.css.trim() : '',
    js: typeof parsed.js === 'string' ? parsed.js.trim() : '',
    python: typeof parsed.python === 'string' ? parsed.python.trim() : '',
  };

  if (requestedMode === 'python' && !files.python) return null;
  if (requestedMode === 'script' && !files.js) return null;
  if (requestedMode === 'web' && !files.html) return null;

  const challenges: RawGeneratedChallenge[] = [];
  if (Array.isArray(parsed.challenges)) {
    for (const rawCh of parsed.challenges.slice(0, 2)) {
      const normalized = parseGeneratedChallengeJson(JSON.stringify(rawCh));
      if (normalized) challenges.push(normalized);
    }
  }

  return {
    title: String(parsed.title).trim(),
    summary: String(
      parsed.summary || 'Programme d’entraînement généré avec Gemini.'
    ).trim(),
    difficulty:
      parsed.difficulty === 'Intermédiaire' ? 'Intermédiaire' : fallbackDifficulty,
    mode: requestedMode,
    files,
    defaultPythonInputs: Array.isArray(parsed.defaultPythonInputs)
      ? parsed.defaultPythonInputs.map(String)
      : undefined,
    challenges,
  };
}

const PYTHON_SUBSET_RULES = [
  'Règles impératives pour le code Python généré :',
  '- Utilise Python 3 standard intégré : variables, f-strings, listes, dictionnaires, tuples, sets, `if/elif/else`, `for`, `while`, `def`/`return`, `global`, `class`/`__init__`/`self`/`super()`, `try/except/else/finally`, `raise`, `assert`, `lambda`, `sorted(..., key=...)`, et au besoin les modules standards `math`, `json`, `statistics`, `datetime`, `tkinter` (aucun package externe comme numpy, pandas ou requests).',
  '- Code court, lisible, 100 % déterministe (évite `random` dans les quiz de prédiction ou fixe une graine) et sans boucle infinie.',
].join('\n');

export async function generateGeminiPredictions(params: {
  language: 'python' | 'js';
  topic: string;
  difficulty: 'Débutant' | 'Intermédiaire';
  count?: number;
  avoidTitles?: string[];
}): Promise<RawGeneratedPrediction[]> {
  const ai = createGeminiClient();
  const count = Math.min(Math.max(params.count ?? 4, 1), 5);
  const langLabel = params.language === 'python' ? 'Python' : 'JavaScript';

  const systemInstruction = [
    'Tu es un créateur de quiz pédagogiques pour Atelier Code (en français).',
    `Génère exactement ${count} questions « Prédis le résultat » originales et variées en ${langLabel}.`,
    'Chaque extrait doit tenir en 3 à 8 lignes, produire UNE sortie console claire via print(...) (Python) ou console.log(...) (JS), sans input().',
    'Propose 4 choix de réponses distincts : 1 bonne réponse exacte + 3 erreurs classiques de débutant.',
    'Explique en 1 à 2 phrases en français pourquoi c’est la bonne réponse (utilise des backticks pour les noms de variables/expressions).',
    params.language === 'python' ? PYTHON_SUBSET_RULES : 'Utilise du JavaScript pur sans DOM (uniquement console.log).',
  ].join('\n');

  const avoidLine =
    params.avoidTitles && params.avoidTitles.length > 0
      ? `Évite de répéter ces titres déjà vus : ${params.avoidTitles.slice(-12).join(', ')}.`
      : '';

  const prompt = [
    `Langage : ${langLabel}`,
    `Thème : ${params.topic}`,
    `Niveau : ${params.difficulty}`,
    avoidLine,
    'Réponds uniquement en JSON conforme au schéma.',
  ]
    .filter(Boolean)
    .join('\n');

  const response = await runWithGeminiResilience((model, isFallback) =>
    ai.models.generateContent({
      model,
      contents: prompt,
      config: {
        systemInstruction,
        ...(isFallback ? {} : { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }),
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            items: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  topic: { type: Type.STRING },
                  difficulty: { type: Type.STRING },
                  language: { type: Type.STRING },
                  code: { type: Type.STRING },
                  question: { type: Type.STRING },
                  options: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                  },
                  correctIndex: { type: Type.INTEGER },
                  explanation: { type: Type.STRING },
                },
                required: [
                  'title',
                  'topic',
                  'difficulty',
                  'language',
                  'code',
                  'question',
                  'options',
                  'correctIndex',
                  'explanation',
                ],
              },
            },
          },
          required: ['items'],
        },
      },
    })
  );

  return parseGeneratedPredictionsJson(
    response.text ?? '{}',
    params.language,
    params.difficulty
  );
}

export async function generateGeminiChallenge(params: {
  mode: WorkspaceMode;
  files: CodeFiles;
  programTitle?: string;
  topic?: string;
  difficulty: 'Débutant' | 'Intermédiaire';
  avoidTitles?: string[];
}): Promise<RawGeneratedChallenge | null> {
  const ai = createGeminiClient();
  const isPython = params.mode === 'python';
  const isWeb = params.mode === 'web';
  const pyExtras =
    isPython && params.files.pythonModules
      ? Object.entries(params.files.pythonModules)
          .map(([k, v]) => `\n\n--- ${k} ---\n${v}`)
          .join('')
      : '';
  const currentCode = isPython
    ? `${params.files.python || ''}${pyExtras}`
    : isWeb
    ? `HTML:\n${params.files.html}\n\nJS:\n${params.files.js}`
    : params.files.js || '';

  const systemInstruction = [
    'Tu es le concepteur de défis pratiques d’Atelier Code (en français).',
    'Crée UN défi concret et réalisable directement à partir du programme actuellement ouvert par l’apprenant.',
    'Le défi doit demander une modification claire (nouvelle variable, nouvelle condition, nouvel élément dans une liste/dictionnaire, nouvelle fonction ou calcul).',
    'Fournis :',
    '- "title" : titre court et motivant en français.',
    '- "objective" : consigne précise en 1 à 2 phrases (utilise des backticks pour les noms exacts).',
    '- "hints" : 2 indices progressifs du plus général au plus précis.',
    `- "solutionSnippet" : le FICHIER COMPLET modifié (${isPython ? 'main.py' : 'script.js'}) qui résout le défi sans aucune erreur.`,
    '- "assertions" : 2 à 3 vérifications automatiques simples qui ÉCHOUENT sur le code actuel et RÉUSSISSENT sur "solutionSnippet" :',
    '  - type "output-contains" : vérifie que la console contient "expected" (optionnel: "inputs" si le script utilise input()).',
    '  - type "variable-equals" : vérifie qu’une variable globale "variableName" vaut "expected" en fin d’exécution.',
    '  - type "code-matches" : vérifie une motif regex simple "pattern" dans le code.',
    isPython ? PYTHON_SUBSET_RULES : '',
  ]
    .filter(Boolean)
    .join('\n');

  const prompt = [
    `Programme ouvert : ${params.programTitle ?? 'Script actuel'}`,
    `Mode : ${params.mode}`,
    `Niveau souhaité : ${params.difficulty}`,
    params.topic && params.topic !== 'aleatoire' ? `Thème privilégié : ${params.topic}` : '',
    params.avoidTitles && params.avoidTitles.length > 0
      ? `Ne répète pas ces défis déjà existants : ${params.avoidTitles.join(' | ')}`
      : '',
    '',
    'Code actuel de l’apprenant :',
    truncateCode(currentCode, 3500),
  ]
    .filter(Boolean)
    .join('\n');

  const response = await runWithGeminiResilience((model, isFallback) =>
    ai.models.generateContent({
      model,
      contents: prompt,
      config: {
        systemInstruction,
        ...(isFallback ? {} : { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }),
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            objective: { type: Type.STRING },
            hints: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            solutionSnippet: { type: Type.STRING },
            assertions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  type: { type: Type.STRING },
                  label: { type: Type.STRING },
                  expected: { type: Type.STRING },
                  variableName: { type: Type.STRING },
                  pattern: { type: Type.STRING },
                  inputs: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                  },
                },
                required: ['type', 'label'],
              },
            },
          },
          required: ['title', 'objective', 'hints', 'solutionSnippet', 'assertions'],
        },
      },
    })
  );

  return parseGeneratedChallengeJson(response.text ?? '{}');
}

export async function generateGeminiProgram(params: {
  mode: WorkspaceMode;
  difficulty: 'Débutant' | 'Intermédiaire';
  idea: string;
}): Promise<RawGeneratedProgram | null> {
  const ai = createGeminiClient();
  const modeDesc =
    params.mode === 'python'
      ? 'Python (fichier main.py uniquement, 12 à 26 lignes)'
      : params.mode === 'script'
      ? 'JavaScript autonome (fichier script.js uniquement avec console.log, 12 à 26 lignes)'
      : 'Mini-site Web interactif (index.html avec balises body uniquement sans <html>/<head>, style.css propre, script.js interactif)';

  const systemInstruction = [
    'Tu es le créateur de programmes pédagogiques d’Atelier Code (en français).',
    `Crée un nouveau programme complet, clair et commenté en français en mode : ${modeDesc}.`,
    'Accompagne ce programme de 2 défis guidés concrets ("challenges") avec 2 indices progressifs, le fichier solution complet ("solutionSnippet") et 2 assertions automatiques vérifiables ("output-contains", "variable-equals" ou "code-matches") qui échouent sur le code de départ et réussissent sur la solution.',
    params.mode === 'python' ? PYTHON_SUBSET_RULES : '',
    params.mode === 'python'
      ? 'Si le programme utilise input(...), fournis des valeurs réalistes par défaut dans "defaultPythonInputs".'
      : '',
  ]
    .filter(Boolean)
    .join('\n');

  const prompt = [
    `Idée / thème demandé par l’apprenant : ${params.idea}`,
    `Niveau : ${params.difficulty}`,
    `Mode : ${params.mode}`,
    'Réponds uniquement en JSON conforme au schéma.',
  ].join('\n');

  const response = await runWithGeminiResilience((model, isFallback) =>
    ai.models.generateContent({
      model,
      contents: prompt,
      config: {
        systemInstruction,
        ...(isFallback ? {} : { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }),
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            summary: { type: Type.STRING },
            difficulty: { type: Type.STRING },
            python: { type: Type.STRING },
            html: { type: Type.STRING },
            css: { type: Type.STRING },
            js: { type: Type.STRING },
            defaultPythonInputs: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            challenges: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  objective: { type: Type.STRING },
                  hints: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                  },
                  solutionSnippet: { type: Type.STRING },
                  assertions: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        type: { type: Type.STRING },
                        label: { type: Type.STRING },
                        expected: { type: Type.STRING },
                        variableName: { type: Type.STRING },
                        pattern: { type: Type.STRING },
                        inputs: {
                          type: Type.ARRAY,
                          items: { type: Type.STRING },
                        },
                      },
                      required: ['type', 'label'],
                    },
                  },
                },
                required: ['title', 'objective', 'hints', 'solutionSnippet', 'assertions'],
              },
            },
          },
          required: ['title', 'summary', 'difficulty', 'challenges'],
        },
      },
    })
  );

  return parseGeneratedProgramJson(response.text ?? '{}', params.mode, params.difficulty);
}
