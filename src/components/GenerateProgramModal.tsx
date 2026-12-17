import { useState } from 'react';
import { Loader2, Shuffle, Sparkles, X } from 'lucide-react';
import type { LearningChallenge, SampleProgram, WorkspaceMode } from '../types/studio';
import { requestGeminiProgram } from '../utils/aiClient';
import { generateProceduralProgram } from '../utils/exerciseGenerator';

interface GenerateProgramModalProps {
  open: boolean;
  defaultMode: WorkspaceMode;
  onClose: () => void;
  onProgramCreated: (program: SampleProgram, challenges: LearningChallenge[]) => void;
}

const IDEA_PRESETS: Record<WorkspaceMode, string[]> = {
  python: [
    'Convertisseur de devises (€ vers $)',
    'Calculateur de moyenne avec mentions',
    'Gestionnaire de budget mensuel',
    'Statistiques de scores d’équipe',
  ],
  script: [
    'Calculateur de remise commerciale',
    'Analyse de températures sur la semaine',
    'Compteur de points et bonus de jeu',
  ],
  web: [
    'Compteur d’objectifs quotidiens',
    'Convertisseur de température interactif',
    'Mini-carte de profil éditable',
  ],
};

export function GenerateProgramModal({
  open,
  defaultMode,
  onClose,
  onProgramCreated,
}: GenerateProgramModalProps) {
  const [mode, setMode] = useState<WorkspaceMode>(defaultMode);
  const [difficulty, setDifficulty] = useState<'Débutant' | 'Intermédiaire'>('Débutant');
  const [idea, setIdea] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleGenerateGemini = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = idea.trim();
    if (!cleaned) {
      setError('Indiquez un thème ou cliquez sur une idée proposée ci-dessous.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const { program, challenges } = await requestGeminiProgram({
        mode,
        difficulty,
        idea: cleaned,
      });
      onProgramCreated(program, challenges);
      setIdea('');
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Impossible de générer le programme pour le moment.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleGenerateInstant = () => {
    setError(null);
    const targetLang: 'python' | 'js' = mode === 'script' ? 'js' : 'python';
    const { program, challenges } = generateProceduralProgram({
      language: targetLang,
      difficulty,
    });
    onProgramCreated(program, challenges);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="generate-program-title"
      className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[1px] flex items-center justify-center p-4"
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg shadow-xl overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-blue-600 shrink-0" aria-hidden="true" />
            <h2
              id="generate-program-title"
              className="text-base font-bold text-slate-900"
            >
              Générer un nouveau programme
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer la fenêtre de génération"
            className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleGenerateGemini} className="p-5 space-y-4">
          {/* Mode + Difficulty selectors */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <span className="block text-xs font-semibold text-slate-700">Langage</span>
              <div
                role="group"
                aria-label="Choisir le langage du programme"
                className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-lg"
              >
                {(
                  [
                    { id: 'python', label: 'Python' },
                    { id: 'script', label: 'JS' },
                    { id: 'web', label: 'Web' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setMode(item.id);
                      setError(null);
                    }}
                    className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                      mode === item.id
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="block text-xs font-semibold text-slate-700">Niveau</span>
              <div
                role="group"
                aria-label="Choisir le niveau de difficulté"
                className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-lg"
              >
                {(['Débutant', 'Intermédiaire'] as const).map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => setDifficulty(lvl)}
                    className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                      difficulty === lvl
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {lvl}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Idea input */}
          <div className="space-y-1.5">
            <label
              htmlFor="program-idea-input"
              className="block text-xs font-semibold text-slate-700"
            >
              Thème ou idée de programme (pour Gemini)
            </label>
            <input
              id="program-idea-input"
              type="text"
              value={idea}
              onChange={(e) => {
                setIdea(e.target.value);
                setError(null);
              }}
              placeholder="Ex. Un calculateur de pourboire, un jeu du juste prix..."
              className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
            />
          </div>

          {/* Preset suggestions */}
          <div className="space-y-1.5">
            <span className="block text-[11px] font-medium text-slate-500">
              Idées rapides :
            </span>
            <div className="flex flex-wrap gap-1.5">
              {IDEA_PRESETS[mode].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => {
                    setIdea(preset);
                    setError(null);
                  }}
                  className="px-2.5 py-1 text-xs text-slate-700 bg-slate-100 hover:bg-blue-50 hover:text-blue-700 rounded-md transition-colors cursor-pointer"
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          {error && (
            <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-800">
              {error}
            </div>
          )}

          {/* Actions */}
          <div className="pt-2 border-t border-slate-100 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2">
            <button
              type="button"
              data-testid="generate-instant-program-btn"
              disabled={loading}
              onClick={handleGenerateInstant}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
            >
              <Shuffle className="w-3.5 h-3.5" aria-hidden="true" />
              Aléatoire instantané ({mode === 'script' ? 'JS' : 'Python'})
            </button>

            <button
              type="submit"
              data-testid="generate-gemini-program-btn"
              disabled={loading}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors cursor-pointer disabled:opacity-60"
            >
              {loading ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  Génération en cours…
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                  Générer avec Gemini
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
