export type LineNumbersOption =
  | "on"
  | "off"
  | "relative"
  | "interval"
  | ((lineNumber: number) => string);
export type WordWrapOption = "off" | "on" | "wordWrapColumn" | "bounded";
export type CursorStyle =
  | "line"
  | "block"
  | "underline"
  | "line-thin"
  | "block-outline"
  | "underline-thin";
export type CursorBlinking = "blink" | "smooth" | "phase" | "expand" | "solid";
export type RenderWhitespace = "none" | "boundary" | "selection" | "trailing" | "all";
export type RenderLineHighlight = "none" | "gutter" | "line" | "all";
export type OverviewRulerPosition = "left" | "center" | "right";
export type ScrollbarVisibility = "auto" | "visible" | "hidden";
export type FoldingStrategy = "auto" | "indentation";
export type AccessibilitySupport = "auto" | "off" | "on";
export type WrappingIndent = "none" | "same" | "indent" | "deepIndent";
export type MultiCursorModifier = "alt" | "ctrlCmd";
export type MouseWheelZoom = boolean;
export type QuickSuggestionsValue = boolean | "on" | "inline" | "off";

export interface IEditorMinimapOptions {
  enabled?: boolean;
  side?: "right" | "left";
  showSlider?: "always" | "mouseover";
  renderCharacters?: boolean;
  maxColumn?: number;
  scale?: number;
}

export interface IEditorFindOptions {
  autoFindInSelection?: "never" | "always" | "multiline";
  seedSearchStringFromSelection?: "never" | "always" | "selection";
  addExtraSpaceOnTop?: boolean;
  loop?: boolean;
}

export interface IEditorSuggestOptions {
  showWords?: boolean;
  showSnippets?: boolean;
  showStatusBar?: boolean;
  preview?: boolean;
  previewMode?: "prefix" | "subword" | "subwordSmart";
  insertMode?: "insert" | "replace";
  filterGraceful?: boolean;
  localityBonus?: boolean;
  shareSuggestSelections?: boolean;
  snippetsPreventQuickSuggestions?: boolean;
}

export interface IEditorHoverOptions {
  enabled?: boolean;
  delay?: number;
  sticky?: boolean;
  above?: boolean;
}

export interface IEditorScrollbarOptions {
  vertical?: ScrollbarVisibility;
  horizontal?: ScrollbarVisibility;
  verticalScrollbarSize?: number;
  horizontalScrollbarSize?: number;
  useShadows?: boolean;
  alwaysConsumeMouseWheel?: boolean;
  scrollByPage?: boolean;
}

export interface IEditorOverviewRulerOptions {
  enabled?: boolean;
  side?: OverviewRulerPosition;
  showMarkers?: boolean;
  size?: number;
}

export interface IEditorOverflowWidgetsOptions {
  top?: number;
}

export interface IEditorPaddingOptions {
  top?: number;
  bottom?: number;
}

export interface IEditorCommentsOptions {
  insertSpace?: boolean;
  ignoreEmptyLines?: boolean;
}

export interface IEditorBracketPairColorizationOptions {
  enabled?: boolean;
  independentColorPoolPerBracketType?: boolean;
}

export interface IEditorStickyScrollOptions {
  enabled?: boolean;
  maxLineCount?: number;
}

export interface IEditorLightbulbOptions {
  enabled?: boolean;
}

export interface IEditorColorizerOptions {
  enabled?: boolean;
}

import type { EditorFeatureConfiguration } from "../editor/config";

export interface IEditorGuidesOptions {
  bracketPairs?: boolean;
  indentation?: boolean;
  highlightActiveBracketPair?: boolean;
}

export interface IEditorOptions {
  /** Per-editor feature switches. Any feature can be disabled with `false`. */
  features?: Partial<EditorFeatureConfiguration>;
  guides?: IEditorGuidesOptions;
  touchMode?: boolean;
  readOnly?: boolean;
  domReadOnly?: boolean;
  theme?: string;
  language?: string;
  ariaLabel?: string;
  ariaRequired?: boolean;
  screenReaderAnnounceInlineSuggestion?: boolean;
  tabIndex?: number;
  automaticLayout?: boolean;
  wordWrap?: WordWrapOption;
  wordWrapColumn?: number;
  wordWrapOverride1?: WordWrapOption;
  wordWrapOverride2?: WordWrapOption;
  wrappingIndent?: WrappingIndent;
  wrappingStrategy?: "simple" | "advanced";
  wordWrapMinColumn?: number;
  wordWrapBreakBeforeCharacters?: string;
  wordWrapBreakAfterCharacters?: string;
  wordWrapBreakObtrusiveCharacters?: string;
  lineNumbers?: LineNumbersOption;
  lineNumbersMinChars?: number;
  lineDecorationsWidth?: number | string;
  lineHeight?: number;
  fontSize?: number;
  fontFamily?: string;
  fontWeight?: string;
  fontLigatures?: boolean | string;
  letterSpacing?: number;
  tabSize?: number;
  insertSpaces?: boolean;
  detectIndentation?: boolean;
  trimAutoWhitespace?: boolean;
  renderWhitespace?: RenderWhitespace;
  renderControlCharacters?: boolean;
  renderLineHighlight?: RenderLineHighlight;
  renderLineHighlightOnlyWhenFocus?: boolean;
  renderFinalNewline?: "off" | "on" | "dimmed";
  renderValidationDecorations?: "editable" | "on" | "off";
  roundedSelection?: boolean;
  cursorStyle?: CursorStyle;
  cursorBlinking?: CursorBlinking;
  cursorSmoothCaretAnimation?: "off" | "explicit" | "on";
  cursorWidth?: number;
  cursorSurroundingLines?: number;
  cursorSurroundingLinesStyle?: "default" | "all";
  cursorHeight?: number;
  selectionHighlight?: boolean;
  occurrencesHighlight?: "off" | "singleFile" | "multiFile";
  selectionClipboard?: boolean;
  selectOnLineNumbers?: boolean;
  glyphMargin?: boolean;
  folding?: boolean;
  foldingHighlight?: boolean;
  foldingStrategy?: FoldingStrategy;
  showFoldingControls?: "always" | "mouseover" | "never";
  showUnused?: boolean;
  unfoldingImmediately?: boolean;
  smoothScrolling?: boolean;
  mouseWheelZoom?: boolean;
  mouseWheelScrollSensitivity?: number;
  fastScrollSensitivity?: number;
  multiCursorModifier?: MultiCursorModifier;
  multiCursorMergeOverlapping?: boolean;
  multiCursorPaste?: "spread" | "full";
  accessibilitySupport?: AccessibilitySupport;
  scrollBeyondLastLine?: boolean;
  scrollBeyondLastColumn?: number;
  scrollbar?: IEditorScrollbarOptions;
  minimap?: IEditorMinimapOptions;
  find?: IEditorFindOptions;
  suggest?: IEditorSuggestOptions;
  hover?: IEditorHoverOptions;
  overviewRuler?: IEditorOverviewRulerOptions;
  overviewRulerLanes?: number;
  hideCursorInOverviewRuler?: boolean;
  overviewRulerBorder?: boolean;
  padding?: IEditorPaddingOptions;
  comments?: IEditorCommentsOptions;
  bracketPairColorization?: IEditorBracketPairColorizationOptions;
  stickyScroll?: IEditorStickyScrollOptions;
  lightbulb?: IEditorLightbulbOptions;
  colorDecorators?: boolean;
  colorDecoratorsLimit?: number;
  links?: boolean;
  contextmenu?: boolean;
  quickSuggestions?: QuickSuggestionsValue;
  quickSuggestionsDelay?: number;
  suggestOnTriggerCharacters?: boolean;
  acceptSuggestionOnEnter?: "on" | "smart" | "off";
  acceptSuggestionOnCommitCharacter?: boolean;
  tabCompletion?: "on" | "off" | "onlySnippets";
  snippetSuggestions?: "top" | "bottom" | "inline" | "none";
  wordBasedSuggestions?: "off" | "currentDocument" | "matchingDocuments" | "allDocuments";
  parameterHints?: { enabled?: boolean; cycle?: boolean };
  codeLens?: boolean;
  codeLensFontFamily?: string;
  codeLensFontSize?: number;
  formatOnType?: boolean;
  formatOnPaste?: boolean;
  autoIndent?: "none" | "keep" | "brackets" | "advanced" | "full";
  autoClosingBrackets?: "always" | "languageDefined" | "beforeWhitespace" | "never";
  autoClosingQuotes?: "always" | "languageDefined" | "beforeWhitespace" | "never";
  autoClosingOvertype?: "always" | "auto" | "never";
  autoSurround?: "languageDefined" | "quotes" | "brackets" | "never";
  autoClosingDelete?: "always" | "auto" | "never";
  autoIndentOnPaste?: boolean;
  formatOnPasteEnabled?: boolean;
  tabFocusMode?: boolean;
  emptySelectionClipboard?: boolean;
  copyWithSyntaxHighlighting?: boolean;
  matchBrackets?: "never" | "near" | "always";
  bracketColorization?: boolean;
  showSpaces?: boolean;
  showDeprecated?: boolean;
  colorDecoratorsActivatedOn?: "clickAndHover" | "click" | "hover";
  linkedEditing?: boolean;
  renameOnType?: boolean;
  inlayHints?: { enabled?: "on" | "off" | "offUnlessPressed" | "onUnlessPressed" };
  fixedOverflowWidgets?: boolean;
  allowVariableLineHeights?: boolean;
  allowVariableFonts?: boolean;
  experimental?: Record<string, unknown>;
  scrollbarHighlightOnWheel?: boolean;
  alwaysConsumeMouseWheel?: boolean;
  largeFileOptimizations?: boolean;
  maxTokenizationLineLength?: number;
  stopRenderingLineAfter?: number;
  unicodeHighlight?: {
    nonBasicASCII?: boolean | "invisible" | "ambiguous";
    invisibleCharacters?: boolean;
    ambiguousCharacters?: boolean;
    includeComments?: boolean | "inUntrustedWorkspace";
    includeStrings?: boolean | "inUntrustedWorkspace";
    allowedLocales?: Record<string, boolean>;
  };
}

export interface IStandaloneEditorConstructionOptions extends IEditorOptions {
  value?: string | null;
  model?: import("../model/textModel").TextModel | null;
  scrollbar?: IEditorScrollbarOptions;
  minimap?: IEditorMinimapOptions;
  contextmenu?: boolean;
  automaticLayout?: boolean;
}

export interface ITextModelUpdateOptions {
  tabSize?: number | "auto";
  insertSpaces?: boolean | "auto";
  trimAutoWhitespace?: boolean;
  bracketColorization?: boolean;
  indentSize?: number | "tabSize";
  wrappingIndent?: WrappingIndent;
}

export interface IDiffEditorConstructionOptions extends IDiffEditorOptions {
  original?: string | null;
  modified?: string | null;
  originalValue?: string | null;
  modifiedValue?: string | null;
  originalModel?: import("../model/textModel").TextModel | null;
  modifiedModel?: import("../model/textModel").TextModel | null;
  originalLanguage?: string;
  modifiedLanguage?: string;
  language?: string;
  theme?: string;
  readOnly?: boolean;
  ariaLabel?: string;
}

export interface IDiffEditorOptions extends IEditorOptions {
  renderSideBySide?: boolean;
  renderSideBySideInlineBreakpoint?: number;
  useInlineViewWhenSpaceIsLimited?: boolean;
  ignoreTrimWhitespace?: boolean;
  ignoreAllWhitespace?: boolean;
  ignoreCase?: boolean;
  renderIndicators?: boolean;
  enableWordLevelDiff?: boolean;
  renderActions?: boolean;
  originalEditable?: boolean;
  diffAlgorithm?: "legacy" | "advanced" | "smart";
  hideUnchangedRegions?: {
    enabled?: boolean;
    contextLineCount?: number;
    minimumLineCount?: number;
    revealLineCount?: number;
  };
  diffWordWrap?: WordWrapOption;
  enableSplitViewResizing?: boolean;
  renderOverviewRuler?: boolean;
  diffCodeLens?: boolean;
  isInline?: boolean;
}
