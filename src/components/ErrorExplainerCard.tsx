import { AlertCircle, ArrowUpRight, Lightbulb, Sparkles } from 'lucide-react';
import type { TranslatedError } from '../types/studio';

interface ErrorExplainerCardProps {
  error: TranslatedError;
  onJumpToLine?: (line: number) => void;
  onAskGemini?: (error: TranslatedError) => void;
}

export function ErrorExplainerCard({
  error,
  onJumpToLine,
  onAskGemini,
}: ErrorExplainerCardProps) {
  return (
    <div
      role="alert"
      data-testid="french-error-explainer"
      className="rounded-lg border border-red-200 bg-red-50/90 p-3 space-y-2 text-xs"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-2 min-w-0">
          <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="min-w-0">
            <div className="font-semibold text-red-900">
              {error.title}
              {error.line ? ` · Ligne ${error.line}` : ''}
            </div>
            <p className="text-red-800 leading-relaxed mt-0.5">{error.explanation}</p>
          </div>
        </div>
      </div>

      <div className="flex items-start gap-2 bg-white/80 border border-red-200/80 rounded-md px-2.5 py-2 text-slate-800">
        <Lightbulb className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
        <span className="leading-relaxed">
          <strong className="font-semibold">Conseil :</strong> {error.suggestion}
        </span>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
        <code className="font-mono text-[11px] text-red-700/90 truncate max-w-full">
          {error.rawMessage}
        </code>

        <div className="flex items-center gap-1.5 shrink-0">
          {error.line && onJumpToLine && (
            <button
              type="button"
              onClick={() => onJumpToLine(error.line!)}
              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-red-800 bg-white border border-red-200 hover:bg-red-100 rounded-md transition-colors whitespace-nowrap cursor-pointer"
            >
              <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
              Voir ligne {error.line}
            </button>
          )}
          {onAskGemini && (
            <button
              type="button"
              onClick={() => onAskGemini(error)}
              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-blue-700 bg-white border border-blue-200 hover:bg-blue-50 rounded-md transition-colors whitespace-nowrap cursor-pointer"
            >
              <Sparkles className="w-3 h-3" aria-hidden="true" />
              Aide Gemini
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
