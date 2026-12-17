import type { ZoneTab } from '../types/studio';

interface TopBarProps {
  activeZone: ZoneTab;
  onSelectZone: (zone: ZoneTab) => void;
  onOpenPrograms: () => void;
  onOpenPythonTrack: () => void;
  onOpenGenerateProgram: () => void;
  onOpenSandbox: () => void;
  onOpenSavedScripts: () => void;
  onOpenGuide: () => void;
  onOpenPasteModal: () => void;
}

export function TopBar({
  activeZone,
  onSelectZone,
  onOpenPrograms,
  onOpenPythonTrack,
  onOpenGenerateProgram,
  onOpenSandbox,
  onOpenSavedScripts,
  onOpenGuide,
  onOpenPasteModal,
}: TopBarProps) {
  return (
    <header className="bg-white border-b border-slate-200 shrink-0">
      <div className="h-14 px-4 lg:px-6 flex items-center justify-between gap-6">
        <a
          href="#atelier"
          onClick={(e) => {
            e.preventDefault();
            onOpenPrograms();
          }}
          className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-600 rounded"
        >
          Atelier Code
        </a>

        <nav
          aria-label="Navigation principale"
          className="hidden md:flex items-center gap-5 lg:gap-6 text-sm font-medium text-slate-600"
        >
          <button
            type="button"
            onClick={onOpenPythonTrack}
            className="text-blue-700 hover:text-blue-800 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-600 rounded font-semibold"
          >
            Parcours Python
          </button>
          <button
            type="button"
            onClick={onOpenPrograms}
            className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-600 rounded"
          >
            Programmes
          </button>
          <button
            type="button"
            data-testid="topbar-generate-btn"
            onClick={onOpenGenerateProgram}
            className="hover:text-blue-700 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-600 rounded"
          >
            Générer
          </button>
          <button
            type="button"
            onClick={onOpenSandbox}
            className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-600 rounded"
          >
            Bac à sable
          </button>
          <button
            type="button"
            onClick={onOpenSavedScripts}
            className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-600 rounded"
          >
            Mes scripts
          </button>
          <button
            type="button"
            onClick={onOpenGuide}
            className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-600 rounded"
          >
            Guide
          </button>
        </nav>

        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onOpenPasteModal}
            className="px-4 py-2 text-xs sm:text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
          >
            Coller un programme
          </button>
        </div>
      </div>

      {/* Mobile & Tablet 3-zone switcher (Left: Code, Center: Aperçu, Right: Apprentissage) */}
      <div
        role="tablist"
        aria-label="Zones de l’atelier"
        className="lg:hidden px-4 pb-2.5 pt-1 flex items-center gap-1 border-t border-slate-100 bg-slate-50"
      >
        {(
          [
            { id: 'code', label: 'Code' },
            { id: 'preview', label: 'Programme vivant' },
            { id: 'learning', label: 'Apprentissage' },
          ] as const
        ).map((tab) => {
          const selected = activeZone === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => onSelectZone(tab.id)}
              className={`flex-1 py-2 px-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                selected
                  ? 'bg-white text-slate-900 border border-slate-200'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>
    </header>
  );
}
