import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Code2, Link2, MousePointerClick, Pencil, Play, Plus, RotateCcw, Save, X } from 'lucide-react';
import type {
  CodeFiles,
  CodeLanguage,
  CodeLineSegment,
  ProgramAnalysis,
  ProgramSymbol,
  SelectionScope,
  WorkspaceMode,
} from '../types/studio';
import { tokenizeLine, type SyntaxToken } from '../utils/codeRunner';
import { computeCodeZoneLines } from '../utils/visualCodeBridge';

interface CodeExplorerPaneProps {
  programId?: string;
  mode: WorkspaceMode;
  activeFile: CodeLanguage;
  activePythonFile: string;
  files: CodeFiles;
  analysis: ProgramAnalysis;
  selectedSymbol: ProgramSymbol | null;
  selectionScope: SelectionScope;
  selectedTokenPos: {
    file: CodeLanguage;
    moduleFile?: string;
    line: number;
    segIndex: number;
  } | null;
  focusedLine: { file: CodeLanguage; moduleFile?: string; line: number } | null;
  activeStepLine?: number | null;
  errorLine?: number | null;
  codeInteractionMode: 'explore' | 'edit';
  inspectionEnabled: boolean;
  syncVisualHighlight: boolean;
  autoRun: boolean;
  onChangeCodeInteractionMode: (m: 'explore' | 'edit') => void;
  onToggleSyncVisualHighlight: () => void;
  onChangeMode: (mode: WorkspaceMode) => void;
  onSelectFile: (file: CodeLanguage) => void;
  onSelectPythonFile: (fileName: string) => void;
  onChangeCode: (file: CodeLanguage, value: string) => void;
  onChangePythonModule: (fileName: string, value: string) => void;
  onAddPythonModule: (fileName: string) => void;
  onDeletePythonModule: (fileName: string) => void;
  onSelectLineSymbol: (
    symbolId: string,
    file: CodeLanguage,
    line: number,
    moduleFile?: string
  ) => void;
  onSelectTokenSymbol: (
    symbolId: string,
    file: CodeLanguage,
    line: number,
    segIndex: number,
    moduleFile?: string
  ) => void;
  onToggleAutoRun: () => void;
  onRun: () => void;
  onReset: () => void;
  onOpenSaveModal: () => void;
}

const TOKEN_CLASSES: Record<SyntaxToken['type'], string> = {
  comment: 'text-slate-400 italic',
  tag: 'text-sky-300',
  attr: 'text-emerald-300',
  string: 'text-amber-300',
  keyword: 'text-violet-300 font-medium',
  number: 'text-orange-300',
  property: 'text-sky-300',
  punctuation: 'text-slate-400',
  plain: 'text-slate-100',
};

const FILE_TABS: { id: CodeLanguage; label: string }[] = [
  { id: 'html', label: 'index.html' },
  { id: 'css', label: 'style.css' },
  { id: 'js', label: 'script.js' },
];

export function CodeExplorerPane({
  programId = '',
  mode,
  activeFile,
  activePythonFile,
  files,
  analysis,
  selectedSymbol,
  selectionScope,
  selectedTokenPos,
  focusedLine,
  activeStepLine,
  errorLine,
  codeInteractionMode,
  inspectionEnabled,
  syncVisualHighlight,
  autoRun,
  onChangeCodeInteractionMode,
  onToggleSyncVisualHighlight,
  onChangeMode,
  onSelectFile,
  onSelectPythonFile,
  onChangeCode,
  onChangePythonModule,
  onAddPythonModule,
  onDeletePythonModule,
  onSelectLineSymbol,
  onSelectTokenSymbol,
  onToggleAutoRun,
  onRun,
  onReset,
  onOpenSaveModal,
}: CodeExplorerPaneProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const overlayRef = useRef<HTMLPreElement>(null);
  const gutterRef = useRef<HTMLDivElement>(null);
  const explorerContainerRef = useRef<HTMLDivElement>(null);
  const scrollPositionsRef = useRef<Record<string, { top: number; left: number }>>({});
  const prevFocusedLineRef = useRef<{
    file: CodeLanguage;
    moduleFile?: string;
    line: number;
  } | null>(null);

  const [addingPyFile, setAddingPyFile] = useState(false);
  const [newPyFileName, setNewPyFileName] = useState('');

  const effectiveFile: CodeLanguage =
    mode === 'python' ? 'python' : mode === 'script' ? 'js' : activeFile;

  const pythonTabNames = useMemo(() => {
    const extras = Object.keys(files.pythonModules ?? {}).filter((k) => k !== 'main.py');
    return ['main.py', ...extras];
  }, [files.pythonModules]);

  const currentPyFile =
    effectiveFile === 'python' && pythonTabNames.includes(activePythonFile)
      ? activePythonFile
      : 'main.py';

  const code =
    effectiveFile === 'python' && currentPyFile !== 'main.py'
      ? files.pythonModules?.[currentPyFile] ?? ''
      : files[effectiveFile] ?? '';
  const lines = useMemo(() => code.split('\n'), [code]);

  const updateCurrentCode = (nextValue: string) => {
    if (effectiveFile === 'python' && currentPyFile !== 'main.py') {
      onChangePythonModule(currentPyFile, nextValue);
    } else {
      onChangeCode(effectiveFile, nextValue);
    }
  };

  // Highlight the full concerned zone ONLY when in Inspecter mode
  const codeZone = useMemo(() => {
    if (!inspectionEnabled) {
      return {
        primaryLines: new Set<number>(),
        zoneLines: new Set<number>(),
        startLine: 0,
        endLine: 0,
      };
    }
    return computeCodeZoneLines(
      code,
      effectiveFile,
      currentPyFile,
      selectedSymbol,
      focusedLine
    );
  }, [inspectionEnabled, code, effectiveFile, currentPyFile, selectedSymbol, focusedLine]);

  const primaryMatchLines = codeZone.primaryLines;
  const zoneLines = codeZone.zoneLines;
  const highlightedLines = useMemo(() => {
    const merged = new Set<number>(primaryMatchLines);
    zoneLines.forEach((ln) => merged.add(ln));
    return merged;
  }, [primaryMatchLines, zoneLines]);

  const zoneRangeLabel =
    codeZone.startLine > 0
      ? codeZone.endLine > codeZone.startLine
        ? `Zone L${codeZone.startLine}–L${codeZone.endLine}`
        : `Ligne ${codeZone.startLine}`
      : null;

  // Count occurrences per file tab for the selected symbol
  const fileOccurrenceCounts = useMemo(() => {
    const counts: Record<CodeLanguage, number> = {
      html: 0,
      css: 0,
      js: 0,
      python: 0,
    };
    if (!selectedSymbol) return counts;
    selectedSymbol.occurrences.forEach((o) => {
      counts[o.file] = (counts[o.file] || 0) + 1;
    });
    return counts;
  }, [selectedSymbol]);

  const pyModuleOccurrenceCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    if (!selectedSymbol) return counts;
    selectedSymbol.occurrences.forEach((o) => {
      if (o.file === 'python') {
        const mod = o.moduleFile ?? 'main.py';
        counts[mod] = (counts[mod] || 0) + 1;
      }
    });
    return counts;
  }, [selectedSymbol]);

  const lineSegments: CodeLineSegment[][] = useMemo(() => {
    if (effectiveFile === 'python') {
      return (
        analysis.pythonModuleSegments?.[currentPyFile] ??
        (currentPyFile === 'main.py' ? analysis.fileSegments.python : undefined) ??
        lines.map((line) =>
          tokenizeLine(line, 'python').map((tok) => ({
            text: tok.text,
            tokenType: tok.type,
          }))
        )
      );
    }
    return (
      analysis.fileSegments[effectiveFile] ??
      lines.map((line) =>
        tokenizeLine(line, effectiveFile).map((tok) => ({
          text: tok.text,
          tokenType: tok.type,
        }))
      )
    );
  }, [analysis.fileSegments, analysis.pythonModuleSegments, effectiveFile, currentPyFile, lines]);

  const fileScrollKey = `${programId}:${mode}:${effectiveFile}:${currentPyFile}`;

  // Restore saved scroll position synchronously whenever switching explore/edit, toggling inspection, or changing file tab
  useLayoutEffect(() => {
    const saved = scrollPositionsRef.current[fileScrollKey] ?? { top: 0, left: 0 };
    if (codeInteractionMode === 'explore' && explorerContainerRef.current) {
      explorerContainerRef.current.scrollTop = saved.top;
      explorerContainerRef.current.scrollLeft = saved.left;
    } else if (codeInteractionMode === 'edit' && textareaRef.current) {
      textareaRef.current.scrollTop = saved.top;
      textareaRef.current.scrollLeft = saved.left;
      if (overlayRef.current) {
        overlayRef.current.scrollTop = saved.top;
        overlayRef.current.scrollLeft = saved.left;
      }
      if (gutterRef.current) {
        gutterRef.current.scrollTop = saved.top;
      }
    }
  }, [codeInteractionMode, inspectionEnabled, fileScrollKey]);

  // Scroll to focused line ONLY when focusedLine explicitly changes to a new target
  useEffect(() => {
    if (focusedLine === prevFocusedLineRef.current) return;
    prevFocusedLineRef.current = focusedLine;

    if (!focusedLine || focusedLine.file !== effectiveFile) return;
    if (
      effectiveFile === 'python' &&
      focusedLine.moduleFile &&
      focusedLine.moduleFile !== currentPyFile
    ) {
      return;
    }
    const lineIndex = Math.max(0, focusedLine.line - 1);
    if (codeInteractionMode === 'explore' && explorerContainerRef.current) {
      const container = explorerContainerRef.current;
      const targetRow = container.querySelector<HTMLElement>(
        `[data-line-number="${focusedLine.line}"]`
      );
      if (targetRow) {
        const containerRect = container.getBoundingClientRect();
        const rowRect = targetRow.getBoundingClientRect();
        const isOutOfView =
          rowRect.top < containerRect.top + 24 ||
          rowRect.bottom > containerRect.bottom - 48;
        if (isOutOfView && typeof targetRow.scrollIntoView === 'function') {
          targetRow.scrollIntoView({ block: 'center', behavior: 'auto' });
          scrollPositionsRef.current[fileScrollKey] = {
            top: container.scrollTop,
            left: container.scrollLeft,
          };
        }
      }
    } else if (textareaRef.current) {
      const targetTop = Math.max(0, lineIndex * 24 - 72);
      textareaRef.current.scrollTop = targetTop;
      if (overlayRef.current) overlayRef.current.scrollTop = targetTop;
      if (gutterRef.current) gutterRef.current.scrollTop = targetTop;
      scrollPositionsRef.current[fileScrollKey] = {
        top: targetTop,
        left: textareaRef.current.scrollLeft,
      };
    }
  }, [focusedLine, effectiveFile, currentPyFile, codeInteractionMode, fileScrollKey]);

  const handleExplorerScroll = () => {
    const el = explorerContainerRef.current;
    if (!el) return;
    scrollPositionsRef.current[fileScrollKey] = {
      top: el.scrollTop,
      left: el.scrollLeft,
    };
  };

  const syncScroll = () => {
    const ta = textareaRef.current;
    if (!ta) return;
    scrollPositionsRef.current[fileScrollKey] = {
      top: ta.scrollTop,
      left: ta.scrollLeft,
    };
    if (overlayRef.current) {
      overlayRef.current.scrollTop = ta.scrollTop;
      overlayRef.current.scrollLeft = ta.scrollLeft;
    }
    if (gutterRef.current) {
      gutterRef.current.scrollTop = ta.scrollTop;
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      onRun();
      return;
    }
    if (e.key === 'Tab') {
      e.preventDefault();
      const ta = e.currentTarget;
      const start = ta.selectionStart;
      const end = ta.selectionEnd;
      const indentStr = effectiveFile === 'python' ? '    ' : '  ';
      const updated = code.slice(0, start) + indentStr + code.slice(end);
      updateCurrentCode(updated);
      requestAnimationFrame(() => {
        if (textareaRef.current) {
          textareaRef.current.selectionStart = start + indentStr.length;
          textareaRef.current.selectionEnd = start + indentStr.length;
        }
      });
    }
  };

  const handleCommitNewPyFile = () => {
    const cleaned = newPyFileName.trim();
    if (cleaned) {
      onAddPythonModule(cleaned);
    }
    setNewPyFileName('');
    setAddingPyFile(false);
  };

  return (
    <section
      aria-label="Zone de code interactive"
      className="flex flex-col h-full bg-white border border-slate-200 rounded-xl overflow-hidden"
    >
      {/* Zone Header */}
      <div className="px-3 py-2.5 border-b border-slate-200 flex items-center justify-between gap-2 bg-slate-50/70 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <Code2 className="w-4 h-4 text-blue-600 shrink-0" aria-hidden="true" />
          <h2 className="text-sm font-semibold text-slate-900 truncate">
            Code
          </h2>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {/* Liaison Code → Visuel toggle */}
          <button
            type="button"
            data-testid="toggle-visual-sync"
            aria-pressed={inspectionEnabled && syncVisualHighlight}
            disabled={!inspectionEnabled}
            onClick={onToggleSyncVisualHighlight}
            title={
              !inspectionEnabled
                ? 'Disponible uniquement dans l’onglet Inspecter'
                : syncVisualHighlight
                ? 'Liaison Code → Visuel activée : cliquer le code surligne l’élément visuel correspondant'
                : 'Liaison Code → Visuel désactivée : cliquer pour surligner le visuel depuis le code'
            }
            className={`inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 ${
              !inspectionEnabled
                ? 'bg-slate-50 text-slate-400 border-slate-200 cursor-not-allowed opacity-60'
                : syncVisualHighlight
                ? 'bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-100 cursor-pointer'
                : 'bg-white text-slate-500 border-slate-200 hover:bg-slate-50 hover:text-slate-800 cursor-pointer'
            }`}
          >
            <Link2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Visuel</span>
          </button>

          {/* Inspecter vs Éditer switch */}
          <div
            role="group"
            aria-label="Mode du panneau de code"
            className="flex items-center gap-0.5 p-0.5 bg-slate-200/70 rounded-lg shrink-0"
          >
            <button
              type="button"
              onClick={() => onChangeCodeInteractionMode('explore')}
              className={`inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                codeInteractionMode === 'explore'
                  ? 'bg-white text-slate-900'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <MousePointerClick className="w-3.5 h-3.5" aria-hidden="true" />
              Cliquer
            </button>
            <button
              type="button"
              onClick={() => onChangeCodeInteractionMode('edit')}
              className={`inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                codeInteractionMode === 'edit'
                  ? 'bg-white text-slate-900'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
              Éditer
            </button>
          </div>

          <button
            type="button"
            onClick={onOpenSaveModal}
            aria-label="Enregistrer ou ouvrir un script"
            title="Enregistrer ou ouvrir un script"
            className="inline-flex items-center justify-center p-1.5 text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-md transition-colors shrink-0 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onReset}
            aria-label="Réinitialiser le code"
            title="Réinitialiser ce programme"
            className="inline-flex items-center justify-center p-1.5 text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-md transition-colors shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* File Tabs & Run */}
      <div className="px-3 py-2 border-b border-slate-200 bg-white flex items-center justify-between gap-2 shrink-0">
        <div
          role="tablist"
          aria-label="Fichiers du projet"
          className="flex items-center flex-wrap gap-1 min-w-0"
        >
          {mode === 'web' ? (
            FILE_TABS.map((tab) => {
              const selected = effectiveFile === tab.id;
              const occCount = inspectionEnabled ? fileOccurrenceCounts[tab.id] : 0;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => onSelectFile(tab.id)}
                  className={`px-1.5 sm:px-2 py-1 text-xs font-mono rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1 ${
                    selected
                      ? 'bg-slate-900 text-white font-medium'
                      : occCount > 0
                      ? 'bg-blue-50 text-blue-800 hover:bg-blue-100'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <span>{tab.label}</span>
                  {occCount > 0 && (
                    <span
                      className={`tabular-nums text-[11px] ${
                        selected ? 'text-sky-300' : 'text-blue-700 font-semibold'
                      }`}
                    >
                      ·{occCount}
                    </span>
                  )}
                </button>
              );
            })
          ) : mode === 'python' ? (
            <>
              {pythonTabNames.map((pyFile) => {
                const selected = currentPyFile === pyFile;
                const occCount = inspectionEnabled ? (pyModuleOccurrenceCounts[pyFile] ?? 0) : 0;
                const canDelete = pyFile !== 'main.py';
                return (
                  <div
                    key={pyFile}
                    className={`inline-flex items-center rounded-md transition-colors shrink-0 ${
                      selected
                        ? 'bg-slate-900 text-white font-medium'
                        : occCount > 0
                        ? 'bg-blue-50 text-blue-800 hover:bg-blue-100'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      data-testid={`py-tab-${pyFile}`}
                      onClick={() => onSelectPythonFile(pyFile)}
                      className="px-2 py-1 text-xs font-mono whitespace-nowrap cursor-pointer flex items-center gap-1"
                    >
                      <span>{pyFile}</span>
                      {occCount > 0 && (
                        <span
                          className={`tabular-nums text-[11px] ${
                            selected ? 'text-sky-300' : 'text-blue-700 font-semibold'
                          }`}
                        >
                          ·{occCount}
                        </span>
                      )}
                    </button>
                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => onDeletePythonModule(pyFile)}
                        aria-label={`Supprimer ${pyFile}`}
                        title={`Supprimer ${pyFile}`}
                        className={`pr-1.5 py-1 cursor-pointer ${
                          selected
                            ? 'text-slate-400 hover:text-red-300'
                            : 'text-slate-400 hover:text-red-600'
                        }`}
                      >
                        <X className="w-3 h-3" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                );
              })}

              {addingPyFile ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleCommitNewPyFile();
                  }}
                  className="inline-flex items-center gap-1 shrink-0"
                >
                  <input
                    type="text"
                    autoFocus
                    data-testid="new-python-module-input"
                    value={newPyFileName}
                    onChange={(e) => setNewPyFileName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') {
                        setAddingPyFile(false);
                        setNewPyFileName('');
                      }
                    }}
                    placeholder="utils.py"
                    className="w-24 px-1.5 py-0.5 text-xs font-mono border border-blue-400 rounded focus:outline-none text-slate-900 bg-white"
                  />
                  <button
                    type="submit"
                    data-testid="confirm-python-module-btn"
                    className="px-1.5 py-0.5 text-[11px] font-semibold bg-blue-600 text-white rounded hover:bg-blue-700 cursor-pointer"
                  >
                    OK
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAddingPyFile(false);
                      setNewPyFileName('');
                    }}
                    aria-label="Annuler"
                    className="p-0.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    <X className="w-3 h-3" aria-hidden="true" />
                  </button>
                </form>
              ) : (
                <button
                  type="button"
                  data-testid="add-python-module-btn"
                  onClick={() => setAddingPyFile(true)}
                  title="Créer un nouveau module Python (.py)"
                  aria-label="Ajouter un fichier Python"
                  className="inline-flex items-center justify-center p-1 text-slate-500 hover:text-blue-700 hover:bg-blue-50 rounded-md transition-colors shrink-0 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
            </>
          ) : (
            <span className="px-2.5 py-1 text-xs font-mono rounded-md bg-slate-900 text-white font-medium whitespace-nowrap">
              script.js
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={onRun}
          aria-label="Exécuter le code"
          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Play className="w-3.5 h-3.5" aria-hidden="true" />
          Exécuter
        </button>
      </div>

      {/* Interactive Explore View OR Editable Code View */}
      {codeInteractionMode === 'explore' ? (
        <div className="flex-1 min-h-0 flex flex-col bg-slate-900 text-slate-100 overflow-hidden">
          <div className="px-3 py-1.5 border-b border-slate-800 bg-slate-950/70 text-[11px] text-slate-400 flex items-center justify-between gap-2 shrink-0">
            <span className="truncate">
              {inspectionEnabled
                ? '1 clic : zone & visuel · Double-clic : mot précis'
                : 'Sélection active uniquement en mode Inspecter · passez en Éditer pour modifier'}
            </span>
            {inspectionEnabled && zoneRangeLabel && (
              <span
                data-testid="code-zone-indicator"
                className="font-mono text-[11px] text-sky-300 font-semibold whitespace-nowrap shrink-0"
              >
                {zoneRangeLabel}
              </span>
            )}
          </div>

          <div
            ref={explorerContainerRef}
            data-testid="interactive-code-view"
            onScroll={handleExplorerScroll}
            className="flex-1 overflow-auto ide-scroll [overflow-anchor:none] font-mono text-[13px] leading-6 py-2"
          >
            {lineSegments.map((segments, idx) => {
              const lineNum = idx + 1;
              const isStepLine =
                activeStepLine === lineNum &&
                (effectiveFile !== 'python' || currentPyFile === 'main.py');
              const isErrLine =
                errorLine === lineNum &&
                (effectiveFile !== 'python' || currentPyFile === 'main.py');
              const isFocusedExact =
                inspectionEnabled &&
                focusedLine?.file === effectiveFile &&
                (effectiveFile !== 'python' ||
                  (focusedLine.moduleFile ?? 'main.py') === currentPyFile) &&
                focusedLine.line === lineNum;
              const isPrimary = inspectionEnabled && primaryMatchLines.has(lineNum);
              const isInZone = inspectionEnabled && zoneLines.has(lineNum);
              const isZoneHighlighted = isFocusedExact || isPrimary || isInZone;

              return (
                <div
                  key={lineNum}
                  data-line-number={lineNum}
                  data-highlighted={isZoneHighlighted ? 'true' : 'false'}
                  data-zone-highlighted={isInZone ? 'true' : 'false'}
                  data-step-active={isStepLine ? 'true' : 'false'}
                  className={`flex items-stretch min-w-max transition-colors ${
                    isErrLine
                      ? 'bg-red-500/25 border-l-2 border-red-400'
                      : isStepLine
                      ? 'bg-amber-400/25 border-l-2 border-amber-400'
                      : isFocusedExact
                      ? selectionScope === 'token'
                        ? 'bg-blue-500/20 border-l-2 border-sky-400'
                        : 'bg-blue-500/32 border-l-2 border-sky-400'
                      : isPrimary
                      ? 'bg-blue-500/24 border-l-2 border-sky-400/90'
                      : isInZone
                      ? 'bg-blue-500/16 border-l-2 border-sky-400/70'
                      : inspectionEnabled
                      ? 'border-l-2 border-transparent hover:bg-slate-800/60'
                      : 'border-l-2 border-transparent'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`w-11 pr-2.5 pl-1.5 text-right select-none tabular-nums shrink-0 border-r ${
                      isErrLine
                        ? 'bg-red-950/90 border-red-500/60 text-red-300 font-semibold'
                        : isStepLine
                        ? 'bg-amber-950/90 border-amber-400/60 text-amber-300 font-semibold'
                        : isFocusedExact
                        ? 'bg-blue-900/90 border-sky-400/70 text-sky-200 font-bold'
                        : isPrimary || isInZone
                        ? 'bg-blue-950/80 border-sky-500/50 text-sky-300 font-semibold'
                        : 'bg-slate-950/50 border-slate-800 text-slate-500'
                    }`}
                  >
                    {isStepLine ? `▶${lineNum}` : lineNum}
                  </span>

                  <div className="px-3 whitespace-pre flex-1">
                    {segments.length === 0 || (segments.length === 1 && segments[0].text === '') ? (
                      <span> </span>
                    ) : (
                      segments.map((seg, sIdx) => {
                        const cls = TOKEN_CLASSES[seg.tokenType];
                        if (seg.symbolId && inspectionEnabled) {
                          const isDirectSelected =
                            selectionScope === 'token' &&
                            (selectedTokenPos
                              ? selectedTokenPos.file === effectiveFile &&
                                (effectiveFile !== 'python' ||
                                  (selectedTokenPos.moduleFile ?? 'main.py') === currentPyFile) &&
                                selectedTokenPos.line === lineNum &&
                                selectedTokenPos.segIndex === sIdx
                              : selectedSymbol?.id === seg.symbolId);
                          return (
                            <button
                              key={sIdx}
                              type="button"
                              onClick={() =>
                                onSelectLineSymbol(
                                  seg.lineSymbolId ?? seg.symbolId!,
                                  effectiveFile,
                                  lineNum,
                                  effectiveFile === 'python' ? currentPyFile : undefined
                                )
                              }
                              onDoubleClick={(e) => {
                                e.stopPropagation();
                                onSelectTokenSymbol(
                                  seg.symbolId!,
                                  effectiveFile,
                                  lineNum,
                                  sIdx,
                                  effectiveFile === 'python' ? currentPyFile : undefined
                                );
                              }}
                              data-symbol-id={seg.symbolId}
                              data-line-symbol-id={seg.lineSymbolId ?? seg.symbolId}
                              data-highlighted-token={isDirectSelected ? 'true' : 'false'}
                              className={`inline font-mono text-[13px] leading-6 rounded px-0.5 -mx-0.5 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-sky-400 ${cls} ${
                                isDirectSelected
                                  ? 'bg-blue-500/45 ring-1 ring-sky-300 text-white'
                                  : 'hover:bg-slate-700/90 hover:underline decoration-slate-400 underline-offset-2'
                              }`}
                            >
                              {seg.text}
                            </button>
                          );
                        }
                        return (
                          <span key={sIdx} className={cls}>
                            {seg.text}
                          </span>
                        );
                      })
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="relative flex-1 bg-slate-900 text-slate-100 overflow-hidden flex min-h-[240px]">
          <div
            ref={gutterRef}
            aria-hidden="true"
            className="w-10 py-3 pr-2.5 pl-2 bg-slate-950/60 border-r border-slate-800 text-right font-mono text-[13px] leading-6 text-slate-500 select-none overflow-hidden tabular-nums shrink-0"
          >
            {lines.map((_, idx) => {
              const ln = idx + 1;
              const active = highlightedLines.has(ln);
              return (
                <div
                  key={idx}
                  className={active ? 'text-sky-300 font-semibold' : undefined}
                >
                  {ln}
                </div>
              );
            })}
          </div>

          <div className="relative flex-1 overflow-hidden">
            <pre
              ref={overlayRef}
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 m-0 py-3 px-3 font-mono text-[13px] leading-6 whitespace-pre overflow-hidden"
            >
              {lines.map((line, idx) => {
                const ln = idx + 1;
                const isPrimary = primaryMatchLines.has(ln);
                const isInZone = zoneLines.has(ln);
                const tokens = tokenizeLine(line, effectiveFile);
                return (
                  <div
                    key={idx}
                    className={`min-h-6 -mx-3 px-3 border-l-2 ${
                      isPrimary
                        ? 'bg-blue-500/28 border-sky-400'
                        : isInZone
                        ? 'bg-blue-500/16 border-sky-400/65'
                        : 'border-transparent'
                    }`}
                  >
                    {tokens.map((tok, tIdx) => (
                      <span key={tIdx} className={TOKEN_CLASSES[tok.type]}>
                        {tok.text}
                      </span>
                    ))}
                  </div>
                );
              })}
            </pre>

            <textarea
              ref={textareaRef}
              aria-label={`Éditeur de code ${effectiveFile === 'python' ? currentPyFile : effectiveFile}`}
              data-testid="code-editor-textarea"
              value={code}
              onChange={(e) => updateCurrentCode(e.target.value)}
              onScroll={syncScroll}
              onKeyDown={handleKeyDown}
              spellCheck={false}
              autoCapitalize="off"
              autoComplete="off"
              autoCorrect="off"
              wrap="off"
              className="code-input relative z-10 w-full h-full m-0 py-3 px-3 bg-transparent text-transparent caret-white font-mono text-[13px] leading-6 resize-none focus:outline-none overflow-auto ide-scroll whitespace-pre"
            />
          </div>
        </div>
      )}

      {/* Footer */}
      <div className="px-3 py-2 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-2 text-xs text-slate-600 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <div
            role="group"
            aria-label="Type de projet"
            className="flex items-center gap-0.5 p-0.5 bg-slate-200/70 rounded-md shrink-0"
          >
            <button
              type="button"
              onClick={() => onChangeMode('python')}
              className={`px-2 py-0.5 text-[11px] font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                mode === 'python'
                  ? 'bg-white text-slate-900'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Python
            </button>
            <button
              type="button"
              onClick={() => onChangeMode('web')}
              className={`px-2 py-0.5 text-[11px] font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                mode === 'web'
                  ? 'bg-white text-slate-900'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Web
            </button>
            <button
              type="button"
              onClick={() => onChangeMode('script')}
              className={`px-2 py-0.5 text-[11px] font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                mode === 'script'
                  ? 'bg-white text-slate-900'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              JS
            </button>
          </div>
          <span className="tabular-nums text-slate-500 whitespace-nowrap">
            {lines.length} lignes
          </span>
        </div>

        <label className="inline-flex items-center gap-1.5 cursor-pointer select-none whitespace-nowrap shrink-0">
          <input
            type="checkbox"
            checked={autoRun}
            onChange={onToggleAutoRun}
            className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
          />
          <span>Auto</span>
        </label>
      </div>
    </section>
  );
}
