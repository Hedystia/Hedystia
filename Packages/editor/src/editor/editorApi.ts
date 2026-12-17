import {
  executeCommand,
  getCommand,
  onDidRegisterCommand,
  registerCommand,
} from "../commands/registry";
import { Emitter } from "../core/events";
import { Position } from "../core/position";
import { URI, type UriComponents } from "../core/uri";
import { DiffEditor } from "../diff/diff";
import { getProviders } from "../languages/features";
import { languages } from "../languages/index";
import { getTokenizer, tokenizeLine } from "../languages/registry";
import { registerBuiltinServices } from "../languages/services";
import type { IMonarchLanguage } from "../languages/types";
import { MarkerService, trackModelForMarkers, untrackModelForMarkers } from "../model/markers";
import { TextModel } from "../model/textModel";
import type { IMarker, IMarkerData } from "../model/types";
import type {
  IDiffEditorConstructionOptions,
  IStandaloneEditorConstructionOptions,
} from "../types/options";
import { createWebWorker, type IWebWorker, type IWebWorkerOptions } from "../workers/worker";
import {
  configureEditor,
  type EditorConfiguration,
  getEditorConfig,
  onDidChangeEditorConfig,
  resetEditorConfig,
} from "./config";
import { CodeEditor } from "./editor";
import {
  defineTheme,
  getTheme,
  getThemeName,
  getTokenStyle,
  type IStandaloneThemeData,
  setTheme,
} from "./theme";

const models = new Map<string, TextModel>();
const editors = new Set<CodeEditor>();
const diffEditors = new Set<DiffEditor>();
const markerService = new MarkerService();
const pendingDisposables = new Map<string, Array<{ dispose(): void }>>();

const createEditorEmitter = new Emitter<CodeEditor>();
const createModelEmitter = new Emitter<TextModel>();
const willDisposeModelEmitter = new Emitter<TextModel>();
const didDisposeModelEmitter = new Emitter<TextModel>();
const didChangeModelLanguageEmitter = new Emitter<TextModel>();
const didChangeModelEmitter = new Emitter<{
  editor: CodeEditor;
  oldModelUrl: string | null;
  newModelUrl: string | null;
}>();
const didChangeModelContentEmitter = new Emitter<{ model: TextModel; event: unknown }>();
const didChangeModelDecorationsEmitter = new Emitter<{
  model: TextModel;
  oldDecorations: string[];
  newDecorations: import("../model/types").IModelDecoration[];
}>();
const didChangeModelOptionsEmitter = new Emitter<{
  model: TextModel;
  newOptions: ReturnType<TextModel["getOptions"]>;
}>();
const didChangeModelMarkersEmitter = new Emitter<{
  model: TextModel;
  owner: string;
  markers: IMarkerData[];
}>();
const didCreateDiffEditorEmitter = new Emitter<DiffEditor>();
const didChangeMarkersEmitter = markerService.onDidChangeMarkers;

let servicesRegistered = false;
function ensureServices(): void {
  if (!servicesRegistered) {
    servicesRegistered = true;
    registerBuiltinServices();
  }
}

function normalizeUri(uri: URI | string): URI {
  return uri instanceof URI ? uri : URI.parse(uri);
}

function trackModel(model: TextModel): TextModel {
  const key = model.uri.toString();
  models.set(key, model);
  trackModelForMarkers(model);
  const disposables: Array<{ dispose(): void }> = [];
  disposables.push(
    model.onDidChangeLanguage(() => {
      didChangeModelLanguageEmitter.fire(model);
    }),
    model.onDidChangeContent((event) => {
      didChangeModelContentEmitter.fire({ model, event });
    }),
    model.onDidChangeDecorations((event) => {
      didChangeModelDecorationsEmitter.fire({
        model,
        oldDecorations: event.oldDecorations,
        newDecorations: event.newDecorations,
      });
    }),
    model.onDidChangeOptions((options) => {
      didChangeModelOptionsEmitter.fire({ model, newOptions: options });
    }),
    model.onDidChangeMarkers((event) => {
      didChangeModelMarkersEmitter.fire({ model, owner: event.owner, markers: event.markers });
    }),
    model.onWillDispose(() => {
      willDisposeModelEmitter.fire(model);
      models.delete(key);
      untrackModelForMarkers(model);
      for (const disposable of pendingDisposables.get(key) ?? []) {
        disposable.dispose();
      }
      pendingDisposables.delete(key);
      didDisposeModelEmitter.fire(model);
    }),
  );
  pendingDisposables.set(key, disposables);
  createModelEmitter.fire(model);
  return model;
}

function createModel(value: string, language = "plaintext", uri?: URI | string): TextModel {
  ensureServices();
  if (uri) {
    const normalized = normalizeUri(uri);
    const existing = models.get(normalized.toString());
    if (existing) {
      return existing;
    }
    return trackModel(new TextModel(value, language, normalized));
  }
  return trackModel(new TextModel(value, language));
}

function getModel(uri: URI | string): TextModel | null {
  const normalized = normalizeUri(uri);
  return models.get(normalized.toString()) ?? null;
}

function getModels(): TextModel[] {
  return Array.from(models.values());
}

function create(
  container: HTMLElement,
  options: IStandaloneEditorConstructionOptions = {},
): CodeEditor {
  ensureServices();
  const editor = new CodeEditor(container, options);
  editors.add(editor);
  const model = editor.getModel();
  if (!models.has(model.uri.toString())) {
    trackModel(model);
  }
  editor.onDidDispose(() => {
    editors.delete(editor);
  });
  editor.onDidChangeModel((event) => {
    didChangeModelEmitter.fire({
      editor,
      oldModelUrl: event.oldModelUrl ?? null,
      newModelUrl: event.newModelUrl ?? null,
    });
  });
  createEditorEmitter.fire(editor);
  return editor;
}

function createDiffEditor(
  container: HTMLElement,
  options: IDiffEditorConstructionOptions = {},
): DiffEditor {
  ensureServices();
  const editor = new DiffEditor(container, options);
  diffEditors.add(editor);
  editor.onDidDispose(() => {
    diffEditors.delete(editor);
  });
  didCreateDiffEditorEmitter.fire(editor);
  return editor;
}

function setModelLanguage(model: TextModel, languageId: string): void {
  model.setLanguageId(languageId);
}

function setModelMarkers(model: TextModel, owner: string, markers: IMarkerData[]): void {
  if (!models.has(model.uri.toString())) {
    trackModel(model);
  }
  markerService.setModelMarkers(model, owner, markers);
}

function getModelMarkers(
  filter: { resource?: URI | string; owner?: string; severity?: number } = {},
): IMarker[] {
  return markerService.getModelMarkers({
    resource: filter.resource === undefined ? undefined : normalizeUri(filter.resource).toString(),
    owner: filter.owner,
    severity: filter.severity,
  });
}

function removeMarkers(model: TextModel, owner: string): void {
  markerService.removeMarkers(model, owner);
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function tokenize(text: string, languageId: string): import("../core/token").Token[] {
  return languages.tokenize(text, languageId);
}

function colorize(text: string, languageId: string, themeName?: string): string {
  ensureServices();
  const theme = getTheme(themeName ?? getThemeName());
  const themeNameResolved = themeName ?? getThemeName();
  const defaultColor = theme.colors["editor.foreground"] ?? "#d4d4d4";
  const lines = text.split(/\r\n|\r|\n/);
  const stack = ["root"];
  const output: string[] = [];
  const tokenizer = getTokenizer(languageId);
  for (const line of lines) {
    const result = tokenizer.tokenize(line, stack);
    stack.splice(0, stack.length, ...result.ruleStack);
    const tokens = result.tokens;
    let html = "";
    for (let index = 0; index < tokens.length; index++) {
      const token = tokens[index]!;
      const end = tokens[index + 1]?.offset ?? line.length;
      const content = line.slice(token.offset, end);
      if (!content) {
        continue;
      }
      const style = token.type ? getTokenStyle(token.type, themeNameResolved) : {};
      if (!token.type || (!style.color && !style.fontStyle)) {
        html += escapeHtml(content);
        continue;
      }
      const declarations = [`color:${style.color ?? defaultColor}`];
      if (style.fontStyle?.includes("italic")) {
        declarations.push("font-style:italic");
      }
      if (style.fontStyle?.includes("bold")) {
        declarations.push("font-weight:bold");
      }
      if (style.fontStyle?.includes("underline")) {
        declarations.push("text-decoration:underline");
      }
      html += `<span style="${declarations.join(";")}">${escapeHtml(content)}</span>`;
    }
    output.push(html);
  }
  return output.join("\n");
}

function colorizeElement(
  element: HTMLElement,
  options: { language: string; theme?: string; tabSize?: number },
): void {
  if (!element) {
    return;
  }
  const text = element.textContent ?? "";
  element.innerHTML = colorize(text, options.language, options.theme);
}

function createWebWorkerApi(options: IWebWorkerOptions): IWebWorker {
  return createWebWorker(options);
}

function trigger(_source: string, handlerId: string, payload?: unknown): unknown {
  const handler = getCommand(handlerId);
  if (handler) {
    return executeCommand(handlerId, payload);
  }
  return undefined;
}

function configure(config: Parameters<typeof configureEditor>[0]): EditorConfiguration {
  return configureEditor(config);
}

function getConfiguration(): EditorConfiguration {
  return getEditorConfig();
}

function resetConfiguration(): EditorConfiguration {
  return resetEditorConfig();
}

function defineThemeApi(themeName: string, themeData: IStandaloneThemeData): void {
  defineTheme(themeName, themeData);
}

function setThemeApi(themeName: string): void {
  setTheme(themeName);
}

function getThemeApi(themeName?: string) {
  return getTheme(themeName);
}

function setMonarchTokensProvider(languageId: string, languageDef: IMonarchLanguage) {
  return languages.setMonarchTokensProvider(languageId, languageDef);
}

function setTokensProvider(
  languageId: string,
  provider: Parameters<typeof languages.setTokensProvider>[1],
) {
  return languages.setTokensProvider(languageId, provider);
}

function getBasicLanguageConfiguration() {
  return {};
}

export const editor = {
  create,
  createDiffEditor,
  createModel,
  createWebWorker: createWebWorkerApi,
  getModels,
  getModel,
  getEditors: () => Array.from(editors.values()),
  getDiffEditors: () => Array.from(diffEditors.values()),
  setModelLanguage,
  setModelMarkers,
  getModelMarkers,
  removeMarkers,
  setTheme: setThemeApi,
  defineTheme: defineThemeApi,
  getTheme: getThemeApi,
  getThemeName,
  tokenize,
  colorize,
  colorizeElement,
  tokenizeLine,
  setMonarchTokensProvider,
  setTokensProvider,
  registerCommand,
  executeCommand,
  trigger,
  configure,
  getConfiguration,
  resetConfiguration,
  onDidCreateEditor: createEditorEmitter.event,
  onDidCreateModel: createModelEmitter.event,
  onWillDisposeModel: willDisposeModelEmitter.event,
  onDidDisposeModel: didDisposeModelEmitter.event,
  onDidChangeModelLanguage: didChangeModelLanguageEmitter.event,
  onDidChangeModel: didChangeModelEmitter.event,
  onDidChangeModelContent: didChangeModelContentEmitter.event,
  onDidChangeModelDecorations: didChangeModelDecorationsEmitter.event,
  onDidChangeModelOptions: didChangeModelOptionsEmitter.event,
  onDidCreateDiffEditor: didCreateDiffEditorEmitter.event,
  onDidChangeModelMarkers: didChangeModelMarkersEmitter.event,
  onDidChangeMarkers: didChangeMarkersEmitter,
  onDidChangeConfiguration: onDidChangeEditorConfig,
  onDidRegisterCommand,
  getBasicLanguageConfiguration,
  // Compatibility placeholders for namespace helpers that are not needed in this implementation.
  getLanguages: () => languages.getLanguages(),
  getLanguage: (languageId: string) => languages.getLanguage(languageId),
  getModelsForLanguage: (languageId: string) =>
    getModels().filter((model) => model.getLanguageId() === languageId),
  getConfigurationForModel: (model: TextModel) => model.getOptions(),
  getDefaultConfiguration: getEditorConfig,
  position: Position,
  uri: URI,
  getPreview: () => undefined,
  getBreakpoints: () => [],
  getModelMarkersForResource: (resource: URI | string) => getModelMarkers({ resource }),
  getProvidersForLanguage: (kind: Parameters<typeof getProviders>[0], languageId: string) =>
    getProviders(kind, languageId),
  defineThemeLegacy: defineThemeApi,
};

export type { UriComponents };
// Re-export helpers used by tests and advanced consumers.
export {
  colorize,
  colorizeElement,
  configure,
  createEditorEmitter,
  createModel,
  createModelEmitter,
  getConfiguration,
  getModel,
  getModels,
  markerService,
  resetConfiguration,
  tokenize,
};
