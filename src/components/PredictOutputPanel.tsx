import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Brain,
  CheckCircle2,
  FlaskConical,
  Loader2,
  RotateCcw,
  ShieldCheck,
  Shuffle,
  SlidersHorizontal,
  Sparkles,
  XCircle,
} from 'lucide-react';
import type { GeneratorTopic, PredictionQuestion } from '../types/studio';
import { requestGeminiPredictions } from '../utils/aiClient';
import {
  GENERATOR_TOPICS,
  generateProceduralPredictions,
} from '../utils/exerciseGenerator';

interface PredictOutputPanelProps {
  questions: PredictionQuestion[];
  answeredResults: Record<string, boolean>;
  onRecordAnswer: (questionId: string, correct: boolean) => void;
  onResetScores: () => void;
  onAddGeneratedQuestions: (newQuestions: PredictionQuestion[]) => void;
  onLoadCodeInStudio: (language: 'python' | 'js', code: string) => void;
}

function renderInlineCode(text: string) {
  const parts = text.split(/(`[^`]+`)/g);
  return parts.map((part, idx) =>
    part.startsWith('`') && part.endsWith('`') ? (
      <code
        key={idx}
        className="px-1 py-0.5 rounded bg-white/80 border border-slate-200/80 text-slate-900 font-mono text-[11px]"
      >
        {part.slice(1, -1)}
      </code>
    ) : (
      <span key={idx}>{part}</span>
    )
  );
}

export function PredictOutputPanel({
  questions,
  answeredResults,
  onRecordAnswer,
  onResetScores,
  onAddGeneratedQuestions,
  onLoadCodeInStudio,
}: PredictOutputPanelProps) {
  const [filter, setFilter] = useState<'all' | 'python' | 'js'>('all');
  const [genTopic, setGenTopic] = useState<GeneratorTopic>('aleatoire');
  const [genDifficulty, setGenDifficulty] = useState<'Débutant' | 'Intermédiaire'>('Débutant');
  const [showGenOptions, setShowGenOptions] = useState(false);
  const [generatingGemini, setGeneratingGemini] = useState(false);
  const [genNotice, setGenNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const [currentIdx, setCurrentIdx] = useState(0);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);

  const filtered = useMemo(
    () =>
      filter === 'all'
        ? questions
        : questions.filter((q) => q.language === filter),
    [questions, filter]
  );

  const safeIdx = filtered.length === 0 ? 0 : currentIdx % filtered.length;
  const question = filtered[safeIdx];

  const correctCount = Object.values(answeredResults).filter(Boolean).length;
  const answeredCount = Object.keys(answeredResults).length;

  const handleChoose = (optIdx: number) => {
    if (selectedOption !== null || !question) return;
    setSelectedOption(optIdx);
    onRecordAnswer(question.id, optIdx === question.correctIndex);
  };

  const handleNext = () => {
    setSelectedOption(null);
    setCurrentIdx((idx) => (filtered.length > 0 ? (idx + 1) % filtered.length : 0));
  };

  const handleGenerateInstant = () => {
    setGenNotice(null);
    const excludeCodes = questions.map((q) => q.code);
    const fresh = generateProceduralPredictions({
      language: filter,
      topic: genTopic,
      difficulty: showGenOptions ? genDifficulty : 'all',
      count: 4,
      excludeCodes,
    });

    if (fresh.length === 0) {
      setGenNotice({
        kind: 'err',
        text: 'Essayez un autre thème ou générez avec Gemini pour de nouveaux formats.',
      });
      return;
    }

    onAddGeneratedQuestions(fresh);
    setCurrentIdx(0);
    setSelectedOption(null);
    setGenNotice({
      kind: 'ok',
      text: `${fresh.length} nouvelles questions vérifiées par le moteur.`,
    });
  };

  const handleGenerateGemini = async () => {
    setGeneratingGemini(true);
    setGenNotice(null);
    try {
      const targetLang: 'python' | 'js' = filter === 'js' ? 'js' : 'python';
      const topicLabel =
        GENERATOR_TOPICS.find((t) => t.id === genTopic)?.label ?? 'Notions variées';
      const fresh = await requestGeminiPredictions({
        language: targetLang,
        topic: topicLabel,
        difficulty: genDifficulty,
        count: 4,
        avoidTitles: questions.slice(0, 15).map((q) => q.title),
      });
      onAddGeneratedQuestions(fresh);
      setCurrentIdx(0);
      setSelectedOption(null);
      setGenNotice({
        kind: 'ok',
        text: `${fresh.length} questions Gemini exécutées et vérifiées.`,
      });
    } catch (err) {
      setGenNotice({
        kind: 'err',
        text:
          err instanceof Error
            ? err.message
            : 'Impossible de générer avec Gemini pour le moment.',
      });
    } finally {
      setGeneratingGemini(false);
    }
  };

  return (
    <div
      data-testid="predict-output-panel"
      className="flex-1 min-h-0 flex flex-col overflow-hidden"
    >
      {/* Header & Generator Toolbar */}
      <div className="px-4 py-2.5 border-b border-slate-200 bg-slate-50/70 space-y-2 shrink-0">
        <div className="flex items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-1.5 font-semibold text-slate-900">
            <Brain className="w-4 h-4 text-blue-600 shrink-0" aria-hidden="true" />
            <span>Prédis le résultat</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="tabular-nums font-semibold text-blue-700" data-testid="predict-score">
              Score : {correctCount} / {questions.length}
            </span>
            {answeredCount > 0 && (
              <button
                type="button"
                onClick={() => {
                  onResetScores();
                  setSelectedOption(null);
                  setCurrentIdx(0);
                }}
                aria-label="Réinitialiser le score"
                title="Réinitialiser le score"
                className="p-1 text-slate-500 hover:text-slate-900 rounded cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <div
            role="group"
            aria-label="Filtrer par langage"
            className="flex items-center gap-0.5 p-0.5 bg-slate-200/70 rounded-md"
          >
            {(
              [
                { id: 'all', label: 'Tous' },
                { id: 'python', label: 'Python' },
                { id: 'js', label: 'JS' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setFilter(item.id);
                  setCurrentIdx(0);
                  setSelectedOption(null);
                }}
                className={`px-2 py-0.5 text-[11px] font-medium rounded transition-colors cursor-pointer ${
                  filter === item.id
                    ? 'bg-white text-slate-900'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              data-testid="predict-generate-instant-btn"
              onClick={handleGenerateInstant}
              title="Créer 4 nouvelles variantes instantanées et vérifiées"
              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-800 bg-white border border-slate-200 hover:border-blue-300 hover:text-blue-700 rounded-md transition-colors cursor-pointer"
            >
              <Shuffle className="w-3 h-3" aria-hidden="true" />
              Nouvelle série
            </button>

            <button
              type="button"
              data-testid="predict-generate-gemini-btn"
              disabled={generatingGemini}
              onClick={handleGenerateGemini}
              title="Générer des questions inédites avec Gemini (vérifiées par le moteur)"
              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-blue-700 bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-md transition-colors cursor-pointer disabled:opacity-60"
            >
              {generatingGemini ? (
                <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
              ) : (
                <Sparkles className="w-3 h-3" aria-hidden="true" />
              )}
              Gemini
            </button>

            <button
              type="button"
              aria-expanded={showGenOptions}
              aria-label="Options du générateur"
              title="Choisir le thème et la difficulté"
              onClick={() => setShowGenOptions((v) => !v)}
              className={`p-1 rounded-md border transition-colors cursor-pointer ${
                showGenOptions
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-600 border-slate-200 hover:text-slate-900'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Collapsible Topic & Difficulty Controls */}
        {showGenOptions && (
          <div className="pt-1.5 border-t border-slate-200/80 grid grid-cols-2 gap-2">
            <label className="space-y-0.5 text-[11px] text-slate-600">
              <span className="font-medium">Thème</span>
              <select
                aria-label="Thème des questions générées"
                value={genTopic}
                onChange={(e) => setGenTopic(e.target.value as GeneratorTopic)}
                className="w-full px-2 py-1 text-xs text-slate-900 bg-white border border-slate-200 rounded-md"
              >
                {GENERATOR_TOPICS.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-0.5 text-[11px] text-slate-600">
              <span className="font-medium">Niveau</span>
              <select
                aria-label="Niveau des questions générées"
                value={genDifficulty}
                onChange={(e) =>
                  setGenDifficulty(e.target.value as 'Débutant' | 'Intermédiaire')
                }
                className="w-full px-2 py-1 text-xs text-slate-900 bg-white border border-slate-200 rounded-md"
              >
                <option value="Débutant">Débutant</option>
                <option value="Intermédiaire">Intermédiaire</option>
              </select>
            </label>
          </div>
        )}

        {genNotice && (
          <div
            data-testid="predict-gen-notice"
            className={`text-[11px] px-2.5 py-1.5 rounded-md flex items-center gap-1.5 ${
              genNotice.kind === 'ok'
                ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                : 'bg-red-50 text-red-800 border border-red-200'
            }`}
          >
            {genNotice.kind === 'ok' && (
              <ShieldCheck className="w-3.5 h-3.5 shrink-0 text-emerald-600" aria-hidden="true" />
            )}
            <span>{genNotice.text}</span>
          </div>
        )}
      </div>

      {/* Question Card */}
      {question && (
        <div className="flex-1 overflow-y-auto ide-scroll p-4 space-y-4">
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
              <span>
                {question.language === 'python' ? 'Python' : 'JavaScript'} · {question.topic} ·{' '}
                {question.difficulty}
              </span>
              <span className="tabular-nums shrink-0">
                Défi {safeIdx + 1} / {filtered.length}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-bold text-slate-900">{question.title}</h3>
              {question.verifiedByEngine && (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 shrink-0">
                  <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                  {question.source === 'gemini' ? 'Gemini vérifié' : 'Vérifié'}
                </span>
              )}
            </div>
          </div>

          <pre className="rounded-lg bg-slate-900 text-slate-100 p-3.5 font-mono text-xs leading-6 overflow-x-auto ide-scroll">
            <code>{question.code}</code>
          </pre>

          <p className="text-xs sm:text-sm font-semibold text-slate-800">
            {question.question}
          </p>

          <div className="space-y-2">
            {question.options.map((opt, idx) => {
              const revealed = selectedOption !== null;
              const isChosen = selectedOption === idx;
              const isCorrect = idx === question.correctIndex;

              let styleClass =
                'bg-white border-slate-200 text-slate-800 hover:border-blue-300 hover:bg-blue-50/40';
              if (revealed) {
                if (isCorrect) {
                  styleClass = 'bg-emerald-50 border-emerald-400 text-emerald-950 font-semibold';
                } else if (isChosen && !isCorrect) {
                  styleClass = 'bg-red-50 border-red-300 text-red-900';
                } else {
                  styleClass = 'bg-slate-50 border-slate-200 text-slate-500';
                }
              }

              return (
                <button
                  key={idx}
                  type="button"
                  disabled={revealed}
                  data-testid={`predict-option-${idx}`}
                  onClick={() => handleChoose(idx)}
                  className={`w-full text-left px-3 py-2.5 rounded-lg border text-xs sm:text-sm transition-colors flex items-center justify-between gap-2 ${styleClass} ${
                    revealed ? 'cursor-default' : 'cursor-pointer'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="font-mono text-[11px] font-semibold text-slate-500 shrink-0">
                      {String.fromCharCode(65 + idx)}.
                    </span>
                    <span className="font-mono truncate">{opt}</span>
                  </div>
                  {revealed && isCorrect && (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
                  )}
                  {revealed && isChosen && !isCorrect && (
                    <XCircle className="w-4 h-4 text-red-600 shrink-0" aria-hidden="true" />
                  )}
                </button>
              );
            })}
          </div>

          {selectedOption !== null && (
            <div
              data-testid="predict-explanation"
              className={`rounded-lg border p-3.5 space-y-3 text-xs ${
                selectedOption === question.correctIndex
                  ? 'bg-emerald-50/80 border-emerald-200 text-slate-800'
                  : 'bg-blue-50/80 border-blue-200 text-slate-800'
              }`}
            >
              <div className="font-semibold text-slate-900">
                {selectedOption === question.correctIndex
                  ? 'Bonne réponse !'
                  : `La bonne réponse était « ${question.options[question.correctIndex]} »`}
              </div>
              <p className="leading-relaxed">{renderInlineCode(question.explanation)}</p>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  data-testid="predict-next-btn"
                  onClick={handleNext}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer"
                >
                  Question suivante
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  data-testid="predict-try-in-studio-btn"
                  onClick={() => onLoadCodeInStudio(question.language, question.code)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer"
                >
                  <FlaskConical className="w-3.5 h-3.5" aria-hidden="true" />
                  Tester dans l’atelier
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
