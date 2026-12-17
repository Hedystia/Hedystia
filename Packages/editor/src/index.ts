import { editor, markerService } from "./editor/editorApi";
import { languages } from "./languages/index";
import { registerBuiltinLanguages } from "./languages/registry";
import { registerBuiltinServices } from "./languages/services";

registerBuiltinLanguages();
registerBuiltinServices();

export type { CommandHandler } from "./commands/registry";
export {
  executeCommand,
  getCommand,
  onDidRegisterCommand,
  registerCommand,
} from "./commands/registry";
export type { IDisposable } from "./core/disposable";
export { DisposableStore, toDisposable } from "./core/disposable";
export { Emitter } from "./core/events";
export {
  KeybindingWeight,
  KeyChord,
  KeyCode,
  KeyMod,
  keybindingFromEvent,
  keyCodeFromKeyboardEvent,
  keyModFromEvent,
} from "./core/keybinding";
export type { IPosition } from "./core/position";
export { Position } from "./core/position";
export type { IRange } from "./core/range";
export { Range } from "./core/range";
export type { ISelection } from "./core/selection";
export { Selection, SelectionDirection } from "./core/selection";
export type { IToken } from "./core/token";
export { Token, TokenType } from "./core/token";
export type { UriComponents } from "./core/uri";
export { URI, Uri } from "./core/uri";
export type {
  DiffChangeKind,
  IDiffComputationResult,
  IDiffEditorModel,
  IDiffLineChange,
  WordDiffPart,
} from "./diff/diff";
export { computeDiffChanges, computeWordDiff, DiffEditor } from "./diff/diff";
export type {
  CssServiceConfiguration,
  EditorConfiguration,
  EditorFeatureConfiguration,
  EditorLanguageConfiguration,
  HtmlServiceConfiguration,
  JsonServiceConfiguration,
  MarkdownServiceConfiguration,
  TypeScriptServiceConfiguration,
} from "./editor/config";
export {
  configureEditor,
  getEditorConfig,
  isCssServiceEnabled,
  isFeatureEnabled,
  isHtmlServiceEnabled,
  isJsonServiceEnabled,
  isLanguageEnabled,
  isTypeScriptServiceEnabled,
  onDidChangeEditorConfig,
  resetEditorConfig,
} from "./editor/config";
export type { IContentWidget, IEditorAction, IOverlayWidget, IViewZone } from "./editor/editor";
export { CodeEditor } from "./editor/editor";
export type { IColors, IStandaloneThemeData, ITheme, ITokenThemeRule } from "./editor/theme";
export {
  defineTheme,
  getTheme,
  getThemeCssVariables,
  getThemeName,
  getTokenStyle,
  onDidChangeTheme,
  setTheme,
} from "./editor/theme";
export type {
  AutoTypingsLikeModel,
  AutoTypingsOptions,
  Registry,
  TypingSymbol,
} from "./features/autoTypings";
export {
  AutoTypings,
  clearSharedTypings,
  createAutoTypings,
  extractImportPackages,
  extractTypingSymbols,
  getAutoTypingCompletions,
  getSharedTypings,
  parsePackageJson,
  setSharedTypings,
  typeFileUrl,
  typeSourceUrl,
} from "./features/autoTypings";
export type {
  CollaborationMessage,
  CollaborationOptions,
  CollaborationPresence,
  CollaborationTransport,
  GhostTextOptions,
  GhostTextProvider,
  GhostTextProviderContext,
  WebSocketCollaborationOptions,
} from "./features/collaboration";
export {
  CollaborationSession,
  createMemoryTransportPair,
  GhostTextController,
  WebSocketCollaborationTransport,
} from "./features/collaboration";
export type { ConflictChoice, ConflictResolution, MergeConflict } from "./features/conflicts";
export {
  MergeConflictResolver,
  parseMergeConflicts,
  resolveConflictText,
} from "./features/conflicts";
export type {
  EditorBindingOptions,
  EditorHandle,
  SvelteEditorActionOptions,
} from "./features/frameworks";
export {
  bindEditorToElement,
  createReactEditor,
  createSvelteEditor,
  createVueEditor,
  svelteEditor,
} from "./features/frameworks";
export type { GenericProviderResult } from "./features/genericLanguages";
export {
  GENERIC_SERVICE_LANGUAGES,
  genericCodeActions,
  genericDiagnostics,
  genericFoldingRanges,
  genericHover,
  genericSymbols,
} from "./features/genericLanguages";
export type { LazyLanguageDefinition, LazyLanguageModule } from "./features/lazy";
export {
  getLazyLanguageIds,
  isLanguageLoaded,
  loadLanguage,
  loadLanguageJson,
  loadLanguages,
  loadTheme,
  onDidLoadLanguage,
  registerLazyLanguage,
  registerLazyTokensProvider,
} from "./features/lazy";
export type {
  LspClientOptions,
  LspDiagnostic,
  LspPosition,
  LspRange,
  LspTransport,
} from "./features/lsp";
export { LspClient } from "./features/lsp";
export type { MarkdownPreviewOptions } from "./features/markdownPreview";
export { escapeMarkdownHtml, MarkdownPreview, renderMarkdown } from "./features/markdownPreview";
export type {
  AutosaveOptions,
  AutosaveSnapshot,
  EditorPlugin,
  HtmlExportOptions,
  PluginContext,
  PluginPanel,
  WorkspaceFile,
  WorkspaceOptions,
} from "./features/productivity";
export {
  AutosaveController,
  createReadOnlyViewer,
  EditorWorkspace,
  escapeHtmlText,
  exportHtml,
  exportHtmlFragment,
  findColors,
  formatColor,
  getColorDecorations,
  PluginHost,
  renderMarkdownPreview,
} from "./features/productivity";
export type { EmmetResult, ParsedSnippet, SnippetTabStop } from "./features/snippets";
export { expandEmmet, isEmmetAbbreviation, parseSnippet, toSnippet } from "./features/snippets";
export type { GraphemeSegment } from "./features/unicode";
export {
  graphemeLength,
  isBidirectional,
  moveOffsetByGrapheme,
  nextGraphemeRange,
  previousGraphemeRange,
  splitGraphemes,
} from "./features/unicode";
export {
  getLanguage,
  getLanguageConfiguration,
  getLanguages,
  languageIdForFile,
  registerBuiltinLanguages,
  registerLanguage,
  setLanguageConfiguration,
} from "./languages/registry";
export type * from "./languages/types";
export { MarkerService, trackModelForMarkers, untrackModelForMarkers } from "./model/markers";
export { TextModel } from "./model/textModel";
export type {
  IMarker,
  IMarkerData,
  IModelContentChangedEvent,
  IModelDecoration,
  IModelDecorationOptions,
  IModelDeltaDecoration,
} from "./model/types";
export { MarkerSeverity, MarkerTag } from "./model/types";
export { editorCss } from "./styles/editorCss";
export type * from "./types/options";
export type { IWebWorker, IWebWorkerOptions } from "./workers/worker";
export { createWebWorker } from "./workers/worker";
export { editor, languages, markerService };

const defaultExport = { editor, languages };
export default defaultExport;
