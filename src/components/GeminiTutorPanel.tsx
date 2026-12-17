import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Loader2,
  RotateCcw,
  Send,
  Sparkles,
} from 'lucide-react';
import type {
  ConsoleEntry,
  ProgramSymbol,
  TutorMessage,
  WorkspaceMode,
} from '../types/studio';

interface GeminiTutorPanelProps {
  mode: WorkspaceMode;
  programTitle: string;
  selectedSymbol: ProgramSymbol | null;
  consoleLogs: ConsoleEntry[];
  messages: TutorMessage[];
  isLoading: boolean;
  error: string | null;
  onSendMessage: (message: string) => void;
  onClearChat: () => void;
}

function renderInlineCodeAndBold(text: string) {
  const parts = text.split(/(`[^`]+`|\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('`') && part.endsWith('`') && part.length >= 2) {
      return (
        <code
          key={idx}
          className="font-mono text-[12px] bg-slate-200/80 text-slate-900 px-1 py-0.5 rounded"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith('**') && part.endsWith('**') && part.length >= 4) {
      return (
        <strong key={idx} className="font-semibold text-slate-900">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

function FormattedReply({ text }: { text: string }) {
  const blocks = text.split(/(```[\s\S]*?```)/g);

  return (
    <div className="space-y-2 text-xs sm:text-[13px] leading-relaxed text-slate-800">
      {blocks.map((block, bIdx) => {
        if (block.startsWith('```') && block.endsWith('```')) {
          const inner = block.slice(3, -3).replace(/^[a-zA-Z0-9_-]+\n/, '');
          return (
            <pre
              key={bIdx}
              className="rounded-lg bg-slate-900 text-slate-100 p-2.5 font-mono text-[12px] leading-5 overflow-x-auto ide-scroll"
            >
              <code>{inner.trim()}</code>
            </pre>
          );
        }

        const lines = block.split('\n').filter((l) => l.trim().length > 0);
        return lines.map((line, lIdx) => {
          const trimmed = line.trim();
          if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
            return (
              <div key={`${bIdx}-${lIdx}`} className="flex items-start gap-1.5 pl-1">
                <span className="text-blue-600 font-bold mt-0.5" aria-hidden="true">
                  ·
                </span>
                <span>{renderInlineCodeAndBold(trimmed.slice(2))}</span>
              </div>
            );
          }
          return <p key={`${bIdx}-${lIdx}`}>{renderInlineCodeAndBold(trimmed)}</p>;
        });
      })}
    </div>
  );
}

export function GeminiTutorPanel({
  mode,
  programTitle,
  selectedSymbol,
  consoleLogs,
  messages,
  isLoading,
  error,
  onSendMessage,
  onClearChat,
}: GeminiTutorPanelProps) {
  const [draft, setDraft] = useState('');
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const latestErrorLog = [...consoleLogs]
    .reverse()
    .find((entry) => entry.level === 'error');

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isLoading, error]);

  const suggestions = selectedSymbol
    ? [
        `À quoi sert « ${selectedSymbol.name} » dans ce programme ?`,
        `Comment « ${selectedSymbol.name} » interagit-il avec le reste du code ?`,
        `Propose-moi une petite modification sur « ${selectedSymbol.name} » pour m’exercer.`,
      ]
    : mode === 'python'
    ? [
        'Explique-moi ce script Python ligne par ligne comme à un débutant.',
        'Comment fonctionnent les variables et boucles utilisées ici ?',
        'Propose-moi un petit exercice Python simple pour prolonger ce script.',
      ]
    : [
        'Explique-moi comment fonctionne ce programme étape par étape.',
        'Que fait précisément la partie JavaScript ici ?',
        'Propose-moi un petit exercice simple à tester dans ce code.',
      ];

  const handleSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const clean = draft.trim();
    if (!clean || isLoading) return;
    setDraft('');
    onSendMessage(clean);
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col" data-testid="gemini-tutor-panel">
      {/* Context Bar */}
      <div className="px-4 py-2 border-b border-slate-100 bg-slate-50/70 flex items-center justify-between gap-2 shrink-0">
        <div className="min-w-0 text-xs text-slate-600 truncate">
          <span className="font-medium text-slate-800">{programTitle}</span>
          {selectedSymbol && (
            <>
              <span className="mx-1.5 text-slate-400">·</span>
              <span className="font-mono text-blue-700">{selectedSymbol.name}</span>
            </>
          )}
        </div>

        {messages.length > 0 && (
          <button
            type="button"
            onClick={onClearChat}
            title="Nouvelle conversation"
            aria-label="Nouvelle conversation"
            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-600 hover:text-slate-900 bg-white border border-slate-200 rounded-md transition-colors shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" aria-hidden="true" />
            Effacer
          </button>
        )}
      </div>

      {/* Console Error Quick Helper */}
      {latestErrorLog && (
        <div className="px-4 py-2 bg-red-50 border-b border-red-200 flex items-center justify-between gap-2 shrink-0">
          <div className="min-w-0 text-xs text-red-800 truncate">
            <span className="font-semibold">Erreur console :</span>{' '}
            {latestErrorLog.message}
          </div>
          <button
            type="button"
            disabled={isLoading}
            onClick={() =>
              onSendMessage(
                `J'ai cette erreur dans la console : "${latestErrorLog.message}". Explique-moi pourquoi elle arrive et comment la corriger dans mon code.`
              )
            }
            className="px-2 py-1 text-[11px] font-semibold text-red-700 bg-white border border-red-200 hover:bg-red-100 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            Expliquer l’erreur
          </button>
        </div>
      )}

      {/* Messages Area */}
      <div
        ref={scrollRef}
        className="flex-1 min-h-0 overflow-y-auto ide-scroll p-4 space-y-3"
      >
        {messages.length === 0 ? (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-blue-700">
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Tuteur Gemini intégré</span>
              </div>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                Posez vos questions sur le code affiché à gauche, sur l’élément sélectionné ou sur un message de la console.
              </p>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-semibold text-slate-500">
                Suggestions pour commencer
              </div>
              <div className="space-y-1.5">
                {suggestions.map((promptText, idx) => (
                  <button
                    key={idx}
                    type="button"
                    disabled={isLoading}
                    onClick={() => onSendMessage(promptText)}
                    className="w-full text-left px-3 py-2 text-xs text-slate-700 bg-slate-50 hover:bg-blue-50/70 hover:text-blue-900 border border-slate-200 hover:border-blue-200 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {promptText}
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          messages.map((msg) =>
            msg.role === 'user' ? (
              <div key={msg.id} className="flex justify-end">
                <div className="max-w-[88%] rounded-xl rounded-br-sm bg-blue-600 text-white px-3.5 py-2.5 text-xs sm:text-[13px] leading-relaxed">
                  {msg.text}
                </div>
              </div>
            ) : (
              <div key={msg.id} className="flex justify-start">
                <div className="max-w-[94%] rounded-xl rounded-bl-sm bg-slate-50 border border-slate-200 px-3.5 py-2.5 space-y-1.5">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-blue-700">
                    <Sparkles className="w-3 h-3" aria-hidden="true" />
                    <span>Gemini</span>
                    <span className="text-slate-400 font-normal tabular-nums ml-auto">
                      {msg.timestamp}
                    </span>
                  </div>
                  <FormattedReply text={msg.text} />
                </div>
              </div>
            )
          )
        )}

        {isLoading && (
          <div className="flex items-center gap-2 text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2.5">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-600 shrink-0" aria-hidden="true" />
            <span>Gemini analyse votre code…</span>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="flex items-start justify-between gap-2 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2.5"
          >
            <div className="flex items-start gap-2 min-w-0">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{error}</span>
            </div>
            {(() => {
              const lastUserMsg = [...messages].reverse().find((m) => m.role === 'user');
              if (!lastUserMsg) return null;
              return (
                <button
                  type="button"
                  disabled={isLoading}
                  onClick={() => onSendMessage(lastUserMsg.text)}
                  className="px-2 py-1 text-[11px] font-semibold text-red-700 bg-white border border-red-200 hover:bg-red-100 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                >
                  Réessayer
                </button>
              );
            })()}
          </div>
        )}
      </div>

      {/* Composer */}
      <form
        onSubmit={handleSubmit}
        className="p-3 border-t border-slate-200 bg-white shrink-0 space-y-2"
      >
        <div className="flex items-end gap-2">
          <label htmlFor="tutor-question-input" className="sr-only">
            Posez une question à Gemini sur votre programme
          </label>
          <textarea
            id="tutor-question-input"
            rows={2}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSubmit();
              }
            }}
            placeholder="Posez une question sur ce code…"
            className="flex-1 resize-none rounded-lg border border-slate-300 px-3 py-2 text-xs sm:text-[13px] text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-500"
          />
          <button
            type="submit"
            disabled={!draft.trim() || isLoading}
            aria-label="Envoyer la question à Gemini"
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 rounded-lg transition-colors shrink-0 cursor-pointer disabled:cursor-not-allowed"
          >
            <Send className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Envoyer</span>
          </button>
        </div>
      </form>
    </div>
  );
}
