import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Cpu,
  Crosshair,
  Eye,
  Info,
  Layout,
  Monitor,
  MousePointer,
  Pause,
  Play,
  RefreshCw,
  Smartphone,
  Terminal,
  Trash2,
  XCircle,
} from 'lucide-react';
import type {
  CodeLanguage,
  ConsoleEntry,
  ProgramSymbol,
  PythonExecutionResult,
  PythonOutputEntry,
  TkCanvasItem,
  TkWidgetNode,
  TracedVariable,
  TranslatedError,
  WorkspaceMode,
} from '../types/studio';
import { translateErrorToFrench } from '../utils/errorTranslator';
import {
  resolvePythonConsoleTargetsForCodeSelection,
  resolveTkinterTargetsForCodeSelection,
} from '../utils/visualCodeBridge';
import { ErrorExplainerCard } from './ErrorExplainerCard';
import { TkinterPreviewStage } from './TkinterPreviewStage';

interface LivePreviewPaneProps {
  mode: WorkspaceMode;
  iframeRef: React.RefObject<HTMLIFrameElement | null>;
  srcDoc: string;
  runNonce: number;
  inspectOnlyMode: boolean;
  inspectionEnabled?: boolean;
  consoleLogs: ConsoleEntry[];
  pythonCode?: string;
  pythonResult?: PythonExecutionResult | null;
  pythonPromptLabels?: string[];
  pythonInputValues?: string[];
  selectedSymbol?: ProgramSymbol | null;
  focusedLine?: { file: CodeLanguage; moduleFile?: string; line: number } | null;
  syncVisualHighlight?: boolean;
  jsHighlightLines?: number[];
  onInspectConsoleLine?: (line: number) => void;
  onInspectPythonOutput?: (entry: PythonOutputEntry) => void;
  onInspectPythonVariable?: (variable: TracedVariable) => void;
  onInspectPythonInput?: (line: number, moduleFile: string) => void;
  onChangePythonInput?: (index: number, value: string) => void;
  onRunPython?: () => void;
  onOpenStepByStep?: () => void;
  onJumpToCodeLine?: (line: number) => void;
  onAskGeminiError?: (error: TranslatedError) => void;
  onToggleInspectOnly: (enabled: boolean) => void;
  onRefresh: () => void;
  onClearConsole: () => void;
  onTkClickButton?: (widgetId: string) => void;
  onTkChangeEntry?: (widgetId: string, value: string) => void;
  onTkToggleCheckbutton?: (widgetId: string, checked: boolean) => void;
  onTkChangeScale?: (widgetId: string, value: number) => void;
  onTkInspectWidget?: (widget: TkWidgetNode) => void;
  onTkInspectCanvasItem?: (item: TkCanvasItem) => void;
  pyAnimPaused?: boolean;
  onTogglePyAnimPaused?: () => void;
}

export function LivePreviewPane({
  mode,
  iframeRef,
  srcDoc,
  runNonce,
  inspectOnlyMode,
  inspectionEnabled = true,
  consoleLogs,
  pythonCode = '',
  pythonResult,
  pythonPromptLabels = [],
  pythonInputValues = [],
  selectedSymbol = null,
  focusedLine = null,
  syncVisualHighlight = true,
  jsHighlightLines = [],
  onInspectConsoleLine,
  onInspectPythonOutput,
  onInspectPythonVariable,
  onInspectPythonInput,
  onChangePythonInput,
  onRunPython,
  onOpenStepByStep,
  onJumpToCodeLine,
  onAskGeminiError,
  onToggleInspectOnly,
  onRefresh,
  onClearConsole,
  onTkClickButton,
  onTkChangeEntry,
  onTkToggleCheckbutton,
  onTkChangeScale,
  onTkInspectWidget,
  onTkInspectCanvasItem,
  pyAnimPaused = false,
  onTogglePyAnimPaused,
}: LivePreviewPaneProps) {
  const [viewportMode, setViewportMode] = useState<'desktop' | 'mobile'>('desktop');
  const [tkBottomTab, setTkBottomTab] = useState<'console' | 'variables'>('console');
  const pyPaneRef = useRef<HTMLElement>(null);
  const errorCount = consoleLogs.filter((l) => l.level === 'error').length;
  const latestJsError = [...consoleLogs].reverse().find((l) => l.level === 'error');
  const translatedJsError = latestJsError
    ? translateErrorToFrench(latestJsError.message, 'js', latestJsError.line)
    : null;

  const tkTargets = useMemo(() => {
    if (!syncVisualHighlight || mode !== 'python' || !pythonResult?.guiSnapshot) {
      return { widgetIds: new Set<string>(), canvasItemIds: new Set<number>() };
    }
    return resolveTkinterTargetsForCodeSelection(
      pythonCode,
      pythonResult.guiSnapshot,
      focusedLine,
      selectedSymbol
    );
  }, [syncVisualHighlight, mode, pythonCode, pythonResult?.guiSnapshot, focusedLine, selectedSymbol]);

  const pyConsoleTargets = useMemo(() => {
    if (!syncVisualHighlight || mode !== 'python' || !pythonResult) {
      return {
        outputIndices: new Set<number>(),
        variableNames: new Set<string>(),
        inputIndices: new Set<number>(),
      };
    }
    return resolvePythonConsoleTargetsForCodeSelection(
      pythonCode,
      pythonResult,
      focusedLine,
      selectedSymbol
    );
  }, [syncVisualHighlight, mode, pythonCode, pythonResult, focusedLine, selectedSymbol]);

  const jsHighlightLineSet = useMemo(
    () => (syncVisualHighlight ? new Set<number>(jsHighlightLines) : new Set<number>()),
    [syncVisualHighlight, jsHighlightLines]
  );

  // Smoothly scroll highlighted Python Console / Variable row into view
  useEffect(() => {
    if (mode !== 'python' || !syncVisualHighlight || !pyPaneRef.current) return;
    const first = pyPaneRef.current.querySelector('[data-py-highlighted="true"]');
    if (first && typeof first.scrollIntoView === 'function') {
      first.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }, [mode, syncVisualHighlight, pyConsoleTargets, focusedLine, selectedSymbol]);

  if (mode === 'python') {
    const pyOutput = pythonResult?.output ?? [];
    const pyOutputEntries: PythonOutputEntry[] =
      pythonResult?.outputEntries && pythonResult.outputEntries.length === pyOutput.length
        ? pythonResult.outputEntries
        : pyOutput.map((text, index) => ({
            index,
            text,
            line: 0,
            moduleFile: 'main.py',
            stepIndex: 0,
          }));
    const pyVars = pythonResult?.finalVariables ?? [];
    const pyError = pythonResult?.error;
    const pyInputs = pythonResult?.inputPrompts ?? [];
    const guiSnapshot = pythonResult?.guiSnapshot ?? null;

    const isOutputEntryHighlighted = (entry: PythonOutputEntry): boolean =>
      pyConsoleTargets.outputIndices.has(entry.index);

    const isPythonVarHighlighted = (varName: string): boolean =>
      pyConsoleTargets.variableNames.has(varName);

    if (guiSnapshot) {
      const showAnimToggle =
        Boolean(onTogglePyAnimPaused) && (guiSnapshot.hasActiveTimers || pyAnimPaused);

      return (
        <section
          aria-label="Interface graphique Python tkinter"
          data-testid="python-gui-pane"
          className="flex flex-col h-full bg-white border border-slate-200 rounded-xl overflow-hidden"
        >
          {/* Header */}
          <div className="px-3.5 py-2.5 border-b border-slate-200 flex items-center justify-between gap-2 bg-slate-50/70 shrink-0">
            <div className="flex items-center gap-1.5 min-w-0">
              <Layout className="w-4 h-4 text-blue-600 shrink-0" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-slate-900 truncate">
                Tkinter
              </h2>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {/* Interagir vs Cibler */}
              <div
                role="group"
                aria-label="Mode d’interaction avec l’interface Python"
                className="flex items-center gap-0.5 p-0.5 bg-slate-200/70 rounded-lg"
              >
                <button
                  type="button"
                  data-testid="tk-mode-interact"
                  onClick={() => onToggleInspectOnly(false)}
                  title="Interagir avec les boutons et aussi sélectionner leur code"
                  className={`inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    !inspectOnlyMode
                      ? 'bg-white text-slate-900'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <MousePointer className="w-3 h-3" aria-hidden="true" />
                  Interagir
                </button>
                <button
                  type="button"
                  data-testid="tk-mode-inspect"
                  disabled={!inspectionEnabled}
                  onClick={() => {
                    if (inspectionEnabled) onToggleInspectOnly(true);
                  }}
                  title={
                    inspectionEnabled
                      ? 'Cibler un widget ou une forme sans déclencher son action'
                      : 'Disponible uniquement dans l’onglet Inspecter'
                  }
                  className={`inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    !inspectionEnabled
                      ? 'text-slate-400 cursor-not-allowed opacity-60'
                      : inspectOnlyMode
                      ? 'bg-white text-slate-900 cursor-pointer'
                      : 'text-slate-600 hover:text-slate-900 cursor-pointer'
                  }`}
                >
                  <Crosshair className="w-3 h-3" aria-hidden="true" />
                  Cibler
                </button>
              </div>

              {showAnimToggle && (
                <button
                  type="button"
                  data-testid="tk-anim-toggle"
                  onClick={onTogglePyAnimPaused}
                  title={pyAnimPaused ? 'Reprendre les animations after()' : 'Mettre en pause les animations after()'}
                  className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-slate-700 bg-white hover:bg-slate-100 border border-slate-200 rounded-md transition-colors whitespace-nowrap cursor-pointer"
                >
                  {pyAnimPaused ? (
                    <>
                      <Play className="w-3 h-3 text-emerald-600" aria-hidden="true" />
                      Lire
                    </>
                  ) : (
                    <>
                      <Pause className="w-3 h-3 text-amber-600" aria-hidden="true" />
                      Pause
                    </>
                  )}
                </button>
              )}

              {onOpenStepByStep && (
                <button
                  type="button"
                  onClick={onOpenStepByStep}
                  title="Exécution pas à pas"
                  className="p-1.5 text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-md transition-colors cursor-pointer"
                >
                  <Cpu className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}

              <button
                type="button"
                onClick={onRunPython ?? onRefresh}
                aria-label="Relancer l’interface Python"
                title="Réinitialiser l’interface Python"
                className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-200/60 rounded-md transition-colors cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Helper Banner */}
          <div className="px-4 py-1.5 bg-slate-50 border-b border-slate-100 text-[11px] text-slate-500 shrink-0">
            {!inspectionEnabled
              ? 'Mode interactif : utilisez librement l’interface (passez sur l’onglet Inspecter pour sélectionner et surligner le code).'
              : inspectOnlyMode
              ? 'Mode Cibler : cliquez un widget ou une forme du Canvas pour surligner son code sans déclencher son action.'
              : 'Cliquez sur les boutons, champs ou formes Canvas pour interagir et surligner automatiquement le code Python.'}
          </div>

          {/* Tkinter Window Stage */}
          <div className="flex-1 min-h-0 overflow-y-auto ide-scroll p-3 bg-slate-100/75 space-y-2.5">
            {pyError && (
              <ErrorExplainerCard
                error={pyError}
                onJumpToLine={onJumpToCodeLine}
                onAskGemini={onAskGeminiError}
              />
            )}

            <TkinterPreviewStage
              snapshot={guiSnapshot}
              inspectOnlyMode={inspectOnlyMode}
              inspectionEnabled={inspectionEnabled}
              selectedSymbol={selectedSymbol}
              focusedLine={focusedLine}
              highlightedWidgetIds={tkTargets.widgetIds}
              highlightedCanvasItemIds={tkTargets.canvasItemIds}
              onClickButton={(id) => onTkClickButton?.(id)}
              onChangeEntry={(id, val) => onTkChangeEntry?.(id, val)}
              onToggleCheckbutton={(id, checked) => onTkToggleCheckbutton?.(id, checked)}
              onChangeScale={(id, val) => onTkChangeScale?.(id, val)}
              onInspectWidget={(w) => onTkInspectWidget?.(w)}
              onInspectCanvasItem={(item) => onTkInspectCanvasItem?.(item)}
            />
          </div>

          {/* Compact Tabbed Console / Variables Sub-Pane */}
          <div className="h-[28%] min-h-[120px] max-h-[195px] border-t border-slate-200 flex flex-col bg-white shrink-0">
            <div className="px-3 py-1.5 border-b border-slate-100 bg-slate-50/70 flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-1" role="tablist" aria-label="Console et variables Python">
                <button
                  type="button"
                  role="tab"
                  aria-selected={tkBottomTab === 'console'}
                  onClick={() => setTkBottomTab('console')}
                  className={`px-2 py-0.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    tkBottomTab === 'console'
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:bg-slate-200/70'
                  }`}
                >
                  Console ({pyOutputEntries.length})
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={tkBottomTab === 'variables'}
                  onClick={() => setTkBottomTab('variables')}
                  className={`px-2 py-0.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    tkBottomTab === 'variables'
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:bg-slate-200/70'
                  }`}
                >
                  Variables ({pyVars.length})
                </button>
              </div>
              {inspectionEnabled && (
                <span className="text-[11px] text-slate-400">cliquable</span>
              )}
            </div>

            {tkBottomTab === 'console' ? (
              <div
                data-testid="python-console-output"
                className="flex-1 overflow-y-auto ide-scroll p-2 bg-slate-900 font-mono text-xs space-y-0.5"
              >
                {pyOutputEntries.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-slate-400 font-sans text-xs text-center px-4">
                    Les messages print() émis au démarrage ou par vos boutons apparaissent ici.
                  </div>
                ) : (
                  pyOutputEntries.map((entry, i) => {
                    const active = isOutputEntryHighlighted(entry);
                    const clickable =
                      inspectionEnabled && entry.line > 0 && Boolean(onInspectPythonOutput);
                    const sourceTag =
                      entry.line > 0
                        ? entry.moduleFile !== 'main.py'
                          ? `${entry.moduleFile} · L${entry.line}`
                          : `L${entry.line}`
                        : null;
                    return (
                      <button
                        key={i}
                        type="button"
                        data-testid={`python-output-line-${i}`}
                        data-py-highlighted={active ? 'true' : 'false'}
                        onClick={() => {
                          if (clickable) onInspectPythonOutput?.(entry);
                        }}
                        disabled={!clickable}
                        className={`group w-full text-left px-2 py-0.5 rounded flex items-start gap-2 transition-colors ${
                          clickable ? 'cursor-pointer' : 'cursor-default'
                        } ${
                          active
                            ? 'bg-sky-500/25 ring-1 ring-sky-400/90'
                            : clickable
                            ? 'hover:bg-slate-800/90'
                            : ''
                        }`}
                      >
                        <span className="select-none text-[11px] text-slate-500 tabular-nums shrink-0">
                          {String(i + 1).padStart(2, '0')}
                        </span>
                        <span className="whitespace-pre-wrap break-words text-emerald-300 flex-1">
                          {entry.text}
                        </span>
                        {sourceTag && (
                          <span className="text-[10px] text-slate-500 group-hover:text-sky-300 tabular-nums shrink-0">
                            {sourceTag}
                          </span>
                        )}
                      </button>
                    );
                  })
                )}
              </div>
            ) : (
              <div className="flex-1 overflow-y-auto ide-scroll p-2">
                {pyVars.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-xs text-slate-500">
                    Aucune variable globale visible.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg font-mono text-xs overflow-hidden">
                    {pyVars.map((v) => {
                      const active = isPythonVarHighlighted(v.name);
                      const varClickable = inspectionEnabled && Boolean(onInspectPythonVariable);
                      return (
                        <button
                          key={`${v.scope}-${v.name}`}
                          type="button"
                          data-testid={`python-var-${v.name}`}
                          data-py-highlighted={active ? 'true' : 'false'}
                          disabled={!varClickable}
                          onClick={() => {
                            if (varClickable) onInspectPythonVariable?.(v);
                          }}
                          className={`w-full text-left px-2.5 py-1 flex items-center justify-between gap-2 transition-colors ${
                            varClickable ? 'cursor-pointer' : 'cursor-default'
                          } ${
                            active
                              ? 'bg-blue-50 ring-1 ring-inset ring-blue-500/70'
                              : varClickable
                              ? 'hover:bg-blue-50/60'
                              : ''
                          }`}
                        >
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="font-semibold text-slate-900 shrink-0">{v.name}</span>
                            <span className="text-slate-400">=</span>
                            <span className="text-blue-700 truncate">{v.value}</span>
                          </div>
                          <span className="font-sans text-[11px] text-slate-500 shrink-0">
                            {v.typeLabel}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        </section>
      );
    }

    return (
      <section
        ref={pyPaneRef}
        aria-label="Console et sortie interactive Python"
        data-testid="python-output-pane"
        className="flex flex-col h-full bg-white border border-slate-200 rounded-xl overflow-hidden"
      >
        {/* Header */}
        <div className="px-4 py-2.5 border-b border-slate-200 flex items-center justify-between gap-2 bg-slate-50/70 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <Terminal className="w-4 h-4 text-blue-600 shrink-0" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-slate-900 truncate">
              Exécution Python
            </h2>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {onOpenStepByStep && (
              <button
                type="button"
                onClick={onOpenStepByStep}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-md transition-colors whitespace-nowrap cursor-pointer"
              >
                <Cpu className="w-3.5 h-3.5" aria-hidden="true" />
                Pas à pas
              </button>
            )}
            <button
              type="button"
              onClick={onRunPython ?? onRefresh}
              aria-label="Relancer le script Python"
              title="Relancer le script Python"
              className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-200/60 rounded-md transition-colors cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Helper Banner */}
        <div className="px-4 py-1.5 bg-slate-50 border-b border-slate-100 text-[11px] text-slate-500 shrink-0">
          {inspectionEnabled ? (
            <>
              Cliquez sur une sortie <code className="font-mono text-slate-700">print()</code> ou une variable pour surligner et expliquer son code · {pythonResult?.steps.length ?? 0} étapes
            </>
          ) : (
            <>
              Sortie Python · {pythonResult?.steps.length ?? 0} étapes (passez sur Inspecter pour cliquer et surligner le code)
            </>
          )}
        </div>

        {/* Interactive input() values when script calls input() */}
        {pythonPromptLabels.length > 0 && (
          <div
            data-testid="python-inputs-box"
            className="px-4 py-3 border-b border-slate-200 bg-blue-50/40 space-y-2 shrink-0"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-800">
                Entrées utilisateur · <code className="font-mono">input()</code>
              </span>
              <button
                type="button"
                data-testid="python-rerun-inputs-btn"
                onClick={onRunPython ?? onRefresh}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-md cursor-pointer"
              >
                <Play className="w-3 h-3" aria-hidden="true" />
                Tester
              </button>
            </div>
            <div className="space-y-1.5">
              {pythonPromptLabels.map((label, idx) => {
                const promptMeta = pyInputs[idx];
                const promptLine = promptMeta?.line;
                const promptMod = promptMeta?.moduleFile ?? 'main.py';
                const isInputActive = pyConsoleTargets.inputIndices.has(idx);

                return (
                  <div
                    key={idx}
                    data-py-highlighted={isInputActive ? 'true' : 'false'}
                    className={`flex items-center gap-2 rounded-md px-1.5 py-0.5 transition-colors ${
                      isInputActive ? 'bg-blue-100/90 ring-1 ring-blue-500/80' : ''
                    }`}
                  >
                    {inspectionEnabled && promptLine && onInspectPythonInput ? (
                      <button
                        type="button"
                        data-testid={`python-input-inspect-${idx}`}
                        onClick={() => onInspectPythonInput(promptLine, promptMod)}
                        title={`Surligner input() à la ligne ${promptLine}`}
                        className="inline-flex items-center gap-1 text-xs text-slate-700 hover:text-blue-700 shrink-0 max-w-[55%] truncate cursor-pointer text-left"
                      >
                        <Crosshair className="w-3 h-3 text-blue-600 shrink-0" aria-hidden="true" />
                        <span className="truncate">{label || `Entrée #${idx + 1}`}</span>
                      </button>
                    ) : (
                      <label
                        htmlFor={`py-input-${idx}`}
                        className="text-xs text-slate-700 shrink-0 max-w-[55%] truncate"
                      >
                        {label || `Entrée #${idx + 1}`}
                      </label>
                    )}
                    <input
                      id={`py-input-${idx}`}
                      data-testid={`python-input-${idx}`}
                      type="text"
                      value={pythonInputValues[idx] ?? ''}
                      onChange={(e) => onChangePythonInput?.(idx, e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          (onRunPython ?? onRefresh)();
                        }
                      }}
                      className="flex-1 min-w-0 px-2.5 py-1 text-xs font-mono bg-white border border-slate-300 rounded-md focus:outline-none focus:border-blue-500"
                    />
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Main Python Console Output */}
        <div className="flex-1 min-h-0 overflow-y-auto ide-scroll p-3 space-y-3 bg-slate-50/50">
          {pyError && (
            <ErrorExplainerCard
              error={pyError}
              onJumpToLine={onJumpToCodeLine}
              onAskGemini={onAskGeminiError}
            />
          )}

          <div className="rounded-lg border border-slate-200 bg-slate-900 text-slate-100 overflow-hidden">
            <div className="px-3 py-2 border-b border-slate-800 bg-slate-950/70 flex items-center justify-between text-[11px] text-slate-400">
              <span className="font-mono">
                {inspectionEnabled ? 'Sortie print() · cliquable' : 'Sortie print()'}
              </span>
              <span className="tabular-nums">
                {pyOutputEntries.length} {pyOutputEntries.length > 1 ? 'lignes' : 'ligne'}
              </span>
            </div>

            <div
              data-testid="python-console-output"
              className="p-2 font-mono text-[13px] leading-6 min-h-[150px] space-y-0.5"
            >
              {pyOutputEntries.length === 0 ? (
                <div className="text-slate-400 font-sans text-xs py-4 text-center">
                  {pyError
                    ? 'Corrigez l’erreur ci-dessus puis relancez le script.'
                    : 'Utilisez print(...) dans main.py pour afficher un résultat ici.'}
                </div>
              ) : (
                pyOutputEntries.map((entry, i) => {
                  const active = isOutputEntryHighlighted(entry);
                  const clickable =
                    inspectionEnabled && entry.line > 0 && Boolean(onInspectPythonOutput);
                  const sourceTag =
                    entry.line > 0
                      ? entry.moduleFile !== 'main.py'
                        ? `${entry.moduleFile} · L${entry.line}`
                        : `L${entry.line}`
                      : null;

                  return (
                    <button
                      key={i}
                      type="button"
                      data-testid={`python-output-line-${i}`}
                      data-py-highlighted={active ? 'true' : 'false'}
                      onClick={() => {
                        if (clickable) onInspectPythonOutput?.(entry);
                      }}
                      disabled={!clickable}
                      title={
                        clickable && sourceTag
                          ? `Cliquer pour surligner et expliquer print() (${sourceTag})`
                          : undefined
                      }
                      className={`group w-full text-left px-2 py-1 rounded-md flex items-start gap-2.5 transition-colors ${
                        clickable ? 'cursor-pointer' : 'cursor-default'
                      } ${
                        active
                          ? 'bg-sky-500/25 ring-1 ring-sky-400/90'
                          : clickable
                          ? 'hover:bg-slate-800/90 hover:ring-1 hover:ring-sky-500/40'
                          : ''
                      }`}
                    >
                      <span
                        className={`select-none text-xs pt-0.5 tabular-nums shrink-0 ${
                          active ? 'text-sky-300 font-semibold' : 'text-slate-500'
                        }`}
                      >
                        {String(i + 1).padStart(2, '0')}
                      </span>
                      <span className="whitespace-pre-wrap break-words text-emerald-300 flex-1">
                        {entry.text}
                      </span>
                      {sourceTag && (
                        <span
                          className={`text-[11px] tabular-nums shrink-0 pt-0.5 transition-colors ${
                            active
                              ? 'text-sky-300 font-semibold'
                              : clickable
                              ? 'text-slate-500 group-hover:text-sky-300'
                              : 'text-slate-500'
                          }`}
                        >
                          {sourceTag}
                        </span>
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>

        {/* Final Variables Memory Preview */}
        <div className="h-[34%] min-h-[130px] max-h-[230px] border-t border-slate-200 flex flex-col bg-white shrink-0">
          <div className="px-4 py-2 border-b border-slate-100 bg-slate-50/70 flex items-center justify-between gap-2 shrink-0">
            <span className="text-xs font-semibold text-slate-900">
              Variables en fin d’exécution
            </span>
            <span className="text-xs text-slate-500 tabular-nums">
              {pyVars.length} {pyVars.length > 1 ? 'variables' : 'variable'}
            </span>
          </div>

          <div className="flex-1 overflow-y-auto ide-scroll p-2.5">
            {pyVars.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-500 text-center px-4">
                Les variables créées par votre script Python apparaissent ici.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg font-mono text-xs overflow-hidden">
                {pyVars.map((v) => {
                  const active = isPythonVarHighlighted(v.name);
                  const varClickable = inspectionEnabled && Boolean(onInspectPythonVariable);
                  return (
                    <button
                      key={`${v.scope}-${v.name}`}
                      type="button"
                      data-testid={`python-var-${v.name}`}
                      data-py-highlighted={active ? 'true' : 'false'}
                      disabled={!varClickable}
                      onClick={() => {
                        if (varClickable) onInspectPythonVariable?.(v);
                      }}
                      title={
                        varClickable
                          ? `Cliquer pour surligner et expliquer « ${v.name} » dans le code`
                          : undefined
                      }
                      className={`w-full text-left px-3 py-1.5 flex items-center justify-between gap-3 transition-colors ${
                        varClickable ? 'cursor-pointer' : 'cursor-default'
                      } ${
                        active
                          ? 'bg-blue-50 ring-1 ring-inset ring-blue-500/75'
                          : varClickable
                          ? 'hover:bg-blue-50/60'
                          : ''
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`font-semibold shrink-0 ${
                            active ? 'text-blue-700' : 'text-slate-900'
                          }`}
                        >
                          {v.name}
                        </span>
                        <span className="text-slate-400">=</span>
                        <span className="text-blue-700 truncate">{v.value}</span>
                      </div>
                      <span
                        className={`font-sans text-[11px] shrink-0 ${
                          active ? 'text-blue-700 font-medium' : 'text-slate-500'
                        }`}
                      >
                        {v.typeLabel}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </section>
    );
  }

  return (
    <section
      aria-label="Zone de visualisation du programme vivant"
      className="flex flex-col h-full bg-white border border-slate-200 rounded-xl overflow-hidden"
    >
      {/* Header */}
      <div className="px-4 py-2.5 border-b border-slate-200 flex items-center justify-between gap-2 bg-slate-50/70 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <Eye className="w-4 h-4 text-blue-600 shrink-0" aria-hidden="true" />
          <h2 className="text-sm font-semibold text-slate-900 truncate">
            Programme vivant
          </h2>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {/* Interagir vs Inspecter */}
          <div
            role="group"
            aria-label="Mode d’interaction avec l’aperçu"
            className="flex items-center gap-0.5 p-0.5 bg-slate-200/70 rounded-lg"
          >
            <button
              type="button"
              onClick={() => onToggleInspectOnly(false)}
              title="Interagir avec les boutons et aussi sélectionner leur code"
              className={`inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                !inspectOnlyMode
                  ? 'bg-white text-slate-900'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <MousePointer className="w-3 h-3" aria-hidden="true" />
              Interagir
            </button>
            <button
              type="button"
              disabled={!inspectionEnabled}
              onClick={() => {
                if (inspectionEnabled) onToggleInspectOnly(true);
              }}
              title={
                inspectionEnabled
                  ? 'Cibler un élément sans déclencher ses actions'
                  : 'Disponible uniquement dans l’onglet Inspecter'
              }
              className={`inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                !inspectionEnabled
                  ? 'text-slate-400 cursor-not-allowed opacity-60'
                  : inspectOnlyMode
                  ? 'bg-white text-slate-900 cursor-pointer'
                  : 'text-slate-600 hover:text-slate-900 cursor-pointer'
              }`}
            >
              <Crosshair className="w-3 h-3" aria-hidden="true" />
              Cibler
            </button>
          </div>

          <div
            role="group"
            aria-label="Taille de l’aperçu"
            className="hidden sm:flex items-center gap-0.5 p-0.5 bg-slate-200/70 rounded-lg"
          >
            <button
              type="button"
              onClick={() => setViewportMode('desktop')}
              aria-label="Aperçu bureau"
              title="Aperçu bureau"
              className={`p-1 rounded-md transition-colors cursor-pointer ${
                viewportMode === 'desktop'
                  ? 'bg-white text-slate-900'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Monitor className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setViewportMode('mobile')}
              aria-label="Aperçu mobile"
              title="Aperçu mobile (375 px)"
              className={`p-1 rounded-md transition-colors cursor-pointer ${
                viewportMode === 'mobile'
                  ? 'bg-white text-slate-900'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          <button
            type="button"
            onClick={onRefresh}
            aria-label="Actualiser le programme"
            title="Réinitialiser l’exécution"
            className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-200/60 rounded-md transition-colors cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Helper banner */}
      <div className="px-4 py-1.5 bg-slate-50 border-b border-slate-100 text-[11px] text-slate-500 shrink-0">
        {!inspectionEnabled
          ? 'Mode interactif : utilisez librement le programme (passez sur l’onglet Inspecter pour cibler et surligner le code).'
          : inspectOnlyMode
          ? 'Mode Cibler : cliquez n’importe quel élément visuel pour surligner son code sans exécuter son clic.'
          : 'Cliquez dans le programme pour interagir avec lui et surligner automatiquement le code correspondant.'}
      </div>

      {/* Live Preview Stage */}
      <div className="flex-1 min-h-[220px] bg-slate-100/70 p-2 flex justify-center overflow-auto">
        <div
          className={`h-full bg-white border border-slate-200 rounded-lg overflow-hidden transition-[width] duration-150 ${
            viewportMode === 'mobile' ? 'w-[375px] max-w-full' : 'w-full'
          }`}
        >
          <iframe
            ref={iframeRef}
            key={runNonce}
            title="Visualisation interactive du programme"
            data-testid="preview-iframe"
            sandbox="allow-scripts"
            srcDoc={srcDoc}
            className="w-full h-full border-0 bg-white"
          />
        </div>
      </div>

      {/* Console Sub-Pane */}
      <div className="h-[32%] min-h-[130px] max-h-[240px] border-t border-slate-200 flex flex-col bg-white shrink-0">
        <div className="px-4 py-2 border-b border-slate-100 bg-slate-50/70 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <Terminal className="w-3.5 h-3.5 text-slate-600 shrink-0" aria-hidden="true" />
            <h3 className="text-xs font-semibold text-slate-900">Console</h3>
            <span className="text-xs text-slate-500 tabular-nums">
              · {consoleLogs.length}{' '}
              {consoleLogs.length > 1 ? 'entrées' : 'entrée'}
              {errorCount > 0 ? ` · ${errorCount} erreur${errorCount > 1 ? 's' : ''}` : ''}
            </span>
          </div>

          <button
            type="button"
            onClick={onClearConsole}
            disabled={consoleLogs.length === 0}
            aria-label="Vider la console"
            className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-slate-600 hover:text-slate-900 disabled:opacity-40 disabled:pointer-events-none rounded transition-colors cursor-pointer"
          >
            <Trash2 className="w-3 h-3" aria-hidden="true" />
            Vider
          </button>
        </div>

        <div
          data-testid="console-output"
          className="flex-1 overflow-y-auto ide-scroll p-2.5 space-y-2 font-mono text-xs"
        >
          {translatedJsError && (
            <div className="font-sans">
              <ErrorExplainerCard
                error={translatedJsError}
                onJumpToLine={onJumpToCodeLine}
                onAskGemini={onAskGeminiError}
              />
            </div>
          )}

          {consoleLogs.length === 0 ? (
            <div className="h-full flex items-center justify-center text-center px-4 text-slate-500 font-sans">
              Les messages console.log() et événements s’affichent ici.
            </div>
          ) : (
            consoleLogs.map((entry) => {
              const isError = entry.level === 'error';
              const isWarn = entry.level === 'warn';
              const isInfo = entry.level === 'info';
              const isHighlighted =
                inspectionEnabled &&
                typeof entry.line === 'number' &&
                jsHighlightLineSet.has(entry.line);
              const clickable =
                inspectionEnabled &&
                typeof entry.line === 'number' &&
                entry.line > 0 &&
                Boolean(onInspectConsoleLine);

              const content = (
                <>
                  <span className="shrink-0 pt-0.5" aria-hidden="true">
                    {isError ? (
                      <XCircle className="w-3.5 h-3.5 text-red-600" />
                    ) : isWarn ? (
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                    ) : isInfo ? (
                      <Info className="w-3.5 h-3.5 text-blue-600" />
                    ) : (
                      <span className="text-slate-400 font-semibold">&gt;</span>
                    )}
                  </span>

                  <span className="flex-1 whitespace-pre-wrap break-words text-left">
                    {entry.message}
                  </span>

                  {entry.line ? (
                    <span
                      className={`text-[11px] tabular-nums shrink-0 font-semibold ${
                        isHighlighted ? 'text-blue-700' : 'text-slate-500'
                      }`}
                    >
                      L{entry.line}
                    </span>
                  ) : null}

                  <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                    {entry.timestamp}
                  </span>
                </>
              );

              const rowClass = `w-full px-2.5 py-1.5 rounded-md border flex items-start gap-2 transition-colors ${
                isHighlighted
                  ? 'bg-blue-50 border-blue-400 text-blue-950 ring-1 ring-blue-500/70'
                  : isError
                  ? 'bg-red-50 border-red-200 text-red-900'
                  : isWarn
                  ? 'bg-amber-50 border-amber-200 text-amber-900'
                  : 'bg-slate-50 border-slate-200/80 text-slate-800'
              } ${clickable ? 'cursor-pointer hover:border-blue-300 hover:bg-blue-50/50' : ''}`;

              if (clickable && entry.line) {
                return (
                  <button
                    key={entry.id}
                    type="button"
                    data-js-line={entry.line}
                    data-js-highlighted={isHighlighted ? 'true' : 'false'}
                    onClick={() => onInspectConsoleLine?.(entry.line!)}
                    title={`Cliquer pour surligner la ligne ${entry.line} dans script.js`}
                    className={rowClass}
                  >
                    {content}
                  </button>
                );
              }

              return (
                <div
                  key={entry.id}
                  data-js-highlighted={isHighlighted ? 'true' : 'false'}
                  className={rowClass}
                >
                  {content}
                </div>
              );
            })
          )}
        </div>
      </div>
    </section>
  );
}
