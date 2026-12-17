import { executeCommand, registerCommand } from "../commands/registry";
import { Emitter } from "../core/events";
import { KeyCode, KeyMod, keybindingFromEvent, keyCodeFromKeyboardEvent } from "../core/keybinding";
import { type IPosition, Position } from "../core/position";
import { type IRange, Range } from "../core/range";
import { type ISelection, Selection } from "../core/selection";
import { findColors } from "../features/productivity";
import { expandEmmet, isEmmetAbbreviation, parseSnippet } from "../features/snippets";
import { getProviders, onDidChangeProviders } from "../languages/features";
import { getLanguageConfiguration, getTokenizer } from "../languages/registry";
import type { CompletionItem, FoldingRange, Hover, SignatureHelp } from "../languages/types";
import { trackModelForMarkers, untrackModelForMarkers } from "../model/markers";
import { TextModel } from "../model/textModel";
import type {
  IMarkerData,
  IModelContentChangedEvent,
  IModelDecoration,
  IModelDeltaDecoration,
} from "../model/types";
import type { IStandaloneEditorConstructionOptions } from "../types/options";
import {
  type EditorFeatureConfiguration,
  getEditorConfig,
  isFeatureEnabled,
  isLanguageEnabled,
  onDidChangeEditorConfig,
} from "./config";
import { clamp, createElement, ensureStyles, measureCharWidth } from "./dom";
import { getTheme, getThemeCssVariables, getTokenStyle, onDidChangeTheme } from "./theme";

export interface IEditorAction {
  id: string;
  label: string;
  alias?: string;
  keybindings?: number[];
  contextMenuGroupId?: string;
  precondition?: string;
  run: (editor: CodeEditor, ...args: any[]) => any;
}

export interface IContentWidget {
  getId(): string;
  getDomNode(): HTMLElement;
  getPosition(): { position: IPosition; preference?: unknown[] } | null;
  allowEditorOverflow?: boolean;
}

export interface IOverlayWidget {
  getId(): string;
  getDomNode(): HTMLElement;
  getPosition(): { preference?: unknown[] } | null;
  allowEditorOverflow?: boolean;
}

export interface IViewZone {
  afterLineNumber: number;
  heightInLines?: number;
  heightInPx?: number;
  domNode?: HTMLElement;
  suppressMouseDown?: boolean;
}

interface ViewZoneEntry extends IViewZone {
  id: string;
}

interface UndoSnapshot {
  value: string;
  selections: Selection[];
}

interface FindWidgetRefs {
  root: HTMLDivElement;
  findInput: HTMLInputElement;
  replaceInput: HTMLInputElement;
  replaceRow: HTMLDivElement;
  count: HTMLSpanElement;
  caseButton: HTMLButtonElement;
  wordButton: HTMLButtonElement;
  regexButton: HTMLButtonElement;
  prevButton: HTMLButtonElement;
  nextButton: HTMLButtonElement;
  closeButton: HTMLButtonElement;
  replaceOneButton: HTMLButtonElement;
  replaceAllButton: HTMLButtonElement;
}

const DEFAULT_OPTIONS: Required<IStandaloneEditorConstructionOptions> = {
  readOnly: false,
  domReadOnly: false,
  theme: "vs-dark",
  language: "plaintext",
  ariaLabel: "Code editor",
  ariaRequired: false,
  screenReaderAnnounceInlineSuggestion: false,
  tabIndex: 0,
  automaticLayout: false,
  wordWrap: "off",
  wordWrapColumn: 80,
  wordWrapOverride1: "off",
  wordWrapOverride2: "off",
  wrappingIndent: "none",
  wrappingStrategy: "simple",
  wordWrapMinColumn: 1,
  wordWrapBreakBeforeCharacters: "([{'\"`",
  wordWrapBreakAfterCharacters: " \t})]?|&,;",
  wordWrapBreakObtrusiveCharacters: ".",
  lineNumbers: "on",
  lineNumbersMinChars: 3,
  lineDecorationsWidth: 10,
  lineHeight: 0,
  fontSize: 14,
  fontFamily:
    "ui-monospace, SFMono-Regular, Menlo, Consolas, 'Liberation Mono', 'Courier New', monospace",
  fontWeight: "normal",
  fontLigatures: false,
  letterSpacing: 0,
  tabSize: 4,
  insertSpaces: true,
  detectIndentation: true,
  trimAutoWhitespace: true,
  renderWhitespace: "selection",
  renderControlCharacters: true,
  renderLineHighlight: "line",
  renderLineHighlightOnlyWhenFocus: false,
  renderFinalNewline: "on",
  renderValidationDecorations: "editable",
  roundedSelection: true,
  cursorStyle: "line",
  cursorBlinking: "blink",
  cursorSmoothCaretAnimation: "off",
  cursorWidth: 2,
  cursorSurroundingLines: 0,
  cursorSurroundingLinesStyle: "default",
  cursorHeight: 1,
  selectionHighlight: true,
  occurrencesHighlight: "singleFile",
  selectionClipboard: true,
  selectOnLineNumbers: true,
  glyphMargin: true,
  folding: true,
  foldingHighlight: true,
  foldingStrategy: "auto",
  showFoldingControls: "mouseover",
  showUnused: true,
  unfoldingImmediately: false,
  smoothScrolling: false,
  mouseWheelZoom: false,
  mouseWheelScrollSensitivity: 1,
  fastScrollSensitivity: 5,
  multiCursorModifier: "alt",
  multiCursorMergeOverlapping: true,
  multiCursorPaste: "spread",
  accessibilitySupport: "auto",
  scrollBeyondLastLine: true,
  scrollBeyondLastColumn: 5,
  scrollbar: {
    vertical: "auto",
    horizontal: "auto",
    verticalScrollbarSize: 10,
    horizontalScrollbarSize: 10,
    useShadows: true,
    alwaysConsumeMouseWheel: true,
    scrollByPage: false,
  },
  minimap: {
    enabled: true,
    side: "right",
    showSlider: "mouseover",
    renderCharacters: true,
    maxColumn: 120,
    scale: 1,
  },
  find: {
    autoFindInSelection: "never",
    seedSearchStringFromSelection: "selection",
    addExtraSpaceOnTop: true,
    loop: true,
  },
  suggest: {
    showWords: true,
    showSnippets: true,
    showStatusBar: false,
    preview: true,
    previewMode: "prefix",
    insertMode: "insert",
    filterGraceful: true,
    localityBonus: false,
    shareSuggestSelections: false,
    snippetsPreventQuickSuggestions: false,
  },
  hover: { enabled: true, delay: 300, sticky: false, above: false },
  overviewRuler: { enabled: true, side: "right", showMarkers: true, size: 6 },
  overviewRulerLanes: 3,
  hideCursorInOverviewRuler: false,
  overviewRulerBorder: true,
  padding: { top: 0, bottom: 0 },
  comments: { insertSpace: true, ignoreEmptyLines: true },
  bracketPairColorization: { enabled: true, independentColorPoolPerBracketType: false },
  stickyScroll: { enabled: true, maxLineCount: 5 },
  lightbulb: { enabled: true },
  colorDecorators: true,
  colorDecoratorsLimit: 500,
  links: true,
  contextmenu: true,
  quickSuggestions: true,
  quickSuggestionsDelay: 10,
  suggestOnTriggerCharacters: true,
  acceptSuggestionOnEnter: "on",
  acceptSuggestionOnCommitCharacter: true,
  tabCompletion: "on",
  snippetSuggestions: "inline",
  wordBasedSuggestions: "currentDocument",
  parameterHints: { enabled: true, cycle: true },
  codeLens: true,
  codeLensFontFamily: "",
  codeLensFontSize: 0,
  formatOnType: false,
  formatOnPaste: false,
  autoIndent: "full",
  autoClosingBrackets: "languageDefined",
  autoClosingQuotes: "languageDefined",
  autoClosingOvertype: "auto",
  autoSurround: "languageDefined",
  autoClosingDelete: "auto",
  autoIndentOnPaste: true,
  formatOnPasteEnabled: false,
  tabFocusMode: false,
  emptySelectionClipboard: true,
  copyWithSyntaxHighlighting: true,
  matchBrackets: "always",
  bracketColorization: true,
  showSpaces: false,
  showDeprecated: true,
  colorDecoratorsActivatedOn: "clickAndHover",
  linkedEditing: false,
  renameOnType: false,
  inlayHints: { enabled: "on" },
  fixedOverflowWidgets: false,
  allowVariableLineHeights: false,
  allowVariableFonts: false,
  experimental: {},
  scrollbarHighlightOnWheel: false,
  alwaysConsumeMouseWheel: true,
  largeFileOptimizations: true,
  maxTokenizationLineLength: 20000,
  stopRenderingLineAfter: 10000,
  unicodeHighlight: {},
  features: {},
  guides: { bracketPairs: true, indentation: true, highlightActiveBracketPair: true },
  touchMode: false,
  value: null,
  model: null,
};

function mergeOptions(
  base: IStandaloneEditorConstructionOptions,
  next: IStandaloneEditorConstructionOptions,
): IStandaloneEditorConstructionOptions {
  return {
    ...base,
    ...next,
    scrollbar: { ...base.scrollbar, ...next.scrollbar },
    minimap: { ...base.minimap, ...next.minimap },
    find: { ...base.find, ...next.find },
    suggest: { ...base.suggest, ...next.suggest },
    hover: { ...base.hover, ...next.hover },
    overviewRuler: { ...base.overviewRuler, ...next.overviewRuler },
    padding: { ...base.padding, ...next.padding },
    comments: { ...base.comments, ...next.comments },
    bracketPairColorization: { ...base.bracketPairColorization, ...next.bracketPairColorization },
    stickyScroll: { ...base.stickyScroll, ...next.stickyScroll },
    lightbulb: { ...base.lightbulb, ...next.lightbulb },
    parameterHints: { ...base.parameterHints, ...next.parameterHints },
    inlayHints: { ...base.inlayHints, ...next.inlayHints },
    unicodeHighlight: { ...base.unicodeHighlight, ...next.unicodeHighlight },
    features: { ...base.features, ...next.features },
    guides: { ...base.guides, ...next.guides },
  };
}

function columnToOffset(line: string, column: number): number {
  return clamp(column - 1, 0, line.length);
}

function matchesWholeWord(model: TextModel, range: IRange): boolean {
  const start = model.getOffsetAt({ lineNumber: range.startLineNumber, column: range.startColumn });
  const end = model.getOffsetAt({ lineNumber: range.endLineNumber, column: range.endColumn });
  const text = model.getValue();
  const before = start > 0 ? (text[start - 1] ?? "") : "";
  const after = end < text.length ? (text[end] ?? "") : "";
  return !/[a-zA-Z0-9_$]/.test(before) && !/[a-zA-Z0-9_$]/.test(after);
}

const suggestIcons: Record<number, string> = {
  0: "◇",
  1: "▤",
  2: "ƒ",
  3: "▦",
  4: "▣",
  5: "▭",
  6: "◇",
  7: "▭",
  8: "◇",
  9: "▭",
  10: "▭",
  11: "◇",
  12: "ƒ",
  13: "◈",
  14: "◇",
  15: "▭",
  16: "◇",
  17: "◇",
  18: "◈",
  19: "▭",
  20: "↔",
  21: "▭",
  22: "◇",
  23: "▭",
  24: "▦",
  25: "▭",
  26: "▭",
  27: "◇",
};

export class CodeEditor {
  private readonly container: HTMLElement;
  private options: IStandaloneEditorConstructionOptions;
  private model: TextModel;
  private readonly root: HTMLDivElement;
  private readonly scrollEl: HTMLDivElement;
  private readonly linesEl: HTMLDivElement;
  private readonly inputEl: HTMLTextAreaElement;
  private readonly minimapEl: HTMLDivElement;
  private readonly minimapCanvas: HTMLCanvasElement;
  private readonly minimapSlider: HTMLDivElement;
  private readonly overviewEl: HTMLDivElement;
  private readonly findRefs: FindWidgetRefs;
  private readonly suggestEl: HTMLDivElement;
  private readonly hoverEl: HTMLDivElement;
  private readonly contextEl: HTMLDivElement;
  private readonly stickyEl: HTMLDivElement;
  private readonly liveEl: HTMLDivElement;
  private readonly disposables: Array<{ dispose(): void }> = [];
  private readonly modelDisposables: Array<{ dispose(): void }> = [];
  private readonly keyCommands = new Map<number, (event: KeyboardEvent) => void>();
  private readonly suggestHandlers = new Map<string, () => void>();
  private readonly actions = new Map<string, IEditorAction>();
  private readonly contentWidgets = new Map<string, IContentWidget>();
  private readonly overlayWidgets = new Map<string, IOverlayWidget>();
  private viewZones: ViewZoneEntry[] = [];
  private viewZoneCounter = 0;
  private commandCounter = 0;
  private diagnosticsTimer: ReturnType<typeof setTimeout> | null = null;
  private lastLanguageId = "";

  private selections: Selection[] = [new Selection(1, 1, 1, 1)];
  private focused = false;
  private disposed = false;
  private width = 0;
  private height = 0;
  private charWidth = 8.4;
  private lineHeight = 21;
  private gutterWidth = 48;
  private paddingTop = 0;
  private paddingBottom = 0;
  private contentWidth = 0;
  private contentHeight = 0;
  private maxLineLength = 0;

  private tokenCacheVersion = -1;
  private tokenCacheLanguage = "";
  private lineTokens: Array<Array<{ offset: number; type: string }>> = [];
  private tokenStacks: string[][] = [];

  private foldedStarts = new Map<number, number>();
  private foldRanges: FoldingRange[] = [];
  private hiddenLines = new Set<number>();

  private undoStack: UndoSnapshot[] = [];
  private redoStack: UndoSnapshot[] = [];
  private restoring = false;
  private composing = false;

  private findVisible = false;
  private findMatches: Range[] = [];
  private currentFindIndex = 0;
  private findCaseSensitive = false;
  private findWholeWord = false;
  private findRegex = false;

  private suggestVisible = false;
  private suggestItems: CompletionItem[] = [];
  private suggestIndex = 0;
  private hoverTimer: ReturnType<typeof setTimeout> | null = null;
  private targetLine: number | null = null;

  private readonly contentEmitter = new Emitter<IModelContentChangedEvent>();
  private readonly cursorPositionEmitter = new Emitter<{
    position: Position;
    secondaryPositions: Position[];
    source: string;
    reason: number;
  }>();
  private readonly cursorSelectionEmitter = new Emitter<{
    selection: Selection;
    secondarySelections: Selection[];
    source: string;
    reason: number;
  }>();
  private readonly modelEmitter = new Emitter<{
    oldModelUrl: string | null;
    newModelUrl: string | null;
  }>();
  private readonly modelLanguageEmitter = new Emitter<{
    oldLanguage: string;
    newLanguage: string;
  }>();
  private readonly modelOptionsEmitter = new Emitter<{
    oldOptions: unknown;
    newOptions: unknown;
  }>();
  private readonly modelDecorationsEmitter = new Emitter<{
    oldDecorations: string[];
    newDecorations: IModelDecoration[];
  }>();
  private readonly decorationsEmitter = new Emitter<{
    oldDecorations: string[];
    newDecorations: IModelDecoration[];
  }>();
  private readonly markersEmitter = new Emitter<{ markers: IMarkerData[] }>();
  private readonly configurationEmitter = new Emitter<{ hasChanged(id: string): boolean }>();
  private readonly scrollEmitter = new Emitter<{
    scrollTop: number;
    scrollLeft: number;
    scrollHeight: number;
    scrollWidth: number;
    scrollTopChanged: boolean;
    scrollLeftChanged: boolean;
  }>();
  private readonly focusTextEmitter = new Emitter<void>();
  private readonly blurTextEmitter = new Emitter<void>();
  private readonly focusWidgetEmitter = new Emitter<void>();
  private readonly blurWidgetEmitter = new Emitter<void>();
  private readonly keyDownEmitter = new Emitter<{ browserEvent: KeyboardEvent }>();
  private readonly keyUpEmitter = new Emitter<{ browserEvent: KeyboardEvent }>();
  private readonly mouseDownEmitter = new Emitter<{ browserEvent: MouseEvent; target: unknown }>();
  private readonly mouseUpEmitter = new Emitter<{ browserEvent: MouseEvent; target: unknown }>();
  private readonly contextMenuEmitter = new Emitter<{
    browserEvent: MouseEvent;
    target: unknown;
  }>();
  private readonly pasteEmitter = new Emitter<{ text: string; range: Range | null }>();
  private readonly disposeEmitter = new Emitter<void>();
  private readonly layoutEmitter = new Emitter<{ width: number; height: number }>();

  onDidChangeModelContent = this.contentEmitter.event;
  onDidChangeCursorPosition = this.cursorPositionEmitter.event;
  onDidChangeCursorSelection = this.cursorSelectionEmitter.event;
  onDidChangeModel = this.modelEmitter.event;
  onDidChangeModelLanguage = this.modelLanguageEmitter.event;
  onDidChangeModelOptions = this.modelOptionsEmitter.event;
  onDidChangeModelDecorations = this.modelDecorationsEmitter.event;
  onDidChangeDecorations = this.decorationsEmitter.event;
  onDidChangeMarkers = this.markersEmitter.event;
  onDidChangeConfiguration = this.configurationEmitter.event;
  onDidScrollChange = this.scrollEmitter.event;
  onDidFocusEditorText = this.focusTextEmitter.event;
  onDidBlurEditorText = this.blurTextEmitter.event;
  onDidFocusEditorWidget = this.focusWidgetEmitter.event;
  onDidBlurEditorWidget = this.blurWidgetEmitter.event;
  onKeyDown = this.keyDownEmitter.event;
  onKeyUp = this.keyUpEmitter.event;
  onMouseDown = this.mouseDownEmitter.event;
  onMouseUp = this.mouseUpEmitter.event;
  onContextMenu = this.contextMenuEmitter.event;
  onDidPaste = this.pasteEmitter.event;
  onDidDispose = this.disposeEmitter.event;
  onDidLayoutChange = this.layoutEmitter.event;

  constructor(container: HTMLElement, options: IStandaloneEditorConstructionOptions = {}) {
    if (typeof document === "undefined") {
      throw new Error("@hedystia/editor requires a browser document to create an editor.");
    }
    if (!container) {
      throw new Error("Editor container is required.");
    }
    ensureStyles();
    this.container = container;
    const config = getEditorConfig();
    this.options = mergeOptions(
      {
        ...DEFAULT_OPTIONS,
        theme: config.defaultTheme ?? DEFAULT_OPTIONS.theme,
        language: config.defaultLanguage ?? DEFAULT_OPTIONS.language,
      },
      options,
    );
    this.model =
      options.model ??
      new TextModel(options.value ?? "", options.language ?? config.defaultLanguage ?? "plaintext");
    if (!options.model && (options.tabSize !== undefined || options.insertSpaces !== undefined)) {
      this.model.updateOptions({
        tabSize: options.tabSize,
        insertSpaces: options.insertSpaces,
      });
    }
    trackModelForMarkers(this.model);

    this.root = createElement("div", "he-editor");
    this.root.tabIndex = -1;
    this.root.setAttribute("role", "code");
    this.root.setAttribute("aria-label", String(this.options.ariaLabel ?? "Code editor"));
    this.scrollEl = createElement("div", "he-scroll");
    this.linesEl = createElement("div", "he-lines");
    this.scrollEl.appendChild(this.linesEl);
    this.root.appendChild(this.scrollEl);

    this.inputEl = createElement("textarea", "he-input");
    this.inputEl.setAttribute("autocapitalize", "off");
    this.inputEl.setAttribute("autocorrect", "off");
    this.inputEl.setAttribute("autocomplete", "off");
    this.inputEl.setAttribute("spellcheck", "false");
    this.inputEl.setAttribute("wrap", "off");
    this.inputEl.setAttribute("aria-label", String(this.options.ariaLabel ?? "Code editor"));
    this.inputEl.tabIndex = Number(this.options.tabIndex ?? 0);
    this.root.appendChild(this.inputEl);

    this.minimapEl = createElement("div", "he-minimap");
    this.minimapCanvas = createElement("canvas");
    this.minimapSlider = createElement("div", "he-minimap-slider");
    this.minimapEl.appendChild(this.minimapCanvas);
    this.minimapEl.appendChild(this.minimapSlider);
    this.root.appendChild(this.minimapEl);

    this.overviewEl = createElement("div", "he-overview-ruler");
    this.root.appendChild(this.overviewEl);

    this.findRefs = this.buildFindWidget();
    this.suggestEl = createElement("div", "he-widget he-suggest-widget");
    this.suggestEl.style.display = "none";
    this.root.appendChild(this.suggestEl);
    this.hoverEl = createElement("div", "he-widget he-hover-widget");
    this.hoverEl.style.display = "none";
    this.root.appendChild(this.hoverEl);
    this.contextEl = createElement("div", "he-widget he-context-menu");
    this.contextEl.style.display = "none";
    this.root.appendChild(this.contextEl);
    this.stickyEl = createElement("div", "he-sticky-scroll");
    this.stickyEl.style.display = "none";
    this.root.appendChild(this.stickyEl);
    this.liveEl = createElement("div", "he-live-region");
    this.liveEl.setAttribute("aria-live", "polite");
    this.liveEl.setAttribute("aria-atomic", "true");
    this.root.appendChild(this.liveEl);

    container.appendChild(this.root);
    this.registerDefaultActions();
    this.disposables.push(
      onDidChangeEditorConfig(() => {
        this.applyTheme();
        this.updateFolds();
        this.render();
        this.requestDiagnostics();
      }),
    );
    this.bindModel();
    this.bindDomEvents();
    this.bindGlobalEvents();
    this.applyTheme();
    this.options.tabSize = this.model.getOptions().tabSize;
    this.options.insertSpaces = this.model.getOptions().insertSpaces;
    this.updateFolds();
    this.layout();
  }

  // ---------------------------------------------------------------------------
  // Event subscriptions
  // ---------------------------------------------------------------------------

  private bindModel(): void {
    for (const disposable of this.modelDisposables.splice(0)) {
      disposable.dispose();
    }
    this.lastLanguageId = this.model.getLanguageId();
    this.modelDisposables.push(
      this.model.onDidChangeContent((event) => {
        this.tokenCacheVersion = -1;
        this.updateFolds();
        if (!this.restoring) {
          this.render();
        }
        this.contentEmitter.fire(event);
        this.requestDiagnostics();
      }),
      this.model.onDidChangeLanguage((language) => {
        const oldLanguage = this.lastLanguageId;
        this.lastLanguageId = language;
        this.tokenCacheLanguage = "";
        this.tokenCacheVersion = -1;
        this.updateFolds();
        this.render();
        this.modelLanguageEmitter.fire({ oldLanguage, newLanguage: language });
        this.requestDiagnostics();
      }),
      this.model.onDidChangeOptions(() => {
        const resolved = this.model.getOptions();
        this.options.tabSize = resolved.tabSize;
        this.options.insertSpaces = resolved.insertSpaces;
        this.render();
        this.modelOptionsEmitter.fire({ oldOptions: resolved, newOptions: resolved });
      }),
      this.model.onDidChangeDecorations((event) => {
        this.render();
        this.modelDecorationsEmitter.fire(event);
        this.decorationsEmitter.fire(event);
      }),
      this.model.onDidChangeMarkers((event) => {
        this.renderOverview();
        this.markersEmitter.fire({ markers: this.model.getMarkers(event.owner) });
      }),
      this.model.onWillDispose(() => {
        this.render();
      }),
    );
  }

  private bindDomEvents(): void {
    this.disposables.push({
      dispose: () => {
        this.root.removeEventListener("mousedown", this.handleMouseDown);
        this.root.removeEventListener("mousemove", this.handleMouseMove);
        this.root.removeEventListener("mouseleave", this.handleMouseLeave);
        this.root.removeEventListener("contextmenu", this.handleContextMenu);
        this.root.removeEventListener("dblclick", this.handleDoubleClick);
        this.minimapEl.removeEventListener("mousedown", this.handleMinimapMouseDown);
        this.scrollEl.removeEventListener("scroll", this.handleScroll);
        this.scrollEl.removeEventListener("wheel", this.handleWheel);
        this.inputEl.removeEventListener("keydown", this.handleKeyDown);
        this.inputEl.removeEventListener("keyup", this.handleKeyUp);
        this.inputEl.removeEventListener("input", this.handleInput);
        this.inputEl.removeEventListener("copy", this.handleCopy);
        this.inputEl.removeEventListener("cut", this.handleCut);
        this.inputEl.removeEventListener("paste", this.handlePaste);
        this.inputEl.removeEventListener("focus", this.handleFocus);
        this.inputEl.removeEventListener("blur", this.handleBlur);
        this.inputEl.removeEventListener("compositionstart", this.handleCompositionStart);
        this.inputEl.removeEventListener("compositionend", this.handleCompositionEnd);
        window.removeEventListener("mousemove", this.handleDragMove);
        window.removeEventListener("mouseup", this.handleDragEnd);
      },
    });

    this.root.addEventListener("mousedown", this.handleMouseDown);
    this.root.addEventListener("mousemove", this.handleMouseMove);
    this.root.addEventListener("mouseleave", this.handleMouseLeave);
    this.root.addEventListener("contextmenu", this.handleContextMenu);
    this.root.addEventListener("dblclick", this.handleDoubleClick);
    this.minimapEl.addEventListener("mousedown", this.handleMinimapMouseDown);
    this.scrollEl.addEventListener("scroll", this.handleScroll);
    this.scrollEl.addEventListener("wheel", this.handleWheel, { passive: false });
    this.inputEl.addEventListener("keydown", this.handleKeyDown);
    this.inputEl.addEventListener("keyup", this.handleKeyUp);
    this.inputEl.addEventListener("input", this.handleInput);
    this.inputEl.addEventListener("copy", this.handleCopy);
    this.inputEl.addEventListener("cut", this.handleCut);
    this.inputEl.addEventListener("paste", this.handlePaste);
    this.inputEl.addEventListener("focus", this.handleFocus);
    this.inputEl.addEventListener("blur", this.handleBlur);
    this.inputEl.addEventListener("compositionstart", this.handleCompositionStart);
    this.inputEl.addEventListener("compositionend", this.handleCompositionEnd);
  }

  private bindGlobalEvents(): void {
    this.disposables.push(
      onDidChangeTheme((themeName) => {
        this.options.theme = themeName;
        this.applyTheme();
      }),
      onDidChangeProviders(() => {
        this.tokenCacheVersion = -1;
        this.render();
      }),
    );
    if (this.options.automaticLayout) {
      if (typeof ResizeObserver !== "undefined") {
        const observer = new ResizeObserver(() => this.layout());
        observer.observe(this.container);
        this.disposables.push({ dispose: () => observer.disconnect() });
      } else {
        const onResize = () => this.layout();
        window.addEventListener("resize", onResize);
        this.disposables.push({ dispose: () => window.removeEventListener("resize", onResize) });
      }
    }
  }

  /** True when a global config switch and the per-editor switch both allow a feature. */
  isFeatureEnabled(feature: keyof EditorFeatureConfiguration): boolean {
    if (this.options.features?.[feature] === false) {
      return false;
    }
    return isFeatureEnabled(feature);
  }

  private applyTheme(): void {
    const vars = getThemeCssVariables(this.options.theme);
    for (const [key, value] of Object.entries(vars)) {
      this.root.style.setProperty(key, value);
    }
    const theme = getTheme(this.options.theme);
    const light = theme.base === "vs" || theme.base === "hc-light";
    this.root.style.colorScheme = light ? "light" : "dark";
  }

  // ---------------------------------------------------------------------------
  // Layout and options
  // ---------------------------------------------------------------------------

  layout(dimension?: { width: number; height: number }): void {
    if (this.disposed) {
      return;
    }
    const rect = this.container.getBoundingClientRect();
    this.width = dimension?.width ?? (this.container.clientWidth || Math.round(rect.width) || 600);
    this.height =
      dimension?.height ?? (this.container.clientHeight || Math.round(rect.height) || 400);
    this.root.style.width = `${this.width}px`;
    this.root.style.height = `${this.height}px`;
    this.computeMetrics();
    this.render();
    this.layoutEmitter.fire({ width: this.width, height: this.height });
  }

  private computeMetrics(): void {
    this.lineHeight =
      Number(this.options.lineHeight) > 0
        ? Number(this.options.lineHeight)
        : Math.round(Number(this.options.fontSize ?? 14) * 1.5);
    this.charWidth = measureCharWidth(
      String(this.options.fontFamily ?? "monospace"),
      Number(this.options.fontSize ?? 14),
    );
    this.root.style.setProperty("--he-font-family", String(this.options.fontFamily));
    this.root.style.setProperty("--he-font-size", `${this.options.fontSize}px`);
    this.root.style.setProperty("--he-line-height", `${this.lineHeight}px`);
    this.paddingTop = Number(this.options.padding?.top ?? 0);
    this.paddingBottom = Number(this.options.padding?.bottom ?? 0);
    this.root.style.setProperty("--he-padding-top", `${this.paddingTop}px`);
    this.root.style.setProperty("--he-padding-bottom", `${this.paddingBottom}px`);
    const lineCount = this.model.getLineCount();
    this.gutterWidth =
      this.options.lineNumbers === "off"
        ? 0
        : Math.max(
            (Number(this.options.lineNumbersMinChars ?? 3) + 1) * this.charWidth + 26,
            String(lineCount).length * this.charWidth + 34,
          );
    this.root.style.setProperty("--he-gutter-width", `${this.gutterWidth}px`);
    const minimapEnabled =
      Boolean(this.options.minimap?.enabled) && this.isFeatureEnabled("minimap");
    this.minimapEl.style.display = minimapEnabled ? "block" : "none";
    this.overviewEl.style.right = minimapEnabled ? "76px" : "0px";
    this.overviewEl.style.display =
      this.options.overviewRuler?.enabled === false ? "none" : "block";
    this.root.classList.toggle("he-readonly", Boolean(this.options.readOnly));
    this.root.setAttribute("aria-readonly", this.options.readOnly ? "true" : "false");
    const wrap = this.isFeatureEnabled("wordWrap") && this.options.wordWrap !== "off";
    this.root.classList.toggle("he-word-wrap", wrap);
    this.root.classList.toggle(
      "he-touch",
      this.isFeatureEnabled("touchMode") && Boolean(this.options.touchMode),
    );
    this.root.classList.toggle(
      "he-guides",
      this.isFeatureEnabled("indentGuides") && this.options.guides?.indentation !== false,
    );
    this.root.classList.toggle(
      "he-bracket-guides",
      this.isFeatureEnabled("bracketGuides") && this.options.guides?.bracketPairs !== false,
    );
    this.root.classList.toggle(
      "he-bracket-colorization",
      this.isFeatureEnabled("bracketGuides") &&
        this.options.bracketPairColorization?.enabled !== false,
    );
    this.liveEl.style.display = this.isFeatureEnabled("accessibility") ? "block" : "none";
    this.minimapEl.style.pointerEvents = minimapEnabled ? "auto" : "none";
  }

  getLayoutInfo(): {
    width: number;
    height: number;
    contentWidth: number;
    contentHeight: number;
    contentLeft: number;
    contentTop: number;
  } {
    return {
      width: this.width,
      height: this.height,
      contentWidth: this.contentWidth,
      contentHeight: this.contentHeight,
      contentLeft: this.gutterWidth,
      contentTop: this.paddingTop,
    };
  }

  getOptions(): IStandaloneEditorConstructionOptions {
    return mergeOptions({ ...DEFAULT_OPTIONS }, this.options);
  }

  getOption(id: string): unknown {
    return (this.options as Record<string, unknown>)[id];
  }

  updateOptions(newOptions: IStandaloneEditorConstructionOptions): void {
    const old = this.options;
    this.options = mergeOptions(this.options, newOptions);
    if (newOptions.theme !== undefined) {
      this.applyTheme();
    }
    if (newOptions.tabSize !== undefined || newOptions.insertSpaces !== undefined) {
      this.model.updateOptions({
        tabSize: newOptions.tabSize,
        insertSpaces: newOptions.insertSpaces,
      });
    }
    if (newOptions.readOnly !== undefined || newOptions.domReadOnly !== undefined) {
      this.inputEl.readOnly = Boolean(this.options.readOnly || this.options.domReadOnly);
    }
    if (
      newOptions.automaticLayout !== undefined &&
      newOptions.automaticLayout !== old.automaticLayout
    ) {
      // Best-effort: re-bind layout observer.
      this.bindGlobalEvents();
    }
    if (newOptions.language && newOptions.language !== this.model.getLanguageId()) {
      this.model.setLanguageId(newOptions.language);
    }
    if (newOptions.theme !== undefined && newOptions.theme !== getTheme().base) {
      // Theme name is resolved by getThemeCssVariables.
    }
    this.computeMetrics();
    this.render();
    this.configurationEmitter.fire({ hasChanged: (id) => id in newOptions });
  }

  // ---------------------------------------------------------------------------
  // Model and content
  // ---------------------------------------------------------------------------

  getDomNode(): HTMLElement {
    return this.root;
  }

  getModel(): TextModel {
    return this.model;
  }

  setModel(model: TextModel | null): void {
    const next = model ?? new TextModel("", this.options.language ?? "plaintext");
    const oldUri = this.model.uri.toString();
    if (next === this.model) {
      return;
    }
    untrackModelForMarkers(this.model);
    this.model = next;
    trackModelForMarkers(this.model);
    this.tokenCacheVersion = -1;
    this.tokenCacheLanguage = "";
    this.foldedStarts.clear();
    this.hiddenLines.clear();
    this.selections = [new Selection(1, 1, 1, 1)];
    this.undoStack = [];
    this.redoStack = [];
    this.bindModel();
    this.updateFolds();
    this.computeMetrics();
    this.render();
    this.modelEmitter.fire({ oldModelUrl: oldUri, newModelUrl: next.uri.toString() });
    this.requestDiagnostics();
  }

  getValue(): string {
    return this.model.getValue();
  }

  setValue(value: string): void {
    this.model.setValue(value);
    this.selections = [new Selection(1, 1, 1, 1)];
    this.foldedStarts.clear();
    this.updateFolds();
    this.render();
  }

  getLanguageId(): string {
    return this.model.getLanguageId();
  }

  setLanguageId(languageId: string): void {
    this.model.setLanguageId(languageId);
  }

  executeEdits(
    source: string | null | undefined,
    edits: Array<{ range: IRange; text?: string | null }>,
  ): boolean {
    this.pushUndo();
    const applied = this.model.applyEdits(edits);
    if (applied.length > 0) {
      this.selections = [new Selection(1, 1, 1, 1)];
      const last = this.model.validatePosition(
        this.model.getPositionAt(this.model.getValue().length),
      );
      this.selections = [new Selection(last.lineNumber, last.column, last.lineNumber, last.column)];
      this.render();
      this.fireCursorEvents(source ?? "api", 1);
    }
    return true;
  }

  trigger(source: string, handlerId: string, payload?: unknown): unknown {
    const action = this.actions.get(handlerId);
    if (action) {
      return action.run(this, payload);
    }
    return executeCommand(handlerId, payload, this, source);
  }

  addAction(descriptor: IEditorAction): { dispose(): void } {
    this.actions.set(descriptor.id, descriptor);
    return {
      dispose: () => {
        if (this.actions.get(descriptor.id) === descriptor) {
          this.actions.delete(descriptor.id);
        }
      },
    };
  }

  getAction(id: string): IEditorAction | null {
    return this.actions.get(id) ?? null;
  }

  getSupportedActions(): IEditorAction[] {
    return Array.from(this.actions.values());
  }

  addCommand(
    keybinding: number,
    handler: (accessor?: unknown, ...args: any[]) => void,
    _context?: string,
  ): string | null {
    const id = `hedystia.editor.command.${++this.commandCounter}`;
    this.keyCommands.set(keybinding, (event) => handler(this, event));
    registerCommand(id, () => handler(this));
    return id;
  }

  getContribution(id: string): unknown {
    if (id.toLowerCase().includes("find")) {
      return {
        open: () => this.openFind(false),
        close: () => this.closeFind(),
        reveal: () => this.openFind(false),
      };
    }
    if (id.toLowerCase().includes("suggest")) {
      return { trigger: () => this.showSuggest(), cancel: () => this.hideSuggest() };
    }
    if (id.toLowerCase().includes("hover")) {
      return { show: () => this.showHoverAtPosition(this.getPosition()) };
    }
    if (id.toLowerCase().includes("contextmenu")) {
      return { show: () => this.openFind(false) };
    }
    return null;
  }

  private pushUndo(): void {
    if (this.restoring) {
      return;
    }
    this.undoStack.push({
      value: this.model.getValue(),
      selections: this.selections.map((selection) => selection.clone()),
    });
    if (this.undoStack.length > 200) {
      this.undoStack.shift();
    }
    this.redoStack = [];
  }

  private applySnapshot(snapshot: UndoSnapshot): void {
    this.restoring = true;
    this.model.setValue(snapshot.value);
    this.restoring = false;
    this.selections = snapshot.selections.map((selection) =>
      Selection.fromRange(this.model.validateRange(selection)),
    );
    this.tokenCacheVersion = -1;
    this.updateFolds();
    this.render();
    this.fireCursorEvents("undo", 0);
  }

  undo(): void {
    const snapshot = this.undoStack.pop();
    if (!snapshot) {
      return;
    }
    this.redoStack.push({
      value: this.model.getValue(),
      selections: this.selections.map((selection) => selection.clone()),
    });
    this.applySnapshot(snapshot);
  }

  redo(): void {
    const snapshot = this.redoStack.pop();
    if (!snapshot) {
      return;
    }
    this.undoStack.push({
      value: this.model.getValue(),
      selections: this.selections.map((selection) => selection.clone()),
    });
    this.applySnapshot(snapshot);
  }

  // ---------------------------------------------------------------------------
  // Selection and cursor
  // ---------------------------------------------------------------------------

  private normalizeSelection(value: ISelection | Range | IPosition): Selection {
    if (value instanceof Selection) {
      return value;
    }
    if (Selection.isISelection(value)) {
      return new Selection(
        value.selectionStartLineNumber,
        value.selectionStartColumn,
        value.positionLineNumber,
        value.positionColumn,
      );
    }
    if (value instanceof Range) {
      return Selection.fromRange(value);
    }
    const position = value as IPosition;
    return new Selection(
      position.lineNumber,
      position.column,
      position.lineNumber,
      position.column,
    );
  }

  getSelection(): Selection {
    return this.selections[0] ?? new Selection(1, 1, 1, 1);
  }

  getSelections(): Selection[] {
    return this.selections.map((selection) => selection.clone());
  }

  setSelection(selection: ISelection | Range | IPosition, source = "api"): void {
    const next = this.normalizeSelection(selection);
    this.selections = [next];
    this.render();
    this.revealPosition(next.getPosition());
    this.fireCursorEvents(source, 0);
  }

  setSelections(selections: Array<ISelection | Range | IPosition>, source = "api"): void {
    if (!selections || selections.length === 0) {
      return;
    }
    this.selections = selections.map((selection) => this.normalizeSelection(selection));
    this.render();
    this.revealPosition(this.getSelection().getPosition());
    this.fireCursorEvents(source, 0);
  }

  getPosition(): Position {
    return this.getSelection().getPosition();
  }

  setPosition(position: IPosition, source = "api"): void {
    const validated = this.model.validatePosition(position);
    this.setSelection(
      new Selection(validated.lineNumber, validated.column, validated.lineNumber, validated.column),
      source,
    );
  }

  getOffset(): number {
    return this.model.getOffsetAt(this.getPosition());
  }

  getSelectedText(): string {
    const selection = this.getSelection();
    if (selection.isEmpty()) {
      return "";
    }
    return this.model.getValueInRange(selection);
  }

  private fireCursorEvents(source: string, reason: number): void {
    const primary = this.getSelection();
    const position = primary.getPosition();
    this.cursorPositionEmitter.fire({
      position,
      secondaryPositions: this.selections.slice(1).map((selection) => selection.getPosition()),
      source,
      reason,
    });
    this.cursorSelectionEmitter.fire({
      selection: primary,
      secondarySelections: this.selections.slice(1).map((selection) => selection.clone()),
      source,
      reason,
    });
    if (this.isFeatureEnabled("accessibility")) {
      const lineText = this.model.getLineContent(position.lineNumber);
      this.liveEl.textContent = `Line ${position.lineNumber}, column ${position.column}: ${lineText}`;
      if (this.options.linkedEditing && this.isFeatureEnabled("linkedEditing")) {
        this.updateLinkedEditing();
      }
    }
  }

  private getLinkedTagRanges(): Range[] {
    const position = this.getPosition();
    const line = this.model.getLineContent(position.lineNumber);
    const pattern = /<\/?([A-Za-z][\w:-]*)/g;
    let match = pattern.exec(line);
    while (match !== null) {
      const startColumn = match.index + match[0].length - (match[1]?.length ?? 0) + 1;
      const endColumn = startColumn + (match[1]?.length ?? 0);
      if (position.column >= startColumn && position.column <= endColumn) {
        const name = match[1] ?? "";
        const ranges: Range[] = [
          new Range(position.lineNumber, startColumn, position.lineNumber, endColumn),
        ];
        const tagPattern = new RegExp(`<\\/?${name}(?=[\\s>/])`, "g");
        const text = this.model.getValue();
        let tagMatch = tagPattern.exec(text);
        while (tagMatch !== null) {
          const offset = tagMatch.index + (tagMatch[0].startsWith("</") ? 2 : 1);
          const pos = this.model.getPositionAt(offset);
          ranges.push(
            new Range(pos.lineNumber, pos.column, pos.lineNumber, pos.column + name.length),
          );
          tagMatch = tagPattern.exec(text);
        }
        return ranges;
      }
      match = pattern.exec(line);
    }
    return [];
  }

  private updateLinkedEditing(): void {
    if (!this.isFeatureEnabled("linkedEditing")) {
      return;
    }
    const ranges = this.getLinkedTagRanges();
    if (ranges.length < 2) {
      return;
    }
    this.linkedEditingRanges = ranges;
  }

  private linkedEditingRanges: Range[] = [];

  /** Return ranges of the matching HTML/JSX tag names at the cursor. */
  getLinkedEditingRanges(): Range[] {
    if (!this.isFeatureEnabled("linkedEditing")) {
      return [];
    }
    return this.getLinkedTagRanges();
  }

  focus(): void {
    this.inputEl.focus({ preventScroll: true });
  }

  hasTextFocus(): boolean {
    return typeof document !== "undefined" && document.activeElement === this.inputEl;
  }

  hasWidgetFocus(): boolean {
    return Boolean(this.root.contains(document.activeElement));
  }

  // ---------------------------------------------------------------------------
  // Decorations, markers, view zones and widgets
  // ---------------------------------------------------------------------------

  deltaDecorations(oldDecorations: string[], newDecorations: IModelDeltaDecoration[]): string[] {
    return this.model.deltaDecorations(oldDecorations, newDecorations);
  }

  createDecorationsCollection(decorations?: IModelDeltaDecoration[]) {
    return this.model.createDecorationsCollection(decorations);
  }

  getDecorationRange(id: string): Range | null {
    return this.model.getDecorationRange(id);
  }

  getDecorations(ownerId = 0): IModelDecoration[] {
    return this.model.getAllDecorations(ownerId);
  }

  getLineDecorations(lineNumber: number): IModelDecoration[] {
    return this.model.getLineDecorations(lineNumber);
  }

  getDecorationsInRange(range: IRange): IModelDecoration[] {
    return this.model.getDecorationsInRange(range);
  }

  setModelMarkers(owner: string, markers: IMarkerData[]): void {
    this.model.setMarkers(owner, markers);
  }

  changeViewZones(
    callback: (accessor: {
      addZone(zone: IViewZone): string;
      removeZone(id: string): void;
      layoutZone(id: string): void;
    }) => void,
  ): void {
    callback({
      addZone: (zone) => {
        const id = `zone${++this.viewZoneCounter}`;
        this.viewZones.push({ ...zone, id });
        this.render();
        return id;
      },
      removeZone: (id) => {
        const index = this.viewZones.findIndex((zone) => zone.id === id);
        if (index >= 0) {
          this.viewZones.splice(index, 1);
          this.render();
        }
      },
      layoutZone: () => this.render(),
    });
  }

  addContentWidget(widget: IContentWidget): void {
    this.contentWidgets.set(widget.getId(), widget);
    const node = widget.getDomNode();
    node.style.position = "absolute";
    node.style.zIndex = "20";
    this.root.appendChild(node);
    this.layoutContentWidget(widget);
  }

  removeContentWidget(widget: IContentWidget): void {
    this.contentWidgets.delete(widget.getId());
    widget.getDomNode().remove();
  }

  layoutContentWidget(widget: IContentWidget): void {
    const position = widget.getPosition();
    if (!position) {
      return;
    }
    const visible = this.getScrolledVisiblePosition(position.position);
    const node = widget.getDomNode();
    node.style.top = `${visible.top}px`;
    node.style.left = `${visible.left}px`;
  }

  addOverlayWidget(widget: IOverlayWidget): void {
    this.overlayWidgets.set(widget.getId(), widget);
    const node = widget.getDomNode();
    node.style.position = "absolute";
    node.style.zIndex = "22";
    this.root.appendChild(node);
  }

  removeOverlayWidget(widget: IOverlayWidget): void {
    this.overlayWidgets.delete(widget.getId());
    widget.getDomNode().remove();
  }

  layoutOverlayWidget(widget: IOverlayWidget): void {
    widget.getDomNode().style.position = "absolute";
  }

  // ---------------------------------------------------------------------------
  // Scrolling and positions
  // ---------------------------------------------------------------------------

  getScrollTop(): number {
    return this.scrollEl.scrollTop;
  }

  getScrollLeft(): number {
    return this.scrollEl.scrollLeft;
  }

  getScrollHeight(): number {
    return this.scrollEl.scrollHeight;
  }

  getScrollWidth(): number {
    return this.scrollEl.scrollWidth;
  }

  setScrollTop(value: number): void {
    this.scrollEl.scrollTop = value;
  }

  setScrollLeft(value: number): void {
    this.scrollEl.scrollLeft = value;
  }

  setScrollPosition(position: { scrollTop?: number; scrollLeft?: number }): void {
    if (position.scrollTop !== undefined) {
      this.scrollEl.scrollTop = position.scrollTop;
    }
    if (position.scrollLeft !== undefined) {
      this.scrollEl.scrollLeft = position.scrollLeft;
    }
  }

  getScrollPosition(): { scrollTop: number; scrollLeft: number } {
    return { scrollTop: this.scrollEl.scrollTop, scrollLeft: this.scrollEl.scrollLeft };
  }

  private lineTop(lineNumber: number): number {
    let visibleIndex = 0;
    for (let line = 1; line < lineNumber; line++) {
      if (!this.hiddenLines.has(line)) {
        visibleIndex++;
      }
    }
    return this.paddingTop + visibleIndex * this.lineHeight;
  }

  getTopForLineNumber(lineNumber: number): number {
    return this.lineTop(lineNumber);
  }

  getTopForPosition(lineNumber: number, _column: number): number {
    return this.lineTop(lineNumber);
  }

  getScrolledVisiblePosition(position: IPosition): { top: number; left: number; height: number } {
    const validated = this.model.validatePosition(position);
    return {
      top: this.lineTop(validated.lineNumber) - this.scrollEl.scrollTop,
      left:
        this.gutterWidth + 6 + (validated.column - 1) * this.charWidth - this.scrollEl.scrollLeft,
      height: this.lineHeight,
    };
  }

  getVisibleRanges(): Range[] {
    const lineCount = this.model.getLineCount();
    const firstLine = clamp(
      Math.floor((this.scrollEl.scrollTop - this.paddingTop) / this.lineHeight) + 1,
      1,
      lineCount,
    );
    const lastLine = clamp(
      Math.floor((this.scrollEl.scrollTop + this.height - this.paddingTop) / this.lineHeight) + 1,
      1,
      lineCount,
    );
    return [new Range(firstLine, 1, lastLine, this.model.getLineMaxColumn(lastLine))];
  }

  revealLine(lineNumber: number, scrollType = 0): void {
    this.revealLineInCenterIfOutsideViewport(lineNumber, scrollType);
  }

  revealLineInCenter(lineNumber: number, _scrollType = 0): void {
    const top = this.lineTop(clamp(lineNumber, 1, this.model.getLineCount()));
    this.scrollEl.scrollTop = Math.max(0, top - this.height / 2 + this.lineHeight / 2);
  }

  revealLineInCenterIfOutsideViewport(lineNumber: number, _scrollType = 0): void {
    const top = this.lineTop(clamp(lineNumber, 1, this.model.getLineCount()));
    const bottom = top + this.lineHeight;
    if (top < this.scrollEl.scrollTop) {
      this.scrollEl.scrollTop = Math.max(0, top - this.lineHeight);
    } else if (bottom > this.scrollEl.scrollTop + this.height) {
      this.scrollEl.scrollTop = bottom - this.height + this.lineHeight;
    }
  }

  revealPosition(position: IPosition, scrollType = 0): void {
    this.revealLineInCenterIfOutsideViewport(position.lineNumber, scrollType);
  }

  revealPositionInCenter(position: IPosition, _scrollType = 0): void {
    this.revealLineInCenter(position.lineNumber);
  }

  revealRange(range: IRange, _scrollType = 0): void {
    this.revealLineInCenterIfOutsideViewport(range.startLineNumber);
    this.revealLineInCenterIfOutsideViewport(range.endLineNumber);
  }

  revealRangeInCenter(range: IRange, _scrollType = 0): void {
    this.revealLineInCenter(range.startLineNumber);
  }

  getTargetAtClientPoint(
    clientX: number,
    clientY: number,
  ): { position: Position; range: Range } | null {
    const rect = this.root.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    if (x < 0 || y < 0 || x > this.width || y > this.height) {
      return null;
    }
    const contentY = y + this.scrollEl.scrollTop - this.paddingTop;
    const line = clamp(Math.floor(contentY / this.lineHeight) + 1, 1, this.model.getLineCount());
    const contentX = x - this.gutterWidth - 6 + this.scrollEl.scrollLeft;
    const column = clamp(
      Math.round(contentX / this.charWidth) + 1,
      1,
      this.model.getLineMaxColumn(line),
    );
    const position = new Position(line, column);
    return { position, range: new Range(line, column, line, column) };
  }

  // ---------------------------------------------------------------------------
  // Rendering
  // ---------------------------------------------------------------------------

  private updateFolds(): void {
    this.foldRanges = [];
    if (!this.options.folding || !isFeatureEnabled("folding")) {
      this.hiddenLines.clear();
      return;
    }
    const lines = this.model.getLinesContent();
    const indents = lines.map((line) => {
      let width = 0;
      for (const char of line) {
        if (char === " ") {
          width++;
        } else if (char === "\t") {
          width += Number(this.options.tabSize ?? 4);
        } else {
          break;
        }
      }
      return { width, blank: line.trim().length === 0 };
    });
    for (let index = 0; index < lines.length; index++) {
      const current = indents[index]!;
      if (current.blank) {
        continue;
      }
      let end = -1;
      for (let next = index + 1; next < lines.length; next++) {
        const candidate = indents[next]!;
        if (candidate.blank) {
          continue;
        }
        if (candidate.width > current.width) {
          end = next + 1;
        } else {
          break;
        }
      }
      if (end > index + 1) {
        this.foldRanges.push({ start: index + 1, end });
      }
    }
    for (const startLine of Array.from(this.foldedStarts.keys())) {
      if (!this.foldRanges.some((range) => range.start === startLine)) {
        this.foldedStarts.delete(startLine);
      }
    }
    this.hiddenLines.clear();
    for (const [start, end] of this.foldedStarts) {
      for (let line = start + 1; line <= end; line++) {
        this.hiddenLines.add(line);
      }
    }
  }

  private getLineTokenData(lineNumber: number): {
    tokens: Array<{ offset: number; type: string }>;
    stack: string[];
  } {
    const languageId = this.model.getLanguageId();
    if (this.tokenCacheVersion !== this.model.versionId || this.tokenCacheLanguage !== languageId) {
      const tokenizer = getTokenizer(languageId);
      const lines = this.model.getLinesContent();
      this.lineTokens = [];
      this.tokenStacks = [];
      let stack = ["root"];
      for (const line of lines) {
        const tokenized = tokenizer.tokenize(line, stack);
        this.lineTokens.push(
          tokenized.tokens.length > 0 ? tokenized.tokens : [{ offset: 0, type: "" }],
        );
        this.tokenStacks.push(tokenized.ruleStack);
        stack = tokenized.ruleStack;
      }
      this.tokenCacheVersion = this.model.versionId;
      this.tokenCacheLanguage = languageId;
    }
    return {
      tokens: this.lineTokens[lineNumber - 1] ?? [{ offset: 0, type: "" }],
      stack: this.tokenStacks[lineNumber - 1] ?? ["root"],
    };
  }

  private getWordHighlights(): Range[] {
    if (this.options.occurrencesHighlight === "off" || !this.options.selectionHighlight) {
      return [];
    }
    const word = this.model.getWordAtPosition(this.getPosition());
    if (!word || word.word.length < 2) {
      return [];
    }
    return this.model
      .findMatches(word.word, null, false, true, null, false, 500)
      .map((match) => Range.lift(match.range));
  }

  private buildSegments(
    line: string,
    lineNumber: number,
  ): Array<{ start: number; end: number; tokenType: string; classes: string[] }> {
    const length = line.length;
    const tokens = this.getLineTokenData(lineNumber).tokens;
    const overlays: Array<{ start: number; end: number; className: string }> = [];
    const addOverlay = (range: IRange, className: string) => {
      if (lineNumber < range.startLineNumber || lineNumber > range.endLineNumber) {
        return;
      }
      const start =
        lineNumber === range.startLineNumber ? columnToOffset(line, range.startColumn) : 0;
      const end =
        lineNumber === range.endLineNumber ? columnToOffset(line, range.endColumn) : length;
      if (end > start) {
        overlays.push({ start, end, className });
      }
    };

    for (const selection of this.selections) {
      if (selection.isEmpty()) {
        continue;
      }
      addOverlay(selection, "he-selected");
    }
    for (const decoration of this.model.getLineDecorations(lineNumber)) {
      const className = decoration.options.inlineClassName ?? decoration.options.className ?? "";
      if (className) {
        addOverlay(decoration.range, className);
      }
    }
    for (const marker of this.model.getMarkers()) {
      addOverlay(marker, "he-decoration");
    }
    this.findMatches.forEach((range, index) => {
      addOverlay(
        range,
        index === this.currentFindIndex ? "he-find-match-current" : "he-find-match",
      );
    });
    for (const range of this.getWordHighlights()) {
      addOverlay(range, "he-word-highlight");
    }
    if (this.options.linkedEditing && this.isFeatureEnabled("linkedEditing")) {
      for (const range of this.linkedEditingRanges) {
        addOverlay(range, "he-linked-editing");
      }
    }

    const tokenStarts = tokens.map((token) => clamp(token.offset, 0, length));
    const boundaries = new Set<number>([0, length]);
    for (const start of tokenStarts) {
      boundaries.add(start);
    }
    for (const overlay of overlays) {
      boundaries.add(clamp(overlay.start, 0, length));
      boundaries.add(clamp(overlay.end, 0, length));
    }
    const sorted = Array.from(boundaries).sort((a, b) => a - b);
    const result: Array<{ start: number; end: number; tokenType: string; classes: string[] }> = [];
    for (let index = 0; index < sorted.length - 1; index++) {
      const start = sorted[index]!;
      const end = sorted[index + 1]!;
      if (end <= start) {
        continue;
      }
      let tokenType = "";
      for (const token of tokens) {
        if (token.offset <= start) {
          tokenType = token.type;
        } else {
          break;
        }
      }
      const classes: string[] = [];
      for (const overlay of overlays) {
        if (overlay.start <= start && overlay.end >= end) {
          classes.push(overlay.className);
        }
      }
      result.push({ start, end, tokenType, classes });
    }
    return result;
  }

  private render(): void {
    if (this.disposed || !this.root) {
      return;
    }
    const lineCount = this.model.getLineCount();
    const currentLine = this.getPosition().lineNumber;
    const markers = this.model.getMarkers();
    const markerLines = new Map<number, IMarkerData[]>();
    for (const marker of markers) {
      for (let line = marker.startLineNumber; line <= marker.endLineNumber; line++) {
        const list = markerLines.get(line) ?? [];
        list.push(marker);
        markerLines.set(line, list);
      }
    }

    const fragment = document.createDocumentFragment();
    let visibleCount = 0;
    let maxLength = 0;
    this.bracketDepth = 0;
    const largeFile =
      this.isFeatureEnabled("largeFileOptimizations") &&
      this.options.largeFileOptimizations !== false &&
      lineCount > 3000;
    const visibleStart = largeFile
      ? clamp(Math.floor(this.scrollEl.scrollTop / this.lineHeight) - 20, 1, lineCount)
      : 1;
    const visibleEnd = largeFile
      ? clamp(
          Math.ceil((this.scrollEl.scrollTop + this.height) / this.lineHeight) + 20,
          1,
          lineCount,
        )
      : lineCount;
    let leadingHidden = 0;
    if (largeFile) {
      for (let line = 1; line < visibleStart; line++) {
        if (!this.hiddenLines.has(line)) {
          leadingHidden++;
        }
      }
      if (leadingHidden > 0) {
        const spacer = createElement("div", "he-spacer he-spacer-top");
        spacer.style.height = `${leadingHidden * this.lineHeight}px`;
        fragment.appendChild(spacer);
      }
    }
    for (let lineNumber = 1; lineNumber <= lineCount; lineNumber++) {
      if (this.hiddenLines.has(lineNumber)) {
        continue;
      }
      visibleCount++;
      if (lineNumber < visibleStart || lineNumber > visibleEnd) {
        maxLength = Math.max(maxLength, this.model.getLineContent(lineNumber).length);
        continue;
      }
      const lineText = this.model.getLineContent(lineNumber);
      maxLength = Math.max(maxLength, lineText.length);
      const line = createElement("div", "he-line");
      line.dataset.line = String(lineNumber);
      if (lineNumber === currentLine) {
        line.classList.add("he-active");
      }
      const foldRange = this.foldRanges.find((range) => range.start === lineNumber);
      if (foldRange && this.foldedStarts.get(lineNumber) === foldRange.end) {
        line.classList.add("he-folded");
      }

      const gutter = createElement("div", "he-gutter");
      if (this.options.folding && foldRange) {
        const foldGlyph = createElement("span", "he-fold-glyph");
        foldGlyph.textContent = "▾";
        foldGlyph.title = "Toggle fold";
        foldGlyph.addEventListener("mousedown", (event) => {
          event.stopPropagation();
          event.preventDefault();
          this.toggleFold(lineNumber);
        });
        gutter.appendChild(foldGlyph);
      }
      if (this.options.glyphMargin) {
        const glyph = createElement("span", "he-glyph");
        const lineMarkers = markerLines.get(lineNumber);
        if (lineMarkers && lineMarkers.length > 0) {
          const severe =
            lineMarkers.find((marker) => marker.severity === 8) ??
            lineMarkers.find((marker) => marker.severity === 4) ??
            lineMarkers[0]!;
          glyph.textContent = severe.severity === 8 ? "●" : severe.severity === 4 ? "▲" : "ℹ";
          glyph.style.color =
            severe.severity === 8
              ? "var(--he-error)"
              : severe.severity === 4
                ? "var(--he-warning)"
                : "var(--he-info)";
          glyph.title = severe.message;
        }
        gutter.appendChild(glyph);
      }
      if (this.options.lineNumbers !== "off") {
        const lineNumberEl = createElement("span", "he-line-number");
        if (typeof this.options.lineNumbers === "function") {
          lineNumberEl.textContent = this.options.lineNumbers(lineNumber);
        } else if (this.options.lineNumbers === "relative") {
          lineNumberEl.textContent =
            lineNumber === currentLine
              ? String(lineNumber)
              : String(Math.abs(lineNumber - currentLine));
        } else if (this.options.lineNumbers === "interval") {
          lineNumberEl.textContent =
            lineNumber === 1 || lineNumber % 10 === 0 || lineNumber === currentLine
              ? String(lineNumber)
              : "";
        } else {
          lineNumberEl.textContent = String(lineNumber);
        }
        gutter.appendChild(lineNumberEl);
      }
      line.appendChild(gutter);

      const content = createElement("div", "he-line-content");
      if (lineText.length > 0) {
        const segments = this.buildSegments(lineText, lineNumber);
        for (const segment of segments) {
          const span = createElement("span", "he-token");
          span.textContent = lineText.slice(segment.start, segment.end);
          const style = getTokenStyle(segment.tokenType);
          if (style.color) {
            span.style.color = style.color;
          }
          if (style.fontStyle?.includes("italic")) {
            span.style.fontStyle = "italic";
          }
          if (style.fontStyle?.includes("bold")) {
            span.style.fontWeight = "bold";
          }
          if (style.fontStyle?.includes("underline")) {
            span.style.textDecoration = "underline";
          }
          const baseType = segment.tokenType.split(".")[0];
          if (baseType) {
            span.classList.add(`tok-${baseType}`);
          }
          for (const className of segment.classes) {
            span.classList.add(...className.split(/\s+/).filter(Boolean));
          }
          if (this.options.renderWhitespace === "all" && /^\s+$/.test(span.textContent ?? "")) {
            span.classList.add("he-whitespace");
          }
          if (
            this.isFeatureEnabled("bracketGuides") &&
            this.options.bracketPairColorization?.enabled !== false
          ) {
            const bracketText = span.textContent ?? "";
            if (/^[()[\]{}]$/.test(bracketText)) {
              if (/[([{]/.test(bracketText)) {
                this.bracketDepth++;
              } else {
                this.bracketDepth = Math.max(0, this.bracketDepth - 1);
              }
              span.classList.add(`he-bracket-color-${this.bracketDepth % 4}`);
            }
          }
          content.appendChild(span);
        }
      }
      if (
        this.isFeatureEnabled("colorPicker") &&
        this.options.colorDecorators !== false &&
        (this.model.getLanguageId() === "css" || this.model.getLanguageId() === "html")
      ) {
        for (const color of findColors(this.model)) {
          if (color.lineNumber !== lineNumber) {
            continue;
          }
          const swatch = createElement("span", "he-color-swatch");
          swatch.style.background = color.value;
          swatch.title = `${color.value} — click to pick a color`;
          swatch.addEventListener("mousedown", (event) => {
            event.preventDefault();
            event.stopPropagation();
            this.openColorPicker(color);
          });
          content.appendChild(swatch);
        }
      }
      this.selections.forEach((selection, index) => {
        const position = selection.getPosition();
        if (position.lineNumber !== lineNumber) {
          return;
        }
        const cursor = createElement(
          "span",
          index === 0 ? "he-cursor" : "he-cursor he-cursor-secondary",
        );
        const left = 6 + (position.column - 1) * this.charWidth;
        cursor.style.left = `${left}px`;
        cursor.style.width = `${Number(this.options.cursorWidth ?? 2)}px`;
        cursor.style.height = `${this.lineHeight}px`;
        content.appendChild(cursor);
      });
      line.appendChild(content);
      fragment.appendChild(line);

      const zones = this.viewZones.filter((zone) => zone.afterLineNumber === lineNumber);
      for (const zone of zones) {
        const zoneEl = zone.domNode ?? createElement("div", "he-view-zone");
        if (!zone.domNode) {
          zoneEl.textContent = "";
        }
        if (zone.heightInPx) {
          zoneEl.style.height = `${zone.heightInPx}px`;
        } else if (zone.heightInLines) {
          zoneEl.style.height = `${zone.heightInLines * this.lineHeight}px`;
        }
        fragment.appendChild(zoneEl);
      }
    }

    if (largeFile) {
      let renderedLines = 0;
      for (let line = visibleStart; line <= visibleEnd; line++) {
        if (!this.hiddenLines.has(line)) {
          renderedLines++;
        }
      }
      const trailingHidden = Math.max(0, visibleCount - leadingHidden - renderedLines);
      if (trailingHidden > 0) {
        const spacer = createElement("div", "he-spacer he-spacer-bottom");
        spacer.style.height = `${trailingHidden * this.lineHeight}px`;
        fragment.appendChild(spacer);
      }
    }
    this.linesEl.replaceChildren(fragment);
    this.maxLineLength = maxLength;
    const totalLines = Math.max(1, visibleCount);
    this.contentHeight =
      this.paddingTop +
      totalLines * this.lineHeight +
      this.paddingBottom +
      this.viewZones.reduce(
        (sum, zone) => sum + (zone.heightInPx ?? (zone.heightInLines ?? 0) * this.lineHeight),
        0,
      );
    this.contentWidth = this.gutterWidth + 6 + maxLength * this.charWidth + 40;
    this.scrollEl.style.minHeight = "100%";
    this.linesEl.style.minHeight = `${this.contentHeight}px`;
    this.renderStickyScroll(lineCount, currentLine);
    this.renderMinimap();
    this.renderOverview();
    this.syncInput();
  }

  private bracketDepth = 0;

  private renderStickyScroll(lineCount: number, currentLine: number): void {
    if (
      !this.isFeatureEnabled("stickyScroll") ||
      this.options.stickyScroll?.enabled === false ||
      lineCount < 2
    ) {
      this.stickyEl.style.display = "none";
      return;
    }
    const maxLines = Math.max(1, Number(this.options.stickyScroll?.maxLineCount ?? 5));
    const ancestors = this.foldRanges
      .filter((range) => range.start < currentLine && range.end >= currentLine)
      .sort((a, b) => a.start - b.start)
      .slice(-maxLines);
    if (ancestors.length === 0) {
      this.stickyEl.style.display = "none";
      this.stickyEl.replaceChildren();
      return;
    }
    this.stickyEl.replaceChildren();
    for (const range of ancestors) {
      const row = createElement("div", "he-sticky-line");
      row.textContent = this.model.getLineContent(range.start);
      row.addEventListener("mousedown", () => {
        this.setPosition({ lineNumber: range.start, column: 1 });
      });
      this.stickyEl.appendChild(row);
    }
    this.stickyEl.style.display = "block";
  }

  private openColorPicker(color: ReturnType<typeof findColors>[number]): void {
    if (!this.isFeatureEnabled("colorPicker")) {
      return;
    }
    const input = document.createElement("input");
    input.type = "color";
    input.value = `#${Math.round(color.red * 255)
      .toString(16)
      .padStart(2, "0")}${Math.round(color.green * 255)
      .toString(16)
      .padStart(2, "0")}${Math.round(color.blue * 255)
      .toString(16)
      .padStart(2, "0")}`;
    input.className = "he-color-input";
    input.addEventListener("input", () => {
      const range = new Range(
        color.lineNumber,
        color.startColumn,
        color.lineNumber,
        color.endColumn,
      );
      this.pushUndo();
      this.model.applyEdits([{ range, text: input.value }]);
    });
    input.addEventListener("blur", () => input.remove());
    this.root.appendChild(input);
    input.focus();
    input.click();
  }

  private renderMinimap(): void {
    if (!this.options.minimap?.enabled || !isFeatureEnabled("minimap")) {
      return;
    }
    const height = Math.max(1, this.height);
    const width = 76;
    this.minimapCanvas.width = width;
    this.minimapCanvas.height = height;
    const context = this.minimapCanvas.getContext("2d");
    if (!context) {
      return;
    }
    context.clearRect(0, 0, width, height);
    const lineCount = this.model.getLineCount();
    const step = Math.min(3, Math.max(1, height / Math.max(1, lineCount)));
    const xScale = width / Math.max(40, Math.min(160, this.maxLineLength + 4));
    const lineData: Array<{ y: number; length: number; color: string }> = [];
    for (let lineNumber = 1; lineNumber <= lineCount; lineNumber++) {
      const text = this.model.getLineContent(lineNumber);
      const tokens = this.getLineTokenData(lineNumber).tokens;
      let color = getTheme().colors["editor.foreground"] ?? "#d4d4d4";
      if (text.trim().length > 0) {
        const first = tokens.find((token) => token.offset < text.length && token.type) ?? tokens[0];
        const style = getTokenStyle(first?.type ?? "");
        if (style.color) {
          color = style.color;
        }
      }
      lineData.push({ y: (lineNumber - 1) * step, length: text.length, color });
    }
    for (const item of lineData) {
      if (item.length === 0) {
        continue;
      }
      context.fillStyle = item.color;
      context.globalAlpha = 0.8;
      const x = 6 + Math.min(20, Math.floor(item.length / 2));
      context.fillRect(
        x,
        item.y,
        Math.min(width - x - 4, Math.max(1, item.length * xScale)),
        Math.max(1, step * 0.8),
      );
    }
    context.globalAlpha = 1;
    const scrollHeight = Math.max(1, this.scrollEl.scrollHeight);
    const sliderTop = (this.scrollEl.scrollTop / scrollHeight) * height;
    const sliderHeight = Math.max(20, (this.height / scrollHeight) * height);
    this.minimapSlider.style.top = `${sliderTop}px`;
    this.minimapSlider.style.height = `${Math.min(height, sliderHeight)}px`;
  }

  private renderOverview(): void {
    if (this.options.overviewRuler?.enabled === false) {
      return;
    }
    this.overviewEl.replaceChildren();
    const total = Math.max(1, this.model.getLineCount());
    const markers = this.model.getMarkers();
    for (const marker of markers) {
      const markerEl = createElement("div", "he-overview-marker");
      markerEl.style.top = `${((marker.startLineNumber - 1) / total) * 100}%`;
      markerEl.style.background =
        marker.severity === 8
          ? "var(--he-error)"
          : marker.severity === 4
            ? "var(--he-warning)"
            : "var(--he-info)";
      this.overviewEl.appendChild(markerEl);
    }
    for (const range of this.findMatches) {
      const markerEl = createElement("div", "he-overview-marker");
      markerEl.style.top = `${((range.startLineNumber - 1) / total) * 100}%`;
      markerEl.style.background = "var(--he-find-match-current-border)";
      this.overviewEl.appendChild(markerEl);
    }
  }

  private syncInput(): void {
    if (typeof document === "undefined" || !this.inputEl) {
      return;
    }
    const value = this.model.getValue();
    if (this.inputEl.value !== value) {
      this.inputEl.value = value;
    }
    const primary = this.getSelection();
    const start = this.model.getOffsetAt(primary.getStartPosition());
    const end = this.model.getOffsetAt(primary.getEndPosition());
    try {
      this.inputEl.setSelectionRange(start, end);
    } catch {
      // Some environments reject selection updates while not focused.
    }
  }

  // ---------------------------------------------------------------------------
  // Input and editing
  // ---------------------------------------------------------------------------

  private replaceSelections(text: string): void {
    const selections = this.selections
      .map((selection) =>
        selection.isEmpty()
          ? new Range(
              selection.startLineNumber,
              selection.startColumn,
              selection.endLineNumber,
              selection.endColumn,
            )
          : selection,
      )
      .sort(
        (a, b) =>
          this.model.getOffsetAt(b.getStartPosition()) -
          this.model.getOffsetAt(a.getStartPosition()),
      );
    this.pushUndo();
    let primaryPosition: Position | null = null;
    for (const selection of selections) {
      const startOffset = this.model.getOffsetAt(selection.getStartPosition());
      this.model.applyEdits([{ range: selection, text }]);
      primaryPosition = this.model.getPositionAt(startOffset + text.length);
    }
    if (primaryPosition) {
      this.selections = [
        new Selection(
          primaryPosition.lineNumber,
          primaryPosition.column,
          primaryPosition.lineNumber,
          primaryPosition.column,
        ),
      ];
    }
    this.render();
    this.revealPosition(this.getPosition());
    this.fireCursorEvents("keyboard", 0);
    this.syncInput();
  }

  private insertTextWithUndo(text: string): void {
    const startOffset = this.model.getOffsetAt(this.getSelection().getStartPosition());
    this.replaceSelections(text);
    const position = this.model.getPositionAt(startOffset + text.length);
    this.selections = [
      new Selection(position.lineNumber, position.column, position.lineNumber, position.column),
    ];
    this.render();
    this.revealPosition(position);
    this.syncInput();
  }

  private deleteBackward(): void {
    const selection = this.getSelection();
    if (!selection.isEmpty()) {
      this.replaceSelections("");
      return;
    }
    const position = this.getPosition();
    const line = this.model.getLineContent(position.lineNumber);
    const columnIndex = position.column - 1;
    // Delete matching auto-closing pairs.
    const before = line[columnIndex - 1] ?? "";
    const after = line[columnIndex] ?? "";
    if (
      (before === "(" && after === ")") ||
      (before === "[" && after === "]") ||
      (before === "{" && after === "}") ||
      (before === '"' && after === '"') ||
      (before === "'" && after === "'") ||
      (before === "`" && after === "`")
    ) {
      this.pushUndo();
      this.model.applyEdits([
        {
          range: new Range(
            position.lineNumber,
            position.column - 1,
            position.lineNumber,
            position.column + 1,
          ),
          text: "",
        },
      ]);
      this.selections = [
        new Selection(
          position.lineNumber,
          position.column - 1,
          position.lineNumber,
          position.column - 1,
        ),
      ];
      this.render();
      this.revealPosition(this.getPosition());
      this.fireCursorEvents("keyboard", 0);
      return;
    }
    if (position.column > 1) {
      this.pushUndo();
      this.model.applyEdits([
        {
          range: new Range(
            position.lineNumber,
            position.column - 1,
            position.lineNumber,
            position.column,
          ),
          text: "",
        },
      ]);
      this.selections = [
        new Selection(
          position.lineNumber,
          position.column - 1,
          position.lineNumber,
          position.column - 1,
        ),
      ];
    } else if (position.lineNumber > 1) {
      const previousLine = this.model.getLineContent(position.lineNumber - 1);
      this.pushUndo();
      this.model.applyEdits([
        {
          range: new Range(
            position.lineNumber - 1,
            previousLine.length + 1,
            position.lineNumber,
            1,
          ),
          text: "",
        },
      ]);
      this.selections = [
        new Selection(
          position.lineNumber - 1,
          previousLine.length + 1,
          position.lineNumber - 1,
          previousLine.length + 1,
        ),
      ];
    }
    this.render();
    this.revealPosition(this.getPosition());
    this.fireCursorEvents("keyboard", 0);
    this.syncInput();
  }

  private deleteForward(): void {
    const selection = this.getSelection();
    if (!selection.isEmpty()) {
      this.replaceSelections("");
      return;
    }
    const position = this.getPosition();
    const line = this.model.getLineContent(position.lineNumber);
    if (position.column <= line.length) {
      this.pushUndo();
      this.model.applyEdits([
        {
          range: new Range(
            position.lineNumber,
            position.column,
            position.lineNumber,
            position.column + 1,
          ),
          text: "",
        },
      ]);
      this.render();
      this.revealPosition(this.getPosition());
      this.syncInput();
    } else if (position.lineNumber < this.model.getLineCount()) {
      this.pushUndo();
      this.model.applyEdits([
        {
          range: new Range(position.lineNumber, position.column, position.lineNumber + 1, 1),
          text: "",
        },
      ]);
      this.render();
      this.revealPosition(this.getPosition());
      this.syncInput();
    }
  }

  private insertNewLine(): void {
    const position = this.getPosition();
    const line = this.model.getLineContent(position.lineNumber);
    const before = line.slice(0, position.column - 1);
    const after = line.slice(position.column - 1);
    const indentMatch = /^[\t ]*/.exec(before);
    let indent = indentMatch ? indentMatch[0] : "";
    const insertSpaces = this.options.insertSpaces ?? true;
    const tabSize = Number(this.options.tabSize ?? 4);
    const indentUnit = insertSpaces ? " ".repeat(tabSize) : "\t";
    const pairOpen = /[({[]$/.test(before.trimEnd());
    const pairClose = /^[)\]}]/.test(after.trimStart());
    if (pairOpen) {
      indent += indentUnit;
    }
    if (pairOpen && pairClose) {
      const baseIndent = indentMatch ? indentMatch[0] : "";
      const text = `\n${indent}\n${baseIndent}`;
      this.pushUndo();
      this.model.applyEdits([
        {
          range: new Range(
            position.lineNumber,
            position.column,
            position.lineNumber,
            position.column,
          ),
          text,
        },
      ]);
      const cursorLine = position.lineNumber + 1;
      this.selections = [
        new Selection(cursorLine, indent.length + 1, cursorLine, indent.length + 1),
      ];
    } else {
      const text = `\n${indent}`;
      this.pushUndo();
      this.model.applyEdits([
        {
          range: new Range(
            position.lineNumber,
            position.column,
            position.lineNumber,
            position.column,
          ),
          text,
        },
      ]);
      const cursorLine = position.lineNumber + 1;
      this.selections = [
        new Selection(cursorLine, indent.length + 1, cursorLine, indent.length + 1),
      ];
    }
    this.render();
    this.revealPosition(this.getPosition());
    this.fireCursorEvents("keyboard", 0);
    this.syncInput();
  }

  private tryAutoClose(char: string): boolean {
    if (
      !this.options.autoClosingBrackets ||
      !this.options.autoClosingQuotes ||
      !isFeatureEnabled("autoClosing")
    ) {
      return false;
    }
    const pairs: Record<string, string> = {
      "(": ")",
      "[": "]",
      "{": "}",
      '"': '"',
      "'": "'",
      "`": "`",
    };
    const close = pairs[char];
    if (!close) {
      return false;
    }
    const selection = this.getSelection();
    if (!selection.isEmpty()) {
      const selected = this.model.getValueInRange(selection);
      this.replaceSelections(`${char}${selected}${close}`);
      return true;
    }
    const position = this.getPosition();
    const next = this.model.getLineContent(position.lineNumber)[position.column - 1] ?? "";
    if ((char === "'" || char === '"' || char === "`") && next === char) {
      return false;
    }
    this.insertTextWithUndo(`${char}${close}`);
    this.selections = [
      new Selection(
        position.lineNumber,
        position.column + 1,
        position.lineNumber,
        position.column + 1,
      ),
    ];
    this.render();
    this.fireCursorEvents("keyboard", 0);
    this.syncInput();
    return true;
  }

  private toggleComment(): void {
    const config = getLanguageConfiguration(this.model.getLanguageId());
    const comment = config.comments?.lineComment;
    if (!comment) {
      return;
    }
    const ranges = this.selections.map((selection) => {
      const start = selection.startLineNumber;
      const end =
        selection.endColumn === 1 && selection.endLineNumber > selection.startLineNumber
          ? selection.endLineNumber - 1
          : selection.endLineNumber;
      return { start, end };
    });
    const allCommented = ranges.every(({ start, end }) => {
      for (let line = start; line <= end; line++) {
        if (
          this.model.getLineContent(line).trim() &&
          !this.model.getLineContent(line).trimStart().startsWith(comment)
        ) {
          return false;
        }
      }
      return true;
    });
    const edits: Array<{ range: Range; text: string }> = [];
    for (const { start, end } of ranges) {
      for (let line = start; line <= end; line++) {
        const text = this.model.getLineContent(line);
        if (!text.trim()) {
          continue;
        }
        const leading = /^[\t ]*/.exec(text)?.[0]?.length ?? 0;
        if (allCommented) {
          const rest = text.slice(leading);
          const remove = rest.startsWith(comment) ? comment.length : 0;
          const space = rest.slice(remove).startsWith(" ") ? 1 : 0;
          edits.push({
            range: new Range(line, leading + 1, line, leading + 1 + remove + space),
            text: "",
          });
        } else {
          const insert = `${comment}${this.options.comments?.insertSpace === false ? "" : " "}`;
          edits.push({ range: new Range(line, leading + 1, line, leading + 1), text: insert });
        }
      }
    }
    if (edits.length > 0) {
      this.pushUndo();
      this.model.applyEdits(edits);
      this.render();
    }
  }

  private indentLines(direction: 1 | -1): void {
    const unit =
      this.options.insertSpaces === false ? "\t" : " ".repeat(Number(this.options.tabSize ?? 4));
    const edits: Array<{ range: Range; text: string }> = [];
    const lines = new Set<number>();
    for (const selection of this.selections) {
      for (let line = selection.startLineNumber; line <= selection.endLineNumber; line++) {
        lines.add(line);
      }
    }
    for (const lineNumber of Array.from(lines).sort((a, b) => a - b)) {
      const text = this.model.getLineContent(lineNumber);
      if (direction === 1) {
        if (text.trim() || this.selections.length > 1) {
          edits.push({ range: new Range(lineNumber, 1, lineNumber, 1), text: unit });
        }
      } else if (text.startsWith("\t")) {
        edits.push({ range: new Range(lineNumber, 1, lineNumber, 2), text: "" });
      } else {
        const leadingSpaces = /^( {1,})/.exec(text)?.[1]?.length ?? 0;
        const count = Math.min(leadingSpaces, Number(this.options.tabSize ?? 4));
        if (count > 0) {
          edits.push({ range: new Range(lineNumber, 1, lineNumber, count + 1), text: "" });
        }
      }
    }
    if (edits.length > 0) {
      this.pushUndo();
      this.model.applyEdits(edits);
      this.render();
    }
  }

  private handleTab(shift: boolean): void {
    if (shift) {
      this.indentLines(-1);
      return;
    }
    const selection = this.getSelection();
    if (!selection.isEmpty() && selection.startLineNumber !== selection.endLineNumber) {
      this.indentLines(1);
      return;
    }
    if (selection.isEmpty() && this.isFeatureEnabled("emmet") && this.tryEmmetExpansion()) {
      return;
    }
    if (this.options.insertSpaces === false) {
      this.insertTextWithUndo("\t");
      return;
    }
    const position = this.getPosition();
    const tabSize = Number(this.options.tabSize ?? 4);
    const spaces = tabSize - ((position.column - 1) % tabSize);
    this.insertTextWithUndo(" ".repeat(spaces));
  }

  /** Expand the Emmet abbreviation before the cursor when the language supports it. */
  tryEmmetExpansion(): boolean {
    if (!this.isFeatureEnabled("emmet")) {
      return false;
    }
    const position = this.getPosition();
    const line = this.model.getLineContent(position.lineNumber);
    const before = line.slice(0, position.column - 1);
    const match =
      /([A-Za-z][\w-]*(?:[.#][\w-]+)*(?:\*\d+)?(?:>[A-Za-z][\w-]*(?:[.#][\w-]+)*(?:\*\d+)?)*)$/.exec(
        before,
      );
    if (!match) {
      return false;
    }
    const abbreviation = match[1] ?? "";
    const languageId = this.model.getLanguageId();
    const css = languageId === "css" || languageId === "scss" || languageId === "less";
    const markup = ["html", "xml", "jsx", "tsx", "vue", "svelte", "astro"].includes(languageId);
    if (!css && !markup) {
      return false;
    }
    const explicit =
      /[.#>*]/.test(abbreviation) ||
      (css
        ? /^[a-z]{1,4}(-?\d+)?$/.test(abbreviation)
        : /^(?:div|span|p|a|img|ul|ol|li|h[1-6]|section|header|footer|main|nav|button|input|form|table|tr|td|br|hr|html|head|body|script|style|link|meta)$/.test(
            abbreviation,
          ));
    if (!explicit || !isEmmetAbbreviation(abbreviation)) {
      return false;
    }
    const expanded = expandEmmet(abbreviation, css ? "css" : "html").text;
    const startColumn = position.column - abbreviation.length;
    this.pushUndo();
    this.model.applyEdits([
      {
        range: new Range(position.lineNumber, startColumn, position.lineNumber, position.column),
        text: expanded,
      },
    ]);
    const end = this.model.getPositionAt(
      this.model.getOffsetAt(new Position(position.lineNumber, startColumn)) + expanded.length,
    );
    this.selections = [new Selection(end.lineNumber, end.column, end.lineNumber, end.column)];
    this.render();
    this.revealPosition(end);
    this.fireCursorEvents("keyboard", 0);
    this.syncInput();
    return true;
  }

  private applySuggestAction(key: string, handler: () => void): string {
    this.suggestHandlers.set(key, handler);
    return key;
  }

  private applyCodeActionEdit(action: {
    edit?: { edits: Array<{ resource: unknown; textEdit: { range: IRange; text: string } }> };
  }): void {
    const edits = action.edit?.edits
      .filter((item) => String(item.resource) === String(this.model.uri))
      .map((item) => item.textEdit);
    if (edits && edits.length > 0) {
      this.pushUndo();
      this.model.applyEdits(edits);
      this.render();
    }
  }

  private moveLines(direction: -1 | 1, _copy: boolean): void {
    const selection = this.getSelection();
    const startLine = selection.startLineNumber;
    const endLine = selection.endLineNumber;
    const lineCount = this.model.getLineCount();
    if ((direction < 0 && startLine <= 1) || (direction > 0 && endLine >= lineCount)) {
      return;
    }
    this.pushUndo();
    const model = this.model;
    const selectedText: string[] = [];
    for (let line = startLine; line <= endLine; line++) {
      selectedText.push(model.getLineContent(line));
    }
    if (direction > 0) {
      const nextLine = model.getLineContent(endLine + 1);
      model.applyEdits([
        {
          range: new Range(endLine + 1, 1, endLine + 1, nextLine.length + 1),
          text: selectedText.join("\n"),
        },
        {
          range: new Range(startLine, 1, endLine, model.getLineContent(endLine).length + 1),
          text: nextLine,
        },
      ]);
      this.selections = [
        new Selection(
          startLine + 1,
          selection.selectionStartColumn,
          endLine + 1,
          selection.positionColumn,
        ),
      ];
    } else {
      const previousLine = model.getLineContent(startLine - 1);
      model.applyEdits([
        {
          range: new Range(startLine - 1, 1, startLine - 1, previousLine.length + 1),
          text: selectedText.join("\n"),
        },
        {
          range: new Range(startLine, 1, endLine, model.getLineContent(endLine).length + 1),
          text: previousLine,
        },
      ]);
      this.selections = [
        new Selection(
          startLine - 1,
          selection.selectionStartColumn,
          endLine - 1,
          selection.positionColumn,
        ),
      ];
    }
    this.render();
    this.revealPosition(this.getPosition());
  }

  private duplicateLines(): void {
    const selection = this.getSelection();
    const startLine = selection.startLineNumber;
    const endLine = selection.endLineNumber;
    const lines = this.model.getLinesContent().slice(startLine - 1, endLine);
    this.pushUndo();
    this.model.applyEdits([
      {
        range: new Range(
          endLine,
          this.model.getLineMaxColumn(endLine),
          endLine,
          this.model.getLineMaxColumn(endLine),
        ),
        text: `\n${lines.join("\n")}`,
      },
    ]);
    this.selections = [
      new Selection(
        endLine + 1,
        selection.selectionStartColumn,
        endLine + lines.length,
        selection.positionColumn,
      ),
    ];
    this.render();
    this.revealPosition(this.getPosition());
  }

  private deleteLines(): void {
    const selection = this.getSelection();
    const startLine = selection.startLineNumber;
    let endLine = selection.endLineNumber;
    if (endLine > startLine && selection.endColumn === 1) {
      endLine--;
    }
    this.pushUndo();
    if (this.model.getLineCount() === 1) {
      this.model.setValue("");
      this.selections = [new Selection(1, 1, 1, 1)];
    } else {
      const range =
        endLine < this.model.getLineCount()
          ? new Range(startLine, 1, endLine + 1, 1)
          : new Range(
              Math.max(1, startLine - 1),
              this.model.getLineMaxColumn(Math.max(1, startLine - 1)),
              endLine,
              this.model.getLineMaxColumn(endLine),
            );
      this.model.applyEdits([{ range, text: "" }]);
      const line = Math.min(startLine, this.model.getLineCount());
      this.selections = [new Selection(line, 1, line, 1)];
    }
    this.render();
    this.revealPosition(this.getPosition());
  }

  private insertLineAt(direction: 1 | -1): void {
    const selection = this.getSelection();
    this.pushUndo();
    let targetLine = direction > 0 ? selection.endLineNumber : selection.startLineNumber;
    const line = this.model.getLineContent(targetLine);
    const indent = /^[\t ]*/.exec(line)?.[0] ?? "";
    if (direction > 0) {
      const endColumn = this.model.getLineMaxColumn(targetLine);
      this.model.applyEdits([
        { range: new Range(targetLine, endColumn, targetLine, endColumn), text: `\n${indent}` },
      ]);
      targetLine++;
    } else {
      this.model.applyEdits([
        { range: new Range(targetLine, 1, targetLine, 1), text: `${indent}\n` },
      ]);
    }
    this.selections = [new Selection(targetLine, indent.length + 1, targetLine, indent.length + 1)];
    this.render();
    this.revealPosition(this.getPosition());
  }

  private moveCursorTo(position: IPosition, extend: boolean): void {
    const target = this.model.validatePosition(position);
    if (extend) {
      const selection = this.getSelection();
      const anchorLine = selection.selectionStartLineNumber;
      const anchorColumn = selection.selectionStartColumn;
      this.selections = [new Selection(anchorLine, anchorColumn, target.lineNumber, target.column)];
    } else {
      this.selections = [
        new Selection(target.lineNumber, target.column, target.lineNumber, target.column),
      ];
    }
    this.render();
    this.revealPosition(target);
    this.fireCursorEvents("keyboard", 0);
    this.syncInput();
  }

  private handleArrow(event: KeyboardEvent, key: KeyCode): boolean {
    const extend = event.shiftKey;
    const ctrl = event.ctrlKey || event.metaKey;
    const position = this.getPosition();
    const line = this.model.getLineContent(position.lineNumber);
    if (key === KeyCode.LeftArrow) {
      let column = position.column - 1;
      let lineNumber = position.lineNumber;
      if (column < 1) {
        if (lineNumber > 1) {
          lineNumber--;
          column = this.model.getLineLength(lineNumber) + 1;
        } else {
          column = 1;
        }
      } else if (ctrl) {
        while (column > 1 && /[ \t]/.test(line[column - 2] ?? "")) {
          column--;
        }
        while (column > 1 && /[a-zA-Z0-9_$]/.test(line[column - 2] ?? "")) {
          column--;
        }
      }
      this.moveCursorTo({ lineNumber, column }, extend);
      return true;
    }
    if (key === KeyCode.RightArrow) {
      let column = position.column + 1;
      let lineNumber = position.lineNumber;
      if (column > line.length + 1) {
        if (lineNumber < this.model.getLineCount()) {
          lineNumber++;
          column = 1;
        } else {
          column = line.length + 1;
        }
      } else if (ctrl) {
        while (column <= line.length && /[a-zA-Z0-9_$]/.test(line[column - 1] ?? "")) {
          column++;
        }
        while (column <= line.length && /[ \t]/.test(line[column - 1] ?? "")) {
          column++;
        }
      }
      this.moveCursorTo({ lineNumber, column }, extend);
      return true;
    }
    if (key === KeyCode.UpArrow || key === KeyCode.DownArrow) {
      const delta = key === KeyCode.UpArrow ? -1 : 1;
      const nextLine = clamp(position.lineNumber + delta, 1, this.model.getLineCount());
      const column = clamp(position.column, 1, this.model.getLineMaxColumn(nextLine));
      this.moveCursorTo({ lineNumber: nextLine, column }, extend);
      return true;
    }
    if (key === KeyCode.Home || key === KeyCode.End) {
      if (ctrl) {
        const lineNumber = key === KeyCode.Home ? 1 : this.model.getLineCount();
        const column = key === KeyCode.Home ? 1 : this.model.getLineMaxColumn(lineNumber);
        this.moveCursorTo({ lineNumber, column }, extend);
      } else {
        const column =
          key === KeyCode.Home ? line.length - line.trimStart().length + 1 : line.length + 1;
        this.moveCursorTo({ lineNumber: position.lineNumber, column }, extend);
      }
      return true;
    }
    if (key === KeyCode.PageUp || key === KeyCode.PageDown) {
      const visibleLines = Math.max(1, Math.floor(this.height / this.lineHeight) - 1);
      const delta = key === KeyCode.PageUp ? -visibleLines : visibleLines;
      const nextLine = clamp(position.lineNumber + delta, 1, this.model.getLineCount());
      const column = clamp(position.column, 1, this.model.getLineMaxColumn(nextLine));
      this.moveCursorTo({ lineNumber: nextLine, column }, extend);
      return true;
    }
    return false;
  }

  private handleKeyDown = (event: KeyboardEvent): void => {
    if (this.disposed) {
      return;
    }
    this.keyDownEmitter.fire({ browserEvent: event });
    const keyCode = keyCodeFromKeyboardEvent(event);
    const keybinding = keybindingFromEvent(event);
    const ctrl = event.ctrlKey || event.metaKey;
    const shift = event.shiftKey;
    const alt = event.altKey;

    if (this.suggestVisible) {
      if (keyCode === KeyCode.DownArrow || keyCode === KeyCode.UpArrow) {
        event.preventDefault();
        this.moveSuggest(keyCode === KeyCode.DownArrow ? 1 : -1);
        return;
      }
      if (keyCode === KeyCode.Enter || keyCode === KeyCode.Tab) {
        event.preventDefault();
        this.acceptSuggest();
        return;
      }
      if (keyCode === KeyCode.Escape) {
        event.preventDefault();
        this.hideSuggest();
        return;
      }
    }

    const command = this.keyCommands.get(keybinding);
    if (command) {
      event.preventDefault();
      command(event);
      return;
    }

    if (keyCode === KeyCode.Escape) {
      if (this.findVisible) {
        this.closeFind();
      } else {
        this.hideSuggest();
        this.hideHover();
        this.hideContextMenu();
      }
      if (!this.getSelection().isEmpty()) {
        const selection = this.getSelection();
        this.setSelection(
          new Selection(
            selection.positionLineNumber,
            selection.positionColumn,
            selection.positionLineNumber,
            selection.positionColumn,
          ),
        );
      }
      event.preventDefault();
      return;
    }

    if (ctrl && keyCode === KeyCode.KeyA) {
      const lastLine = this.model.getLineCount();
      this.setSelection(
        new Selection(1, 1, lastLine, this.model.getLineMaxColumn(lastLine)),
        "keyboard",
      );
      event.preventDefault();
      return;
    }
    if (ctrl && keyCode === KeyCode.KeyZ) {
      event.preventDefault();
      if (shift) {
        this.redo();
      } else {
        this.undo();
      }
      return;
    }
    if (ctrl && keyCode === KeyCode.KeyY) {
      event.preventDefault();
      this.redo();
      return;
    }
    if (ctrl && keyCode === KeyCode.KeyF) {
      event.preventDefault();
      this.openFind(false);
      return;
    }
    if (ctrl && keyCode === KeyCode.KeyH) {
      event.preventDefault();
      this.openFind(true);
      return;
    }
    if (keyCode === KeyCode.F3) {
      event.preventDefault();
      if (shift) {
        this.findPrevious();
      } else {
        this.findNext();
      }
      return;
    }
    if (ctrl && keyCode === KeyCode.Space) {
      event.preventDefault();
      this.showSuggest();
      return;
    }
    if (ctrl && keyCode === KeyCode.Slash) {
      event.preventDefault();
      this.toggleComment();
      return;
    }
    if (alt && (keyCode === KeyCode.UpArrow || keyCode === KeyCode.DownArrow)) {
      event.preventDefault();
      this.moveLines(keyCode === KeyCode.UpArrow ? -1 : 1, shift);
      return;
    }
    if (ctrl && shift && keyCode === KeyCode.KeyK) {
      event.preventDefault();
      this.deleteLines();
      return;
    }
    if (ctrl && keyCode === KeyCode.Enter) {
      event.preventDefault();
      this.insertLineAt(shift ? -1 : 1);
      return;
    }
    if (ctrl && keyCode === KeyCode.KeyP) {
      event.preventDefault();
      this.openQuickCommand();
      return;
    }
    if (ctrl && keyCode === KeyCode.KeyD) {
      event.preventDefault();
      this.addSelectionToNextMatch();
      return;
    }
    if (ctrl && keyCode === KeyCode.KeyG) {
      event.preventDefault();
      return;
    }
    if (event.key === "F1" || (ctrl && shift && keyCode === KeyCode.KeyP)) {
      event.preventDefault();
      this.openQuickCommand();
      return;
    }

    if ((ctrl || alt) && keyCode !== KeyCode.Backspace && keyCode !== KeyCode.Delete) {
      return;
    }

    if (keyCode === KeyCode.Enter) {
      event.preventDefault();
      this.insertNewLine();
      return;
    }
    if (keyCode === KeyCode.Backspace) {
      event.preventDefault();
      this.deleteBackward();
      return;
    }
    if (keyCode === KeyCode.Delete) {
      event.preventDefault();
      this.deleteForward();
      return;
    }
    if (keyCode === KeyCode.Tab) {
      event.preventDefault();
      this.handleTab(shift);
      return;
    }
    if (this.handleArrow(event, keyCode)) {
      event.preventDefault();
      return;
    }
    if (!ctrl && !alt && event.key.length === 1) {
      if (event.key === " " || /[\w$]/.test(event.key)) {
        return;
      }
      if (this.tryAutoClose(event.key)) {
        event.preventDefault();
        return;
      }
      if (event.key === " ") {
        event.preventDefault();
        this.insertTextWithUndo(" ");
        return;
      }
    }
  };

  private handleKeyUp = (event: KeyboardEvent): void => {
    this.keyUpEmitter.fire({ browserEvent: event });
  };

  private handleInput = (): void => {
    if (this.disposed || this.composing || this.options.readOnly) {
      if (this.options.readOnly) {
        this.syncInput();
      }
      return;
    }
    const nextValue = this.inputEl.value;
    if (nextValue === this.model.getValue()) {
      return;
    }
    this.pushUndo();
    const start = this.inputEl.selectionStart ?? 0;
    const end = this.inputEl.selectionEnd ?? 0;
    this.model.setValue(nextValue);
    const startPosition = this.model.getPositionAt(start);
    const endPosition = this.model.getPositionAt(end);
    this.selections = [
      new Selection(
        startPosition.lineNumber,
        startPosition.column,
        endPosition.lineNumber,
        endPosition.column,
      ),
    ];
    this.render();
    this.revealPosition(startPosition);
    this.fireCursorEvents("keyboard", 0);
    this.syncInput();
    const char = nextValue.slice(Math.max(0, start - 1), start);
    if (char && this.options.formatOnType && this.isFeatureEnabled("onTypeFormatting")) {
      this.runOnTypeFormatting(char).catch(() => {});
    }
    if (char && this.options.suggestOnTriggerCharacters) {
      const providers = getProviders<{ triggerCharacters?: string[] }>(
        "completion",
        this.model.getLanguageId(),
      );
      if (providers.some((provider) => provider.triggerCharacters?.includes(char))) {
        this.showSuggest(char);
      }
    }
  };

  private async runOnTypeFormatting(char: string): Promise<void> {
    const providers = getProviders<{
      autoFormatTriggerCharacters?: string[];
      provideOnTypeFormattingEdits(
        model: unknown,
        position: Position,
        ch: string,
        options: unknown,
        token: unknown,
      ): Promise<Array<{ range: IRange; text: string }>> | Array<{ range: IRange; text: string }>;
    }>("onTypeFormatting", this.model.getLanguageId());
    for (const provider of providers) {
      if (!provider.autoFormatTriggerCharacters?.includes(char)) {
        continue;
      }
      const edits = await provider.provideOnTypeFormattingEdits(
        this.model,
        this.getPosition(),
        char,
        {
          tabSize: Number(this.options.tabSize ?? 4),
          insertSpaces: Boolean(this.options.insertSpaces ?? true),
        },
        { isCancellationRequested: false },
      );
      if (edits && edits.length > 0) {
        this.pushUndo();
        this.model.applyEdits(edits);
        return;
      }
    }
  }

  private handleCompositionStart = (): void => {
    this.composing = true;
  };

  private handleCompositionEnd = (): void => {
    this.composing = false;
    this.handleInput();
  };

  private handleCopy = (event: ClipboardEvent): void => {
    const text = this.getSelectedText();
    if (!text || !event.clipboardData) {
      return;
    }
    event.preventDefault();
    event.clipboardData.setData("text/plain", text);
  };

  private handleCut = (event: ClipboardEvent): void => {
    const text = this.getSelectedText();
    if (!text || !event.clipboardData || this.options.readOnly) {
      return;
    }
    event.preventDefault();
    event.clipboardData.setData("text/plain", text);
    this.replaceSelections("");
  };

  private handlePaste = (event: ClipboardEvent): void => {
    if (this.options.readOnly) {
      return;
    }
    let text = event.clipboardData?.getData("text/plain") ?? "";
    if (!text) {
      return;
    }
    event.preventDefault();
    if (
      this.isFeatureEnabled("formatSelection") &&
      (this.options.formatOnPaste || this.options.formatOnPasteEnabled)
    ) {
      text = text.replace(/[ \t]+$/gm, "");
    }
    this.pushUndo();
    this.pasteEmitter.fire({ text, range: this.getSelection() });
    this.replaceSelections(text);
  };

  private handleFocus = (): void => {
    this.focused = true;
    this.root.classList.add("he-focused");
    this.focusTextEmitter.fire();
    this.focusWidgetEmitter.fire();
  };

  private handleBlur = (): void => {
    this.focused = false;
    this.root.classList.remove("he-focused");
    this.blurTextEmitter.fire();
    this.blurWidgetEmitter.fire();
    setTimeout(() => {
      if (!this.hasWidgetFocus()) {
        this.hideSuggest();
        this.hideHover();
      }
    }, 0);
  };

  // ---------------------------------------------------------------------------
  // Mouse and scroll
  // ---------------------------------------------------------------------------

  private positionFromMouseEvent(event: MouseEvent): Position {
    const target = (event.target as HTMLElement | null)?.closest(".he-line") as HTMLElement | null;
    let lineNumber: number;
    let contentLeft: number;
    if (target?.dataset.line) {
      lineNumber = Number(target.dataset.line);
      const content = target.querySelector(".he-line-content") as HTMLElement | null;
      const rect = (content ?? target).getBoundingClientRect();
      contentLeft = rect.left + 6;
    } else {
      const rect = this.root.getBoundingClientRect();
      const y = event.clientY - rect.top + this.scrollEl.scrollTop - this.paddingTop;
      lineNumber = clamp(Math.floor(y / this.lineHeight) + 1, 1, this.model.getLineCount());
      contentLeft = rect.left + this.gutterWidth + 6 - this.scrollEl.scrollLeft;
    }
    const column = clamp(
      Math.round((event.clientX - contentLeft) / this.charWidth) + 1,
      1,
      this.model.getLineMaxColumn(lineNumber),
    );
    return new Position(lineNumber, column);
  }

  private handleMouseDown = (event: MouseEvent): void => {
    if (event.button !== 0) {
      return;
    }
    const target = event.target as Node;
    if (
      this.findRefs.root.contains(target) ||
      this.suggestEl.contains(target) ||
      this.contextEl.contains(target) ||
      this.hoverEl.contains(target)
    ) {
      return;
    }
    if (event.detail >= 2) {
      return;
    }
    this.hideContextMenu();
    this.hideHover();
    this.focus();
    const position = this.positionFromMouseEvent(event);
    this.targetLine = position.lineNumber;
    const selection = this.getSelection();
    if (event.shiftKey) {
      this.selections = [
        new Selection(
          selection.selectionStartLineNumber,
          selection.selectionStartColumn,
          position.lineNumber,
          position.column,
        ),
      ];
    } else {
      this.selections = [
        new Selection(position.lineNumber, position.column, position.lineNumber, position.column),
      ];
    }
    this.render();
    this.fireCursorEvents("mouse", 2);
    this.mouseDownEmitter.fire({ browserEvent: event, target });
    window.addEventListener("mousemove", this.handleDragMove);
    window.addEventListener("mouseup", this.handleDragEnd);
    event.preventDefault();
  };

  private handleDragMove = (event: MouseEvent): void => {
    if (this.targetLine === null) {
      return;
    }
    const position = this.positionFromMouseEvent(event);
    const selection = this.getSelection();
    const anchorLine = selection.selectionStartLineNumber;
    const anchorColumn = selection.selectionStartColumn;
    this.selections = [
      new Selection(anchorLine, anchorColumn, position.lineNumber, position.column),
    ];
    this.render();
    this.fireCursorEvents("mouse", 2);
  };

  private handleDragEnd = (event: MouseEvent): void => {
    this.targetLine = null;
    window.removeEventListener("mousemove", this.handleDragMove);
    window.removeEventListener("mouseup", this.handleDragEnd);
    this.mouseUpEmitter.fire({ browserEvent: event, target: event.target });
  };

  private handleDoubleClick = (event: MouseEvent): void => {
    const target = (event.target as HTMLElement | null)?.closest(".he-line") as HTMLElement | null;
    if (!target || this.findRefs.root.contains(event.target as Node)) {
      return;
    }
    const position = this.positionFromMouseEvent(event);
    const line = this.model.getLineContent(position.lineNumber);
    if (this.options.selectOnLineNumbers && (event.target as HTMLElement).closest(".he-gutter")) {
      this.setSelection(
        new Selection(position.lineNumber, 1, position.lineNumber, line.length + 1),
        "mouse",
      );
      return;
    }
    const word = this.model.getWordAtPosition(position);
    if (word) {
      this.setSelection(
        new Selection(position.lineNumber, word.startColumn, position.lineNumber, word.endColumn),
        "mouse",
      );
    } else {
      this.setSelection(
        new Selection(position.lineNumber, 1, position.lineNumber, line.length + 1),
        "mouse",
      );
    }
    event.preventDefault();
  };

  private handleMinimapMouseDown = (event: MouseEvent): void => {
    if (!this.isFeatureEnabled("minimap") || !this.options.minimap?.enabled) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    const rect = this.minimapEl.getBoundingClientRect();
    const ratio = clamp((event.clientY - rect.top) / Math.max(1, rect.height), 0, 1);
    const maxScroll = Math.max(0, this.scrollEl.scrollHeight - this.height);
    this.scrollEl.scrollTop = ratio * maxScroll;
    this.render();
    const move = (moveEvent: MouseEvent) => {
      const nextRatio = clamp((moveEvent.clientY - rect.top) / Math.max(1, rect.height), 0, 1);
      this.scrollEl.scrollTop = nextRatio * maxScroll;
      this.render();
    };
    const up = () => {
      window.removeEventListener("mousemove", move);
      window.removeEventListener("mouseup", up);
    };
    window.addEventListener("mousemove", move);
    window.addEventListener("mouseup", up);
  };

  private handleMouseMove = (event: MouseEvent): void => {
    if (!this.options.hover?.enabled || this.findRefs.root.contains(event.target as Node)) {
      return;
    }
    if (this.hoverTimer) {
      clearTimeout(this.hoverTimer);
    }
    const position = this.positionFromMouseEvent(event);
    this.hoverTimer = setTimeout(
      () => {
        if (this.focused) {
          this.showHoverAtPosition(position);
        }
      },
      Number(this.options.hover?.delay ?? 300),
    );
  };

  private handleMouseLeave = (): void => {
    if (this.hoverTimer) {
      clearTimeout(this.hoverTimer);
      this.hoverTimer = null;
    }
    this.hideHover();
  };

  private handleWheel = (event: WheelEvent): void => {
    if ((event.ctrlKey || event.metaKey) && this.options.mouseWheelZoom) {
      event.preventDefault();
      const delta = event.deltaY < 0 ? 1 : -1;
      const fontSize = clamp(Number(this.options.fontSize ?? 14) + delta, 6, 100);
      this.updateOptions({ fontSize });
    }
  };

  private handleScroll = (): void => {
    const previousTop = this.lastScrollTop;
    const previousLeft = this.lastScrollLeft;
    this.lastScrollTop = this.scrollEl.scrollTop;
    this.lastScrollLeft = this.scrollEl.scrollLeft;
    this.scrollEmitter.fire({
      scrollTop: this.scrollEl.scrollTop,
      scrollLeft: this.scrollEl.scrollLeft,
      scrollHeight: this.scrollEl.scrollHeight,
      scrollWidth: this.scrollEl.scrollWidth,
      scrollTopChanged: previousTop !== this.lastScrollTop,
      scrollLeftChanged: previousLeft !== this.lastScrollLeft,
    });
    this.hideHover();
    this.hideSuggest();
    this.renderMinimap();
  };

  private lastScrollTop = 0;
  private lastScrollLeft = 0;

  // ---------------------------------------------------------------------------
  // Folding
  // ---------------------------------------------------------------------------

  toggleFold(lineNumber: number): void {
    const range = this.foldRanges.find((item) => item.start === lineNumber);
    if (!range) {
      return;
    }
    if (this.foldedStarts.has(lineNumber)) {
      this.foldedStarts.delete(lineNumber);
    } else {
      this.foldedStarts.set(lineNumber, range.end);
    }
    this.updateFolds();
    this.render();
  }

  fold(lineNumber?: number): void {
    const line = lineNumber ?? this.getPosition().lineNumber;
    const range =
      this.foldRanges.find((item) => item.start <= line && item.end >= line) ??
      this.foldRanges.find((item) => item.start === line);
    if (range) {
      this.foldedStarts.set(range.start, range.end);
      this.updateFolds();
      this.render();
    }
  }

  unfold(lineNumber?: number): void {
    const line = lineNumber ?? this.getPosition().lineNumber;
    for (const start of Array.from(this.foldedStarts.keys())) {
      const range = this.foldRanges.find((item) => item.start === start);
      if (start === line || (range && range.start <= line && range.end >= line)) {
        this.foldedStarts.delete(start);
      }
    }
    this.updateFolds();
    this.render();
  }

  foldAll(): void {
    for (const range of this.foldRanges) {
      this.foldedStarts.set(range.start, range.end);
    }
    this.updateFolds();
    this.render();
  }

  unfoldAll(): void {
    this.foldedStarts.clear();
    this.updateFolds();
    this.render();
  }

  getFoldedRanges(): FoldingRange[] {
    return this.foldRanges
      .filter((range) => this.foldedStarts.has(range.start))
      .map((range) => ({ ...range }));
  }

  // ---------------------------------------------------------------------------
  // Find and replace
  // ---------------------------------------------------------------------------

  private buildFindWidget(): FindWidgetRefs {
    const root = createElement("div", "he-widget he-find-widget");
    root.style.display = "none";
    const row1 = createElement("div", "he-find-row");
    const findInput = createElement("input");
    findInput.type = "text";
    findInput.placeholder = "Find";
    findInput.setAttribute("aria-label", "Find");
    const count = createElement("span", "he-find-count");
    const prevButton = createElement("button");
    prevButton.textContent = "↑";
    prevButton.title = "Previous match (Shift+Enter)";
    const nextButton = createElement("button");
    nextButton.textContent = "↓";
    nextButton.title = "Next match (Enter)";
    const caseButton = createElement("button", "he-find-option");
    caseButton.textContent = "Aa";
    caseButton.title = "Match case";
    const wordButton = createElement("button", "he-find-option");
    wordButton.textContent = "ab";
    wordButton.title = "Match whole word";
    const regexButton = createElement("button", "he-find-option");
    regexButton.textContent = ".*";
    regexButton.title = "Use regular expression";
    const closeButton = createElement("button");
    closeButton.textContent = "×";
    closeButton.title = "Close (Escape)";
    for (const element of [
      findInput,
      count,
      prevButton,
      nextButton,
      caseButton,
      wordButton,
      regexButton,
      closeButton,
    ]) {
      row1.appendChild(element);
    }
    root.appendChild(row1);
    const replaceRow = createElement("div", "he-find-row");
    const replaceInput = createElement("input");
    replaceInput.type = "text";
    replaceInput.placeholder = "Replace";
    replaceInput.setAttribute("aria-label", "Replace");
    const replaceOneButton = createElement("button");
    replaceOneButton.textContent = "Replace";
    const replaceAllButton = createElement("button");
    replaceAllButton.textContent = "All";
    replaceRow.append(replaceInput, replaceOneButton, replaceAllButton);
    replaceRow.style.display = "none";
    root.appendChild(replaceRow);
    this.root.appendChild(root);
    const refs: FindWidgetRefs = {
      root,
      findInput,
      replaceInput,
      replaceRow,
      count,
      caseButton,
      wordButton,
      regexButton,
      prevButton,
      nextButton,
      closeButton,
      replaceOneButton,
      replaceAllButton,
    };
    this.bindFindWidget(refs);
    return refs;
  }

  private bindFindWidget(refs: FindWidgetRefs): void {
    refs.findInput.addEventListener("input", () => this.updateFind(true));
    refs.findInput.addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        if (event.shiftKey) {
          this.findPrevious();
        } else {
          this.findNext();
        }
      } else if (event.key === "Escape") {
        event.preventDefault();
        this.closeFind();
      }
    });
    refs.replaceInput.addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        this.replaceOne();
      } else if (event.key === "Escape") {
        event.preventDefault();
        this.closeFind();
      }
    });
    refs.prevButton.addEventListener("click", () => this.findPrevious());
    refs.nextButton.addEventListener("click", () => this.findNext());
    refs.caseButton.addEventListener("click", () => {
      this.findCaseSensitive = !this.findCaseSensitive;
      refs.caseButton.classList.toggle("active", this.findCaseSensitive);
      this.updateFind(true);
    });
    refs.wordButton.addEventListener("click", () => {
      this.findWholeWord = !this.findWholeWord;
      refs.wordButton.classList.toggle("active", this.findWholeWord);
      this.updateFind(true);
    });
    refs.regexButton.addEventListener("click", () => {
      this.findRegex = !this.findRegex;
      refs.regexButton.classList.toggle("active", this.findRegex);
      this.updateFind(true);
    });
    refs.closeButton.addEventListener("click", () => this.closeFind());
    refs.replaceOneButton.addEventListener("click", () => this.replaceOne());
    refs.replaceAllButton.addEventListener("click", () => this.replaceAll());
    refs.root.addEventListener("mousedown", (event) => event.stopPropagation());
  }

  openFind(replace = false): void {
    if (!isFeatureEnabled("find") || (replace && !isFeatureEnabled("replace"))) {
      return;
    }
    this.findVisible = true;
    this.findRefs.root.style.display = "flex";
    this.findRefs.replaceRow.style.display = replace ? "flex" : "none";
    const selected = this.getSelectedText();
    if (selected && !selected.includes("\n")) {
      this.findRefs.findInput.value = selected;
    }
    this.updateFind(true);
    if (replace) {
      this.findRefs.replaceInput.focus();
    } else {
      this.findRefs.findInput.focus();
      this.findRefs.findInput.select();
    }
  }

  closeFind(): void {
    this.findVisible = false;
    this.findRefs.root.style.display = "none";
    this.findMatches = [];
    this.currentFindIndex = 0;
    this.render();
    this.focus();
  }

  private updateFind(reveal: boolean): void {
    const query = this.findRefs.findInput.value;
    if (!query) {
      this.findMatches = [];
      this.currentFindIndex = 0;
      this.findRefs.count.textContent = "No results";
      this.render();
      return;
    }
    let matches = this.model.findMatches(
      query,
      null,
      this.findRegex,
      this.findCaseSensitive,
      null,
      false,
      10000,
    );
    if (this.findWholeWord) {
      matches = matches.filter((match) => matchesWholeWord(this.model, match.range));
    }
    this.findMatches = matches.map((match) => Range.lift(match.range));
    if (this.findMatches.length === 0) {
      this.currentFindIndex = 0;
      this.findRefs.count.textContent = "No results";
      this.render();
      return;
    }
    const primaryPosition = this.getPosition();
    const currentOffset = this.model.getOffsetAt(primaryPosition);
    const nextIndex = this.findMatches.findIndex(
      (range) => this.model.getOffsetAt(range.getStartPosition()) >= currentOffset,
    );
    this.currentFindIndex =
      this.currentFindIndex >= this.findMatches.length ? 0 : Math.max(0, nextIndex);
    this.findRefs.count.textContent = `${this.currentFindIndex + 1} of ${this.findMatches.length}`;
    if (reveal) {
      const range = this.findMatches[this.currentFindIndex];
      if (range) {
        this.selections = [Selection.fromRange(range)];
        this.revealPosition(range.getStartPosition());
        this.fireCursorEvents("api", 0);
      }
    }
    this.render();
    this.syncInput();
  }

  private highlightFindMatch(index: number): void {
    const range = this.findMatches[index];
    if (!range) {
      return;
    }
    this.currentFindIndex = index;
    this.findRefs.count.textContent = `${index + 1} of ${this.findMatches.length}`;
    this.selections = [Selection.fromRange(range)];
    this.render();
    this.revealPosition(range.getStartPosition());
    this.fireCursorEvents("api", 0);
  }

  findNext(): void {
    if (!this.findVisible) {
      this.openFind(false);
      return;
    }
    if (this.findMatches.length === 0) {
      this.updateFind(true);
      if (this.findMatches.length === 0) {
        return;
      }
    }
    this.highlightFindMatch((this.currentFindIndex + 1) % this.findMatches.length);
  }

  findPrevious(): void {
    if (!this.findVisible) {
      this.openFind(false);
      return;
    }
    if (this.findMatches.length === 0) {
      this.updateFind(true);
      if (this.findMatches.length === 0) {
        return;
      }
    }
    this.highlightFindMatch(
      (this.currentFindIndex - 1 + this.findMatches.length) % this.findMatches.length,
    );
  }

  private expandReplacement(template: string, matchText: string): string {
    if (!this.findRegex) {
      return template;
    }
    return template.replace(/\$(\d+)/g, (_all, index) => matchText[Number(index)] ?? "");
  }

  private replaceOne(): void {
    if (this.findMatches.length === 0) {
      return;
    }
    const range = this.findMatches[this.currentFindIndex];
    if (!range) {
      return;
    }
    const currentText = this.model.getValueInRange(range);
    const replacement = this.expandReplacement(this.findRefs.replaceInput.value, currentText);
    this.pushUndo();
    this.model.applyEdits([{ range, text: replacement }]);
    this.updateFind(true);
  }

  private replaceAll(): void {
    const query = this.findRefs.findInput.value;
    if (!query) {
      return;
    }
    let matches = this.model.findMatches(
      query,
      null,
      this.findRegex,
      this.findCaseSensitive,
      null,
      true,
      100000,
    );
    if (this.findWholeWord) {
      matches = matches.filter((match) => matchesWholeWord(this.model, match.range));
    }
    if (matches.length === 0) {
      return;
    }
    this.pushUndo();
    const edits = matches.map((match) => {
      const range = Range.lift(match.range);
      const _current = this.model.getValueInRange(range);
      let replacement = this.findRefs.replaceInput.value;
      if (this.findRegex) {
        replacement = replacement.replace(
          /\$(\d+)/g,
          (_all, index) => match.matches?.[Number(index)] ?? "",
        );
      }
      return { range, text: replacement };
    });
    this.model.applyEdits(edits);
    this.updateFind(true);
  }

  // ---------------------------------------------------------------------------
  // Suggestions, hover, context menu and quick command
  // ---------------------------------------------------------------------------

  private async showSuggest(triggerCharacter?: string): Promise<void> {
    const languageId = this.model.getLanguageId();
    if (!isFeatureEnabled("suggest") || !isLanguageEnabled(languageId)) {
      this.hideSuggest();
      return;
    }
    const position = this.getPosition();
    const providers = getProviders<{
      provideCompletionItems(
        model: unknown,
        position: Position,
        context: unknown,
        token: unknown,
      ): Promise<{ suggestions: CompletionItem[] }> | { suggestions: CompletionItem[] };
    }>("completion", languageId);
    const items: CompletionItem[] = [];
    for (const provider of providers) {
      try {
        const result = await provider.provideCompletionItems(
          this.model,
          position,
          { triggerKind: triggerCharacter ? 1 : 0, triggerCharacter },
          { isCancellationRequested: false },
        );
        if (result?.suggestions) {
          items.push(...result.suggestions);
        }
      } catch {
        // Provider errors are ignored.
      }
    }
    if (this.options.suggest?.showWords !== false) {
      const word = this.model.getWordUntilPosition(position);
      const seen = new Set(
        items.map((item) => (typeof item.label === "string" ? item.label : item.label.label)),
      );
      const matches = this.model.findMatches(
        /[a-zA-Z_$][\w$]{1,}/.source,
        null,
        true,
        true,
        null,
        false,
        5000,
      );
      for (const match of matches) {
        const text = this.model.getValueInRange(match.range);
        if (text === word.word || seen.has(text)) {
          continue;
        }
        if (word.word && !text.toLowerCase().startsWith(word.word.toLowerCase())) {
          continue;
        }
        seen.add(text);
        items.push({
          label: text,
          kind: 18,
          insertText: text,
          sortText: `z${text}`,
        });
      }
    }
    if (items.length === 0) {
      this.hideSuggest();
      return;
    }
    const prefix = this.model.getWordUntilPosition(position).word.toLowerCase();
    this.suggestItems = items
      .filter((item) => {
        const label = typeof item.label === "string" ? item.label : item.label.label;
        return !prefix || label.toLowerCase().includes(prefix);
      })
      .slice(0, 80);
    if (this.suggestItems.length === 0) {
      this.suggestItems = items.slice(0, 80);
    }
    this.suggestIndex = 0;
    this.suggestVisible = true;
    this.renderSuggest();
    const visible = this.getScrolledVisiblePosition(position);
    this.suggestEl.style.left = `${Math.max(4, Math.min(this.width - 260, visible.left))}px`;
    this.suggestEl.style.top = `${Math.max(4, Math.min(this.height - 160, visible.top + this.lineHeight))}px`;
    this.suggestEl.style.display = "block";
  }

  private renderSuggest(): void {
    this.suggestEl.replaceChildren();
    this.suggestItems.forEach((item, index) => {
      const row = createElement(
        "div",
        index === this.suggestIndex ? "he-suggest-item he-selected" : "he-suggest-item",
      );
      const icon = createElement("span", "he-suggest-kind");
      icon.textContent = suggestIcons[item.kind] ?? "◇";
      const label = createElement("span");
      label.textContent = typeof item.label === "string" ? item.label : item.label.label;
      row.append(icon, label);
      if (item.detail) {
        const detail = createElement("span", "he-suggest-detail");
        detail.textContent = item.detail;
        row.appendChild(detail);
      }
      row.addEventListener("mousedown", (event) => {
        event.preventDefault();
        event.stopPropagation();
        this.suggestIndex = index;
        this.acceptSuggest();
      });
      this.suggestEl.appendChild(row);
    });
  }

  private moveSuggest(delta: number): void {
    if (this.suggestItems.length === 0) {
      return;
    }
    this.suggestIndex =
      (this.suggestIndex + delta + this.suggestItems.length) % this.suggestItems.length;
    this.renderSuggest();
  }

  private acceptSuggest(): void {
    const item = this.suggestItems[this.suggestIndex];
    if (!item) {
      this.hideSuggest();
      return;
    }
    if (item.insertText === "") {
      this.hideSuggest();
      const handler = item.detail ? this.suggestHandlers.get(item.detail) : undefined;
      if (handler) {
        this.suggestHandlers.delete(item.detail!);
        handler();
      } else if (item.detail && this.actions.has(item.detail)) {
        this.trigger("api", item.detail);
      }
      return;
    }
    const position = this.getPosition();
    const word = this.model.getWordUntilPosition(position);
    const range =
      item.range ??
      new Range(position.lineNumber, word.startColumn, position.lineNumber, position.column);
    const parsed =
      this.isFeatureEnabled("snippets") && item.insertText.includes("$")
        ? parseSnippet(item.insertText)
        : null;
    const text = parsed ? parsed.text : item.insertText;
    this.pushUndo();
    const startOffset = this.model.getOffsetAt(range.getStartPosition());
    this.model.applyEdits([{ range, text }]);
    const firstStop = parsed?.tabStops.find((stop) => stop.index > 0) ?? parsed?.tabStops[0];
    const cursor = firstStop
      ? this.model.getPositionAt(startOffset + firstStop.end)
      : this.model.getPositionAt(startOffset + text.length);
    const selectionStart = firstStop
      ? this.model.getPositionAt(startOffset + firstStop.start)
      : cursor;
    this.selections = [
      new Selection(
        selectionStart.lineNumber,
        selectionStart.column,
        cursor.lineNumber,
        cursor.column,
      ),
    ];
    this.hideSuggest();
    this.render();
    this.revealPosition(cursor);
    this.fireCursorEvents("keyboard", 0);
    this.syncInput();
  }

  private hideSuggest(): void {
    this.suggestVisible = false;
    this.suggestEl.style.display = "none";
  }

  private async showHoverAtPosition(position: IPosition): Promise<void> {
    if (
      !this.options.hover?.enabled ||
      !isFeatureEnabled("hover") ||
      !isLanguageEnabled(this.model.getLanguageId())
    ) {
      return;
    }
    const providers = getProviders<{
      provideHover(
        model: unknown,
        position: Position,
        token: unknown,
      ): Promise<Hover | null> | Hover | null;
    }>("hover", this.model.getLanguageId());
    let hover: Hover | null = null;
    for (const provider of providers) {
      try {
        hover = await provider.provideHover(this.model, this.model.validatePosition(position), {
          isCancellationRequested: false,
        });
        if (hover) {
          break;
        }
      } catch {
        // ignore provider errors
      }
    }
    if (!hover) {
      this.hideHover();
      return;
    }
    const text = hover.contents
      .map((content) => (typeof content === "string" ? content : content.value))
      .join("\n");
    this.hoverEl.textContent = text;
    this.hoverEl.style.display = "block";
    const visible = this.getScrolledVisiblePosition(hover.range?.getStartPosition() ?? position);
    this.hoverEl.style.left = `${clamp(visible.left, 4, Math.max(4, this.width - 320))}px`;
    this.hoverEl.style.top = `${Math.max(4, visible.top - 10)}px`;
  }

  private hideHover(): void {
    this.hoverEl.style.display = "none";
  }

  private handleContextMenu = (event: MouseEvent): void => {
    if (
      !isFeatureEnabled("contextMenu") ||
      this.options.contextmenu === false ||
      this.findRefs.root.contains(event.target as Node)
    ) {
      return;
    }
    event.preventDefault();
    const target = event.target;
    this.contextMenuEmitter.fire({ browserEvent: event, target });
    const rect = this.root.getBoundingClientRect();
    this.contextEl.replaceChildren();
    const items: Array<{ label: string; action: () => void }> = [
      { label: "Cut", action: () => this.cutSelection() },
      { label: "Copy", action: () => this.copySelection() },
      { label: "Paste", action: () => this.pasteFromClipboard() },
      { label: "Select All", action: () => this.trigger("contextmenu", "editor.action.selectAll") },
      {
        label: "Format Document",
        action: () => this.trigger("contextmenu", "editor.action.formatDocument"),
      },
      { label: "Command Palette", action: () => this.openQuickCommand() },
      { label: "Find", action: () => this.openFind(false) },
      { label: "Replace", action: () => this.openFind(true) },
    ];
    for (const item of items) {
      const row = createElement("div", "he-context-item");
      row.textContent = item.label;
      row.addEventListener("mousedown", (mouseEvent) => {
        mouseEvent.preventDefault();
        mouseEvent.stopPropagation();
        this.hideContextMenu();
        item.action();
      });
      this.contextEl.appendChild(row);
    }
    this.contextEl.style.left = `${Math.min(rect.width - 200, event.clientX - rect.left)}px`;
    this.contextEl.style.top = `${Math.min(rect.height - 220, event.clientY - rect.top)}px`;
    this.contextEl.style.display = "block";
  };

  private hideContextMenu(): void {
    this.contextEl.style.display = "none";
  }

  private copySelection(): void {
    const text = this.getSelectedText();
    if (text && typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).catch(() => {});
    }
  }

  private cutSelection(): void {
    const text = this.getSelectedText();
    if (!text || this.options.readOnly) {
      return;
    }
    this.copySelection();
    this.replaceSelections("");
  }

  private async pasteFromClipboard(): Promise<void> {
    if (
      this.options.readOnly ||
      typeof navigator === "undefined" ||
      !navigator.clipboard?.readText
    ) {
      return;
    }
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        this.replaceSelections(text);
      }
    } catch {
      // Clipboard permission denied.
    }
  }

  private openQuickCommand(): void {
    const actions = this.getSupportedActions().filter(
      (action) => action.id !== "editor.action.quickCommand",
    );
    this.suggestItems = actions.map((action) => ({
      label: action.label,
      kind: 20,
      insertText: "",
      detail: action.id,
    }));
    this.suggestIndex = 0;
    this.suggestVisible = true;
    this.renderSuggest();
    this.suggestEl.style.display = "block";
    this.suggestEl.style.left = `${Math.max(4, this.width / 2 - 160)}px`;
    this.suggestEl.style.top = "60px";
  }

  private addSelectionToNextMatch(): void {
    const position = this.getPosition();
    const word = this.model.getWordAtPosition(position);
    if (!word) {
      return;
    }
    const matches = this.model.findMatches(word.word, null, false, true, null, false, 1000);
    if (matches.length === 0) {
      return;
    }
    const existing = this.selections.map((selection) => this.model.getValueInRange(selection));
    const currentOffset = this.model.getOffsetAt(this.getSelection().getStartPosition());
    const next = matches.find(
      (match) => this.model.getOffsetAt(Range.lift(match.range).getStartPosition()) > currentOffset,
    );
    if (!next) {
      return;
    }
    const selection = Selection.fromRange(Range.lift(next.range));
    if (!existing.some((text) => text === word.word) || this.selections.length < matches.length) {
      this.selections = [...this.selections, selection];
      this.render();
      this.fireCursorEvents("keyboard", 0);
    }
  }

  // ---------------------------------------------------------------------------
  // Default actions
  // ---------------------------------------------------------------------------

  private registerDefaultActions(): void {
    const add = (action: IEditorAction) => this.actions.set(action.id, action);
    add({
      id: "editor.action.formatDocument",
      label: "Format Document",
      run: async (editor) => {
        const providers = getProviders<{
          provideDocumentFormattingEdits(
            model: unknown,
            options: unknown,
            token: unknown,
          ):
            | Promise<Array<{ range: IRange; text: string }>>
            | Array<{ range: IRange; text: string }>;
        }>("formatting", editor.getModel().getLanguageId());
        if (providers.length === 0) {
          return false;
        }
        for (const provider of providers) {
          const edits = await provider.provideDocumentFormattingEdits(
            editor.getModel(),
            {
              tabSize: Number(editor.getOption("tabSize") ?? 4),
              insertSpaces: Boolean(editor.getOption("insertSpaces") ?? true),
            },
            { isCancellationRequested: false },
          );
          if (edits && edits.length > 0) {
            editor.pushUndo();
            editor
              .getModel()
              .applyEdits(edits.map((edit) => ({ range: edit.range, text: edit.text })));
            editor.render();
            return true;
          }
        }
        return false;
      },
    });
    add({
      id: "editor.action.formatSelection",
      label: "Format Selection",
      run: async (editor) => {
        if (!editor.isFeatureEnabled("formatSelection")) {
          return false;
        }
        const selection = editor.getSelection();
        if (selection.isEmpty()) {
          return false;
        }
        const providers = getProviders<{
          provideDocumentRangeFormattingEdits(
            model: unknown,
            range: IRange,
            options: unknown,
            token: unknown,
          ):
            | Promise<Array<{ range: IRange; text: string }>>
            | Array<{ range: IRange; text: string }>;
        }>("rangeFormatting", editor.getModel().getLanguageId());
        const range = new Range(
          selection.startLineNumber,
          1,
          selection.endLineNumber,
          editor.getModel().getLineMaxColumn(selection.endLineNumber),
        );
        for (const provider of providers) {
          const edits = await provider.provideDocumentRangeFormattingEdits(
            editor.getModel(),
            range,
            {
              tabSize: Number(editor.getOption("tabSize") ?? 4),
              insertSpaces: Boolean(editor.getOption("insertSpaces") ?? true),
            },
            { isCancellationRequested: false },
          );
          if (edits && edits.length > 0) {
            editor.pushUndo();
            editor.getModel().applyEdits(edits);
            editor.render();
            return true;
          }
        }
        const lines: string[] = [];
        for (let line = selection.startLineNumber; line <= selection.endLineNumber; line++) {
          const text = editor.getModel().getLineContent(line);
          const trimmed = text.trim();
          const baseIndent =
            /^\s*/.exec(editor.getModel().getLineContent(selection.startLineNumber))?.[0] ?? "";
          lines.push(trimmed ? baseIndent + trimmed.replace(/\s+/g, " ") : "");
        }
        editor.pushUndo();
        editor.getModel().applyEdits([{ range, text: lines.join("\n") }]);
        editor.render();
        return true;
      },
    });
    add({
      id: "editor.action.commentLine",
      label: "Toggle Line Comment",
      keybindings: [KeyMod.CtrlCmd | KeyCode.Slash],
      run: () => this.toggleComment(),
    });
    add({
      id: "editor.action.addCommentLine",
      label: "Add Line Comment",
      run: () => this.toggleComment(),
    });
    add({
      id: "editor.action.removeCommentLine",
      label: "Remove Line Comment",
      run: () => this.toggleComment(),
    });
    add({ id: "editor.action.indentLines", label: "Indent Lines", run: () => this.indentLines(1) });
    add({
      id: "editor.action.outdentLines",
      label: "Outdent Lines",
      run: () => this.indentLines(-1),
    });
    add({
      id: "editor.action.moveLinesUpAction",
      label: "Move Line Up",
      run: () => this.moveLines(-1, false),
    });
    add({
      id: "editor.action.moveLinesDownAction",
      label: "Move Line Down",
      run: () => this.moveLines(1, false),
    });
    add({
      id: "editor.action.copyLinesUpAction",
      label: "Copy Line Up",
      run: () => this.moveLines(-1, true),
    });
    add({
      id: "editor.action.copyLinesDownAction",
      label: "Copy Line Down",
      run: () => this.moveLines(1, true),
    });
    add({
      id: "editor.action.duplicateSelection",
      label: "Duplicate Selection",
      run: () => this.duplicateLines(),
    });
    add({
      id: "editor.action.deleteLines",
      label: "Delete Lines",
      keybindings: [KeyMod.CtrlCmd | KeyMod.Shift | KeyCode.KeyK],
      run: () => this.deleteLines(),
    });
    add({
      id: "editor.action.insertLineAfter",
      label: "Insert Line Below",
      run: () => this.insertLineAt(1),
    });
    add({
      id: "editor.action.insertLineBefore",
      label: "Insert Line Above",
      run: () => this.insertLineAt(-1),
    });
    add({ id: "editor.action.selectAll", label: "Select All", run: () => this.selectAll() });
    add({
      id: "editor.action.find",
      label: "Find",
      keybindings: [KeyMod.CtrlCmd | KeyCode.KeyF],
      run: () => this.openFind(false),
    });
    add({
      id: "editor.action.replace",
      label: "Replace",
      keybindings: [KeyMod.CtrlCmd | KeyCode.KeyH],
      run: () => this.openFind(true),
    });
    add({
      id: "editor.action.triggerSuggest",
      label: "Trigger Suggest",
      keybindings: [KeyMod.CtrlCmd | KeyCode.Space],
      run: () => this.showSuggest(),
    });
    add({
      id: "editor.action.triggerParameterHints",
      label: "Trigger Parameter Hints",
      run: () => this.showParameterHints(),
    });
    add({
      id: "editor.action.triggerHover",
      label: "Show Hover",
      run: () => this.showHoverAtPosition(this.getPosition()),
    });
    add({
      id: "editor.action.quickCommand",
      label: "Command Palette",
      run: () => this.openQuickCommand(),
    });
    add({ id: "editor.action.rename", label: "Rename Symbol", run: () => this.requestRename() });
    add({
      id: "editor.action.goToDeclaration",
      label: "Go to Declaration",
      run: () => this.goToDefinition(),
    });
    add({
      id: "editor.action.revealDefinition",
      label: "Go to Definition",
      run: () => this.goToDefinition(),
    });
    add({
      id: "editor.action.findReferences",
      label: "Find References",
      run: () => this.findReferences(),
    });
    add({
      id: "editor.action.toggleMinimap",
      label: "Toggle Minimap",
      run: () => this.updateOptions({ minimap: { enabled: !this.options.minimap?.enabled } }),
    });
    add({
      id: "editor.action.toggleWordWrap",
      label: "Toggle Word Wrap",
      run: () => this.updateOptions({ wordWrap: this.options.wordWrap === "off" ? "on" : "off" }),
    });
    add({ id: "editor.action.fold", label: "Fold Region", run: () => this.fold() });
    add({ id: "editor.action.unfold", label: "Unfold Region", run: () => this.unfold() });
    add({ id: "editor.action.foldAll", label: "Fold All", run: () => this.foldAll() });
    add({ id: "editor.action.unfoldAll", label: "Unfold All", run: () => this.unfoldAll() });
    add({ id: "editor.action.gotoLine", label: "Go to Line", run: () => this.openFind(false) });
    add({
      id: "editor.action.clipboardCopyAction",
      label: "Copy",
      run: () => this.copySelection(),
    });
    add({ id: "editor.action.clipboardCutAction", label: "Cut", run: () => this.cutSelection() });
    add({
      id: "editor.action.clipboardPasteAction",
      label: "Paste",
      run: () => this.pasteFromClipboard(),
    });
    add({ id: "editor.action.selectAllAction", label: "Select All", run: () => this.selectAll() });
    add({
      id: "editor.action.commentLineAction",
      label: "Toggle Line Comment",
      run: () => this.toggleComment(),
    });
    add({
      id: "editor.action.insertCursorAbove",
      label: "Add Cursor Above",
      run: () => this.addCursorAbove(),
    });
    add({
      id: "editor.action.insertCursorBelow",
      label: "Add Cursor Below",
      run: () => this.addCursorBelow(),
    });
    add({
      id: "editor.action.selectHighlights",
      label: "Select All Occurrences",
      run: () => this.selectAllOccurrences(),
    });
    add({
      id: "editor.action.addSelectionToNextFindMatch",
      label: "Add Selection To Next Find Match",
      run: () => this.addSelectionToNextMatch(),
    });
    add({
      id: "editor.action.renameSymbol",
      label: "Rename Symbol",
      run: () => this.requestRename(),
    });
    add({ id: "editor.action.openLink", label: "Open Link", run: () => false });
    add({
      id: "editor.action.inspectTokens",
      label: "Developer: Inspect Tokens",
      run: () => false,
    });
    add({
      id: "editor.action.quickOutline",
      label: "Go to Symbol",
      run: () => this.showQuickOutline(),
    });
    add({
      id: "editor.action.search.action.find",
      label: "Find in File",
      run: () => this.openFind(false),
    });
    add({
      id: "editor.action.search.action.replace",
      label: "Replace in File",
      run: () => this.openFind(true),
    });
    add({
      id: "editor.action.toggleTabFocusMode",
      label: "Toggle Tab Focus Mode",
      run: () => this.updateOptions({ tabFocusMode: !this.options.tabFocusMode }),
    });
    add({ id: "editor.action.quickFix", label: "Quick Fix", run: () => this.showQuickFixes() });
    add({
      id: "editor.action.codeAction",
      label: "Code Action",
      run: () => this.showCodeActions(),
    });
    add({
      id: "editor.action.inPlaceReplace.up",
      label: "Replace with Previous Value",
      run: () => false,
    });
    add({
      id: "editor.action.inPlaceReplace.down",
      label: "Replace with Next Value",
      run: () => false,
    });
    add({
      id: "editor.action.wordHighlight.next",
      label: "Go to Next Symbol Highlight",
      run: () => false,
    });
    add({
      id: "editor.action.wordHighlight.prev",
      label: "Go to Previous Symbol Highlight",
      run: () => false,
    });
  }

  private selectAll(): void {
    const lastLine = this.model.getLineCount();
    this.setSelection(
      new Selection(1, 1, lastLine, this.model.getLineMaxColumn(lastLine)),
      "keyboard",
    );
  }

  private async showParameterHints(): Promise<SignatureHelp | null> {
    const providers = getProviders<{
      provideSignatureHelp(
        model: unknown,
        position: Position,
        token: unknown,
        context: unknown,
      ): Promise<SignatureHelp | null> | SignatureHelp | null;
    }>("signature", this.model.getLanguageId());
    for (const provider of providers) {
      try {
        const help = await provider.provideSignatureHelp(
          this.model,
          this.getPosition(),
          { isCancellationRequested: false },
          { triggerKind: 1, isRetrigger: false },
        );
        const signature = help?.signatures?.[help.activeSignature ?? 0];
        if (signature) {
          this.hoverEl.textContent = `${signature.label}${signature.documentation ? `\n\n${signature.documentation}` : ""}`;
          this.hoverEl.style.display = "block";
          const visible = this.getScrolledVisiblePosition(this.getPosition());
          this.hoverEl.style.left = `${clamp(visible.left, 4, Math.max(4, this.width - 340))}px`;
          this.hoverEl.style.top = `${Math.max(4, visible.top + this.lineHeight)}px`;
          return help;
        }
      } catch {
        // ignore
      }
    }
    return null;
  }

  private async requestRename(): Promise<boolean> {
    const providers = getProviders<{
      provideRenameEdits(
        model: unknown,
        position: Position,
        newName: string,
        token: unknown,
      ):
        | Promise<{
            edits: Array<{ resource: unknown; textEdit: { range: IRange; text: string } }>;
          }>
        | { edits: Array<{ resource: unknown; textEdit: { range: IRange; text: string } }> };
    }>("rename", this.model.getLanguageId());
    if (providers.length === 0) {
      return false;
    }
    const word = this.model.getWordAtPosition(this.getPosition());
    if (!word) {
      return false;
    }
    const newName =
      typeof window !== "undefined" && typeof window.prompt === "function"
        ? window.prompt("Rename symbol", word.word)
        : null;
    if (!newName || newName === word.word) {
      return false;
    }
    const provider = providers[0]!;
    const edit = await provider.provideRenameEdits(this.model, this.getPosition(), newName, {
      isCancellationRequested: false,
    });
    const edits = edit.edits
      .filter((item) => String(item.resource) === String(this.model.uri))
      .map((item) => item.textEdit);
    if (edits.length > 0) {
      this.pushUndo();
      this.model.applyEdits(edits);
      this.render();
      return true;
    }
    return false;
  }

  private async goToDefinition(): Promise<boolean> {
    const position = this.getPosition();
    const providers = getProviders<{
      provideDefinition(
        model: unknown,
        position: Position,
        token: unknown,
      ): Promise<unknown> | unknown;
    }>("definition", this.model.getLanguageId());
    for (const provider of providers) {
      const result = await provider.provideDefinition(this.model, position, {
        isCancellationRequested: false,
      });
      const first = Array.isArray(result) ? result[0] : result;
      if (first && typeof first === "object" && "range" in first) {
        const range = Range.lift((first as { range: IRange }).range);
        this.setSelection(range, "api");
        this.revealRangeInCenter(range);
        return true;
      }
    }
    return false;
  }

  private async findReferences(): Promise<unknown[]> {
    const providers = getProviders<{
      provideReferences(
        model: unknown,
        position: Position,
        context: unknown,
        token: unknown,
      ): Promise<unknown[]> | unknown[];
    }>("reference", this.model.getLanguageId());
    const references: unknown[] = [];
    for (const provider of providers) {
      const result = await provider.provideReferences(
        this.model,
        this.getPosition(),
        { includeDeclaration: true },
        { isCancellationRequested: false },
      );
      if (Array.isArray(result)) {
        references.push(...result);
      }
    }
    return references;
  }

  private async showQuickOutline(): Promise<void> {
    const providers = getProviders<{
      provideDocumentSymbols(
        model: unknown,
        token: unknown,
      ):
        | Promise<Array<{ name: string; detail?: string; selectionRange: IRange }>>
        | Array<{ name: string; detail?: string; selectionRange: IRange }>;
    }>("documentSymbol", this.model.getLanguageId());
    const symbols: Array<{ name: string; detail?: string; selectionRange: IRange }> = [];
    for (const provider of providers) {
      const result = await provider.provideDocumentSymbols(this.model, {
        isCancellationRequested: false,
      });
      if (Array.isArray(result)) {
        symbols.push(...result);
      }
    }
    if (symbols.length === 0) {
      return;
    }
    this.suggestHandlers.clear();
    this.suggestItems = symbols.map((symbol) => {
      const key = this.applySuggestAction(
        `symbol:${symbol.name}:${symbol.selectionRange.startLineNumber}:${symbol.selectionRange.startColumn}`,
        () => {
          const range = Range.lift(symbol.selectionRange);
          this.setSelection(range, "api");
          this.revealRangeInCenter(range);
        },
      );
      return {
        label: symbol.name,
        detail: symbol.detail ?? key,
        kind: 18,
        insertText: "",
      };
    });
    this.suggestIndex = 0;
    this.suggestVisible = true;
    this.renderSuggest();
    this.suggestEl.style.display = "block";
    this.suggestEl.style.left = `${Math.max(4, this.width / 2 - 160)}px`;
    this.suggestEl.style.top = "50px";
  }

  private async showCodeActions(): Promise<void> {
    const providers = getProviders<{
      provideCodeActions(
        model: unknown,
        range: Range,
        context: unknown,
        token: unknown,
      ):
        | Promise<
            Array<{
              title: string;
              edit?: {
                edits: Array<{ resource: unknown; textEdit: { range: IRange; text: string } }>;
              };
              command?: { id: string };
            }>
          >
        | Array<{
            title: string;
            edit?: {
              edits: Array<{ resource: unknown; textEdit: { range: IRange; text: string } }>;
            };
            command?: { id: string };
          }>;
    }>("codeAction", this.model.getLanguageId());
    const actions: Array<{
      title: string;
      edit?: { edits: Array<{ resource: unknown; textEdit: { range: IRange; text: string } }> };
      command?: { id: string };
    }> = [];
    for (const provider of providers) {
      const result = await provider.provideCodeActions(
        this.model,
        this.getSelection(),
        { markers: this.model.getMarkers(), triggerKind: 1 },
        { isCancellationRequested: false },
      );
      if (Array.isArray(result)) {
        actions.push(...result);
      }
    }
    if (actions.length === 0) {
      return;
    }
    this.suggestHandlers.clear();
    this.suggestItems = actions.map((action) => {
      const key = this.applySuggestAction(
        `action:${action.title}:${this.suggestHandlers.size}`,
        () => {
          if (action.edit) {
            this.applyCodeActionEdit(action);
          } else if (action.command) {
            this.trigger("api", action.command.id);
          }
        },
      );
      return {
        label: action.title,
        kind: 20,
        insertText: "",
        detail: key,
      };
    });
    this.suggestIndex = 0;
    this.suggestVisible = true;
    this.renderSuggest();
    this.suggestEl.style.display = "block";
    this.suggestEl.style.left = `${Math.max(4, this.width / 2 - 160)}px`;
    this.suggestEl.style.top = "50px";
  }

  private showQuickFixes(): void {
    this.showCodeActions();
  }

  private addCursorAbove(): void {
    const position = this.getPosition();
    if (position.lineNumber <= 1) {
      return;
    }
    const line = position.lineNumber - 1;
    const column = clamp(position.column, 1, this.model.getLineMaxColumn(line));
    this.setSelections([...this.selections, new Selection(line, column, line, column)]);
  }

  private addCursorBelow(): void {
    const position = this.getPosition();
    if (position.lineNumber >= this.model.getLineCount()) {
      return;
    }
    const line = position.lineNumber + 1;
    const column = clamp(position.column, 1, this.model.getLineMaxColumn(line));
    this.setSelections([...this.selections, new Selection(line, column, line, column)]);
  }

  private selectAllOccurrences(): void {
    const word = this.model.getWordAtPosition(this.getPosition());
    if (!word) {
      return;
    }
    const matches = this.model.findMatches(word.word, null, false, true, null, false, 1000);
    this.setSelections(matches.map((match) => Selection.fromRange(Range.lift(match.range))));
  }

  // ---------------------------------------------------------------------------
  // Disposal
  // ---------------------------------------------------------------------------

  private requestDiagnostics(): void {
    if (this.disposed) {
      return;
    }
    if (this.diagnosticsTimer) {
      clearTimeout(this.diagnosticsTimer);
      this.diagnosticsTimer = null;
    }
    const model = this.model;
    if (!isFeatureEnabled("diagnostics") || !isLanguageEnabled(model.getLanguageId())) {
      model.setMarkers("hedystia.diagnostics", []);
      return;
    }
    this.diagnosticsTimer = setTimeout(() => {
      this.runDiagnostics(model);
    }, 120);
  }

  private async runDiagnostics(model: TextModel): Promise<void> {
    if (this.disposed || model !== this.model) {
      return;
    }
    const languageId = model.getLanguageId();
    const providers = getProviders<{
      provideDiagnostics(model: unknown, token: unknown): IMarkerData[] | Promise<IMarkerData[]>;
    }>("diagnostics", languageId);
    const markers: IMarkerData[] = [];
    for (const provider of providers) {
      try {
        const result = await provider.provideDiagnostics(model, { isCancellationRequested: false });
        if (Array.isArray(result)) {
          markers.push(...result);
        }
      } catch {
        // Provider errors are ignored.
      }
    }
    if (this.disposed || model !== this.model || model.getLanguageId() !== languageId) {
      return;
    }
    model.setMarkers("hedystia.diagnostics", markers);
  }

  dispose(): void {
    if (this.disposed) {
      return;
    }
    this.disposed = true;
    if (this.diagnosticsTimer) {
      clearTimeout(this.diagnosticsTimer);
    }
    for (const disposable of this.modelDisposables.splice(0)) {
      disposable.dispose();
    }
    for (const disposable of this.disposables.splice(0)) {
      disposable.dispose();
    }
    untrackModelForMarkers(this.model);
    if (this.hoverTimer) {
      clearTimeout(this.hoverTimer);
    }
    this.root.remove();
    this.disposeEmitter.fire();
    this.contentEmitter.dispose();
    this.cursorPositionEmitter.dispose();
    this.cursorSelectionEmitter.dispose();
    this.modelEmitter.dispose();
    this.modelLanguageEmitter.dispose();
    this.modelOptionsEmitter.dispose();
    this.modelDecorationsEmitter.dispose();
    this.decorationsEmitter.dispose();
    this.markersEmitter.dispose();
    this.configurationEmitter.dispose();
    this.scrollEmitter.dispose();
    this.focusTextEmitter.dispose();
    this.blurTextEmitter.dispose();
    this.focusWidgetEmitter.dispose();
    this.blurWidgetEmitter.dispose();
    this.keyDownEmitter.dispose();
    this.keyUpEmitter.dispose();
    this.mouseDownEmitter.dispose();
    this.mouseUpEmitter.dispose();
    this.contextMenuEmitter.dispose();
    this.pasteEmitter.dispose();
    this.layoutEmitter.dispose();
    this.disposeEmitter.dispose();
  }
}
