import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CodeExplorerPane } from './components/CodeExplorerPane';
import { GenerateProgramModal } from './components/GenerateProgramModal';
import { LearningInspectorPane } from './components/LearningInspectorPane';
import { LivePreviewPane } from './components/LivePreviewPane';
import { PasteProgramModal } from './components/PasteProgramModal';
import { QuickGuideModal } from './components/QuickGuideModal';
import { SavedScriptsModal } from './components/SavedScriptsModal';
import { TopBar } from './components/TopBar';
import { LEARNING_CHALLENGES } from './data/challenges';
import { PREDICTION_QUESTIONS } from './data/predictions';
import { SAMPLE_PROGRAMS } from './data/programs';
import type {
  AiDescriptionOverride,
  CodeFiles,
  CodeLanguage,
  ConsoleEntry,
  ConsoleLevel,
  LearningChallenge,
  LearningTab,
  PredictionQuestion,
  PreviewClickedElement,
  ProgramSymbol,
  PythonExecutionResult,
  PythonGuiSession,
  PythonOutputEntry,
  SampleProgram,
  SavedScript,
  SelectionScope,
  TkCanvasItem,
  TkWidgetNode,
  TracedVariable,
  TranslatedError,
  TutorMessage,
  WorkspaceMode,
  ZoneTab,
} from './types/studio';
import {
  hashProgramFiles,
  requestGeminiDescriptions,
  sendTutorQuestion,
} from './utils/aiClient';
import { buildPreviewDocument, type PastedProgramResult } from './utils/codeRunner';
import { traceJavaScriptScript } from './utils/jsStepTracer';
import {
  analyzeProgram,
  findSymbolForPreviewElement,
  findSymbolForPythonLine,
  findSymbolForPythonVariable,
} from './utils/programAnalyzer';
import {
  createPythonGuiSession,
  detectPythonInputPrompts,
} from './utils/pythonEngine';
import {
  resolveJsScriptHighlightLines,
  resolveWebPreviewSelectors,
} from './utils/visualCodeBridge';

const STORAGE_CURRENT_PROGRAM = 'atelier-code:v3:current-program';
const STORAGE_SAVED_SCRIPTS = 'atelier-code:saved-scripts';
const STORAGE_DRAFTS = 'atelier-code:v3:program-drafts';
const STORAGE_AI_DESCRIPTIONS = 'atelier-code:v2:ai-descriptions';
const STORAGE_COMPLETED_CHALLENGES = 'atelier-code:v3:completed-challenges';
const STORAGE_PREDICTION_ANSWERS = 'atelier-code:v3:prediction-answers';
const STORAGE_GENERATED_PROGRAMS = 'atelier-code:v4:generated-programs';
const STORAGE_GENERATED_CHALLENGES = 'atelier-code:v4:generated-challenges';
const STORAGE_GENERATED_PREDICTIONS = 'atelier-code:v4:generated-predictions';

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function formatClockTime(): string {
  return new Date().toLocaleTimeString('fr-FR', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export default function App() {
  const [generatedPrograms, setGeneratedPrograms] = useState<SampleProgram[]>(
    () => loadJson<SampleProgram[]>(STORAGE_GENERATED_PROGRAMS, [])
  );
  const [generatedChallenges, setGeneratedChallenges] = useState<LearningChallenge[]>(
    () => loadJson<LearningChallenge[]>(STORAGE_GENERATED_CHALLENGES, [])
  );
  const [generatedPredictions, setGeneratedPredictions] = useState<PredictionQuestion[]>(
    () => loadJson<PredictionQuestion[]>(STORAGE_GENERATED_PREDICTIONS, [])
  );

  const allPrograms = useMemo(
    () => [...generatedPrograms, ...SAMPLE_PROGRAMS],
    [generatedPrograms]
  );
  const allChallenges = useMemo(
    () => [...LEARNING_CHALLENGES, ...generatedChallenges],
    [generatedChallenges]
  );
  const allPredictions = useMemo(
    () => [...generatedPredictions, ...PREDICTION_QUESTIONS],
    [generatedPredictions]
  );

  const [currentProgramId, setCurrentProgramId] = useState<string>(() => {
    const savedId = loadJson<string>(
      STORAGE_CURRENT_PROGRAM,
      SAMPLE_PROGRAMS[0].id
    );
    const savedGen = loadJson<SampleProgram[]>(STORAGE_GENERATED_PROGRAMS, []);
    const merged = [...savedGen, ...SAMPLE_PROGRAMS];
    return merged.some((p) => p.id === savedId)
      ? savedId
      : SAMPLE_PROGRAMS[0].id;
  });

  const currentProgram = useMemo(
    () =>
      allPrograms.find((p) => p.id === currentProgramId) ?? SAMPLE_PROGRAMS[0],
    [allPrograms, currentProgramId]
  );

  const [savedScripts, setSavedScripts] = useState<SavedScript[]>(() =>
    loadJson<SavedScript[]>(STORAGE_SAVED_SCRIPTS, [])
  );

  const [drafts, setDrafts] = useState<
    Record<string, { mode: WorkspaceMode; files: CodeFiles }>
  >(() => loadJson(STORAGE_DRAFTS, {}));

  const initialDraft = drafts[currentProgram.id];
  const [mode, setMode] = useState<WorkspaceMode>(
    initialDraft?.mode ?? currentProgram.mode
  );
  const [files, setFiles] = useState<CodeFiles>(
    initialDraft?.files ?? currentProgram.files
  );
  const [activeFile, setActiveFile] = useState<CodeLanguage>(
    currentProgram.defaultActiveFile
  );
  const [activePythonFile, setActivePythonFile] = useState<string>('main.py');

  const [pythonInputValues, setPythonInputValues] = useState<string[]>(
    () => currentProgram.defaultPythonInputs ?? []
  );

  const [codeInteractionMode, setCodeInteractionMode] = useState<
    'explore' | 'edit'
  >('explore');
  const [syncVisualHighlight, setSyncVisualHighlight] = useState(true);
  const [inspectOnlyMode, setInspectOnlyMode] = useState(false);
  const [autoRun, setAutoRun] = useState(true);
  const [activeZone, setActiveZone] = useState<ZoneTab>('code');
  const [programsDrawerOpen, setProgramsDrawerOpen] = useState(false);

  const [selectedSymbolId, setSelectedSymbolId] = useState<string | null>(null);
  const [selectionScope, setSelectionScope] = useState<SelectionScope>('line');
  const [selectedTokenPos, setSelectedTokenPos] = useState<{
    file: CodeLanguage;
    moduleFile?: string;
    line: number;
    segIndex: number;
  } | null>(null);
  const [focusedLine, setFocusedLine] = useState<{
    file: CodeLanguage;
    moduleFile?: string;
    line: number;
  } | null>(null);

  const [pasteModalOpen, setPasteModalOpen] = useState(false);
  const [generateProgramModalOpen, setGenerateProgramModalOpen] = useState(false);
  const [savedModalState, setSavedModalState] = useState<{
    open: boolean;
    tab: 'save' | 'list';
  }>({ open: false, tab: 'list' });
  const [guideOpen, setGuideOpen] = useState(false);

  const [consoleLogs, setConsoleLogs] = useState<ConsoleEntry[]>([]);
  const [runNonce, setRunNonce] = useState(1);
  const [executedState, setExecutedState] = useState<{
    files: CodeFiles;
    mode: WorkspaceMode;
    runId: string;
    pythonInputs: string[];
  }>(() => ({
    files: initialDraft?.files ?? currentProgram.files,
    mode: initialDraft?.mode ?? currentProgram.mode,
    runId: 'run-1',
    pythonInputs: currentProgram.defaultPythonInputs ?? [],
  }));

  const [learningTab, setLearningTab] = useState<LearningTab>('inspection');
  const [currentStepIndex, setCurrentStepIndex] = useState<number>(0);
  const isInspectionActive = learningTab === 'inspection';
  const isInspectionActiveRef = useRef<boolean>(isInspectionActive);
  isInspectionActiveRef.current = isInspectionActive;
  const effectiveInspectOnly = isInspectionActive && inspectOnlyMode;

  const [completedChallengeIds, setCompletedChallengeIds] = useState<string[]>(
    () => loadJson<string[]>(STORAGE_COMPLETED_CHALLENGES, [])
  );
  const [predictionAnswers, setPredictionAnswers] = useState<
    Record<string, boolean>
  >(() => loadJson<Record<string, boolean>>(STORAGE_PREDICTION_ANSWERS, {}));

  const [aiDescriptionsByHash, setAiDescriptionsByHash] = useState<
    Record<string, Record<string, AiDescriptionOverride>>
  >(() => loadJson(STORAGE_AI_DESCRIPTIONS, {}));
  const [generatingSymbolId, setGeneratingSymbolId] = useState<string | null>(
    null
  );
  const [generatingBatch, setGeneratingBatch] = useState(false);
  const [aiDescribeError, setAiDescribeError] = useState<string | null>(null);

  const [tutorMessages, setTutorMessages] = useState<TutorMessage[]>([]);
  const [tutorLoading, setTutorLoading] = useState(false);
  const [tutorError, setTutorError] = useState<string | null>(null);

  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const activeRunIdRef = useRef<string>(executedState.runId);
  const mobileZoneTimerRef = useRef<number | null>(null);

  const clearMobileZoneTimer = useCallback(() => {
    if (mobileZoneTimerRef.current !== null) {
      window.clearTimeout(mobileZoneTimerRef.current);
      mobileZoneTimerRef.current = null;
    }
  }, []);

  useEffect(() => clearMobileZoneTimer, [clearMobileZoneTimer]);

  const programHash = useMemo(
    () => hashProgramFiles(files, mode),
    [files, mode]
  );
  const currentAiDescriptions = useMemo(
    () => aiDescriptionsByHash[programHash] ?? {},
    [aiDescriptionsByHash, programHash]
  );

  const analysis = useMemo(() => analyzeProgram(files), [files]);
  const analysisRef = useRef(analysis);
  analysisRef.current = analysis;

  const selectedSymbol = useMemo(
    () => analysis.symbols.find((s) => s.id === selectedSymbolId) ?? null,
    [analysis.symbols, selectedSymbolId]
  );

  // Detect input() prompts in current Python code
  const pythonPromptLabels = useMemo(
    () =>
      mode === 'python' ? detectPythonInputPrompts(files.python ?? '') : [],
    [mode, files.python]
  );

  // Live Python execution session (supports interactive tkinter widgets + after() timers)
  const pySessionRef = useRef<PythonGuiSession | null>(null);
  const [pyAnimPaused, setPyAnimPaused] = useState(false);
  const [pythonResult, setPythonResult] = useState<PythonExecutionResult | null>(() => {
    if (executedState.mode !== 'python') return null;
    const session = createPythonGuiSession(
      executedState.files.python ?? '',
      executedState.pythonInputs,
      executedState.files.pythonModules ?? {}
    );
    pySessionRef.current = session;
    return session.getResult();
  });

  useEffect(() => {
    pySessionRef.current?.clearTimers();
    if (executedState.mode !== 'python') {
      pySessionRef.current = null;
      setPythonResult(null);
      return;
    }
    const session = createPythonGuiSession(
      executedState.files.python ?? '',
      executedState.pythonInputs,
      executedState.files.pythonModules ?? {}
    );
    pySessionRef.current = session;
    setPyAnimPaused(false);
    setPythonResult(session.getResult());
    return () => {
      session.clearTimers();
    };
  }, [executedState]);

  // Drive tkinter .after() animation timers in real time when active & unpaused
  useEffect(() => {
    if (mode !== 'python' || pyAnimPaused) return;
    const session = pySessionRef.current;
    if (!session || !session.hasPendingTimers()) return;
    const delay = Math.max(80, session.getNextTimerDelay() ?? 300);
    const timer = window.setTimeout(() => {
      const current = pySessionRef.current;
      if (!current || current !== session) return;
      const { fired, result } = current.tickTimers();
      if (fired) {
        setPythonResult(result);
      }
    }, delay);
    return () => window.clearTimeout(timer);
  }, [pythonResult, pyAnimPaused, mode]);

  // Run JS step tracer whenever executedState updates in Script JS mode
  const jsTraceResult = useMemo(() => {
    if (executedState.mode !== 'script') return null;
    return traceJavaScriptScript(executedState.files.js ?? '');
  }, [executedState]);

  const executionSteps = useMemo(() => {
    if (mode === 'python') return pythonResult?.steps ?? [];
    if (mode === 'script') return jsTraceResult?.steps ?? [];
    return [];
  }, [mode, pythonResult, jsTraceResult]);

  const executionError = useMemo(() => {
    if (mode === 'python') return pythonResult?.error;
    if (mode === 'script') return jsTraceResult?.error;
    return undefined;
  }, [mode, pythonResult, jsTraceResult]);

  // Keep currentStepIndex within bounds
  useEffect(() => {
    setCurrentStepIndex((idx) =>
      executionSteps.length === 0 ? 0 : Math.min(idx, executionSteps.length - 1)
    );
  }, [executionSteps.length]);

  const activeStepLine =
    learningTab === 'stepper' && executionSteps[currentStepIndex]
      ? executionSteps[currentStepIndex].line
      : null;

  const errorLine =
    mode === 'python'
      ? pythonResult?.error?.line ?? null
      : consoleLogs.find((c) => c.level === 'error' && c.line)?.line ?? null;

  const handleChangeStepIndex = useCallback(
    (nextIndex: number) => {
      setCurrentStepIndex(nextIndex);
      const step = executionSteps[nextIndex];
      if (step) {
        const targetFile: CodeLanguage =
          mode === 'python' ? 'python' : mode === 'script' ? 'js' : activeFile;
        setFocusedLine({ file: targetFile, line: step.line });
      }
    },
    [executionSteps, mode, activeFile]
  );

  const sendToPreview = useCallback((payload: Record<string, unknown>) => {
    const win = iframeRef.current?.contentWindow;
    if (!win) return;
    try {
      win.postMessage({ source: 'atelier-code-host', ...payload }, '*');
    } catch {}
  }, []);

  const triggerRun = useCallback(
    (
      nextFiles: CodeFiles = files,
      nextMode: WorkspaceMode = mode,
      nextPyInputs: string[] = pythonInputValues
    ) => {
      const nextNonce = Date.now();
      const nextRunId = `run-${nextNonce}`;
      activeRunIdRef.current = nextRunId;
      setConsoleLogs([]);
      setRunNonce((n) => n + 1);
      setCurrentStepIndex(0);
      setExecutedState({
        files: nextFiles,
        mode: nextMode,
        runId: nextRunId,
        pythonInputs: [...nextPyInputs],
      });
    },
    [files, mode, pythonInputValues]
  );

  // Persist localStorage state
  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_CURRENT_PROGRAM,
        JSON.stringify(currentProgramId)
      );
    } catch {}
  }, [currentProgramId]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_SAVED_SCRIPTS,
        JSON.stringify(savedScripts)
      );
    } catch {}
  }, [savedScripts]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_DRAFTS, JSON.stringify(drafts));
    } catch {}
  }, [drafts]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_AI_DESCRIPTIONS,
        JSON.stringify(aiDescriptionsByHash)
      );
    } catch {}
  }, [aiDescriptionsByHash]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_COMPLETED_CHALLENGES,
        JSON.stringify(completedChallengeIds)
      );
    } catch {}
  }, [completedChallengeIds]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_PREDICTION_ANSWERS,
        JSON.stringify(predictionAnswers)
      );
    } catch {}
  }, [predictionAnswers]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_GENERATED_PROGRAMS,
        JSON.stringify(generatedPrograms)
      );
    } catch {}
  }, [generatedPrograms]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_GENERATED_CHALLENGES,
        JSON.stringify(generatedChallenges)
      );
    } catch {}
  }, [generatedChallenges]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_GENERATED_PREDICTIONS,
        JSON.stringify(generatedPredictions.slice(0, 48))
      );
    } catch {}
  }, [generatedPredictions]);

  const webPreviewSelectors = useMemo(() => {
    if (!isInspectionActive || !syncVisualHighlight || mode !== 'web') return [];
    return resolveWebPreviewSelectors(files, analysis, selectedSymbol, focusedLine);
  }, [isInspectionActive, syncVisualHighlight, mode, files, analysis, selectedSymbol, focusedLine]);

  const jsHighlightLines = useMemo(() => {
    if (!isInspectionActive || !syncVisualHighlight || mode === 'python') return [];
    return resolveJsScriptHighlightLines(files.js, focusedLine, selectedSymbol);
  }, [isInspectionActive, syncVisualHighlight, mode, files.js, focusedLine, selectedSymbol]);

  const webPreviewSelectorsRef = useRef<string[]>(webPreviewSelectors);
  webPreviewSelectorsRef.current = webPreviewSelectors;
  const jsHighlightLinesRef = useRef<number[]>(jsHighlightLines);
  jsHighlightLinesRef.current = jsHighlightLines;

  // Sync selected code zone highlight to the live Web / Script JS preview iframe
  useEffect(() => {
    if (mode === 'web') {
      sendToPreview({
        type: 'highlight-selectors',
        selectors: webPreviewSelectors,
      });
    } else if (mode === 'script') {
      sendToPreview({
        type: 'highlight-script-lines',
        lines: jsHighlightLines,
      });
    }
  }, [webPreviewSelectors, jsHighlightLines, sendToPreview, mode]);

  // Sync inspect-only toggle & inspection availability to the iframe without reloading it
  useEffect(() => {
    if (mode === 'python') return;
    sendToPreview({ type: 'set-inspect-mode', enabled: effectiveInspectOnly });
    sendToPreview({ type: 'set-inspection-enabled', enabled: isInspectionActive });
  }, [effectiveInspectOnly, isInspectionActive, sendToPreview, mode]);

  const handleInspectJsLine = useCallback(
    (line: number) => {
      if (!isInspectionActiveRef.current) return;
      if (line <= 0) return;
      const curAnalysis = analysisRef.current;
      const matched =
        curAnalysis.symbols.find(
          (s) =>
            s.kind === 'code-line' &&
            s.primaryFile === 'js' &&
            s.primaryLine === line
        ) ??
        curAnalysis.symbols.find(
          (s) => s.primaryFile === 'js' && s.primaryLine === line
        ) ??
        curAnalysis.symbols.find((s) =>
          s.occurrences.some((o) => o.file === 'js' && o.line === line)
        ) ??
        null;

      clearMobileZoneTimer();
      setCodeInteractionMode('explore');
      setActiveFile('js');
      setSelectionScope('line');
      setSelectedTokenPos(null);
      setSelectedSymbolId(matched?.id ?? null);
      setFocusedLine({ file: 'js', line });
      setLearningTab('inspection');
      setAiDescribeError(null);
      setProgramsDrawerOpen(false);
      if (window.innerWidth < 1024) {
        setActiveZone('learning');
      }
    },
    [clearMobileZoneTimer]
  );

  // Listen to preview messages (console logs, dom ready, element clicked, script output clicked)
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      const data = event.data;
      if (!data || data.source !== 'atelier-code-preview') return;
      if (data.runId !== activeRunIdRef.current) return;

      if (data.type === 'console') {
        const level = (['log', 'info', 'warn', 'error'].includes(data.level)
          ? data.level
          : 'log') as ConsoleLevel;
        setConsoleLogs((prev) => [
          ...prev,
          {
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            level,
            message: String(data.message ?? ''),
            timestamp: formatClockTime(),
            line: typeof data.line === 'number' ? data.line : undefined,
          },
        ]);
      } else if (data.type === 'dom-ready') {
        sendToPreview({ type: 'set-inspect-mode', enabled: effectiveInspectOnly });
        sendToPreview({ type: 'set-inspection-enabled', enabled: isInspectionActiveRef.current });
        if (webPreviewSelectorsRef.current.length > 0) {
          sendToPreview({
            type: 'highlight-selectors',
            selectors: webPreviewSelectorsRef.current,
          });
        }
        if (jsHighlightLinesRef.current.length > 0) {
          sendToPreview({
            type: 'highlight-script-lines',
            lines: jsHighlightLinesRef.current,
          });
        }
      } else if (data.type === 'script-output-clicked' && typeof data.line === 'number') {
        if (!isInspectionActiveRef.current) return;
        handleInspectJsLine(data.line);
      } else if (data.type === 'element-clicked' && data.element) {
        if (!isInspectionActiveRef.current) return;
        const matched = findSymbolForPreviewElement(
          analysisRef.current,
          data.element as PreviewClickedElement
        );
        if (matched) {
          clearMobileZoneTimer();
          setSelectionScope('line');
          setSelectedTokenPos(null);
          setSelectedSymbolId(matched.id);
          setActiveFile(matched.primaryFile);
          setFocusedLine({
            file: matched.primaryFile,
            line: matched.primaryLine,
          });
          setLearningTab('inspection');
          setAiDescribeError(null);
          setProgramsDrawerOpen(false);
        }
      }
    };

    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [clearMobileZoneTimer, effectiveInspectOnly, handleInspectJsLine, sendToPreview]);

  // Debounced auto-run when user edits code (skip if triggerRun already executed these exact files/mode)
  useEffect(() => {
    if (!autoRun) return;
    if (executedState.files === files && executedState.mode === mode) return;
    const timer = window.setTimeout(() => {
      triggerRun(files, mode, pythonInputValues);
    }, 340);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [files, mode, autoRun]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPasteModalOpen(false);
        setGenerateProgramModalOpen(false);
        setSavedModalState((s) => ({ ...s, open: false }));
        setGuideOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleSelectProgram = (programId: string) => {
    const target = allPrograms.find((p) => p.id === programId);
    if (!target) return;

    const existing = drafts[target.id];
    const nextMode = existing?.mode ?? target.mode;
    const nextFiles = existing?.files ?? target.files;
    const nextInputs = target.defaultPythonInputs ?? [];

    clearMobileZoneTimer();
    setCurrentProgramId(target.id);
    setMode(nextMode);
    setFiles(nextFiles);
    setActiveFile(target.defaultActiveFile);
    setActivePythonFile('main.py');
    setPythonInputValues(nextInputs);
    setSelectedSymbolId(null);
    setSelectionScope('line');
    setSelectedTokenPos(null);
    setFocusedLine(null);
    setCodeInteractionMode('explore');
    setLearningTab((prev) => (prev === 'predict' || prev === 'tutor' ? 'inspection' : prev));
    setProgramsDrawerOpen(false);
    setAiDescribeError(null);
    setTutorMessages([]);
    setTutorError(null);
    triggerRun(nextFiles, nextMode, nextInputs);
  };

  const handleProgramCreated = (
    program: SampleProgram,
    challenges: LearningChallenge[]
  ) => {
    setGeneratedPrograms((prev) => [program, ...prev].slice(0, 20));
    if (challenges.length > 0) {
      setGeneratedChallenges((prev) => [...prev, ...challenges]);
    }
    const nextInputs = program.defaultPythonInputs ?? [];
    clearMobileZoneTimer();
    setCurrentProgramId(program.id);
    setMode(program.mode);
    setFiles(program.files);
    setActiveFile(program.defaultActiveFile);
    setActivePythonFile('main.py');
    setPythonInputValues(nextInputs);
    setSelectedSymbolId(null);
    setSelectionScope('line');
    setSelectedTokenPos(null);
    setFocusedLine(null);
    setCodeInteractionMode('explore');
    setLearningTab(challenges.length > 0 ? 'challenges' : 'inspection');
    setProgramsDrawerOpen(false);
    setAiDescribeError(null);
    setTutorMessages([]);
    setTutorError(null);
    triggerRun(program.files, program.mode, nextInputs);
  };

  const handleDeleteGeneratedProgram = (programId: string) => {
    setGeneratedPrograms((prev) => prev.filter((p) => p.id !== programId));
    setGeneratedChallenges((prev) => prev.filter((c) => c.programId !== programId));
    if (currentProgramId === programId) {
      handleSelectProgram(SAMPLE_PROGRAMS[0].id);
    }
  };

  const handleAddGeneratedChallenge = (
    challenge: LearningChallenge,
    loadStarterCode = false
  ) => {
    setGeneratedChallenges((prev) => [...prev, challenge]);
    if (loadStarterCode && challenge.starterCode) {
      const nextMode: WorkspaceMode =
        challenge.language === 'python'
          ? 'python'
          : challenge.language === 'js'
          ? 'script'
          : 'web';
      const nextFiles: CodeFiles = {
        ...files,
        [challenge.solutionFile]: challenge.starterCode,
      };
      setMode(nextMode);
      setFiles(nextFiles);
      setActiveFile(challenge.solutionFile);
      setDrafts((prev) => ({
        ...prev,
        [currentProgram.id]: { mode: nextMode, files: nextFiles },
      }));
      triggerRun(nextFiles, nextMode, pythonInputValues);
    }
  };

  const handleDeleteGeneratedChallenge = (challengeId: string) => {
    setGeneratedChallenges((prev) => prev.filter((c) => c.id !== challengeId));
  };

  const handleAddGeneratedPredictions = (newQuestions: PredictionQuestion[]) => {
    setGeneratedPredictions((prev) => [...newQuestions, ...prev].slice(0, 48));
  };

  const handleChangeCode = (file: CodeLanguage, value: string) => {
    const nextFiles = { ...files, [file]: value };
    setFiles(nextFiles);
    setSelectedTokenPos(null);
    setDrafts((prev) => ({
      ...prev,
      [currentProgram.id]: { mode, files: nextFiles },
    }));
  };

  const handleChangePythonModule = (fileName: string, value: string) => {
    if (fileName === 'main.py') {
      handleChangeCode('python', value);
      return;
    }
    const nextFiles: CodeFiles = {
      ...files,
      pythonModules: {
        ...(files.pythonModules ?? {}),
        [fileName]: value,
      },
    };
    setFiles(nextFiles);
    setSelectedTokenPos(null);
    setDrafts((prev) => ({
      ...prev,
      [currentProgram.id]: { mode, files: nextFiles },
    }));
  };

  const handleAddPythonModule = (rawName: string) => {
    const base = rawName
      .trim()
      .replace(/\.py$/i, '')
      .replace(/[^a-zA-Z0-9_]/g, '_')
      .replace(/^_+/, '')
      .toLowerCase();
    if (!base || base === 'main') return;
    const cleanFile = `${base}.py`;
    if (files.pythonModules && cleanFile in files.pythonModules) {
      setActivePythonFile(cleanFile);
      return;
    }
    const nextFiles: CodeFiles = {
      ...files,
      pythonModules: {
        ...(files.pythonModules ?? {}),
        [cleanFile]: `# ${cleanFile} : module Python réutilisable\ndef bonjour(nom):\n    return f"Bonjour {nom} depuis ${base} !"\n`,
      },
    };
    setFiles(nextFiles);
    setActivePythonFile(cleanFile);
    setCodeInteractionMode('edit');
    setDrafts((prev) => ({
      ...prev,
      [currentProgram.id]: { mode, files: nextFiles },
    }));
  };

  const handleDeletePythonModule = (fileName: string) => {
    if (fileName === 'main.py' || !files.pythonModules) return;
    const nextMods = { ...files.pythonModules };
    delete nextMods[fileName];
    const nextFiles: CodeFiles = {
      ...files,
      pythonModules: Object.keys(nextMods).length > 0 ? nextMods : undefined,
    };
    setFiles(nextFiles);
    if (activePythonFile === fileName) {
      setActivePythonFile('main.py');
    }
    setDrafts((prev) => ({
      ...prev,
      [currentProgram.id]: { mode, files: nextFiles },
    }));
    triggerRun(nextFiles, mode, pythonInputValues);
  };

  const handleChangeMode = (nextMode: WorkspaceMode) => {
    let nextFiles = files;
    if (nextMode === 'python' && !(files.python || '').trim()) {
      nextFiles = {
        ...files,
        python: `# Nouveau script Python\nnom = "Python"\nprint(f"Bonjour {nom} !")`,
      };
      setFiles(nextFiles);
    }
    setMode(nextMode);
    if (nextMode === 'python') {
      setActiveFile('python');
    } else if (nextMode === 'script') {
      setActiveFile('js');
    } else if (activeFile === 'python') {
      setActiveFile('html');
    }
    setDrafts((prev) => ({
      ...prev,
      [currentProgram.id]: { mode: nextMode, files: nextFiles },
    }));
    triggerRun(nextFiles, nextMode, pythonInputValues);
  };

  const handleResetProgram = () => {
    const base = currentProgram.files;
    const baseInputs = currentProgram.defaultPythonInputs ?? [];
    clearMobileZoneTimer();
    setMode(currentProgram.mode);
    setFiles(base);
    setActiveFile(currentProgram.defaultActiveFile);
    setActivePythonFile('main.py');
    setPythonInputValues(baseInputs);
    setSelectedSymbolId(null);
    setSelectionScope('line');
    setSelectedTokenPos(null);
    setFocusedLine(null);
    setDrafts((prev) => {
      const copy = { ...prev };
      delete copy[currentProgram.id];
      return copy;
    });
    triggerRun(base, currentProgram.mode, baseInputs);
  };

  const handleSelectSymbol = (symbolId: string | null) => {
    clearMobileZoneTimer();
    setSelectionScope('line');
    setSelectedTokenPos(null);
    setSelectedSymbolId(symbolId);
    setProgramsDrawerOpen(false);
    setAiDescribeError(null);
    if (symbolId) {
      const sym = analysis.symbols.find((s) => s.id === symbolId);
      if (sym) {
        setActiveFile(sym.primaryFile);
        if (sym.primaryFile === 'python') {
          setActivePythonFile(sym.primaryModuleFile ?? 'main.py');
        }
        setFocusedLine({
          file: sym.primaryFile,
          moduleFile: sym.primaryModuleFile,
          line: sym.primaryLine,
        });
      }
    }
  };

  const handleSelectLineSymbol = (
    symbolId: string,
    file: CodeLanguage,
    line: number,
    moduleFile?: string
  ) => {
    if (!isInspectionActive) return;
    setLearningTab('inspection');
    setSelectionScope('line');
    setSelectedTokenPos(null);
    setSelectedSymbolId(symbolId);
    setProgramsDrawerOpen(false);
    setAiDescribeError(null);
    setActiveFile(file);
    if (file === 'python' && moduleFile) {
      setActivePythonFile(moduleFile);
    }
    setFocusedLine({ file, moduleFile, line });
    clearMobileZoneTimer();
    if (window.innerWidth < 1024) {
      mobileZoneTimerRef.current = window.setTimeout(() => {
        setActiveZone('learning');
        mobileZoneTimerRef.current = null;
      }, 260);
    }
  };

  const handleSelectTokenSymbol = (
    symbolId: string,
    file: CodeLanguage,
    line: number,
    segIndex: number,
    moduleFile?: string
  ) => {
    if (!isInspectionActive) return;
    clearMobileZoneTimer();
    setLearningTab('inspection');
    setSelectionScope('token');
    setSelectedTokenPos({ file, moduleFile, line, segIndex });
    setSelectedSymbolId(symbolId);
    setProgramsDrawerOpen(false);
    setAiDescribeError(null);
    setActiveFile(file);
    if (file === 'python' && moduleFile) {
      setActivePythonFile(moduleFile);
    }
    setFocusedLine({ file, moduleFile, line });
    if (window.innerWidth < 1024) {
      setActiveZone('learning');
    }
  };

  const handleJumpToOccurrence = (
    file: CodeLanguage,
    line: number,
    moduleFile?: string
  ) => {
    if (file === 'python' && mode !== 'python') {
      setMode('python');
    } else if (file !== 'js' && file !== 'python' && mode === 'script') {
      setMode('web');
    }
    setActiveFile(file);
    const targetPyMod = file === 'python' ? moduleFile ?? 'main.py' : undefined;
    if (targetPyMod) {
      setActivePythonFile(targetPyMod);
    }
    setFocusedLine({ file, moduleFile: targetPyMod, line });
    if (selectionScope === 'token' && selectedSymbol) {
      const segs =
        file === 'python' && targetPyMod
          ? analysis.pythonModuleSegments?.[targetPyMod]?.[line - 1] ?? []
          : analysis.fileSegments[file]?.[line - 1] ?? [];
      const matchIdx = segs.findIndex((s) => s.symbolId === selectedSymbol.id);
      if (matchIdx !== -1) {
        setSelectedTokenPos({ file, moduleFile: targetPyMod, line, segIndex: matchIdx });
      }
    }
    setActiveZone('code');
  };

  const handleJumpToActiveCodeLine = (line: number) => {
    const targetFile: CodeLanguage =
      mode === 'python' ? 'python' : mode === 'script' ? 'js' : activeFile;
    setActiveFile(targetFile);
    if (targetFile === 'python') {
      setActivePythonFile('main.py');
    }
    setFocusedLine({
      file: targetFile,
      moduleFile: targetFile === 'python' ? 'main.py' : undefined,
      line,
    });
    setActiveZone('code');
  };

  const handleInspectPythonLine = (line: number, moduleFile = 'main.py') => {
    if (!isInspectionActive) return;
    if (line <= 0) return;
    const matched = findSymbolForPythonLine(analysisRef.current, line, moduleFile);
    clearMobileZoneTimer();
    setCodeInteractionMode('explore');
    setActiveFile('python');
    setActivePythonFile(moduleFile);
    setSelectionScope('line');
    setSelectedTokenPos(null);
    setSelectedSymbolId(matched?.id ?? null);
    setFocusedLine({ file: 'python', moduleFile, line });
    setLearningTab('inspection');
    setAiDescribeError(null);
    setProgramsDrawerOpen(false);
    if (window.innerWidth < 1024) {
      setActiveZone('learning');
    }
  };

  const handleInspectPythonOutput = (entry: PythonOutputEntry) => {
    if (!isInspectionActive) return;
    handleInspectPythonLine(entry.line, entry.moduleFile);
  };

  const handleInspectPythonVariable = (variable: TracedVariable) => {
    if (!isInspectionActive) return;
    const matched = findSymbolForPythonVariable(analysisRef.current, variable.name);
    clearMobileZoneTimer();
    setCodeInteractionMode('explore');
    setActiveFile('python');
    if (matched) {
      const targetMod = matched.primaryModuleFile ?? 'main.py';
      const segs =
        analysisRef.current.pythonModuleSegments?.[targetMod]?.[matched.primaryLine - 1] ??
        analysisRef.current.fileSegments.python?.[matched.primaryLine - 1] ??
        [];
      const matchIdx = segs.findIndex((s) => s.symbolId === matched.id);
      setActivePythonFile(targetMod);
      setSelectionScope('token');
      setSelectedTokenPos(
        matchIdx !== -1
          ? { file: 'python', moduleFile: targetMod, line: matched.primaryLine, segIndex: matchIdx }
          : null
      );
      setSelectedSymbolId(matched.id);
      setFocusedLine({ file: 'python', moduleFile: targetMod, line: matched.primaryLine });
    }
    setLearningTab('inspection');
    setAiDescribeError(null);
    setProgramsDrawerOpen(false);
    if (window.innerWidth < 1024) {
      setActiveZone('learning');
    }
  };

  const handleTkClickButton = (widgetId: string) => {
    const session = pySessionRef.current;
    if (!session) return;
    setPythonResult(session.clickButton(widgetId));
  };

  const handleTkChangeEntry = (widgetId: string, value: string) => {
    const session = pySessionRef.current;
    if (!session) return;
    setPythonResult(session.setEntryValue(widgetId, value));
  };

  const handleTkToggleCheckbutton = (widgetId: string, checked: boolean) => {
    const session = pySessionRef.current;
    if (!session) return;
    setPythonResult(session.toggleCheckbutton(widgetId, checked));
  };

  const handleTkChangeScale = (widgetId: string, value: number) => {
    const session = pySessionRef.current;
    if (!session) return;
    setPythonResult(session.setScaleValue(widgetId, value));
  };

  const handleTkInspectWidget = (widget: TkWidgetNode) => {
    handleInspectPythonLine(widget.sourceLine, widget.moduleFile);
  };

  const handleTkInspectCanvasItem = (item: TkCanvasItem) => {
    handleInspectPythonLine(item.sourceLine, item.moduleFile);
  };

  const handleImportPasted = (parsed: PastedProgramResult) => {
    const sandbox =
      SAMPLE_PROGRAMS.find((p) => p.id === 'bac-a-sable') ?? currentProgram;
    clearMobileZoneTimer();
    setCurrentProgramId(sandbox.id);
    setProgramsDrawerOpen(false);
    setSelectedSymbolId(null);
    setSelectionScope('line');
    setSelectedTokenPos(null);
    setFocusedLine(null);
    setMode(parsed.mode);
    setFiles(parsed.files);
    setActiveFile(parsed.defaultFile);
    setActivePythonFile('main.py');
    setPythonInputValues([]);
    setCodeInteractionMode('explore');
    setDrafts((prev) => ({
      ...prev,
      [sandbox.id]: { mode: parsed.mode, files: parsed.files },
    }));
    setActiveZone('preview');
    setLearningTab('inspection');
    setAiDescribeError(null);
    setTutorMessages([]);
    setTutorError(null);
    triggerRun(parsed.files, parsed.mode, []);
  };

  const handleLoadPredictionInStudio = (
    language: 'python' | 'js',
    code: string
  ) => {
    const sandbox =
      SAMPLE_PROGRAMS.find((p) => p.id === 'bac-a-sable') ?? currentProgram;
    const nextMode: WorkspaceMode = language === 'python' ? 'python' : 'script';
    const nextFiles: CodeFiles = {
      html: '',
      css: '',
      js: language === 'js' ? code : '',
      python: language === 'python' ? code : '',
    };
    setCurrentProgramId(sandbox.id);
    setMode(nextMode);
    setFiles(nextFiles);
    setActiveFile(language === 'python' ? 'python' : 'js');
    setActivePythonFile('main.py');
    setPythonInputValues([]);
    setSelectedSymbolId(null);
    setCodeInteractionMode('explore');
    setLearningTab('stepper');
    triggerRun(nextFiles, nextMode, []);
    setActiveZone('code');
  };

  const handleApplyChallengeSolution = (
    file: CodeLanguage,
    code: string,
    moduleFile?: string
  ) => {
    let nextFiles: CodeFiles;
    if (file === 'python' && moduleFile && moduleFile !== 'main.py') {
      nextFiles = {
        ...files,
        pythonModules: {
          ...(files.pythonModules ?? {}),
          [moduleFile]: code,
        },
      };
      setActivePythonFile(moduleFile);
    } else {
      nextFiles = { ...files, [file]: code };
      if (file === 'python') setActivePythonFile('main.py');
    }
    setFiles(nextFiles);
    setActiveFile(file);
    setDrafts((prev) => ({
      ...prev,
      [currentProgram.id]: { mode, files: nextFiles },
    }));
    triggerRun(nextFiles, mode, pythonInputValues);
  };

  const handleSaveScript = (name: string) => {
    const newEntry: SavedScript = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name,
      mode,
      files,
      updatedAt: new Date().toLocaleDateString('fr-FR', {
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      }),
    };
    setSavedScripts((prev) => [newEntry, ...prev]);
  };

  const handleLoadSavedScript = (script: SavedScript) => {
    const sandbox =
      SAMPLE_PROGRAMS.find((p) => p.id === 'bac-a-sable') ?? currentProgram;
    clearMobileZoneTimer();
    setCurrentProgramId(sandbox.id);
    setProgramsDrawerOpen(false);
    setSelectedSymbolId(null);
    setSelectionScope('line');
    setSelectedTokenPos(null);
    setFocusedLine(null);
    setMode(script.mode);
    setFiles(script.files);
    setActiveFile(
      script.mode === 'python'
        ? 'python'
        : script.mode === 'script'
        ? 'js'
        : 'html'
    );
    setActivePythonFile('main.py');
    setLearningTab('inspection');
    setAiDescribeError(null);
    setTutorMessages([]);
    setTutorError(null);
    triggerRun(script.files, script.mode, []);
  };

  const handleDeleteSavedScript = (id: string) => {
    setSavedScripts((prev) => prev.filter((s) => s.id !== id));
  };

  const handleGenerateDescriptionForSymbol = async (symbol: ProgramSymbol) => {
    const targetHash = hashProgramFiles(files, mode);
    setAiDescribeError(null);
    setGeneratingSymbolId(symbol.id);
    try {
      const generated = await requestGeminiDescriptions({
        mode,
        files,
        symbols: [symbol],
      });
      setAiDescriptionsByHash((prev) => ({
        ...prev,
        [targetHash]: {
          ...(prev[targetHash] ?? {}),
          ...generated,
        },
      }));
    } catch (err) {
      setAiDescribeError(
        err instanceof Error
          ? err.message
          : 'Impossible de générer la description avec Gemini.'
      );
    } finally {
      setGeneratingSymbolId((cur) => (cur === symbol.id ? null : cur));
    }
  };

  const handleGenerateAllDescriptions = async (symbols: ProgramSymbol[]) => {
    if (symbols.length === 0) return;
    const targetHash = hashProgramFiles(files, mode);
    setAiDescribeError(null);
    setGeneratingBatch(true);
    try {
      const generated = await requestGeminiDescriptions({
        mode,
        files,
        symbols,
      });
      setAiDescriptionsByHash((prev) => ({
        ...prev,
        [targetHash]: {
          ...(prev[targetHash] ?? {}),
          ...generated,
        },
      }));
    } catch (err) {
      setAiDescribeError(
        err instanceof Error
          ? err.message
          : 'Impossible de générer les descriptions avec Gemini.'
      );
    } finally {
      setGeneratingBatch(false);
    }
  };

  const handleSendTutorMessage = async (rawText: string) => {
    const clean = rawText.trim();
    if (!clean || tutorLoading) return;

    const lastExisting = tutorMessages[tutorMessages.length - 1];
    const isRetryingLastUserTurn =
      Boolean(lastExisting) &&
      lastExisting.role === 'user' &&
      lastExisting.text.trim() === clean;

    const historyForRequest = isRetryingLastUserTurn
      ? tutorMessages.slice(0, -1)
      : tutorMessages;

    if (!isRetryingLastUserTurn) {
      const userMsg: TutorMessage = {
        id: `user-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        role: 'user',
        text: clean,
        timestamp: formatClockTime(),
      };
      setTutorMessages([...tutorMessages, userMsg]);
    }
    setTutorError(null);
    setTutorLoading(true);

    const effectiveConsoleLogs: ConsoleEntry[] =
      mode === 'python' && pythonResult?.error
        ? [
            {
              id: 'py-err',
              level: 'error',
              message: pythonResult.error.rawMessage,
              timestamp: formatClockTime(),
              line: pythonResult.error.line,
            },
          ]
        : consoleLogs;

    try {
      const reply = await sendTutorQuestion({
        message: clean,
        history: historyForRequest,
        mode,
        activeFile,
        programTitle: currentProgram.title,
        files,
        selectedSymbol,
        consoleLogs: effectiveConsoleLogs,
      });

      const modelMsg: TutorMessage = {
        id: `model-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        role: 'model',
        text: reply,
        timestamp: formatClockTime(),
      };
      setTutorMessages((prev) => [...prev, modelMsg]);
    } catch (err) {
      setTutorError(
        err instanceof Error
          ? err.message
          : 'Impossible d’obtenir une réponse de Gemini.'
      );
    } finally {
      setTutorLoading(false);
    }
  };

  const handleAskAboutSymbol = (symbol: ProgramSymbol) => {
    setSelectedSymbolId(symbol.id);
    setLearningTab('tutor');
    setActiveZone('learning');
    if (!tutorLoading) {
      void handleSendTutorMessage(
        `Explique-moi ce que fait « ${symbol.name} » dans ce programme et ses interactions.`
      );
    }
  };

  const handleAskGeminiError = (error: TranslatedError) => {
    setLearningTab('tutor');
    setActiveZone('learning');
    setProgramsDrawerOpen(false);
    if (!tutorLoading) {
      void handleSendTutorMessage(
        `J'ai cette erreur${error.line ? ` à la ligne ${error.line}` : ''} : "${error.rawMessage}". Explique-moi simplement comment la corriger dans mon code.`
      );
    }
  };

  const srcDoc = useMemo(() => {
    if (executedState.mode === 'python') return '';
    return buildPreviewDocument(
      executedState.files,
      executedState.mode,
      executedState.runId
    );
  }, [executedState]);

  return (
    <div className="h-screen flex flex-col bg-slate-100/80 text-slate-900 overflow-hidden">
      <TopBar
        activeZone={activeZone}
        onSelectZone={setActiveZone}
        onOpenPythonTrack={() => {
          handleSelectProgram('py-bases-variables');
          setLearningTab('inspection');
          setActiveZone('code');
        }}
        onOpenPrograms={() => {
          setProgramsDrawerOpen(true);
          setActiveZone('learning');
        }}
        onOpenGenerateProgram={() => setGenerateProgramModalOpen(true)}
        onOpenSandbox={() => {
          handleSelectProgram('bac-a-sable');
          setCodeInteractionMode('edit');
          setActiveZone('code');
        }}
        onOpenSavedScripts={() =>
          setSavedModalState({ open: true, tab: 'list' })
        }
        onOpenGuide={() => setGuideOpen(true)}
        onOpenPasteModal={() => setPasteModalOpen(true)}
      />

      {/* 3-Zone Workspace: Left = Code, Center = Live Execution / Python Console, Right = Learning Window */}
      <main className="flex-1 min-h-0 p-3 lg:p-4">
        <div className="h-full grid grid-cols-1 lg:grid-cols-12 gap-3 lg:gap-4">
          {/* GAUCHE : Zone de code interactive (Python / HTML / CSS / JS) */}
          <div
            className={`lg:col-span-4 min-h-0 h-full ${
              activeZone === 'code' ? 'block' : 'hidden lg:block'
            }`}
          >
            <CodeExplorerPane
              programId={currentProgram.id}
              mode={mode}
              activeFile={activeFile}
              activePythonFile={activePythonFile}
              files={files}
              analysis={analysis}
              selectedSymbol={selectedSymbol}
              selectionScope={selectionScope}
              selectedTokenPos={selectedTokenPos}
              focusedLine={focusedLine}
              activeStepLine={activeStepLine}
              errorLine={errorLine}
              codeInteractionMode={codeInteractionMode}
              inspectionEnabled={isInspectionActive}
              syncVisualHighlight={syncVisualHighlight}
              autoRun={autoRun}
              onChangeCodeInteractionMode={setCodeInteractionMode}
              onToggleSyncVisualHighlight={() => setSyncVisualHighlight((v) => !v)}
              onChangeMode={handleChangeMode}
              onSelectFile={setActiveFile}
              onSelectPythonFile={setActivePythonFile}
              onChangeCode={handleChangeCode}
              onChangePythonModule={handleChangePythonModule}
              onAddPythonModule={handleAddPythonModule}
              onDeletePythonModule={handleDeletePythonModule}
              onSelectLineSymbol={handleSelectLineSymbol}
              onSelectTokenSymbol={handleSelectTokenSymbol}
              onToggleAutoRun={() => setAutoRun((v) => !v)}
              onRun={() => triggerRun(files, mode, pythonInputValues)}
              onReset={handleResetProgram}
              onOpenSaveModal={() =>
                setSavedModalState({ open: true, tab: 'save' })
              }
            />
          </div>

          {/* CENTRE : Visualisation du programme vivant / Exécution Python interactive */}
          <div
            className={`lg:col-span-4 min-h-0 h-full ${
              activeZone === 'preview' ? 'block' : 'hidden lg:block'
            }`}
          >
            <LivePreviewPane
              mode={mode}
              iframeRef={iframeRef}
              srcDoc={srcDoc}
              runNonce={runNonce}
              inspectOnlyMode={effectiveInspectOnly}
              inspectionEnabled={isInspectionActive}
              consoleLogs={consoleLogs}
              pythonCode={files.python ?? ''}
              pythonResult={pythonResult}
              pythonPromptLabels={pythonPromptLabels}
              pythonInputValues={pythonInputValues}
              selectedSymbol={isInspectionActive ? selectedSymbol : null}
              focusedLine={isInspectionActive ? focusedLine : null}
              syncVisualHighlight={syncVisualHighlight && isInspectionActive}
              jsHighlightLines={jsHighlightLines}
              onInspectConsoleLine={handleInspectJsLine}
              onInspectPythonOutput={handleInspectPythonOutput}
              onInspectPythonVariable={handleInspectPythonVariable}
              onInspectPythonInput={handleInspectPythonLine}
              onChangePythonInput={(idx, val) => {
                setPythonInputValues((prev) => {
                  const next = [...prev];
                  next[idx] = val;
                  return next;
                });
              }}
              onRunPython={() => triggerRun(files, mode, pythonInputValues)}
              onOpenStepByStep={() => {
                setLearningTab('stepper');
                setProgramsDrawerOpen(false);
                setActiveZone('learning');
              }}
              onJumpToCodeLine={handleJumpToActiveCodeLine}
              onAskGeminiError={handleAskGeminiError}
              onToggleInspectOnly={setInspectOnlyMode}
              onRefresh={() => triggerRun(files, mode, pythonInputValues)}
              onClearConsole={() => setConsoleLogs([])}
              onTkClickButton={handleTkClickButton}
              onTkChangeEntry={handleTkChangeEntry}
              onTkToggleCheckbutton={handleTkToggleCheckbutton}
              onTkChangeScale={handleTkChangeScale}
              onTkInspectWidget={handleTkInspectWidget}
              onTkInspectCanvasItem={handleTkInspectCanvasItem}
              pyAnimPaused={pyAnimPaused}
              onTogglePyAnimPaused={() => setPyAnimPaused((v) => !v)}
            />
          </div>

          {/* DROITE : Fenêtre d'apprentissage (Inspecter, Pas à pas, Défis, Prédire, Gemini) */}
          <div
            className={`lg:col-span-4 min-h-0 h-full ${
              activeZone === 'learning' ? 'block' : 'hidden lg:block'
            }`}
          >
            <LearningInspectorPane
              mode={mode}
              files={files}
              programs={allPrograms}
              currentProgram={currentProgram}
              programsDrawerOpen={programsDrawerOpen}
              analysis={analysis}
              selectedSymbol={selectedSymbol}
              selectionScope={selectionScope}
              learningTab={learningTab}
              consoleLogs={consoleLogs}
              aiDescriptions={currentAiDescriptions}
              generatingSymbolId={generatingSymbolId}
              generatingBatch={generatingBatch}
              aiDescribeError={aiDescribeError}
              tutorMessages={tutorMessages}
              tutorLoading={tutorLoading}
              tutorError={tutorError}
              executionSteps={executionSteps}
              currentStepIndex={currentStepIndex}
              executionError={executionError}
              challenges={allChallenges}
              completedChallengeIds={completedChallengeIds}
              predictionQuestions={allPredictions}
              predictionAnswers={predictionAnswers}
              onChangeLearningTab={setLearningTab}
              onToggleProgramsDrawer={() =>
                setProgramsDrawerOpen((v) => !v)
              }
              onSelectProgram={handleSelectProgram}
              onSelectSymbol={handleSelectSymbol}
              onJumpToOccurrence={handleJumpToOccurrence}
              onJumpToActiveCodeLine={handleJumpToActiveCodeLine}
              onChangeStepIndex={handleChangeStepIndex}
              onMarkChallengeComplete={(challengeId) =>
                setCompletedChallengeIds((prev) =>
                  prev.includes(challengeId) ? prev : [...prev, challengeId]
                )
              }
              onSwitchToEditMode={() => {
                setCodeInteractionMode('edit');
                setActiveZone('code');
              }}
              onApplySolution={handleApplyChallengeSolution}
              onAddGeneratedChallenge={handleAddGeneratedChallenge}
              onDeleteGeneratedChallenge={handleDeleteGeneratedChallenge}
              onRecordPrediction={(qId, correct) =>
                setPredictionAnswers((prev) => ({ ...prev, [qId]: correct }))
              }
              onResetPredictions={() => setPredictionAnswers({})}
              onAddGeneratedPredictions={handleAddGeneratedPredictions}
              onLoadPredictionInStudio={handleLoadPredictionInStudio}
              onOpenGenerateProgramModal={() => setGenerateProgramModalOpen(true)}
              onDeleteGeneratedProgram={handleDeleteGeneratedProgram}
              onGenerateDescriptionForSymbol={handleGenerateDescriptionForSymbol}
              onGenerateAllDescriptions={handleGenerateAllDescriptions}
              onAskAboutSymbol={handleAskAboutSymbol}
              onAskGeminiError={handleAskGeminiError}
              onSendTutorMessage={handleSendTutorMessage}
              onClearTutorChat={() => {
                setTutorMessages([]);
                setTutorError(null);
              }}
            />
          </div>
        </div>
      </main>

      <GenerateProgramModal
        open={generateProgramModalOpen}
        defaultMode={mode}
        onClose={() => setGenerateProgramModalOpen(false)}
        onProgramCreated={handleProgramCreated}
      />

      <PasteProgramModal
        open={pasteModalOpen}
        onClose={() => setPasteModalOpen(false)}
        onImport={handleImportPasted}
      />

      <SavedScriptsModal
        open={savedModalState.open}
        initialTab={savedModalState.tab}
        savedScripts={savedScripts}
        onClose={() => setSavedModalState((s) => ({ ...s, open: false }))}
        onSaveNew={handleSaveScript}
        onLoadScript={handleLoadSavedScript}
        onDeleteScript={handleDeleteSavedScript}
      />

      <QuickGuideModal open={guideOpen} onClose={() => setGuideOpen(false)} />
    </div>
  );
}
