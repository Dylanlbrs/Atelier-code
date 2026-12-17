import type {
  AiDescriptionOverride,
  ChallengeAssertion,
  CodeFiles,
  CodeLanguage,
  ConsoleEntry,
  LearningChallenge,
  PredictionQuestion,
  ProgramSymbol,
  SampleProgram,
  TutorMessage,
  WorkspaceMode,
} from '../types/studio';
import { verifyGeneratedChallengeIntegrity } from './challengeVerifier';
import { verifyPredictionWithEngine } from './exerciseGenerator';
import { runPythonProgram } from './pythonEngine';

export function hashProgramFiles(files: CodeFiles, mode: WorkspaceMode): string {
  const modulesHash = files.pythonModules
    ? Object.entries(files.pythonModules)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([k, v]) => `${k}:${v}`)
        .join('|')
    : '';
  const input = `${mode}|${files.html}|${files.css}|${files.js}|${files.python ?? ''}|${modulesHash}`;
  let hash = 5381;
  for (let i = 0; i < input.length; i++) {
    hash = ((hash << 5) + hash + input.charCodeAt(i)) | 0;
  }
  return Math.abs(hash).toString(36);
}

export async function sendTutorQuestion(params: {
  message: string;
  history: TutorMessage[];
  mode: WorkspaceMode;
  activeFile: CodeLanguage;
  programTitle?: string;
  files: CodeFiles;
  selectedSymbol?: ProgramSymbol | null;
  consoleLogs?: ConsoleEntry[];
}): Promise<string> {
  const response = await fetch('/api/ai/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      message: params.message,
      history: params.history.map((m) => ({ role: m.role, text: m.text })),
      context: {
        mode: params.mode,
        activeFile: params.activeFile,
        programTitle: params.programTitle,
        files: params.files,
        selectedSymbol: params.selectedSymbol
          ? {
              id: params.selectedSymbol.id,
              name: params.selectedSymbol.name,
              kindLabel: params.selectedSymbol.kindLabel,
              primaryFile: params.selectedSymbol.primaryFile,
              primaryLine: params.selectedSymbol.primaryLine,
              codePreview: params.selectedSymbol.codePreview,
              summary: params.selectedSymbol.summary,
            }
          : null,
        consoleLogs: (params.consoleLogs ?? []).slice(-8).map((c) => ({
          level: c.level,
          message: c.message,
          line: c.line,
        })),
      },
    }),
  });

  const data = (await response.json().catch(() => ({}))) as {
    reply?: string;
    error?: string;
  };

  if (!response.ok || !data.reply) {
    throw new Error(
      data.error || 'Impossible d’obtenir une réponse de Gemini pour le moment.'
    );
  }

  return data.reply;
}

export async function requestGeminiDescriptions(params: {
  mode: WorkspaceMode;
  files: CodeFiles;
  symbols: ProgramSymbol[];
}): Promise<Record<string, AiDescriptionOverride>> {
  const response = await fetch('/api/ai/describe', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      mode: params.mode,
      files: params.files,
      symbols: params.symbols.slice(0, 16).map((s) => ({
        id: s.id,
        name: s.name,
        kindLabel: s.kindLabel,
        primaryFile: s.primaryFile,
        primaryLine: s.primaryLine,
        codePreview: s.codePreview,
      })),
    }),
  });

  const data = (await response.json().catch(() => ({}))) as {
    descriptions?: Record<string, AiDescriptionOverride>;
    error?: string;
  };

  if (!response.ok || !data.descriptions) {
    throw new Error(
      data.error ||
        'Impossible de générer les descriptions avec Gemini pour le moment.'
    );
  }

  return data.descriptions;
}

function toValidAssertions(
  raw: unknown,
  defaultFile: CodeLanguage
): ChallengeAssertion[] {
  if (!Array.isArray(raw)) return [];
  const assertions: ChallengeAssertion[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const a = item as Record<string, unknown>;
    const label = typeof a.label === 'string' ? a.label.trim() : '';
    if (!label) continue;
    if (a.type === 'output-contains' && typeof a.expected === 'string' && a.expected.trim()) {
      assertions.push({
        type: 'output-contains',
        label,
        expected: a.expected,
        inputs: Array.isArray(a.inputs) ? a.inputs.map(String) : undefined,
      });
    } else if (a.type === 'output-equals' && typeof a.expected === 'string' && a.expected.trim()) {
      assertions.push({
        type: 'output-equals',
        label,
        expected: a.expected,
        inputs: Array.isArray(a.inputs) ? a.inputs.map(String) : undefined,
      });
    } else if (
      a.type === 'variable-equals' &&
      typeof a.variableName === 'string' &&
      typeof a.expected === 'string'
    ) {
      assertions.push({
        type: 'variable-equals',
        label,
        variableName: a.variableName.trim(),
        expected: a.expected,
        inputs: Array.isArray(a.inputs) ? a.inputs.map(String) : undefined,
      });
    } else if (a.type === 'code-matches' && typeof a.pattern === 'string' && a.pattern.trim()) {
      assertions.push({
        type: 'code-matches',
        label,
        pattern: a.pattern,
        file: defaultFile,
      });
    }
  }
  return assertions;
}

export async function requestGeminiPredictions(params: {
  language: 'python' | 'js';
  topic: string;
  difficulty: 'Débutant' | 'Intermédiaire';
  count?: number;
  avoidTitles?: string[];
}): Promise<PredictionQuestion[]> {
  const response = await fetch('/api/ai/generate-predictions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });

  const data = (await response.json().catch(() => ({}))) as {
    items?: Omit<PredictionQuestion, 'id' | 'source' | 'verifiedByEngine'>[];
    error?: string;
  };

  if (!response.ok || !Array.isArray(data.items)) {
    throw new Error(
      data.error || 'Impossible de générer des questions avec Gemini pour le moment.'
    );
  }

  // Real-engine verification: execute every Gemini snippet in Python/JS before displaying!
  const verified: PredictionQuestion[] = [];
  for (let i = 0; i < data.items.length; i++) {
    const raw = data.items[i];
    const checked = verifyPredictionWithEngine({
      ...raw,
      id: `pred-gem-${Date.now().toString(36)}-${i}`,
      source: 'gemini',
    });
    if (checked) {
      verified.push(checked);
    }
  }

  if (verified.length === 0) {
    throw new Error(
      'Les extraits proposés par Gemini n’ont pas pu être vérifiés par le moteur d’exécution. Réessayez.'
    );
  }

  return verified;
}

export async function requestGeminiChallenge(params: {
  programId: string;
  mode: WorkspaceMode;
  files: CodeFiles;
  programTitle?: string;
  topic?: string;
  difficulty: 'Débutant' | 'Intermédiaire';
  avoidTitles?: string[];
}): Promise<LearningChallenge> {
  const response = await fetch('/api/ai/generate-challenge', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });

  const data = (await response.json().catch(() => ({}))) as {
    challenge?: {
      title: string;
      objective: string;
      hints: string[];
      solutionSnippet: string;
      assertions: unknown[];
    };
    error?: string;
  };

  if (!response.ok || !data.challenge) {
    throw new Error(
      data.error || 'Impossible de générer un défi avec Gemini pour le moment.'
    );
  }

  const solutionFile: CodeLanguage = params.mode === 'python' ? 'python' : 'js';
  const language: 'python' | 'web' | 'js' =
    params.mode === 'python' ? 'python' : params.mode === 'web' ? 'web' : 'js';

  const assertions = toValidAssertions(data.challenge.assertions, solutionFile);
  const candidate: LearningChallenge = {
    id: `ch-gem-${Date.now().toString(36)}`,
    programId: params.programId,
    language,
    title: data.challenge.title,
    objective: data.challenge.objective,
    hints: data.challenge.hints,
    solutionFile,
    solutionSnippet: data.challenge.solutionSnippet,
    assertions,
    source: 'gemini',
    topic: params.topic,
    difficulty: params.difficulty,
  };

  // Verify the solution actually passes its own assertions (for Python & JS)
  if (language !== 'web' && assertions.length > 0) {
    const valid = verifyGeneratedChallengeIntegrity(candidate, params.files);
    if (!valid) {
      // Fallback: derive an automatic assertion directly from the real solution execution!
      if (language === 'python') {
        const solRun = runPythonProgram(
          candidate.solutionSnippet,
          [],
          params.files.pythonModules ?? {}
        );
        if (solRun.ok && solRun.output.length > 0) {
          candidate.assertions = [
            {
              type: 'output-contains',
              label: `La console affiche « ${solRun.output[solRun.output.length - 1]} »`,
              expected: solRun.output[solRun.output.length - 1],
            },
          ];
        } else {
          throw new Error(
            'Le défi proposé par Gemini contenait une erreur d’exécution. Cliquez à nouveau pour en générer un autre.'
          );
        }
      }
    }
  }

  return candidate;
}

export async function requestGeminiProgram(params: {
  mode: WorkspaceMode;
  difficulty: 'Débutant' | 'Intermédiaire';
  idea: string;
}): Promise<{ program: SampleProgram; challenges: LearningChallenge[] }> {
  const response = await fetch('/api/ai/generate-program', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });

  const data = (await response.json().catch(() => ({}))) as {
    program?: {
      title: string;
      summary: string;
      difficulty: 'Débutant' | 'Intermédiaire';
      mode: WorkspaceMode;
      files: CodeFiles;
      defaultPythonInputs?: string[];
      challenges: {
        title: string;
        objective: string;
        hints: string[];
        solutionSnippet: string;
        assertions: unknown[];
      }[];
    };
    error?: string;
  };

  if (!response.ok || !data.program) {
    throw new Error(
      data.error || 'Impossible de générer ce programme avec Gemini pour le moment.'
    );
  }

  const raw = data.program;
  if (raw.mode === 'python') {
    const checkRun = runPythonProgram(raw.files.python ?? '', raw.defaultPythonInputs ?? []);
    if (!checkRun.ok) {
      throw new Error(
        `Le script Python généré contenait une erreur (${checkRun.error?.errorType ?? 'SyntaxError'}). Réessayez ou précisez votre idée.`
      );
    }
  }

  const programId = `prog-gem-${Date.now().toString(36)}`;
  const program: SampleProgram = {
    id: programId,
    order: 200,
    category:
      raw.mode === 'python'
        ? 'Python'
        : raw.mode === 'web'
        ? 'Web Interactif'
        : 'JavaScript',
    difficulty: raw.difficulty,
    title: raw.title,
    summary: raw.summary,
    mode: raw.mode,
    defaultActiveFile:
      raw.mode === 'python' ? 'python' : raw.mode === 'web' ? 'html' : 'js',
    files: raw.files,
    defaultPythonInputs: raw.defaultPythonInputs,
    source: 'gemini',
  };

  const solutionFile: CodeLanguage = raw.mode === 'python' ? 'python' : 'js';
  const chLang: 'python' | 'web' | 'js' =
    raw.mode === 'python' ? 'python' : raw.mode === 'web' ? 'web' : 'js';

  const challenges: LearningChallenge[] = [];
  for (let i = 0; i < (raw.challenges ?? []).length; i++) {
    const ch = raw.challenges[i];
    const assertions = toValidAssertions(ch.assertions, solutionFile);
    const candidate: LearningChallenge = {
      id: `ch-gem-${Date.now().toString(36)}-${i}`,
      programId,
      language: chLang,
      title: ch.title,
      objective: ch.objective,
      hints: ch.hints,
      solutionFile,
      solutionSnippet: ch.solutionSnippet,
      assertions,
      source: 'gemini',
      difficulty: raw.difficulty,
    };

    if (chLang === 'web' || verifyGeneratedChallengeIntegrity(candidate, raw.files)) {
      challenges.push(candidate);
    }
  }

  return { program, challenges };
}
