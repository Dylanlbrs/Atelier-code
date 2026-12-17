import { useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Cpu,
  Layers,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Terminal,
} from 'lucide-react';
import type { ExecutionStep, TranslatedError, WorkspaceMode } from '../types/studio';
import { ErrorExplainerCard } from './ErrorExplainerCard';

interface StepByStepPanelProps {
  mode: WorkspaceMode;
  steps: ExecutionStep[];
  currentStepIndex: number;
  error?: TranslatedError;
  onChangeStepIndex: (index: number) => void;
  onJumpToLine: (line: number) => void;
  onOpenPythonDemo: () => void;
  onOpenJsDemo: () => void;
  onAskGeminiError?: (error: TranslatedError) => void;
}

export function StepByStepPanel({
  mode,
  steps,
  currentStepIndex,
  error,
  onChangeStepIndex,
  onJumpToLine,
  onOpenPythonDemo,
  onOpenJsDemo,
  onAskGeminiError,
}: StepByStepPanelProps) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [speedMs, setSpeedMs] = useState<number>(950);

  const safeIndex =
    steps.length === 0 ? 0 : Math.max(0, Math.min(currentStepIndex, steps.length - 1));
  const currentStep = steps[safeIndex] ?? null;

  useEffect(() => {
    if (!isPlaying) return;
    if (steps.length === 0 || safeIndex >= steps.length - 1) {
      setIsPlaying(false);
      return;
    }
    const timer = window.setTimeout(() => {
      onChangeStepIndex(safeIndex + 1);
    }, speedMs);
    return () => window.clearTimeout(timer);
  }, [isPlaying, safeIndex, steps.length, speedMs, onChangeStepIndex]);

  // Stop auto-play if mode or steps reset
  useEffect(() => {
    setIsPlaying(false);
  }, [mode, steps.length]);

  if (mode === 'web') {
    return (
      <div
        data-testid="step-by-step-panel"
        className="flex-1 overflow-y-auto ide-scroll p-4 space-y-4"
      >
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-blue-700">
            <Cpu className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Exécution visuelle ligne par ligne</span>
          </div>
          <h3 className="text-base font-bold text-slate-900">
            Observez vos variables évoluer pas à pas
          </h3>
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
            Le mode <strong>Pas à pas</strong> trace chaque instruction et l’état de la mémoire en direct pour les programmes <strong>Python</strong> et les <strong>scripts JavaScript</strong>.
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 space-y-2.5">
          <p className="text-xs font-medium text-slate-700">
            Ouvrez un exemple prêt à être exploré étape par étape :
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onOpenPythonDemo}
              className="px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors cursor-pointer"
            >
              Essayer en Python (Boucles &amp; listes)
            </button>
            <button
              type="button"
              onClick={onOpenJsDemo}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
            >
              Essayer en JavaScript
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      data-testid="step-by-step-panel"
      className="flex-1 min-h-0 flex flex-col overflow-hidden"
    >
      {/* Transport Controls */}
      <div className="px-4 py-2.5 border-b border-slate-200 bg-slate-50/70 space-y-2 shrink-0">
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-slate-900">
            Exécution pas à pas · {mode === 'python' ? 'Python' : 'JavaScript'}
          </span>
          <span className="tabular-nums font-medium text-slate-600" data-testid="step-counter">
            {steps.length > 0 ? `Étape ${safeIndex + 1} / ${steps.length}` : '0 étape'}
          </span>
        </div>

        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                setIsPlaying(false);
                onChangeStepIndex(0);
              }}
              disabled={steps.length === 0 || safeIndex === 0}
              aria-label="Revenir à la première étape"
              title="Début"
              className="p-1.5 text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 disabled:opacity-40 rounded-md cursor-pointer disabled:cursor-not-allowed"
            >
              <SkipBack className="w-3.5 h-3.5" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => {
                setIsPlaying(false);
                onChangeStepIndex(Math.max(0, safeIndex - 1));
              }}
              disabled={steps.length === 0 || safeIndex === 0}
              aria-label="Étape précédente"
              className="inline-flex items-center gap-1 px-2 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 disabled:opacity-40 rounded-md whitespace-nowrap cursor-pointer disabled:cursor-not-allowed"
            >
              <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
              Préc.
            </button>

            <button
              type="button"
              onClick={() => {
                if (safeIndex >= steps.length - 1) {
                  onChangeStepIndex(0);
                  setIsPlaying(true);
                } else {
                  setIsPlaying((p) => !p);
                }
              }}
              disabled={steps.length === 0}
              aria-label={isPlaying ? 'Mettre en pause la lecture' : 'Lancer la lecture automatique'}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-40 rounded-md whitespace-nowrap cursor-pointer disabled:cursor-not-allowed"
            >
              {isPlaying ? (
                <>
                  <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                  Pause
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5" aria-hidden="true" />
                  Lire
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setIsPlaying(false);
                onChangeStepIndex(Math.min(steps.length - 1, safeIndex + 1));
              }}
              disabled={steps.length === 0 || safeIndex >= steps.length - 1}
              aria-label="Étape suivante"
              data-testid="step-next-btn"
              className="inline-flex items-center gap-1 px-2 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 disabled:opacity-40 rounded-md whitespace-nowrap cursor-pointer disabled:cursor-not-allowed"
            >
              Suiv.
              <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => {
                setIsPlaying(false);
                onChangeStepIndex(Math.max(0, steps.length - 1));
              }}
              disabled={steps.length === 0 || safeIndex >= steps.length - 1}
              aria-label="Aller à la dernière étape"
              title="Fin"
              className="p-1.5 text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 disabled:opacity-40 rounded-md cursor-pointer disabled:cursor-not-allowed"
            >
              <SkipForward className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setSpeedMs((s) => (s === 950 ? 450 : 950))}
            aria-label="Changer la vitesse de lecture"
            className="px-2 py-1 text-[11px] font-mono font-semibold text-slate-600 bg-white border border-slate-200 hover:bg-slate-100 rounded-md shrink-0 cursor-pointer tabular-nums"
          >
            {speedMs === 950 ? '1x' : '2x'}
          </button>
        </div>

        {/* Step Scrubber */}
        {steps.length > 1 && (
          <div className="pt-0.5">
            <label htmlFor="step-scrubber" className="sr-only">
              Position dans l’exécution pas à pas ({safeIndex + 1} sur {steps.length})
            </label>
            <input
              id="step-scrubber"
              type="range"
              min={0}
              max={steps.length - 1}
              value={safeIndex}
              onChange={(e) => {
                setIsPlaying(false);
                onChangeStepIndex(Number(e.target.value));
              }}
              className="w-full accent-blue-600 cursor-pointer h-1.5"
            />
          </div>
        )}
      </div>

      {/* Step Details Body */}
      <div className="flex-1 overflow-y-auto ide-scroll p-4 space-y-4">
        {error && (
          <ErrorExplainerCard
            error={error}
            onJumpToLine={onJumpToLine}
            onAskGemini={onAskGeminiError}
          />
        )}

        {!currentStep ? (
          <div className="text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-lg p-4 text-center">
            Aucune étape enregistrée. Cliquez sur « Exécuter » ou écrivez une instruction pour lancer le suivi pas à pas.
          </div>
        ) : (
          <>
            {/* Active instruction card */}
            <div
              data-testid="step-current-action"
              className="rounded-lg border border-amber-200 bg-amber-50/70 p-3 space-y-2"
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-amber-900">
                  ▶ Ligne {currentStep.line} en cours
                </span>
                <button
                  type="button"
                  onClick={() => onJumpToLine(currentStep.line)}
                  className="text-[11px] font-medium text-amber-800 hover:underline cursor-pointer"
                >
                  Centrer dans le code
                </button>
              </div>
              <div className="rounded bg-slate-900 text-slate-100 px-2.5 py-1.5 font-mono text-xs overflow-x-auto">
                <code>{currentStep.lineText || '(ligne)'}</code>
              </div>
              <p className="text-xs text-slate-800 leading-relaxed font-medium">
                {currentStep.action}
              </p>
            </div>

            {/* Call Stack */}
            {currentStep.callStack.length > 1 && (
              <div className="space-y-1.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                  <Layers className="w-3.5 h-3.5 text-blue-600" aria-hidden="true" />
                  <span>Pile d’appels</span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 text-xs font-mono text-slate-700 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
                  {currentStep.callStack.map((frame, i) => (
                    <span key={`${frame}-${i}`} className="inline-flex items-center gap-1.5">
                      {i > 0 && <span className="text-slate-400">→</span>}
                      <span
                        className={
                          i === currentStep.callStack.length - 1
                            ? 'font-semibold text-blue-700'
                            : 'text-slate-600'
                        }
                      >
                        {frame}
                      </span>
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Variables Memory Table */}
            <div className="space-y-2" data-testid="step-variables-table">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-900">Mémoire des variables</span>
                <span className="text-slate-500 tabular-nums">
                  {currentStep.variables.length}{' '}
                  {currentStep.variables.length > 1 ? 'variables' : 'variable'}
                </span>
              </div>

              {currentStep.variables.length === 0 ? (
                <p className="text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-lg p-3">
                  Aucune variable en mémoire à cette étape.
                </p>
              ) : (
                <div className="border border-slate-200 rounded-lg overflow-hidden">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-500">
                      <tr>
                        <th className="py-1.5 px-2.5 font-semibold">Nom</th>
                        <th className="py-1.5 px-2.5 font-semibold">Valeur</th>
                        <th className="py-1.5 px-2.5 font-semibold">Type</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-mono">
                      {currentStep.variables.map((v) => (
                        <tr
                          key={`${v.scope}-${v.name}`}
                          className={
                            v.isNew
                              ? 'bg-emerald-50/70'
                              : v.changed
                              ? 'bg-blue-50/70'
                              : 'bg-white'
                          }
                        >
                          <td className="py-2 px-2.5 font-semibold text-slate-900 align-top">
                            <div>{v.name}</div>
                            {(v.isNew || v.changed) && (
                              <span
                                className={`font-sans text-[10px] font-semibold ${
                                  v.isNew ? 'text-emerald-700' : 'text-blue-700'
                                }`}
                              >
                                {v.isNew ? 'Nouvelle' : 'Modifiée'}
                              </span>
                            )}
                          </td>
                          <td className="py-2 px-2.5 text-slate-800 break-all align-top">
                            {v.value}
                          </td>
                          <td className="py-2 px-2.5 font-sans text-[11px] text-slate-500 align-top whitespace-nowrap">
                            {v.typeLabel}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Output so far */}
            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                <Terminal className="w-3.5 h-3.5 text-slate-600" aria-hidden="true" />
                <span>Sortie affichée jusqu’ici</span>
              </div>
              {currentStep.output.length === 0 ? (
                <p className="text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                  Rien d’affiché pour l’instant.
                </p>
              ) : (
                <div className="rounded-lg bg-slate-900 text-slate-100 p-2.5 font-mono text-xs space-y-1">
                  {currentStep.output.map((line, i) => (
                    <div key={i} className="whitespace-pre-wrap break-words">
                      <span className="text-slate-500 select-none mr-2">&gt;</span>
                      {line}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
