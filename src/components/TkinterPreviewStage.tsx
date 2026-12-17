import { useEffect, useRef, type CSSProperties, type MouseEvent } from 'react';
import type {
  CodeLanguage,
  ProgramSymbol,
  PythonGuiSnapshot,
  TkCanvasItem,
  TkWidgetNode,
} from '../types/studio';

interface TkinterPreviewStageProps {
  snapshot: PythonGuiSnapshot;
  inspectOnlyMode: boolean;
  inspectionEnabled?: boolean;
  selectedSymbol?: ProgramSymbol | null;
  focusedLine?: { file: CodeLanguage; moduleFile?: string; line: number } | null;
  highlightedWidgetIds?: Set<string>;
  highlightedCanvasItemIds?: Set<number>;
  onClickButton: (widgetId: string) => void;
  onChangeEntry: (widgetId: string, value: string) => void;
  onToggleCheckbutton: (widgetId: string, checked: boolean) => void;
  onChangeScale: (widgetId: string, value: number) => void;
  onInspectWidget: (widget: TkWidgetNode) => void;
  onInspectCanvasItem: (item: TkCanvasItem) => void;
}

function parseTkFont(font?: string): CSSProperties {
  if (!font) return {};
  const parts = font.trim().split(/\s+/);
  let fontSize: number | undefined;
  let fontWeight: CSSProperties['fontWeight'];
  let fontStyle: CSSProperties['fontStyle'];
  const familyParts: string[] = [];

  for (const part of parts) {
    const lower = part.toLowerCase();
    if (/^\d+$/.test(part) && !fontSize) {
      fontSize = Number(part);
    } else if (lower === 'bold') {
      fontWeight = 700;
    } else if (lower === 'italic') {
      fontStyle = 'italic';
    } else if (lower === 'normal') {
      fontWeight = 400;
    } else {
      familyParts.push(part);
    }
  }

  const familyRaw = familyParts.join(' ');
  const isMono = /courier|consolas|mono|menlo|fira/i.test(familyRaw);
  const style: CSSProperties = {};
  if (familyRaw) {
    style.fontFamily = isMono
      ? `'JetBrains Mono', ui-monospace, monospace`
      : `'Inter', system-ui, sans-serif`;
  }
  if (fontSize) {
    style.fontSize = `${Math.max(10, Math.min(34, fontSize + 1))}px`;
  }
  if (fontWeight) style.fontWeight = fontWeight;
  if (fontStyle) style.fontStyle = fontStyle;
  return style;
}

function parseSvgFont(font?: string): {
  fontSize: number;
  fontWeight?: string;
  fontFamily: string;
} {
  if (!font) {
    return { fontSize: 12, fontFamily: 'Inter, system-ui, sans-serif' };
  }
  const parts = font.trim().split(/\s+/);
  let fontSize = 12;
  let fontWeight: string | undefined;
  const familyParts: string[] = [];
  for (const part of parts) {
    const lower = part.toLowerCase();
    if (/^\d+$/.test(part)) {
      fontSize = Math.max(9, Math.min(32, Number(part) + 1));
    } else if (lower === 'bold') {
      fontWeight = '700';
    } else if (lower !== 'normal' && lower !== 'italic') {
      familyParts.push(part);
    }
  }
  const isMono = /courier|consolas|mono|menlo/i.test(familyParts.join(' '));
  return {
    fontSize,
    fontWeight,
    fontFamily: isMono ? 'JetBrains Mono, monospace' : 'Inter, system-ui, sans-serif',
  };
}

function svgAnchor(anchor?: string): 'start' | 'middle' | 'end' {
  const a = (anchor ?? 'center').toLowerCase();
  if (a.includes('w')) return 'start';
  if (a.includes('e')) return 'end';
  return 'middle';
}

function isColorDark(bg?: string): boolean {
  if (!bg) return false;
  const hex = bg.trim().toLowerCase();
  if (hex === 'black' || hex === 'navy' || hex === 'darkblue') return true;
  const m = hex.match(/^#([0-9a-f]{6})$/);
  if (!m) return false;
  const r = parseInt(m[1].slice(0, 2), 16);
  const g = parseInt(m[1].slice(2, 4), 16);
  const b = parseInt(m[1].slice(4, 6), 16);
  const lum = 0.299 * r + 0.587 * g + 0.114 * b;
  return lum < 130;
}

function isNodeHighlighted(
  node: TkWidgetNode,
  focusedLine?: { file: CodeLanguage; moduleFile?: string; line: number } | null,
  selectedSymbol?: ProgramSymbol | null,
): boolean {
  if (focusedLine?.file === 'python') {
    const mod = focusedLine.moduleFile ?? 'main.py';
    if (mod === node.moduleFile && focusedLine.line === node.sourceLine) {
      return true;
    }
  }
  if (selectedSymbol?.primaryFile === 'python') {
    if (node.variableName && selectedSymbol.id === `py:var:${node.variableName}`) {
      return true;
    }
    if (
      selectedSymbol.kind === 'code-line' &&
      (selectedSymbol.primaryModuleFile ?? 'main.py') === node.moduleFile &&
      selectedSymbol.primaryLine === node.sourceLine
    ) {
      return true;
    }
  }
  return false;
}

function isCanvasItemHighlighted(
  item: TkCanvasItem,
  focusedLine?: { file: CodeLanguage; moduleFile?: string; line: number } | null,
  selectedSymbol?: ProgramSymbol | null,
): boolean {
  if (focusedLine?.file === 'python') {
    const mod = focusedLine.moduleFile ?? 'main.py';
    if (mod === item.moduleFile && focusedLine.line === item.sourceLine) {
      return true;
    }
  }
  if (
    selectedSymbol?.primaryFile === 'python' &&
    selectedSymbol.kind === 'code-line' &&
    (selectedSymbol.primaryModuleFile ?? 'main.py') === item.moduleFile &&
    selectedSymbol.primaryLine === item.sourceLine
  ) {
    return true;
  }
  return false;
}

export function TkinterPreviewStage({
  snapshot,
  inspectOnlyMode,
  inspectionEnabled = true,
  selectedSymbol = null,
  focusedLine = null,
  highlightedWidgetIds,
  highlightedCanvasItemIds,
  onClickButton,
  onChangeEntry,
  onToggleCheckbutton,
  onChangeScale,
  onInspectWidget,
  onInspectCanvasItem,
}: TkinterPreviewStageProps) {
  const stageRef = useRef<HTMLDivElement>(null);

  const checkWidgetActive = (node: TkWidgetNode): boolean =>
    !inspectionEnabled
      ? false
      : highlightedWidgetIds
      ? highlightedWidgetIds.has(node.id)
      : isNodeHighlighted(node, focusedLine, selectedSymbol);

  const checkCanvasActive = (item: TkCanvasItem): boolean =>
    !inspectionEnabled
      ? false
      : highlightedCanvasItemIds
      ? highlightedCanvasItemIds.has(item.id)
      : isCanvasItemHighlighted(item, focusedLine, selectedSymbol);

  useEffect(() => {
    const rootEl = stageRef.current;
    if (!rootEl) return;
    const first = rootEl.querySelector(
      '[data-tk-highlighted="true"]:not([data-testid="tkinter-window"])'
    );
    if (first && typeof first.scrollIntoView === 'function') {
      first.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }, [highlightedWidgetIds, highlightedCanvasItemIds, focusedLine, selectedSymbol]);
  const renderChildren = (children: TkWidgetNode[], parentBg?: string) => {
    if (children.length === 0) return null;

    const usesGrid = children.some((c) => c.layout?.manager === 'grid');
    if (usesGrid) {
      const maxCol = children.reduce((acc, c) => {
        const col = (c.layout?.column ?? 0) + (c.layout?.columnspan ?? 1);
        return Math.max(acc, col);
      }, 1);

      return (
        <div
          className="grid gap-2 w-full"
          style={{ gridTemplateColumns: `repeat(${Math.max(1, maxCol)}, minmax(0, 1fr))` }}
        >
          {children.map((child) => {
            const row = (child.layout?.row ?? 0) + 1;
            const col = (child.layout?.column ?? 0) + 1;
            const span = child.layout?.columnspan ?? 1;
            return (
              <div
                key={child.id}
                style={{
                  gridRowStart: row,
                  gridColumn: `${col} / span ${span}`,
                }}
              >
                {renderWidget(child, parentBg)}
              </div>
            );
          })}
        </div>
      );
    }

    // Pack layout: group consecutive horizontal (left/right) widgets into flex rows
    const blocks: Array<
      | { kind: 'single'; node: TkWidgetNode }
      | { kind: 'row'; nodes: TkWidgetNode[] }
    > = [];

    for (const child of children) {
      const side = child.layout?.side ?? 'top';
      if (side === 'left' || side === 'right') {
        const prev = blocks[blocks.length - 1];
        if (prev && prev.kind === 'row') {
          prev.nodes.push(child);
        } else {
          blocks.push({ kind: 'row', nodes: [child] });
        }
      } else {
        blocks.push({ kind: 'single', node: child });
      }
    }

    return (
      <div className="flex flex-col gap-1.5 w-full">
        {blocks.map((block, bIdx) => {
          if (block.kind === 'row') {
            return (
              <div
                key={`row-${bIdx}`}
                className="flex flex-wrap items-center gap-2 w-full"
              >
                {block.nodes.map((child) => {
                  const grow =
                    child.layout?.expand ||
                    child.layout?.fill === 'x' ||
                    child.layout?.fill === 'both';
                  const pushRight = child.layout?.side === 'right';
                  return (
                    <div
                      key={child.id}
                      className={`${grow ? 'flex-1 min-w-[110px]' : 'shrink-0'} ${
                        pushRight ? 'ml-auto' : ''
                      }`}
                    >
                      {renderWidget(child, parentBg)}
                    </div>
                  );
                })}
              </div>
            );
          }

          const node = block.node;
          const fullWidth =
            node.layout?.fill === 'x' ||
            node.layout?.fill === 'both' ||
            node.kind === 'frame' ||
            node.kind === 'listbox' ||
            node.kind === 'canvas' ||
            node.kind === 'scale';
          const padStyle: CSSProperties = {};
          if (node.layout?.padx) {
            padStyle.paddingLeft = `${Math.min(20, node.layout.padx)}px`;
            padStyle.paddingRight = `${Math.min(20, node.layout.padx)}px`;
          }
          if (node.layout?.pady) {
            padStyle.paddingTop = `${Math.min(14, node.layout.pady)}px`;
            padStyle.paddingBottom = `${Math.min(14, node.layout.pady)}px`;
          }

          return (
            <div
              key={node.id}
              style={padStyle}
              className={fullWidth ? 'w-full' : 'w-full flex justify-center'}
            >
              {renderWidget(node, parentBg)}
            </div>
          );
        })}
      </div>
    );
  };

  const renderBadge = (node: TkWidgetNode, active: boolean) => {
    if (!active) return null;
    const tag = node.variableName
      ? `${node.variableName} · L${node.sourceLine}`
      : `${node.kind} · L${node.sourceLine}`;
    return (
      <span className="pointer-events-none absolute -top-2.5 right-1 z-10 px-1.5 py-0.5 text-[10px] font-mono font-semibold bg-blue-600 text-white rounded shadow-sm whitespace-nowrap">
        {tag}
      </span>
    );
  };

  const renderWidget = (node: TkWidgetNode, parentBg?: string) => {
    const active = checkWidgetActive(node);
    const ringClass = active
      ? 'ring-2 ring-sky-500 ring-offset-1 shadow-md shadow-sky-500/25'
      : inspectionEnabled && inspectOnlyMode
      ? 'hover:ring-2 hover:ring-blue-400/70'
      : '';
    const testId = `tk-widget-${node.variableName ?? node.id}`;
    const fontStyle = parseTkFont(node.props.font);
    const parentDark = isColorDark(parentBg);

    const handleInspectClick = (e: MouseEvent) => {
      if (!inspectionEnabled) return;
      e.stopPropagation();
      onInspectWidget(node);
    };

    switch (node.kind) {
      case 'frame': {
        const frameBg = node.props.bg ?? parentBg ?? 'transparent';
        const hasBorder = Boolean(node.props.bd && node.props.bd > 0) || Boolean(node.props.relief && node.props.relief !== 'flat');
        const style: CSSProperties = {
          backgroundColor: frameBg,
          padding:
            node.props.padx || node.props.pady
              ? `${Math.min(16, node.props.pady ?? 6)}px ${Math.min(20, node.props.padx ?? 8)}px`
              : '4px',
        };
        return (
          <div
            data-testid={testId}
            data-tk-highlighted={active ? 'true' : 'false'}
            onClick={inspectOnlyMode ? handleInspectClick : undefined}
            style={style}
            className={`relative w-full rounded-lg transition-shadow ${
              hasBorder ? 'border border-slate-300/80' : ''
            } ${ringClass} ${inspectOnlyMode ? 'cursor-crosshair' : ''}`}
          >
            {renderBadge(node, active)}
            {renderChildren(node.children, node.props.bg ?? parentBg)}
          </div>
        );
      }

      case 'label': {
        const bg = node.props.bg;
        const defaultFg = isColorDark(bg ?? parentBg) ? '#f8fafc' : '#0f172a';
        const style: CSSProperties = {
          ...fontStyle,
          backgroundColor: bg,
          color: node.props.fg ?? defaultFg,
          padding:
            node.props.padx || node.props.pady
              ? `${Math.min(12, node.props.pady ?? 2)}px ${Math.min(16, node.props.padx ?? 4)}px`
              : bg
              ? '4px 10px'
              : '2px 4px',
        };
        return (
          <div
            data-testid={testId}
            data-tk-highlighted={active ? 'true' : 'false'}
            role={inspectionEnabled ? 'button' : undefined}
            tabIndex={inspectionEnabled ? 0 : undefined}
            onClick={inspectionEnabled ? handleInspectClick : undefined}
            onKeyDown={
              inspectionEnabled
                ? (e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onInspectWidget(node);
                    }
                  }
                : undefined
            }
            style={style}
            title={
              inspectionEnabled
                ? `Cliquer pour inspecter ${node.variableName ?? 'Label'} (ligne ${node.sourceLine})`
                : undefined
            }
            className={`relative inline-block max-w-full rounded-md whitespace-pre-wrap break-words text-sm transition-shadow ${
              inspectionEnabled ? 'cursor-pointer' : ''
            } ${
              node.layout?.fill === 'x' || node.layout?.fill === 'both' ? 'w-full text-center' : ''
            } ${ringClass} ${inspectionEnabled && !active ? 'hover:ring-1 hover:ring-blue-400/60' : ''}`}
          >
            {renderBadge(node, active)}
            {node.props.text ?? ''}
          </div>
        );
      }

      case 'button': {
        const bg = node.props.bg ?? '#2563eb';
        const fg = node.props.fg ?? (isColorDark(bg) ? '#ffffff' : '#0f172a');
        const disabled = node.props.state === 'disabled';
        const style: CSSProperties = {
          ...fontStyle,
          backgroundColor: bg,
          color: fg,
          padding:
            node.props.padx || node.props.pady
              ? `${Math.max(5, Math.min(14, node.props.pady ?? 6))}px ${Math.max(10, Math.min(24, node.props.padx ?? 12))}px`
              : '6px 14px',
        };
        return (
          <button
            type="button"
            data-testid={testId}
            data-tk-highlighted={active ? 'true' : 'false'}
            disabled={disabled && !(inspectionEnabled && inspectOnlyMode)}
            onClick={(e) => {
              e.stopPropagation();
              if (inspectionEnabled) {
                onInspectWidget(node);
              }
              if (!(inspectionEnabled && inspectOnlyMode) && !disabled) {
                onClickButton(node.id);
              }
            }}
            style={style}
            title={
              inspectOnlyMode
                ? `Cibler ${node.variableName ?? 'Button'} (ligne ${node.sourceLine})`
                : node.commandName
                ? `Exécuter ${node.commandName}() · ligne ${node.sourceLine}`
                : `Bouton (ligne ${node.sourceLine})`
            }
            className={`relative inline-flex items-center justify-center rounded-md text-xs font-semibold border border-black/10 shadow-xs transition-all active:scale-[0.98] ${
              disabled && !inspectOnlyMode ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer hover:brightness-95'
            } ${
              node.layout?.fill === 'x' || node.layout?.fill === 'both' ? 'w-full' : ''
            } ${ringClass}`}
          >
            {renderBadge(node, active)}
            {node.props.text || 'Bouton'}
          </button>
        );
      }

      case 'entry': {
        const style: CSSProperties = {
          ...fontStyle,
          backgroundColor: node.props.bg ?? '#ffffff',
          color: node.props.fg ?? '#0f172a',
        };
        return (
          <div
            data-tk-highlighted={active ? 'true' : 'false'}
            className={`relative w-full rounded-md ${ringClass}`}
          >
            {renderBadge(node, active)}
            <input
              type="text"
              data-testid={testId}
              data-tk-highlighted={active ? 'true' : 'false'}
              value={node.props.value ?? ''}
              readOnly={inspectionEnabled && inspectOnlyMode}
              onClick={(e) => {
                if (inspectionEnabled) {
                  e.stopPropagation();
                  onInspectWidget(node);
                }
              }}
              onChange={(e) => {
                if (!(inspectionEnabled && inspectOnlyMode)) {
                  onChangeEntry(node.id, e.target.value);
                }
              }}
              placeholder="Saisir du texte..."
              style={style}
              className={`w-full px-2.5 py-1.5 text-xs rounded-md border border-slate-300 shadow-2xs focus:outline-none focus:border-blue-500 ${
                inspectionEnabled && inspectOnlyMode ? 'cursor-crosshair' : ''
              }`}
            />
          </div>
        );
      }

      case 'checkbutton': {
        const checked = Boolean(node.props.checked);
        const fg = node.props.fg ?? (parentDark ? '#f8fafc' : '#0f172a');
        return (
          <label
            data-testid={testId}
            data-tk-highlighted={active ? 'true' : 'false'}
            onClick={(e) => {
              if (inspectionEnabled) {
                e.stopPropagation();
                onInspectWidget(node);
                if (inspectOnlyMode) {
                  e.preventDefault();
                }
              }
            }}
            style={{ ...fontStyle, color: fg }}
            className={`relative inline-flex items-center gap-2 px-2 py-1 rounded-md text-xs cursor-pointer select-none ${ringClass}`}
          >
            {renderBadge(node, active)}
            <input
              type="checkbox"
              checked={checked}
              onChange={(e) => {
                if (!(inspectionEnabled && inspectOnlyMode)) {
                  onToggleCheckbutton(node.id, e.target.checked);
                }
              }}
              className="w-3.5 h-3.5 accent-blue-600 rounded cursor-pointer"
            />
            <span>{node.props.text || 'Option'}</span>
          </label>
        );
      }

      case 'scale': {
        const min = node.props.from_ ?? 0;
        const max = node.props.to ?? 100;
        const val = node.props.numericValue ?? min;
        const cardBg = node.props.bg ?? (parentDark ? '#1e293b' : '#ffffff');
        const cardDark = isColorDark(cardBg);
        const fg = node.props.fg ?? (cardDark ? '#f1f5f9' : '#0f172a');
        return (
          <div
            data-testid={testId}
            data-tk-highlighted={active ? 'true' : 'false'}
            onClick={(e) => {
              if (inspectionEnabled) {
                e.stopPropagation();
                onInspectWidget(node);
              }
            }}
            style={{
              backgroundColor: cardBg,
              color: fg,
            }}
            className={`relative w-full px-3 py-2 rounded-lg border ${
              cardDark ? 'border-slate-700' : 'border-slate-200'
            } ${ringClass} ${inspectionEnabled && inspectOnlyMode ? 'cursor-crosshair' : ''}`}
          >
            {renderBadge(node, active)}
            <div className="flex items-center justify-between gap-2 mb-1 text-xs">
              <span className="font-medium truncate">
                {node.props.label || node.variableName || 'Curseur'}
              </span>
              <span
                className={`font-mono font-semibold tabular-nums shrink-0 ${
                  cardDark ? 'text-sky-300' : 'text-blue-700'
                }`}
              >
                {Math.round(val * 10) / 10}
              </span>
            </div>
            <input
              type="range"
              data-testid={`${testId}-range`}
              min={min}
              max={max}
              step={max - min <= 10 ? 0.5 : 1}
              value={val}
              disabled={inspectionEnabled && inspectOnlyMode}
              onChange={(e) => {
                if (!(inspectionEnabled && inspectOnlyMode)) {
                  onChangeScale(node.id, Number(e.target.value));
                }
              }}
              className="w-full accent-blue-500 cursor-pointer"
            />
            <div
              className={`flex justify-between text-[10px] font-mono ${
                cardDark ? 'text-slate-400' : 'text-slate-500'
              }`}
            >
              <span>{min}</span>
              <span>{max}</span>
            </div>
          </div>
        );
      }

      case 'listbox': {
        const items = node.props.items ?? [];
        const bg = node.props.bg ?? '#ffffff';
        const fg = node.props.fg ?? '#0f172a';
        const rows = Math.max(3, Math.min(8, node.props.height ?? 5));
        return (
          <div
            data-testid={testId}
            data-tk-highlighted={active ? 'true' : 'false'}
            onClick={inspectionEnabled ? handleInspectClick : undefined}
            style={{
              ...fontStyle,
              backgroundColor: bg,
              color: fg,
              minHeight: `${rows * 24}px`,
              maxHeight: `${rows * 28}px`,
            }}
            className={`relative w-full rounded-md border border-slate-300 overflow-y-auto ide-scroll divide-y divide-slate-100 text-xs ${
              inspectionEnabled ? 'cursor-pointer' : ''
            } ${ringClass}`}
          >
            {renderBadge(node, active)}
            {items.length === 0 ? (
              <div className="px-3 py-4 text-center text-slate-400 italic font-sans">
                Liste vide
              </div>
            ) : (
              items.map((item, idx) => (
                <div
                  key={`${idx}-${item}`}
                  className="px-2.5 py-1.5 flex items-center gap-2 hover:bg-blue-50/70"
                >
                  <span className="text-[10px] font-mono text-slate-400 tabular-nums shrink-0">
                    {idx + 1}.
                  </span>
                  <span className="truncate">{item}</span>
                </div>
              ))
            )}
          </div>
        );
      }

      case 'canvas': {
        const w = Math.max(120, node.props.width ?? 360);
        const h = Math.max(80, node.props.height ?? 190);
        const bg = node.props.bg ?? '#ffffff';
        const items = node.canvasItems ?? [];
        return (
          <div
            data-testid={testId}
            data-tk-highlighted={active ? 'true' : 'false'}
            onClick={handleInspectClick}
            className={`relative w-full rounded-lg border border-slate-300/90 overflow-hidden shadow-2xs ${ringClass}`}
          >
            {renderBadge(node, active)}
            <svg
              viewBox={`0 0 ${w} ${h}`}
              className="w-full h-auto block select-none"
              style={{ backgroundColor: bg, maxHeight: '240px' }}
              role="img"
              aria-label={`Canvas tkinter ${node.variableName ?? ''}`}
            >
              {items.map((item) => {
                const itemActive = checkCanvasActive(item);
                const activeGlow = itemActive
                  ? { filter: 'drop-shadow(0 0 4px rgba(56, 189, 248, 0.95))' }
                  : undefined;
                const onItemClick = (e: MouseEvent<SVGElement>) => {
                  if (!inspectionEnabled) return;
                  e.stopPropagation();
                  onInspectCanvasItem(item);
                };

                if (item.kind === 'rectangle' && item.coords.length >= 4) {
                  const [x1, y1, x2, y2] = item.coords;
                  const rx = Math.min(x1, x2);
                  const ry = Math.min(y1, y2);
                  const rw = Math.max(1, Math.abs(x2 - x1));
                  const rh = Math.max(1, Math.abs(y2 - y1));
                  return (
                    <g key={item.id} onClick={onItemClick} className="cursor-pointer">
                      <rect
                        data-testid={`tk-canvas-item-${item.id}`}
                        data-tk-highlighted={itemActive ? 'true' : 'false'}
                        style={activeGlow}
                        x={rx}
                        y={ry}
                        width={rw}
                        height={rh}
                        rx={2}
                        fill={item.fill ?? 'transparent'}
                        stroke={itemActive ? '#38bdf8' : item.outline ?? 'none'}
                        strokeWidth={itemActive ? Math.max(3, (item.width ?? 1) + 1.5) : item.width ?? 1}
                      />
                    </g>
                  );
                }

                if (item.kind === 'oval' && item.coords.length >= 4) {
                  const [x1, y1, x2, y2] = item.coords;
                  const cx = (x1 + x2) / 2;
                  const cy = (y1 + y2) / 2;
                  const rx = Math.max(1, Math.abs(x2 - x1) / 2);
                  const ry = Math.max(1, Math.abs(y2 - y1) / 2);
                  return (
                    <g key={item.id} onClick={onItemClick} className="cursor-pointer">
                      <ellipse
                        data-testid={`tk-canvas-item-${item.id}`}
                        data-tk-highlighted={itemActive ? 'true' : 'false'}
                        style={activeGlow}
                        cx={cx}
                        cy={cy}
                        rx={rx}
                        ry={ry}
                        fill={item.fill ?? 'transparent'}
                        stroke={itemActive ? '#38bdf8' : item.outline ?? 'none'}
                        strokeWidth={itemActive ? Math.max(3, (item.width ?? 1) + 1.5) : item.width ?? 1}
                      />
                    </g>
                  );
                }

                if (item.kind === 'line' && item.coords.length >= 4) {
                  if (item.coords.length === 4) {
                    const [x1, y1, x2, y2] = item.coords;
                    return (
                      <line
                        key={item.id}
                        data-testid={`tk-canvas-item-${item.id}`}
                        data-tk-highlighted={itemActive ? 'true' : 'false'}
                        style={activeGlow}
                        onClick={onItemClick}
                        x1={x1}
                        y1={y1}
                        x2={x2}
                        y2={y2}
                        stroke={itemActive ? '#38bdf8' : item.fill ?? '#0f172a'}
                        strokeWidth={itemActive ? (item.width ?? 2) + 2.5 : item.width ?? 2}
                        strokeLinecap="round"
                        className="cursor-pointer"
                      />
                    );
                  }
                  const pts: string[] = [];
                  for (let i = 0; i + 1 < item.coords.length; i += 2) {
                    pts.push(`${item.coords[i]},${item.coords[i + 1]}`);
                  }
                  return (
                    <polyline
                      key={item.id}
                      data-testid={`tk-canvas-item-${item.id}`}
                      data-tk-highlighted={itemActive ? 'true' : 'false'}
                      style={activeGlow}
                      onClick={onItemClick}
                      points={pts.join(' ')}
                      fill="none"
                      stroke={itemActive ? '#38bdf8' : item.fill ?? '#0f172a'}
                      strokeWidth={itemActive ? (item.width ?? 2) + 2.5 : item.width ?? 2}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="cursor-pointer"
                    />
                  );
                }

                if (item.kind === 'polygon' && item.coords.length >= 6) {
                  const pts: string[] = [];
                  for (let i = 0; i + 1 < item.coords.length; i += 2) {
                    pts.push(`${item.coords[i]},${item.coords[i + 1]}`);
                  }
                  return (
                    <polygon
                      key={item.id}
                      data-testid={`tk-canvas-item-${item.id}`}
                      data-tk-highlighted={itemActive ? 'true' : 'false'}
                      style={activeGlow}
                      onClick={onItemClick}
                      points={pts.join(' ')}
                      fill={item.fill ?? 'transparent'}
                      stroke={itemActive ? '#38bdf8' : item.outline ?? 'none'}
                      strokeWidth={itemActive ? Math.max(3, (item.width ?? 1) + 1.5) : item.width ?? 1}
                      className="cursor-pointer"
                    />
                  );
                }

                if (item.kind === 'text' && item.coords.length >= 2) {
                  const [x, y] = item.coords;
                  const f = parseSvgFont(item.font);
                  return (
                    <text
                      key={item.id}
                      data-testid={`tk-canvas-item-${item.id}`}
                      data-tk-highlighted={itemActive ? 'true' : 'false'}
                      style={activeGlow}
                      onClick={onItemClick}
                      x={x}
                      y={y}
                      fill={itemActive ? '#38bdf8' : item.fill ?? '#0f172a'}
                      fontSize={f.fontSize}
                      fontWeight={f.fontWeight}
                      fontFamily={f.fontFamily}
                      textAnchor={svgAnchor(item.anchor)}
                      dominantBaseline="middle"
                      className="cursor-pointer"
                    >
                      {item.text ?? ''}
                    </text>
                  );
                }

                return null;
              })}
            </svg>
          </div>
        );
      }

      default:
        return null;
    }
  };

  const rootHighlighted = checkWidgetActive(snapshot.root);

  return (
    <div
      ref={stageRef}
      data-testid="tkinter-window"
      data-tk-highlighted={rootHighlighted ? 'true' : 'false'}
      className={`w-full rounded-xl border bg-white shadow-sm overflow-hidden transition-shadow ${
        rootHighlighted ? 'border-sky-500 ring-2 ring-sky-500/50 shadow-md shadow-sky-500/15' : 'border-slate-300'
      }`}
    >
      {/* Desktop Window Title Bar */}
      <div
        data-testid="tkinter-titlebar"
        onClick={inspectionEnabled ? () => onInspectWidget(snapshot.root) : undefined}
        title={
          inspectionEnabled
            ? `Cliquer pour inspecter la fenêtre ${snapshot.root.variableName ?? 'Tk'} (ligne ${snapshot.root.sourceLine})`
            : undefined
        }
        className={`px-3 py-2 bg-slate-800 text-slate-100 flex items-center justify-between gap-2 select-none ${
          inspectionEnabled ? 'cursor-pointer' : ''
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex items-center gap-1.5 shrink-0" aria-hidden="true">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-400/90" />
            <span className="w-2.5 h-2.5 rounded-full bg-amber-400/90" />
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400/90" />
          </div>
          <span
            data-testid="tkinter-window-title"
            className="text-xs font-semibold truncate ml-1"
          >
            {snapshot.title}
          </span>
        </div>
        <span className="text-[10px] font-mono text-slate-400 shrink-0">
          tkinter · {snapshot.widgetCount} {snapshot.widgetCount > 1 ? 'widgets' : 'widget'}
        </span>
      </div>

      {/* Window Content Surface */}
      <div
        data-testid="tkinter-surface"
        style={{ backgroundColor: snapshot.bg }}
        className="p-3.5 min-h-[190px]"
      >
        {snapshot.root.children.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-500">
            Fenêtre <code className="font-mono">tk.Tk()</code> créée — ajoutez un widget puis appelez{' '}
            <code className="font-mono">.pack()</code> ou <code className="font-mono">.grid()</code>.
          </div>
        ) : (
          renderChildren(snapshot.root.children, snapshot.bg)
        )}
      </div>
    </div>
  );
}
