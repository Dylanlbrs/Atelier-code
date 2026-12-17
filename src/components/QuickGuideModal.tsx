import { HelpCircle, X } from 'lucide-react';

interface QuickGuideModalProps {
  open: boolean;
  onClose: () => void;
}

export function QuickGuideModal({ open, onClose }: QuickGuideModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-[1px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="guide-modal-title"
        className="w-full max-w-lg bg-white border border-slate-200 rounded-xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <HelpCircle className="w-5 h-5 text-blue-600" aria-hidden="true" />
            <h2 id="guide-modal-title" className="text-base font-bold text-slate-900">
              Guide rapide de l’atelier
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer le guide"
            className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-sm text-slate-600 leading-relaxed">
          <div>
            <h3 className="font-semibold text-slate-900 mb-1">1. Code à gauche (Python, Web ou JS)</h3>
            <p>
              En mode <strong>Cliquer</strong>, un clic explique toute la ligne et un <strong>double-clic</strong> inspecte un mot précis. Passez en mode <strong>Éditer</strong> pour écrire vos propres programmes ou collez un script Python/Web existant.
            </p>
          </div>
          <div>
            <h3 className="font-semibold text-slate-900 mb-1">2. Exécution au centre et erreurs traduites</h3>
            <p>
              Observez le résultat immédiat de vos scripts <strong>Python</strong> (avec support de <code className="font-mono text-xs">input()</code> et des variables finales) ou interagissez avec vos pages Web. Chaque erreur est traduite en français avec un conseil de correction.
            </p>
          </div>
          <div>
            <h3 className="font-semibold text-slate-900 mb-1">3. Modes d’apprentissage à droite</h3>
            <p>
              Alternez entre <strong>Inspecter</strong>, <strong>Pas à pas</strong> (exécution ligne par ligne avec mémoire des variables), <strong>Défis</strong> (exercices vérifiés automatiquement), <strong>Prédire</strong> (quiz d’entraînement) et le tuteur <strong>Gemini</strong>.
            </p>
          </div>
          <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <span>Raccourcis : Tab (indenter) · Ctrl/Cmd + Entrée (exécuter)</span>
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer"
            >
              Compris
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
