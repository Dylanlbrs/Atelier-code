import { useState } from 'react';
import {
  CheckCircle2,
  Eye,
  FileCode2,
  Lightbulb,
  Loader2,
  Pencil,
  Play,
  Plus,
  Shuffle,
  Sparkles,
  Trash2,
  Trophy,
  XCircle,
} from 'lucide-react';
import type {
  ChallengeCheckResult,
  CodeFiles,
  CodeLanguage,
  LearningChallenge,
  SampleProgram,
  WorkspaceMode,
} from '../types/studio';
import { requestGeminiChallenge } from '../utils/aiClient';
import { verifyChallenge } from '../utils/challengeVerifier';
import { generateProceduralChallenge } from '../utils/exerciseGenerator';

interface ChallengesPanelProps {
  currentProgram: SampleProgram;
  mode: WorkspaceMode;
  programs: SampleProgram[];
  challenges: LearningChallenge[];
  files: CodeFiles;
  completedChallengeIds: string[];
  onMarkChallengeComplete: (challengeId: string) => void;
  onSelectProgram: (programId: string) => void;
  onSwitchToEditMode: () => void;
  onApplySolution: (file: CodeLanguage, code: string, moduleFile?: string) => void;
  onAddGeneratedChallenge: (challenge: LearningChallenge, loadStarterCode?: boolean) => void;
  onDeleteGeneratedChallenge: (challengeId: string) => void;
  onOpenGenerateProgramModal: () => void;
}

function renderInlineCode(text: string) {
  const parts = text.split(/(`[^`]+`)/g);
  return parts.map((part, i) =>
    part.startsWith('`') && part.endsWith('`') ? (
      <code
        key={i}
        className="font-mono text-[11.5px] bg-slate-100 text-slate-900 px-1 py-0.5 rounded"
      >
        {part.slice(1, -1)}
      </code>
    ) : (
      <span key={i}>{part}</span>
    )
  );
}

export function ChallengesPanel({
  currentProgram,
  mode,
  programs,
  challenges,
  files,
  completedChallengeIds,
  onMarkChallengeComplete,
  onSelectProgram,
  onSwitchToEditMode,
  onApplySolution,
  onAddGeneratedChallenge,
  onDeleteGeneratedChallenge,
  onOpenGenerateProgramModal,
}: ChallengesPanelProps) {
  const programChallenges = challenges.filter(
    (c) => c.programId === currentProgram.id
  );
  const [selectedChallengeId, setSelectedChallengeId] = useState<string | null>(null);
  const [revealedHintsById, setRevealedHintsById] = useState<Record<string, number>>({});
  const [showSolutionById, setShowSolutionById] = useState<Record<string, boolean>>({});
  const [lastResultById, setLastResultById] = useState<Record<string, ChallengeCheckResult>>({});
  const [difficulty, setDifficulty] = useState<'Débutant' | 'Intermédiaire'>('Débutant');
  const [generatingGemini, setGeneratingGemini] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);

  const activeChallenge =
    programChallenges.find((c) => c.id === selectedChallengeId) ??
    programChallenges[0] ??
    null;

  const totalCompleted = completedChallengeIds.length;

  const handleVerify = (challenge: LearningChallenge) => {
    const result = verifyChallenge(challenge.id, files, challenge);
    setLastResultById((prev) => ({ ...prev, [challenge.id]: result }));
    if (result.passed) {
      onMarkChallengeComplete(challenge.id);
    }
  };

  const handleGenerateInstantChallenge = () => {
    setGenError(null);
    const targetLang: 'python' | 'js' = mode === 'script' ? 'js' : 'python';
    const fresh = generateProceduralChallenge({
      language: targetLang,
      topic: 'aleatoire',
      difficulty,
      programId: currentProgram.id,
    });
    onAddGeneratedChallenge(fresh, true);
    setSelectedChallengeId(fresh.id);
  };

  const handleGenerateGeminiChallenge = async () => {
    setGeneratingGemini(true);
    setGenError(null);
    try {
      const fresh = await requestGeminiChallenge({
        programId: currentProgram.id,
        mode,
        files,
        programTitle: currentProgram.title,
        difficulty,
        avoidTitles: programChallenges.map((c) => c.title),
      });
      onAddGeneratedChallenge(fresh, false);
      setSelectedChallengeId(fresh.id);
    } catch (err) {
      setGenError(
        err instanceof Error
          ? err.message
          : 'Impossible de générer un défi avec Gemini pour le moment.'
      );
    } finally {
      setGeneratingGemini(false);
    }
  };

  return (
    <div
      data-testid="challenges-panel"
      className="flex-1 min-h-0 flex flex-col overflow-hidden"
    >
      {/* Progress & Generator Header */}
      <div className="px-4 py-2.5 border-b border-slate-200 bg-slate-50/70 space-y-2 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
            <Trophy className="w-4 h-4 text-amber-600 shrink-0" aria-hidden="true" />
            <span>À toi de jouer · Défis</span>
          </div>
          <span className="text-xs font-semibold text-blue-700 tabular-nums">
            {totalCompleted} / {challenges.length} réussis
          </span>
        </div>

        {/* Compact Challenge Generator Strip */}
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <div className="flex items-center gap-1">
            <button
              type="button"
              data-testid="challenge-generate-instant-btn"
              onClick={handleGenerateInstantChallenge}
              title="Générer un nouveau défi aléatoire instantané avec son code de départ"
              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-800 bg-white border border-slate-200 hover:border-blue-300 hover:text-blue-700 rounded-md transition-colors cursor-pointer"
            >
              <Shuffle className="w-3 h-3" aria-hidden="true" />
              Nouveau défi
            </button>

            <button
              type="button"
              data-testid="challenge-generate-gemini-btn"
              disabled={generatingGemini}
              onClick={handleGenerateGeminiChallenge}
              title="Demander à Gemini un défi inédit basé sur le programme actuel"
              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-blue-700 bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-md transition-colors cursor-pointer disabled:opacity-60"
            >
              {generatingGemini ? (
                <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
              ) : (
                <Sparkles className="w-3 h-3" aria-hidden="true" />
              )}
              Défi Gemini
            </button>
          </div>

          <div
            role="group"
            aria-label="Difficulté des défis générés"
            className="flex items-center gap-0.5 p-0.5 bg-slate-200/70 rounded-md"
          >
            {(
              [
                { id: 'Débutant', short: 'Déb.' },
                { id: 'Intermédiaire', short: 'Int.' },
              ] as const
            ).map((lvl) => (
              <button
                key={lvl.id}
                type="button"
                onClick={() => setDifficulty(lvl.id)}
                className={`px-1.5 py-0.5 text-[10.5px] font-medium rounded transition-colors cursor-pointer ${
                  difficulty === lvl.id
                    ? 'bg-white text-slate-900'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {lvl.short}
              </button>
            ))}
          </div>
        </div>

        {genError && (
          <div className="rounded-md bg-red-50 border border-red-200 px-2.5 py-1.5 text-[11px] text-red-800">
            {genError}
          </div>
        )}
      </div>

      <div className="flex-1 overflow-y-auto ide-scroll p-4 space-y-4">
        {programChallenges.length === 0 ? (
          <div className="space-y-3">
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              Ce programme n’a pas encore de défi dédié. Cliquez sur{' '}
              <strong className="text-slate-800">Nouveau défi</strong> ou{' '}
              <strong className="text-slate-800">Défi Gemini</strong> ci-dessus, ou créez un programme complet :
            </p>
            <button
              type="button"
              onClick={onOpenGenerateProgramModal}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              Générer un nouveau programme
            </button>
            <ul className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
              {challenges.slice(0, 8).map((ch) => {
                const prog = programs.find((p) => p.id === ch.programId);
                const done = completedChallengeIds.includes(ch.id);
                return (
                  <li key={ch.id}>
                    <button
                      type="button"
                      onClick={() => {
                        onSelectProgram(ch.programId);
                        setSelectedChallengeId(ch.id);
                      }}
                      className="w-full text-left px-3 py-2.5 hover:bg-slate-50 transition-colors flex items-center justify-between gap-2 cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-900 truncate">
                          {ch.title}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">
                          {prog?.title ?? ch.programId}
                        </div>
                      </div>
                      {done ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 shrink-0">
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                          Réussi
                        </span>
                      ) : (
                        <span className="text-[11px] font-medium text-blue-700 shrink-0">
                          Ouvrir →
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ) : (
          <>
            {/* Challenge selector if multiple for current program */}
            {programChallenges.length > 1 && (
              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                {programChallenges.map((ch, idx) => {
                  const selected = activeChallenge?.id === ch.id;
                  const done = completedChallengeIds.includes(ch.id);
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => setSelectedChallengeId(ch.id)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        selected
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {done && (
                        <CheckCircle2
                          className={`w-3.5 h-3.5 ${
                            selected ? 'text-emerald-400' : 'text-emerald-600'
                          }`}
                          aria-hidden="true"
                        />
                      )}
                      <span>
                        {ch.source === 'gemini'
                          ? `IA ${idx + 1}`
                          : ch.source === 'procedural'
                          ? `Aléa. ${idx + 1}`
                          : `Défi ${idx + 1}`}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {activeChallenge && (
              <div className="space-y-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                    <span>
                      {activeChallenge.language === 'python'
                        ? `Python · ${activeChallenge.solutionModuleFile ?? 'main.py'}`
                        : activeChallenge.language === 'web'
                        ? 'Web · HTML / JS'
                        : 'JavaScript · script.js'}
                      {activeChallenge.source === 'gemini'
                        ? ' · Généré par Gemini'
                        : activeChallenge.source === 'procedural'
                        ? ' · Variante instantanée'
                        : ''}
                    </span>
                    <div className="flex items-center gap-2">
                      {completedChallengeIds.includes(activeChallenge.id) && (
                        <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                          Défi validé
                        </span>
                      )}
                      {activeChallenge.source && activeChallenge.source !== 'builtin' && (
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteGeneratedChallenge(activeChallenge.id);
                            setSelectedChallengeId(null);
                          }}
                          aria-label="Supprimer ce défi généré"
                          title="Supprimer ce défi généré"
                          className="p-1 text-slate-400 hover:text-red-600 rounded cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </div>

                  <h3 className="text-base font-bold text-slate-900">
                    {activeChallenge.title}
                  </h3>

                  <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                    {renderInlineCode(activeChallenge.objective)}
                  </p>
                </div>

                {/* Action buttons */}
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    data-testid="verify-challenge-btn"
                    onClick={() => handleVerify(activeChallenge)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5" aria-hidden="true" />
                    Vérifier ma solution
                  </button>

                  <button
                    type="button"
                    onClick={onSwitchToEditMode}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                    Modifier le code
                  </button>

                  {activeChallenge.starterCode && (
                    <button
                      type="button"
                      onClick={() =>
                        onApplySolution(
                          activeChallenge.solutionFile,
                          activeChallenge.starterCode!,
                          activeChallenge.solutionModuleFile
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium text-slate-600 bg-slate-50 border border-slate-200 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                    >
                      <FileCode2 className="w-3.5 h-3.5" aria-hidden="true" />
                      Code de départ
                    </button>
                  )}
                </div>

                {/* Verification Result */}
                {lastResultById[activeChallenge.id] && (
                  <div
                    data-testid="challenge-result"
                    className={`rounded-lg border p-3 space-y-2 text-xs ${
                      lastResultById[activeChallenge.id].passed
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                        : 'bg-amber-50 border-amber-200 text-amber-950'
                    }`}
                  >
                    <div className="flex items-start gap-2 font-semibold">
                      {lastResultById[activeChallenge.id].passed ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
                      ) : (
                        <XCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
                      )}
                      <span>{lastResultById[activeChallenge.id].summary}</span>
                    </div>

                    <ul className="space-y-1 pl-1">
                      {lastResultById[activeChallenge.id].checks.map((chk, idx) => (
                        <li key={idx} className="flex items-start gap-1.5">
                          {chk.passed ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
                          ) : (
                            <XCircle className="w-3.5 h-3.5 text-red-500 shrink-0 mt-0.5" aria-hidden="true" />
                          )}
                          <span>
                            {chk.label}
                            {chk.detail ? ` — ${chk.detail}` : ''}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Progressive Hints */}
                <div className="space-y-2 pt-2 border-t border-slate-100">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-700">
                      Besoin d’un coup de pouce ?
                    </span>
                    <div className="flex items-center gap-1.5">
                      {(revealedHintsById[activeChallenge.id] ?? 0) <
                        activeChallenge.hints.length && (
                        <button
                          type="button"
                          data-testid="reveal-hint-btn"
                          onClick={() =>
                            setRevealedHintsById((prev) => ({
                              ...prev,
                              [activeChallenge.id]: (prev[activeChallenge.id] ?? 0) + 1,
                            }))
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-md cursor-pointer"
                        >
                          <Lightbulb className="w-3.5 h-3.5" aria-hidden="true" />
                          Indice {(revealedHintsById[activeChallenge.id] ?? 0) + 1}
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() =>
                          setShowSolutionById((prev) => ({
                            ...prev,
                            [activeChallenge.id]: !prev[activeChallenge.id],
                          }))
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-600 bg-white hover:bg-slate-50 border border-slate-200 rounded-md cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                        {showSolutionById[activeChallenge.id] ? 'Masquer solution' : 'Solution'}
                      </button>
                    </div>
                  </div>

                  {activeChallenge.hints
                    .slice(0, revealedHintsById[activeChallenge.id] ?? 0)
                    .map((hint, idx) => (
                      <div
                        key={idx}
                        data-testid={`challenge-hint-${idx + 1}`}
                        className="rounded-lg border border-amber-200/80 bg-amber-50/50 px-3 py-2 text-xs text-slate-800 leading-relaxed"
                      >
                        <span className="font-semibold text-amber-800">
                          Indice {idx + 1} :{' '}
                        </span>
                        {renderInlineCode(hint)}
                      </div>
                    ))}

                  {showSolutionById[activeChallenge.id] && (
                    <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-700">
                          Exemple de solution
                        </span>
                        <button
                          type="button"
                          data-testid="apply-solution-btn"
                          onClick={() =>
                            onApplySolution(
                              activeChallenge.solutionFile,
                              activeChallenge.solutionSnippet,
                              activeChallenge.solutionModuleFile
                            )
                          }
                          className="px-2.5 py-1 text-[11px] font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-md cursor-pointer"
                        >
                          Appliquer dans l’éditeur
                        </button>
                      </div>
                      <pre className="rounded-md bg-slate-900 text-slate-100 p-2.5 font-mono text-[11.5px] leading-5 overflow-x-auto ide-scroll">
                        <code>{activeChallenge.solutionSnippet}</code>
                      </pre>
                    </div>
                  )}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
