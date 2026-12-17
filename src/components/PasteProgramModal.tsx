import { useMemo, useState } from 'react';
import { FileCode2, X } from 'lucide-react';
import { parsePastedProgram, type PastedProgramResult } from '../utils/codeRunner';

interface PasteProgramModalProps {
  open: boolean;
  onClose: () => void;
  onImport: (parsed: PastedProgramResult) => void;
}

const SAMPLE_HTML_PROGRAM = `<!doctype html>
<html>
  <head>
    <style>
      .carte-demo {
        padding: 20px;
        border-radius: 12px;
        background: #eff6ff;
        border: 1px solid #bfdbfe;
      }
      .carte-demo h2 { margin: 0 0 8px; color: #1e3a8a; }
      .carte-demo button {
        margin-top: 10px;
        padding: 8px 14px;
        border: none;
        border-radius: 6px;
        background: #2563eb;
        color: #fff;
        cursor: pointer;
      }
    </style>
  </head>
  <body>
    <div class="carte-demo">
      <h2>Programme importé</h2>
      <p id="etat">Prêt à interagir.</p>
      <button id="action">Changer le message</button>
    </div>
    <script>
      console.log("Programme HTML/CSS/JS importé avec succès");
      document.getElementById("action").addEventListener("click", () => {
        document.getElementById("etat").textContent = "Interaction réussie !";
        console.log("Bouton cliqué !");
      });
    </script>
  </body>
</html>`;

const SAMPLE_JS_SCRIPT = `const notes = [14, 17, 12, 19, 15];
const somme = notes.reduce((acc, n) => acc + n, 0);
const moyenne = somme / notes.length;

console.log("Notes :", notes);
console.log("Moyenne calculée :", moyenne.toFixed(2));`;

const SAMPLE_PYTHON_SCRIPT = `def compter_pairs(nombres):
    pairs = []
    for n in nombres:
        if n % 2 == 0:
            pairs.append(n)
    return pairs

valeurs = [3, 8, 11, 14, 20, 7]
resultat = compter_pairs(valeurs)
print(f"Nombres pairs trouvés : {resultat}")`;

export function PasteProgramModal({
  open,
  onClose,
  onImport,
}: PasteProgramModalProps) {
  const [rawCode, setRawCode] = useState('');
  const [error, setError] = useState('');

  const detection = useMemo(() => {
    if (!rawCode.trim()) return null;
    return parsePastedProgram(rawCode);
  }, [rawCode]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!rawCode.trim()) {
      setError('Collez d’abord un programme HTML, CSS ou JavaScript avant d’importer.');
      return;
    }
    const parsed = parsePastedProgram(rawCode);
    onImport(parsed);
    setRawCode('');
    setError('');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-[1px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="paste-modal-title"
        className="w-full max-w-2xl bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <FileCode2 className="w-5 h-5 text-blue-600" aria-hidden="true" />
            <h2 id="paste-modal-title" className="text-base font-bold text-slate-900">
              Coller un programme existant
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer la fenêtre d’importation"
            className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto">
          <p className="text-sm text-slate-600 leading-relaxed">
            Collez un script <strong>Python</strong>, une page HTML complète (avec ses balises{' '}
            <code className="font-mono text-xs bg-slate-100 px-1 py-0.5 rounded">&lt;style&gt;</code>{' '}
            et{' '}
            <code className="font-mono text-xs bg-slate-100 px-1 py-0.5 rounded">&lt;script&gt;</code>
            ), une feuille CSS ou un script JavaScript. L’atelier détecte le langage et l’exécute automatiquement.
          </p>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-slate-500">Exemples prêts à tester :</span>
            <button
              type="button"
              onClick={() => {
                setRawCode(SAMPLE_PYTHON_SCRIPT);
                setError('');
              }}
              className="px-2.5 py-1 font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-md cursor-pointer"
            >
              Script Python
            </button>
            <button
              type="button"
              onClick={() => {
                setRawCode(SAMPLE_HTML_PROGRAM);
                setError('');
              }}
              className="px-2.5 py-1 font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-md cursor-pointer"
            >
              Page Web complète
            </button>
            <button
              type="button"
              onClick={() => {
                setRawCode(SAMPLE_JS_SCRIPT);
                setError('');
              }}
              className="px-2.5 py-1 font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-md cursor-pointer"
            >
              Script JavaScript
            </button>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="paste-code-area" className="block text-xs font-semibold text-slate-700">
              Code source à importer
            </label>
            <textarea
              id="paste-code-area"
              rows={10}
              value={rawCode}
              onChange={(e) => {
                setRawCode(e.target.value);
                if (error) setError('');
              }}
              placeholder="Collez votre code Python, HTML, CSS ou JavaScript ici..."
              spellCheck={false}
              className="w-full p-3 font-mono text-xs leading-relaxed bg-slate-900 text-slate-100 rounded-lg border border-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {detection && (
            <div className="text-xs text-slate-600 flex items-center justify-between bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
              <span>
                Format détecté :{' '}
                <strong className="text-slate-900">{detection.detectedType}</strong>
              </span>
              <span className="text-slate-500">
                Mode{' '}
                {detection.mode === 'python'
                  ? 'Python (main.py)'
                  : detection.mode === 'script'
                  ? 'Script JS'
                  : 'Web (HTML/CSS/JS)'}
              </span>
            </div>
          )}

          {error && (
            <p role="alert" className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer"
            >
              Annuler
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer"
            >
              Importer et exécuter
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
