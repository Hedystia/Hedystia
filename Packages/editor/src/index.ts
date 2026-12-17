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
} from "./diff/diff";
export { computeDiffChanges, DiffEditor } from "./diff/diff";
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
