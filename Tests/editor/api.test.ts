/** @vitest-environment happy-dom */

import defaultExport, {
  configureEditor,
  editor,
  getEditorConfig,
  getTheme,
  languages,
  MarkerSeverity,
  Range,
  resetEditorConfig,
  setTheme,
  TextModel,
  Uri,
} from "@hedystia/editor";
import { afterEach, describe, expect, it, vi } from "vitest";

function createContainer(): HTMLDivElement {
  const container = document.createElement("div");
  document.body.appendChild(container);
  Object.defineProperty(container, "clientWidth", { value: 800, configurable: true });
  Object.defineProperty(container, "clientHeight", { value: 400, configurable: true });
  return container;
}

afterEach(() => {
  resetEditorConfig();
  setTheme("vs-dark");
  document.body.replaceChildren();
});

describe("editor namespace API", () => {
  it("tracks models, editors and model events", () => {
    const uri = Uri.parse("file:///tests/api-model.ts");
    const created = vi.fn();
    const willDispose = vi.fn();
    const didDispose = vi.fn();
    const content = vi.fn();
    const language = vi.fn();
    const decorations = vi.fn();
    const options = vi.fn();
    const markers = vi.fn();
    const offCreated = editor.onDidCreateModel(created);
    const offWillDispose = editor.onWillDisposeModel(willDispose);
    const offDidDispose = editor.onDidDisposeModel(didDispose);
    const offContent = editor.onDidChangeModelContent(content);
    const offLanguage = editor.onDidChangeModelLanguage(language);
    const offDecorations = editor.onDidChangeModelDecorations(decorations);
    const offOptions = editor.onDidChangeModelOptions(options);
    const offMarkers = editor.onDidChangeModelMarkers(markers);

    const model = editor.createModel("const x = 1;", "typescript", uri);
    expect(created).toHaveBeenCalledWith(model);
    expect(editor.getModel(uri)).toBe(model);
    expect(editor.getModel(uri.toString())).toBe(model);
    editor.createModel("duplicate", "typescript", uri);
    expect(created).toHaveBeenCalledTimes(1);
    expect(editor.getModel(Uri.parse("file:///missing.ts"))).toBeNull();

    model.setValue("const x = 2;");
    expect(content).toHaveBeenCalled();
    model.setLanguageId("javascript");
    expect(language).toHaveBeenCalled();
    model.updateOptions({ tabSize: 2 });
    expect(options).toHaveBeenCalled();
    model.deltaDecorations([], [{ range: new Range(1, 1, 1, 2), options: { className: "x" } }]);
    expect(decorations).toHaveBeenCalled();
    model.setMarkers("unit", [
      {
        severity: MarkerSeverity.Warning,
        message: "warning",
        startLineNumber: 1,
        startColumn: 1,
        endLineNumber: 1,
        endColumn: 2,
      },
    ]);
    expect(markers).toHaveBeenCalled();

    expect(editor.getModels()).toContain(model);
    model.dispose();
    expect(willDispose).toHaveBeenCalledWith(model);
    expect(didDispose).toHaveBeenCalledWith(model);
    expect(editor.getModel(uri)).toBeNull();
    offCreated.dispose();
    offWillDispose.dispose();
    offDidDispose.dispose();
    offContent.dispose();
    offLanguage.dispose();
    offDecorations.dispose();
    offOptions.dispose();
    offMarkers.dispose();
  });

  it("creates and disposes editors", () => {
    const created = vi.fn();
    const off = editor.onDidCreateEditor(created);
    const container = createContainer();
    const instance = editor.create(container, { value: "text", language: "plaintext" });
    expect(created).toHaveBeenCalledWith(instance);
    expect(editor.getEditors()).toContain(instance);
    instance.dispose();
    expect(editor.getEditors()).not.toContain(instance);
    off.dispose();
  });

  it("manages themes and tokens", () => {
    expect(getTheme("vs-dark").base).toBe("vs-dark");
    editor.defineTheme("unit-dark", {
      base: "vs-dark",
      inherit: true,
      rules: [{ token: "keyword", foreground: "FF00FF" }],
      colors: { "editor.background": "#101010" },
    });
    editor.setTheme("unit-dark");
    expect(editor.getThemeName()).toBe("unit-dark");
    expect(editor.getTheme("unit-dark").colors["editor.background"]).toBe("#101010");
    expect(editor.colorize("const x = 1;", "javascript")).toContain("color:#FF00FF");
    editor.setTheme("vs-dark");
    expect(editor.getThemeName()).toBe("vs-dark");

    editor.setMonarchTokensProvider("unit-lang", {
      keywords: ["let"],
      tokenizer: {
        root: [
          [/let/, "keyword"],
          [/\w+/, "identifier"],
          [/\s+/, "white"],
        ],
      },
    });
    expect(
      languages.tokenize("let x", "unit-lang").some((token) => token.type.startsWith("keyword")),
    ).toBe(true);
    expect(editor.tokenizeLine("let x", "unit-lang").tokens.length).toBeGreaterThan(0);
  });

  it("handles markers, configuration and commands", () => {
    const model = editor.createModel("body {}", "css");
    const markerListener = vi.fn();
    const offMarkers = editor.onDidChangeMarkers(markerListener);
    editor.setModelMarkers(model, "checker", [
      {
        severity: MarkerSeverity.Error,
        message: "bad",
        startLineNumber: 1,
        startColumn: 1,
        endLineNumber: 1,
        endColumn: 2,
      },
    ]);
    expect(markerListener).toHaveBeenCalled();
    expect(editor.getModelMarkers({ resource: model.uri })).toHaveLength(1);
    expect(editor.getModelMarkers({ owner: "checker" })).toHaveLength(1);
    editor.removeMarkers(model, "checker");
    expect(editor.getModelMarkers({ resource: model.uri })).toHaveLength(0);
    offMarkers.dispose();

    const configured = editor.configure({
      features: { minimap: false, suggest: false },
      languages: { disabled: ["markdown"], typescript: { diagnostics: false } },
    });
    expect(configured.features.minimap).toBe(false);
    expect(configured.languages.disabled).toContain("markdown");
    expect(getEditorConfig().features.suggest).toBe(false);
    expect(editor.getConfiguration().languages.typescript.diagnostics).toBe(false);
    expect(languages.getLanguage("markdown")).toBeUndefined();
    editor.resetConfiguration();
    expect(editor.getConfiguration().features.minimap).toBe(true);
    expect(languages.getLanguage("markdown")).toBeDefined();

    const command = vi.fn((value: number) => value * 2);
    editor.registerCommand("unit.double", command);
    expect(editor.executeCommand("unit.double", 4)).toBe(8);
    expect(editor.trigger("api", "unit.double", 5)).toBe(10);
    expect(command).toHaveBeenCalledTimes(2);
    model.dispose();
  });

  it("provides the default export and worker fallback", () => {
    expect(defaultExport.editor).toBe(editor);
    expect(defaultExport.languages).toBe(languages);
    const messages: unknown[] = [];
    const worker = editor.createWebWorker({ moduleId: "unit-worker", label: "Unit" });
    expect(worker.getId()).toBeTruthy();
    const off = worker.onMessage((message) => messages.push(message));
    worker.postMessage({ id: 1, method: "ping" });
    off.dispose();
    worker.dispose();
    worker.postMessage({ id: 2 });
    expect(worker.getId()).toContain("worker-");
  });

  it("exposes configuration helpers directly", () => {
    configureEditor({ defaultTheme: "vs", defaultLanguage: "javascript" });
    expect(getEditorConfig().defaultTheme).toBe("vs");
    expect(getEditorConfig().defaultLanguage).toBe("javascript");
    resetEditorConfig();
    expect(getEditorConfig().defaultTheme).toBe("vs-dark");
    const model = new TextModel("x", "plaintext");
    expect(editor.getModelsForLanguage("plaintext")).toBeDefined();
    expect(editor.getConfigurationForModel(model)).toEqual(model.getOptions());
    expect(editor.getProvidersForLanguage("completion", "typescript").length).toBeGreaterThan(0);
    model.dispose();
  });
});
