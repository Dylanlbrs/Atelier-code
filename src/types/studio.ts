export type CodeLanguage = 'html' | 'css' | 'js' | 'python';

export type WorkspaceMode = 'web' | 'script' | 'python';

export type ZoneTab = 'code' | 'preview' | 'learning';

export type LearningTab = 'inspection' | 'stepper' | 'challenges' | 'predict' | 'tutor';

export interface CodeFiles {
  html: string;
  css: string;
  js: string;
  python?: string;
  pythonModules?: Record<string, string>;
}

export type ConsoleLevel = 'log' | 'info' | 'warn' | 'error';

export interface ConsoleEntry {
  id: string;
  level: ConsoleLevel;
  message: string;
  timestamp: string;
  line?: number;
}

export type SelectionScope = 'line' | 'token';

export type SymbolKind =
  | 'code-line'
  | 'html-element'
  | 'html-label'
  | 'html-attr'
  | 'html-text'
  | 'css-rule'
  | 'css-property'
  | 'css-value'
  | 'js-function'
  | 'js-variable'
  | 'js-event'
  | 'js-dom'
  | 'js-api'
  | 'js-keyword'
  | 'js-operator'
  | 'js-literal'
  | 'py-class'
  | 'py-module'
  | 'py-function'
  | 'py-variable'
  | 'py-builtin'
  | 'py-keyword'
  | 'py-operator'
  | 'py-literal';

export interface CodeOccurrence {
  file: CodeLanguage;
  moduleFile?: string;
  line: number; // 1-based
  lineText: string;
  role: string;
}

export interface ProgramInteraction {
  targetSymbolId: string;
  targetName: string;
  targetFile: CodeLanguage;
  targetModuleFile?: string;
  relation: string;
}

export interface ProgramSymbol {
  id: string;
  name: string;
  kind: SymbolKind;
  kindLabel: string;
  primaryFile: CodeLanguage;
  primaryModuleFile?: string;
  primaryLine: number;
  summary: string;
  explanation: string;
  codePreview: string;
  occurrences: CodeOccurrence[];
  interactions: ProgramInteraction[];
  previewSelectors: string[];
  matchTokens: string[];
}

export interface CodeLineSegment {
  text: string;
  symbolId?: string;
  lineSymbolId?: string;
  isFallback?: boolean;
  tokenType:
    | 'comment'
    | 'tag'
    | 'attr'
    | 'string'
    | 'keyword'
    | 'number'
    | 'property'
    | 'punctuation'
    | 'plain';
}

export interface ProgramAnalysis {
  symbols: ProgramSymbol[];
  fileSegments: Record<CodeLanguage, CodeLineSegment[][]>;
  pythonModuleSegments?: Record<string, CodeLineSegment[][]>;
}

export interface PreviewClickedElement {
  tagName: string;
  id?: string;
  classList: string[];
  forAttr?: string;
  textContent: string;
  ancestors: { tagName: string; id?: string; classList: string[] }[];
}

export interface SampleProgram {
  id: string;
  order: number;
  category: 'Python' | 'Web Interactif' | 'JavaScript' | 'Libre';
  difficulty: 'Débutant' | 'Intermédiaire' | 'Libre';
  title: string;
  summary: string;
  mode: WorkspaceMode;
  defaultActiveFile: CodeLanguage;
  files: CodeFiles;
  defaultPythonInputs?: string[];
  source?: 'builtin' | 'procedural' | 'gemini';
}

export interface SavedScript {
  id: string;
  name: string;
  mode: WorkspaceMode;
  files: CodeFiles;
  updatedAt: string;
}

export interface TutorMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  timestamp: string;
}

export interface AiDescriptionOverride {
  summary: string;
  explanation: string;
}

export interface TracedVariable {
  name: string;
  value: string;
  typeLabel: string;
  changed: boolean;
  isNew: boolean;
  scope: string;
}

export interface ExecutionStep {
  stepIndex: number;
  line: number; // 1-based
  moduleFile?: string;
  lineText: string;
  action: string;
  variables: TracedVariable[];
  callStack: string[];
  output: string[];
}

export interface TranslatedError {
  errorType: string;
  title: string;
  explanation: string;
  suggestion: string;
  rawMessage: string;
  line?: number;
}

export interface PythonInputPrompt {
  index: number;
  prompt: string;
  value: string;
  line?: number;
  moduleFile?: string;
}

export interface PythonOutputEntry {
  index: number;
  text: string;
  line: number;
  moduleFile: string;
  stepIndex: number;
}

export type TkWidgetKind =
  | 'window'
  | 'frame'
  | 'label'
  | 'button'
  | 'entry'
  | 'checkbutton'
  | 'scale'
  | 'canvas'
  | 'listbox';

export interface TkCanvasItem {
  id: number;
  kind: 'rectangle' | 'oval' | 'line' | 'text' | 'polygon';
  coords: number[];
  fill?: string;
  outline?: string;
  width?: number;
  text?: string;
  font?: string;
  anchor?: string;
  tags: string[];
  sourceLine: number;
  moduleFile: string;
}

export interface TkWidgetNode {
  id: string;
  kind: TkWidgetKind;
  parentId: string | null;
  variableName?: string;
  sourceLine: number;
  moduleFile: string;
  commandName?: string;
  commandLine?: number;
  layout?: {
    manager: 'pack' | 'grid';
    side?: 'top' | 'bottom' | 'left' | 'right';
    fill?: 'none' | 'x' | 'y' | 'both';
    expand?: boolean;
    padx?: number;
    pady?: number;
    row?: number;
    column?: number;
    columnspan?: number;
  };
  props: {
    title?: string;
    text?: string;
    bg?: string;
    fg?: string;
    font?: string;
    width?: number;
    height?: number;
    padx?: number;
    pady?: number;
    relief?: string;
    bd?: number;
    value?: string;
    checked?: boolean;
    numericValue?: number;
    from_?: number;
    to?: number;
    orient?: 'horizontal' | 'vertical';
    label?: string;
    items?: string[];
    state?: 'normal' | 'disabled';
  };
  canvasItems?: TkCanvasItem[];
  children: TkWidgetNode[];
}

export interface PythonGuiSnapshot {
  title: string;
  bg: string;
  width: number;
  height: number;
  root: TkWidgetNode;
  widgetCount: number;
  hasActiveTimers: boolean;
}

export interface PythonExecutionResult {
  ok: boolean;
  output: string[];
  outputEntries?: PythonOutputEntry[];
  steps: ExecutionStep[];
  finalVariables: TracedVariable[];
  inputPrompts: PythonInputPrompt[];
  guiSnapshot?: PythonGuiSnapshot | null;
  error?: TranslatedError;
}

export interface PythonGuiSession {
  getResult: () => PythonExecutionResult;
  getSnapshot: () => PythonGuiSnapshot | null;
  clickButton: (widgetId: string) => PythonExecutionResult;
  setEntryValue: (widgetId: string, value: string) => PythonExecutionResult;
  toggleCheckbutton: (widgetId: string, checked: boolean) => PythonExecutionResult;
  setScaleValue: (widgetId: string, value: number) => PythonExecutionResult;
  tickTimers: (nowMs?: number) => { fired: boolean; result: PythonExecutionResult };
  hasPendingTimers: () => boolean;
  getNextTimerDelay: () => number | null;
  clearTimers: () => void;
}

export type GeneratorTopic =
  | 'aleatoire'
  | 'variables'
  | 'conditions'
  | 'boucles'
  | 'listes'
  | 'fonctions'
  | 'chaines'
  | 'dictionnaires'
  | 'classes'
  | 'exceptions'
  | 'modules';

export type ChallengeAssertion =
  | {
      type: 'output-contains';
      label: string;
      expected: string;
      inputs?: string[];
      caseInsensitive?: boolean;
    }
  | {
      type: 'output-equals';
      label: string;
      expected: string;
      inputs?: string[];
    }
  | {
      type: 'variable-equals';
      label: string;
      variableName: string;
      expected: string;
      inputs?: string[];
    }
  | {
      type: 'code-matches';
      label: string;
      pattern: string;
      file?: CodeLanguage;
      moduleFile?: string;
    };

export interface LearningChallenge {
  id: string;
  programId: string;
  language: 'python' | 'web' | 'js';
  title: string;
  objective: string;
  hints: string[];
  solutionSnippet: string;
  solutionFile: CodeLanguage;
  solutionModuleFile?: string;
  assertions?: ChallengeAssertion[];
  starterCode?: string;
  source?: 'builtin' | 'procedural' | 'gemini';
  topic?: string;
  difficulty?: 'Débutant' | 'Intermédiaire';
}

export interface ChallengeCheckResult {
  passed: boolean;
  summary: string;
  checks: { label: string; passed: boolean; detail?: string }[];
}

export interface PredictionQuestion {
  id: string;
  language: 'python' | 'js';
  difficulty: 'Débutant' | 'Intermédiaire';
  topic: string;
  title: string;
  code: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  source?: 'builtin' | 'procedural' | 'gemini';
  verifiedByEngine?: boolean;
}
