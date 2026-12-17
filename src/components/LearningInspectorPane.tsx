import { useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  Brain,
  Cpu,
  GitBranch,
  Layers,
  Loader2,
  MapPin,
  MessageSquare,
  Plus,
  Sparkles,
  Trash2,
  Trophy,
} from 'lucide-react';
import type {
  AiDescriptionOverride,
  CodeFiles,
  CodeLanguage,
  ConsoleEntry,
  ExecutionStep,
  LearningChallenge,
  LearningTab,
  PredictionQuestion,
  ProgramAnalysis,
  ProgramSymbol,
  SampleProgram,
  SelectionScope,
  TranslatedError,
  TutorMessage,
  WorkspaceMode,
} from '../types/studio';
import { ChallengesPanel } from './ChallengesPanel';
import { GeminiTutorPanel } from './GeminiTutorPanel';
import { PredictOutputPanel } from './PredictOutputPanel';
import { StepByStepPanel } from './StepByStepPanel';

interface LearningInspectorPaneProps {
  mode: WorkspaceMode;
  files: CodeFiles;
  programs: SampleProgram[];
  currentProgram: SampleProgram;
  programsDrawerOpen: boolean;
  analysis: ProgramAnalysis;
  selectedSymbol: ProgramSymbol | null;
  selectionScope: SelectionScope;
  learningTab: LearningTab;
  consoleLogs: ConsoleEntry[];
  aiDescriptions: Record<string, AiDescriptionOverride>;
  generatingSymbolId: string | null;
  generatingBatch: boolean;
  aiDescribeError: string | null;
  tutorMessages: TutorMessage[];
  tutorLoading: boolean;
  tutorError: string | null;
  executionSteps: ExecutionStep[];
  currentStepIndex: number;
  executionError?: TranslatedError;
  challenges: LearningChallenge[];
  completedChallengeIds: string[];
  predictionQuestions: PredictionQuestion[];
  predictionAnswers: Record<string, boolean>;
  onChangeLearningTab: (tab: LearningTab) => void;
  onToggleProgramsDrawer: () => void;
  onSelectProgram: (programId: string) => void;
  onSelectSymbol: (symbolId: string | null) => void;
  onJumpToOccurrence: (file: CodeLanguage, line: number, moduleFile?: string) => void;
  onJumpToActiveCodeLine: (line: number) => void;
  onChangeStepIndex: (index: number) => void;
  onMarkChallengeComplete: (challengeId: string) => void;
  onSwitchToEditMode: () => void;
  onApplySolution: (file: CodeLanguage, code: string, moduleFile?: string) => void;
  onAddGeneratedChallenge: (challenge: LearningChallenge, loadStarterCode?: boolean) => void;
  onDeleteGeneratedChallenge: (challengeId: string) => void;
  onRecordPrediction: (questionId: string, correct: boolean) => void;
  onResetPredictions: () => void;
  onAddGeneratedPredictions: (newQuestions: PredictionQuestion[]) => void;
  onLoadPredictionInStudio: (language: 'python' | 'js', code: string) => void;
  onOpenGenerateProgramModal: () => void;
  onDeleteGeneratedProgram: (programId: string) => void;
  onGenerateDescriptionForSymbol: (symbol: ProgramSymbol) => void;
  onGenerateAllDescriptions: (symbols: ProgramSymbol[]) => void;
  onAskAboutSymbol: (symbol: ProgramSymbol) => void;
  onAskGeminiError: (error: TranslatedError) => void;
  onSendTutorMessage: (message: string) => void;
  onClearTutorChat: () => void;
}

const FILE_LABELS: Record<CodeLanguage, string> = {
  html: 'index.html',
  css: 'style.css',
  js: 'script.js',
  python: 'main.py',
};

export function LearningInspectorPane({
  mode,
  files,
  programs,
  currentProgram,
  programsDrawerOpen,
  analysis,
  selectedSymbol,
  selectionScope,
  learningTab,
  consoleLogs,
  aiDescriptions,
  generatingSymbolId,
  generatingBatch,
  aiDescribeError,
  tutorMessages,
  tutorLoading,
  tutorError,
  executionSteps,
  currentStepIndex,
  executionError,
  challenges,
  completedChallengeIds,
  predictionQuestions,
  predictionAnswers,
  onChangeLearningTab,
  onToggleProgramsDrawer,
  onSelectProgram,
  onSelectSymbol,
  onJumpToOccurrence,
  onJumpToActiveCodeLine,
  onChangeStepIndex,
  onMarkChallengeComplete,
  onSwitchToEditMode,
  onApplySolution,
  onAddGeneratedChallenge,
  onDeleteGeneratedChallenge,
  onRecordPrediction,
  onResetPredictions,
  onAddGeneratedPredictions,
  onLoadPredictionInStudio,
  onOpenGenerateProgramModal,
  onDeleteGeneratedProgram,
  onGenerateDescriptionForSymbol,
  onGenerateAllDescriptions,
  onAskAboutSymbol,
  onAskGeminiError,
  onSendTutorMessage,
  onClearTutorChat,
}: LearningInspectorPaneProps) {
  const [programFilter, setProgramFilter] = useState<'all' | 'python' | 'web'>('all');

  const pySymbols = analysis.symbols.filter((s) =>
    ['py-class', 'py-module', 'py-function', 'py-variable'].includes(s.kind)
  );
  const jsSymbols = analysis.symbols.filter((s) =>
    ['js-function', 'js-variable', 'js-event', 'js-dom'].includes(s.kind)
  );
  const htmlSymbols = analysis.symbols.filter((s) =>
    ['html-element', 'html-label'].includes(s.kind)
  );
  const cssSymbols = analysis.symbols.filter((s) => s.kind === 'css-rule');

  const overviewSymbols =
    mode === 'python'
      ? pySymbols
      : [...jsSymbols, ...htmlSymbols, ...cssSymbols];

  const activeAiOverride = selectedSymbol
    ? aiDescriptions[selectedSymbol.id]
    : undefined;
  const isGeneratingCurrent =
    Boolean(selectedSymbol) && generatingSymbolId === selectedSymbol?.id;
  const generatedCount = overviewSymbols.filter((s) =>
    Boolean(aiDescriptions[s.id])
  ).length;

  const filteredPrograms = programs.filter((prog) => {
    if (programFilter === 'python') return prog.category === 'Python' || prog.id === 'bac-a-sable';
    if (programFilter === 'web') return prog.category !== 'Python';
    return true;
  });

  const tabs: {
    id: LearningTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: 'inspection', label: 'Inspecter', icon: Layers },
    { id: 'stepper', label: 'Pas à pas', icon: Cpu },
    { id: 'challenges', label: 'Défis', icon: Trophy },
    { id: 'predict', label: 'Prédire', icon: Brain },
    { id: 'tutor', label: 'Gemini', icon: Sparkles },
  ];

  return (
    <section
      aria-label="Fenêtre d’apprentissage et inspection"
      className="flex flex-col h-full bg-white border border-slate-200 rounded-xl overflow-hidden"
    >
      {/* Header */}
      <div className="px-3 sm:px-4 py-2.5 border-b border-slate-200 flex items-center justify-between gap-2 bg-slate-50/70 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <BookOpen className="w-4 h-4 text-blue-600 shrink-0" aria-hidden="true" />
          <h2 className="text-sm font-semibold text-slate-900 whitespace-nowrap truncate">
            Apprentissage
          </h2>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {selectedSymbol && !programsDrawerOpen && learningTab === 'inspection' && (
            <button
              type="button"
              onClick={() => onSelectSymbol(null)}
              aria-label="Afficher tous les éléments"
              className="px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <span className="hidden sm:inline">Index</span>
              <span className="sm:hidden">Index</span>
            </button>
          )}
          <button
            type="button"
            onClick={onToggleProgramsDrawer}
            aria-expanded={programsDrawerOpen}
            className="px-2.5 sm:px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            {programsDrawerOpen ? 'Fermer' : `Exemples (${programs.length})`}
          </button>
        </div>
      </div>

      {/* Mode Switcher: 5 learning modes */}
      {!programsDrawerOpen && (
        <div className="px-2.5 py-2 border-b border-slate-200 bg-white shrink-0">
          <div
            role="tablist"
            aria-label="Modes d’apprentissage"
            className="grid grid-cols-5 gap-1 p-1 bg-slate-100 rounded-lg"
          >
            {tabs.map((t) => {
              const Icon = t.icon;
              const selected = learningTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  data-testid={`learning-tab-${t.id}`}
                  onClick={() => onChangeLearningTab(t.id)}
                  className={`inline-flex items-center justify-center gap-1 py-1.5 px-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    selected
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Icon
                    className={`w-3.5 h-3.5 shrink-0 hidden xl:block ${
                      t.id === 'tutor' ? 'text-blue-600' : ''
                    }`}
                  />
                  <span className="truncate">{t.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Body */}
      {programsDrawerOpen ? (
        <div className="flex-1 overflow-y-auto ide-scroll p-4 space-y-3">
          <div className="pb-2 border-b border-slate-100 space-y-2.5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Choisir un programme à explorer
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Parcours progressif Python, exemples Web/JS et programmes générés.
                </p>
              </div>
              <button
                type="button"
                data-testid="drawer-generate-program-btn"
                onClick={() => {
                  onToggleProgramsDrawer();
                  onOpenGenerateProgramModal();
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                Générer
              </button>
            </div>

            <div
              role="group"
              aria-label="Filtrer les programmes par langage"
              className="inline-flex items-center gap-0.5 p-0.5 bg-slate-100 rounded-lg"
            >
              {(
                [
                  { id: 'all', label: 'Tous' },
                  { id: 'python', label: 'Python' },
                  { id: 'web', label: 'Web & JS' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setProgramFilter(f.id)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    programFilter === f.id
                      ? 'bg-white text-slate-900'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <ul className="divide-y divide-slate-100">
            {filteredPrograms.map((prog, idx) => {
              const active = prog.id === currentProgram.id;
              const isGenerated = Boolean(prog.source && prog.source !== 'builtin');
              return (
                <li key={prog.id} className="relative group">
                  <div className="flex items-start gap-1">
                    <button
                      type="button"
                      data-testid={`program-item-${prog.id}`}
                      onClick={() => onSelectProgram(prog.id)}
                      className={`flex-1 min-w-0 text-left px-3 py-3 rounded-lg transition-colors cursor-pointer ${
                        active ? 'bg-blue-50/80' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                        <span className="truncate">
                          {isGenerated
                            ? prog.source === 'gemini'
                              ? 'Gemini'
                              : 'Aléatoire'
                            : String(prog.order ?? idx + 1).padStart(2, '0')}{' '}
                          · {prog.category} · {prog.difficulty}
                        </span>
                        {active && (
                          <span className="font-semibold text-blue-700 shrink-0">Ouvert</span>
                        )}
                      </div>
                      <div className="text-sm font-semibold text-slate-900 mt-0.5">
                        {prog.title}
                      </div>
                      <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                        {prog.summary}
                      </p>
                    </button>
                    {isGenerated && (
                      <button
                        type="button"
                        onClick={() => onDeleteGeneratedProgram(prog.id)}
                        aria-label={`Supprimer ${prog.title}`}
                        title="Supprimer ce programme généré"
                        className="mt-3 p-1.5 text-slate-400 hover:text-red-600 rounded-md cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      ) : learningTab === 'stepper' ? (
        <StepByStepPanel
          mode={mode}
          steps={executionSteps}
          currentStepIndex={currentStepIndex}
          error={executionError}
          onChangeStepIndex={onChangeStepIndex}
          onJumpToLine={onJumpToActiveCodeLine}
          onOpenPythonDemo={() => onSelectProgram('py-boucles-listes')}
          onOpenJsDemo={() => onSelectProgram('algo-js-pur')}
          onAskGeminiError={onAskGeminiError}
        />
      ) : learningTab === 'challenges' ? (
        <ChallengesPanel
          currentProgram={currentProgram}
          mode={mode}
          programs={programs}
          challenges={challenges}
          files={files}
          completedChallengeIds={completedChallengeIds}
          onMarkChallengeComplete={onMarkChallengeComplete}
          onSelectProgram={onSelectProgram}
          onSwitchToEditMode={onSwitchToEditMode}
          onApplySolution={onApplySolution}
          onAddGeneratedChallenge={onAddGeneratedChallenge}
          onDeleteGeneratedChallenge={onDeleteGeneratedChallenge}
          onOpenGenerateProgramModal={onOpenGenerateProgramModal}
        />
      ) : learningTab === 'predict' ? (
        <PredictOutputPanel
          questions={predictionQuestions}
          answeredResults={predictionAnswers}
          onRecordAnswer={onRecordPrediction}
          onResetScores={onResetPredictions}
          onAddGeneratedQuestions={onAddGeneratedPredictions}
          onLoadCodeInStudio={onLoadPredictionInStudio}
        />
      ) : learningTab === 'tutor' ? (
        <GeminiTutorPanel
          mode={mode}
          programTitle={currentProgram.title}
          selectedSymbol={selectedSymbol}
          consoleLogs={consoleLogs}
          messages={tutorMessages}
          isLoading={tutorLoading}
          error={tutorError}
          onSendMessage={onSendTutorMessage}
          onClearChat={onClearTutorChat}
        />
      ) : selectedSymbol ? (
        <div className="flex-1 overflow-y-auto ide-scroll p-4 space-y-5">
          {/* 1. What this element does */}
          <div className="space-y-2.5" data-testid="selected-symbol-details">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span
                data-testid="selection-scope-label"
                className="font-semibold text-slate-700"
              >
                {selectionScope === 'token' ? 'Élément précis' : 'Ligne entière'}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-semibold text-blue-700">
                {selectedSymbol.kindLabel}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">
                {selectedSymbol.primaryFile === 'python' && selectedSymbol.primaryModuleFile
                  ? selectedSymbol.primaryModuleFile
                  : FILE_LABELS[selectedSymbol.primaryFile]}
              </span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                ligne {selectedSymbol.primaryLine}
              </span>
              {activeAiOverride && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-blue-700 font-medium">
                    Enrichi par Gemini
                  </span>
                </>
              )}
            </div>

            <h1 className="text-lg font-bold text-slate-900 font-mono break-all">
              {selectedSymbol.name}
            </h1>

            <p className="text-sm font-medium text-slate-800">
              {activeAiOverride?.summary || selectedSymbol.summary}
            </p>

            <p className="text-sm text-slate-600 leading-relaxed">
              {activeAiOverride?.explanation || selectedSymbol.explanation}
            </p>

            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              <button
                type="button"
                disabled={isGeneratingCurrent}
                onClick={() => onGenerateDescriptionForSymbol(selectedSymbol)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-blue-700 bg-blue-50/80 hover:bg-blue-100 border border-blue-200 rounded-lg transition-colors cursor-pointer disabled:opacity-60"
              >
                {isGeneratingCurrent ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                {isGeneratingCurrent
                  ? 'Génération…'
                  : activeAiOverride
                  ? 'Régénérer avec Gemini'
                  : 'Générer avec Gemini'}
              </button>

              <button
                type="button"
                onClick={() => onAskAboutSymbol(selectedSymbol)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg transition-colors cursor-pointer"
              >
                <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
                Poser une question
              </button>
            </div>

            {aiDescribeError && (
              <div
                role="alert"
                className="flex items-start gap-2 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{aiDescribeError}</span>
              </div>
            )}

            <div className="rounded-lg bg-slate-900 text-slate-100 p-3 font-mono text-xs overflow-x-auto">
              <code>{selectedSymbol.codePreview}</code>
            </div>
          </div>

          <hr className="border-slate-100" />

          {/* 2. Occurrences in the program */}
          <div className="space-y-2.5" data-testid="symbol-occurrences">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <MapPin className="w-4 h-4 text-slate-700 shrink-0" aria-hidden="true" />
                <h3 className="text-sm font-semibold text-slate-900">
                  Occurrences dans le programme
                </h3>
              </div>
              <span className="text-xs font-medium text-slate-500 tabular-nums">
                {selectedSymbol.occurrences.length}
              </span>
            </div>

            <ul className="space-y-1.5">
              {selectedSymbol.occurrences.map((occ, idx) => (
                <li key={`${occ.file}-${occ.moduleFile ?? ''}-${occ.line}-${idx}`}>
                  <button
                    type="button"
                    onClick={() => onJumpToOccurrence(occ.file, occ.line, occ.moduleFile)}
                    className="w-full text-left p-2.5 rounded-lg border border-slate-200 hover:border-blue-300 hover:bg-blue-50/40 transition-colors cursor-pointer space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-mono font-semibold text-slate-900">
                        {occ.file === 'python' && occ.moduleFile
                          ? occ.moduleFile
                          : FILE_LABELS[occ.file]}{' '}
                        · L{occ.line}
                      </span>
                      <span className="text-slate-500 truncate">{occ.role}</span>
                    </div>
                    <div className="font-mono text-xs text-slate-700 truncate">
                      {occ.lineText}
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <hr className="border-slate-100" />

          {/* 3. Interactions in the program */}
          <div className="space-y-2.5" data-testid="symbol-interactions">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <GitBranch className="w-4 h-4 text-blue-600 shrink-0" aria-hidden="true" />
                <h3 className="text-sm font-semibold text-slate-900">
                  Interactions dans le programme
                </h3>
              </div>
              <span className="text-xs font-medium text-slate-500 tabular-nums">
                {selectedSymbol.interactions.length}
              </span>
            </div>

            {selectedSymbol.interactions.length === 0 ? (
              <p className="text-xs text-slate-500 leading-relaxed bg-slate-50 border border-slate-200 rounded-lg p-3">
                {mode === 'python'
                  ? 'Cet élément n’est relié à aucune autre fonction ou variable détectée pour le moment.'
                  : 'Cet élément n’est relié à aucune autre fonction, règle CSS ou balise détectée pour le moment.'}
              </p>
            ) : (
              <ul className="space-y-1.5">
                {selectedSymbol.interactions.map((inter, idx) => (
                  <li key={`${inter.targetSymbolId}-${idx}`}>
                    <button
                      type="button"
                      onClick={() => onSelectSymbol(inter.targetSymbolId)}
                      className="w-full text-left p-2.5 rounded-lg border border-slate-200 hover:border-blue-300 hover:bg-blue-50/40 transition-colors cursor-pointer flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="text-xs text-slate-500">
                          {inter.relation}
                        </div>
                        <div className="text-xs sm:text-sm font-mono font-semibold text-slate-900 truncate">
                          {inter.targetName}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0 text-xs text-blue-700 font-medium">
                        <span className="font-mono text-[11px] text-slate-500">
                          {inter.targetFile === 'python' && inter.targetModuleFile
                            ? inter.targetModuleFile
                            : FILE_LABELS[inter.targetFile]}
                        </span>
                        <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      ) : (
        /* Program Overview Index when no element is selected */
        <div className="flex-1 overflow-y-auto ide-scroll p-4 space-y-4">
          <div className="space-y-1.5">
            <div className="text-xs text-slate-500">
              {currentProgram.category} · {currentProgram.difficulty}
            </div>
            <h1 className="text-lg font-bold text-slate-900 text-balance">
              {currentProgram.title}
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              Cliquez une fois sur le <strong>code à gauche</strong> pour expliquer toute la ligne, ou <strong>double-cliquez</strong> sur un mot précis pour l’inspecter en détail. Essayez aussi les onglets <strong>Pas à pas</strong>, <strong>Défis</strong> et <strong>Prédire</strong> ci-dessus.
            </p>
          </div>

          <hr className="border-slate-100" />

          <div className="space-y-4" data-testid="program-elements-index">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Layers className="w-4 h-4 text-blue-600 shrink-0" aria-hidden="true" />
                <h3 className="text-sm font-semibold text-slate-900">
                  Éléments détectés
                </h3>
              </div>

              {overviewSymbols.length > 0 && (
                <button
                  type="button"
                  disabled={generatingBatch}
                  onClick={() => onGenerateAllDescriptions(overviewSymbols)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-blue-700 bg-blue-50/80 hover:bg-blue-100 border border-blue-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                >
                  {generatingBatch ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  {generatingBatch
                    ? 'Génération…'
                    : generatedCount > 0
                    ? `Actualiser IA (${generatedCount})`
                    : 'Décrire avec Gemini'}
                </button>
              )}
            </div>

            {aiDescribeError && (
              <div
                role="alert"
                className="flex items-start gap-2 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{aiDescribeError}</span>
              </div>
            )}

            {mode === 'python' && pySymbols.length > 0 && (
              <div className="space-y-1.5">
                <h4 className="text-xs font-semibold text-slate-500">
                  Python · Classes, fonctions, modules et variables
                </h4>
                <ul className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                  {pySymbols.map((sym) => (
                    <li key={sym.id}>
                      <button
                        type="button"
                        onClick={() => onSelectSymbol(sym.id)}
                        className="w-full text-left px-3 py-2 hover:bg-slate-50 transition-colors flex items-center justify-between gap-2 cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="font-mono text-xs font-semibold text-slate-900 truncate">
                            {sym.name}
                          </div>
                          <div className="text-xs text-slate-500 truncate">
                            {aiDescriptions[sym.id]?.summary ||
                              `${sym.kindLabel} · ${sym.primaryModuleFile && sym.primaryModuleFile !== 'main.py' ? `${sym.primaryModuleFile} · ` : ''}L${sym.primaryLine}`}
                          </div>
                        </div>
                        <span className="text-xs text-blue-700 font-medium shrink-0 tabular-nums">
                          {sym.occurrences.length} occ.
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {mode !== 'python' && jsSymbols.length > 0 && (
              <div className="space-y-1.5">
                <h4 className="text-xs font-semibold text-slate-500">
                  JavaScript · Fonctions, variables et événements
                </h4>
                <ul className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                  {jsSymbols.map((sym) => (
                    <li key={sym.id}>
                      <button
                        type="button"
                        onClick={() => onSelectSymbol(sym.id)}
                        className="w-full text-left px-3 py-2 hover:bg-slate-50 transition-colors flex items-center justify-between gap-2 cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="font-mono text-xs font-semibold text-slate-900 truncate">
                            {sym.name}
                          </div>
                          <div className="text-xs text-slate-500 truncate">
                            {aiDescriptions[sym.id]?.summary ||
                              `${sym.kindLabel} · L${sym.primaryLine}`}
                          </div>
                        </div>
                        <span className="text-xs text-blue-700 font-medium shrink-0 tabular-nums">
                          {sym.occurrences.length} occ.
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {mode === 'web' && htmlSymbols.length > 0 && (
              <div className="space-y-1.5">
                <h4 className="text-xs font-semibold text-slate-500">
                  HTML · Éléments et labels
                </h4>
                <ul className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                  {htmlSymbols.map((sym) => (
                    <li key={sym.id}>
                      <button
                        type="button"
                        onClick={() => onSelectSymbol(sym.id)}
                        className="w-full text-left px-3 py-2 hover:bg-slate-50 transition-colors flex items-center justify-between gap-2 cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="font-mono text-xs font-semibold text-slate-900 truncate">
                            {sym.name}
                          </div>
                          <div className="text-xs text-slate-500 truncate">
                            {aiDescriptions[sym.id]?.summary ||
                              `${sym.kindLabel} · L${sym.primaryLine}`}
                          </div>
                        </div>
                        <span className="text-xs text-blue-700 font-medium shrink-0 tabular-nums">
                          {sym.interactions.length} liens
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {mode === 'web' && cssSymbols.length > 0 && (
              <div className="space-y-1.5">
                <h4 className="text-xs font-semibold text-slate-500">
                  CSS · Règles de style
                </h4>
                <ul className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                  {cssSymbols.map((sym) => (
                    <li key={sym.id}>
                      <button
                        type="button"
                        onClick={() => onSelectSymbol(sym.id)}
                        className="w-full text-left px-3 py-2 hover:bg-slate-50 transition-colors flex items-center justify-between gap-2 cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="font-mono text-xs font-semibold text-slate-900 truncate">
                            {sym.name}
                          </div>
                          <div className="text-xs text-slate-500 truncate">
                            {aiDescriptions[sym.id]?.summary ||
                              `Règle CSS · L${sym.primaryLine}`}
                          </div>
                        </div>
                        <span className="text-xs text-blue-700 font-medium shrink-0 tabular-nums">
                          {sym.occurrences.length} occ.
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
