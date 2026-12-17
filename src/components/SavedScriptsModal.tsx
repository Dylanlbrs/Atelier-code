import { useState } from 'react';
import { FolderOpen, Save, Trash2, X } from 'lucide-react';
import type { SavedScript } from '../types/studio';

interface SavedScriptsModalProps {
  open: boolean;
  initialTab: 'save' | 'list';
  savedScripts: SavedScript[];
  onClose: () => void;
  onSaveNew: (name: string) => void;
  onLoadScript: (script: SavedScript) => void;
  onDeleteScript: (id: string) => void;
}

export function SavedScriptsModal({
  open,
  initialTab,
  savedScripts,
  onClose,
  onSaveNew,
  onLoadScript,
  onDeleteScript,
}: SavedScriptsModalProps) {
  const [scriptName, setScriptName] = useState('');
  const [error, setError] = useState('');

  if (!open) return null;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = scriptName.trim();
    if (!cleaned) {
      setError('Donnez un nom à votre script avant de l’enregistrer.');
      return;
    }
    onSaveNew(cleaned);
    setScriptName('');
    setError('');
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-[1px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="saved-scripts-title"
        className="w-full max-w-lg bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col max-h-[85vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <FolderOpen className="w-5 h-5 text-blue-600" aria-hidden="true" />
            <h2 id="saved-scripts-title" className="text-base font-bold text-slate-900">
              Mes scripts enregistrés
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer la fenêtre des scripts"
            className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-5 space-y-5 overflow-y-auto">
          {/* Save current workspace form */}
          <form onSubmit={handleSave} className="space-y-2.5 pb-4 border-b border-slate-200">
            <label htmlFor="save-script-name" className="block text-xs font-semibold text-slate-700">
              {initialTab === 'save'
                ? 'Enregistrer le code actuel dans votre bibliothèque'
                : 'Sauvegarder le script ouvert'}
            </label>
            <div className="flex items-center gap-2">
              <input
                id="save-script-name"
                type="text"
                value={scriptName}
                onChange={(e) => {
                  setScriptName(e.target.value);
                  if (error) setError('');
                }}
                placeholder="Ex : Calculatrice TVA, Carte profil..."
                className="flex-1 px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Save className="w-4 h-4" aria-hidden="true" />
                Enregistrer
              </button>
            </div>
            {error && (
              <p role="alert" className="text-xs font-medium text-red-700">
                {error}
              </p>
            )}
          </form>

          {/* Saved scripts list */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span className="font-semibold text-slate-700">Bibliothèque locale</span>
              <span className="tabular-nums">
                {savedScripts.length} {savedScripts.length > 1 ? 'scripts' : 'script'}
              </span>
            </div>

            {savedScripts.length === 0 ? (
              <div className="p-6 text-center rounded-lg border border-dashed border-slate-200 text-sm text-slate-500">
                Aucun script enregistré pour le moment. Saisissez un nom ci-dessus pour sauvegarder votre travail actuel.
              </div>
            ) : (
              <ul className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                {savedScripts.map((item) => (
                  <li
                    key={item.id}
                    className="px-3.5 py-3 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-900 truncate">
                        {item.name}
                      </div>
                      <div className="text-xs text-slate-500 flex items-center gap-2">
                        <span>
                          {item.mode === 'python'
                            ? 'Python (main.py)'
                            : item.mode === 'script'
                            ? 'Script JS'
                            : 'Web (HTML/CSS/JS)'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">{item.updatedAt}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          onLoadScript(item);
                          onClose();
                        }}
                        aria-label={`Ouvrir ${item.name}`}
                        className="px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-md cursor-pointer"
                      >
                        Ouvrir
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteScript(item.id)}
                        aria-label={`Supprimer ${item.name}`}
                        className="p-1.5 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-md cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
