import { registerCommand } from "../commands/registry";
import { DisposableStore } from "../core/disposable";
import { Emitter } from "../core/events";
import { Range } from "../core/range";
import { isFeatureEnabled } from "../editor/config";
import { createElement, ensureStyles } from "../editor/dom";
import type { CodeEditor } from "../editor/editor";
import { colorize } from "../editor/editorApi";
import { getThemeName, getTokenStyle } from "../editor/theme";
import type { TextModel } from "../model/textModel";
import type { IStandaloneEditorConstructionOptions } from "../types/options";
import { renderMarkdown } from "./markdownPreview";

export interface ColorMatch {
  value: string;
  start: number;
  end: number;
  lineNumber: number;
  startColumn: number;
  endColumn: number;
  red: number;
  green: number;
  blue: number;
  alpha: number;
}

const COLOR_PATTERN =
  /#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})\b|rgba?\([^)]+\)|hsla?\([^)]+\)/g;

function parseHex(hex: string): { red: number; green: number; blue: number; alpha: number } | null {
  const value = hex.slice(1);
  if (value.length === 3 || value.length === 4) {
    const red = Number.parseInt(value[0]! + value[0], 16) / 255;
    const green = Number.parseInt(value[1]! + value[1], 16) / 255;
    const blue = Number.parseInt(value[2]! + value[2], 16) / 255;
    const alpha = value.length === 4 ? Number.parseInt(value[3]! + value[3], 16) / 255 : 1;
    return { red, green, blue, alpha };
  }
  if (value.length === 6 || value.length === 8) {
    const red = Number.parseInt(value.slice(0, 2), 16) / 255;
    const green = Number.parseInt(value.slice(2, 4), 16) / 255;
    const blue = Number.parseInt(value.slice(4, 6), 16) / 255;
    const alpha = value.length === 8 ? Number.parseInt(value.slice(6, 8), 16) / 255 : 1;
    return { red, green, blue, alpha };
  }
  return null;
}

/** Find CSS color values with their source positions. */
export function findColors(model: TextModel): ColorMatch[] {
  const text = model.getValue();
  const matches: ColorMatch[] = [];
  COLOR_PATTERN.lastIndex = 0;
  for (let match = COLOR_PATTERN.exec(text); match !== null; match = COLOR_PATTERN.exec(text)) {
    const value = match[0];
    let parsed: { red: number; green: number; blue: number; alpha: number } | null = null;
    if (value.startsWith("#")) {
      parsed = parseHex(value);
    } else if (value.startsWith("rgb")) {
      const numbers = value
        .replace(/^rgba?\(/i, "")
        .replace(/\)$/, "")
        .split(",")
        .map((part) => Number.parseFloat(part.trim()));
      if (numbers.length >= 3) {
        parsed = {
          red: (numbers[0] ?? 0) / 255,
          green: (numbers[1] ?? 0) / 255,
          blue: (numbers[2] ?? 0) / 255,
          alpha: numbers[3] ?? 1,
        };
      }
    } else if (value.startsWith("hsl")) {
      const numbers = value
        .replace(/^hsla?\(/i, "")
        .replace(/\)$/, "")
        .split(",")
        .map((part) => Number.parseFloat(part.trim()));
      if (numbers.length >= 3) {
        const hue = (numbers[0] ?? 0) / 360;
        const saturation = (numbers[1] ?? 0) / 100;
        const lightness = (numbers[2] ?? 50) / 100;
        const channel = (valueFor: number) => {
          const k = (valueFor + hue * 12) % 12;
          return (
            lightness -
            saturation *
              Math.min(lightness, 1 - lightness) *
              Math.max(-1, Math.min(k - 3, 9 - k, 1))
          );
        };
        parsed = {
          red: channel(0),
          green: channel(8),
          blue: channel(4),
          alpha: numbers[3] ?? 1,
        };
      }
    }
    if (!parsed) {
      continue;
    }
    const startPosition = model.getPositionAt(match.index);
    const endPosition = model.getPositionAt(match.index + value.length);
    matches.push({
      value,
      start: match.index,
      end: match.index + value.length,
      lineNumber: startPosition.lineNumber,
      startColumn: startPosition.column,
      endColumn: endPosition.column,
      ...parsed,
    });
  }
  return matches;
}

function colorToCss(color: ColorMatch): string {
  const to255 = (value: number) => Math.round(Math.max(0, Math.min(1, value)) * 255);
  if (color.alpha >= 1) {
    return `#${to255(color.red).toString(16).padStart(2, "0")}${to255(color.green).toString(16).padStart(2, "0")}${to255(color.blue).toString(16).padStart(2, "0")}`;
  }
  return `rgba(${to255(color.red)}, ${to255(color.green)}, ${to255(color.blue)}, ${Number(color.alpha.toFixed(3))})`;
}

export interface HtmlExportOptions {
  language?: string;
  theme?: string;
  title?: string;
  lineNumbers?: boolean;
  readOnly?: boolean;
}

/** Export highlighted editor text as a standalone HTML document. */
export function exportHtml(text: string, options: HtmlExportOptions = {}): string {
  const language = options.language ?? "plaintext";
  const theme = options.theme ?? getThemeName();
  const highlighted = colorize(text, language, theme);
  const lines = highlighted.split("\n");
  const body = options.lineNumbers
    ? `<div class="lines">${lines
        .map(
          (line, index) =>
            `<div class="line"><span class="ln">${index + 1}</span><span class="code">${line || " "}</span></div>`,
        )
        .join("\n")}</div>`
    : lines.join("\n");
  const title = options.title ?? "Code";
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escapeHtmlText(title)}</title>
<style>
:root{color-scheme:dark light}
body{margin:0;background:#1e1e1e;color:#d4d4d4;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:14px;line-height:1.5}
pre{margin:0;padding:16px;overflow:auto}
.line{display:flex}.ln{width:48px;flex:none;text-align:right;padding-right:14px;color:#858585;user-select:none}
.code{white-space:pre}
</style>
</head>
<body>
<pre>${body}</pre>
</body>
</html>`;
}

function escapeHtmlText(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Export syntax-highlighted HTML fragment for clipboard use. */
export function exportHtmlFragment(text: string, language: string, theme?: string): string {
  return colorize(text, language, theme);
}

/** Create a read-only embeddable viewer in a container. */
export function createReadOnlyViewer(
  container: HTMLElement,
  options: IStandaloneEditorConstructionOptions & {
    editorFactory: (
      container: HTMLElement,
      options: IStandaloneEditorConstructionOptions,
    ) => CodeEditor;
  },
): CodeEditor {
  const { editorFactory, ...editorOptions } = options;
  return editorFactory(container, {
    readOnly: true,
    lineNumbers: "off",
    minimap: { enabled: false },
    ...editorOptions,
  });
}

export interface AutosaveOptions {
  key?: string;
  delay?: number;
  storage?: Pick<Storage, "getItem" | "setItem" | "removeItem">;
  onSave?: (snapshot: AutosaveSnapshot) => void;
}

export interface AutosaveSnapshot {
  value: string;
  languageId: string;
  savedAt: number;
}

/** Save editor text to local storage after a short delay and restore it later. */
export class AutosaveController {
  private readonly model: TextModel;
  private readonly options: Required<Omit<AutosaveOptions, "onSave" | "storage">> & {
    onSave?: (snapshot: AutosaveSnapshot) => void;
    storage: Pick<Storage, "getItem" | "setItem" | "removeItem">;
  };
  private timer: ReturnType<typeof setTimeout> | null = null;
  private disabled = false;
  private subscription: { dispose(): void } | null = null;

  constructor(model: TextModel, options: AutosaveOptions = {}) {
    if (!isFeatureEnabled("autoSave")) {
      this.disabled = true;
    }
    this.model = model;
    const fallback = {
      getItem: (_key: string) => null,
      setItem: (_key: string, _value: string) => {},
      removeItem: (_key: string) => {},
    };
    const storage =
      options.storage ?? (typeof localStorage !== "undefined" ? localStorage : fallback);
    this.options = {
      key: options.key ?? `hedystia.editor.autosave.${model.uri.toString()}`,
      delay: options.delay ?? 1000,
      storage,
      onSave: options.onSave,
    };
    if (!this.disabled) {
      this.subscription = model.onDidChangeContent(() => this.schedule());
    }
  }

  private schedule(): void {
    if (this.disabled || !isFeatureEnabled("autoSave")) {
      return;
    }
    if (this.timer) {
      clearTimeout(this.timer);
    }
    this.timer = setTimeout(() => {
      this.saveNow();
    }, this.options.delay);
  }

  saveNow(): AutosaveSnapshot {
    const snapshot: AutosaveSnapshot = {
      value: this.model.getValue(),
      languageId: this.model.getLanguageId(),
      savedAt: Date.now(),
    };
    try {
      this.options.storage.setItem(this.options.key, JSON.stringify(snapshot));
    } catch {
      // Storage can fail in private mode or when quota is full.
    }
    this.options.onSave?.(snapshot);
    return snapshot;
  }

  load(): AutosaveSnapshot | null {
    try {
      const raw = this.options.storage.getItem(this.options.key);
      if (!raw) {
        return null;
      }
      const parsed = JSON.parse(raw) as Partial<AutosaveSnapshot>;
      if (typeof parsed.value !== "string") {
        return null;
      }
      return {
        value: parsed.value,
        languageId: typeof parsed.languageId === "string" ? parsed.languageId : "plaintext",
        savedAt: typeof parsed.savedAt === "number" ? parsed.savedAt : 0,
      };
    } catch {
      return null;
    }
  }

  restore(): boolean {
    const snapshot = this.load();
    if (!snapshot) {
      return false;
    }
    this.model.setValue(snapshot.value);
    if (this.model.getLanguageId() !== snapshot.languageId) {
      this.model.setLanguageId(snapshot.languageId);
    }
    return true;
  }

  clear(): void {
    this.options.storage.removeItem(this.options.key);
  }

  dispose(): void {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    this.subscription?.dispose();
  }
}

export interface PluginPanel {
  id: string;
  title?: string;
  element: HTMLElement;
  side?: "left" | "right" | "bottom";
}

export interface EditorPlugin {
  name: string;
  activate(context: PluginContext): (() => void) | undefined;
}

export interface PluginContext {
  editor: CodeEditor;
  registerCommand(id: string, handler: (...args: unknown[]) => unknown): { dispose(): void };
  addPanel(panel: PluginPanel): { dispose(): void };
  onDidDispose(listener: () => void): { dispose(): void };
}

/** Safe plugin host. Plugins receive limited APIs and clean up on dispose. */
export class PluginHost {
  private readonly editor: CodeEditor;
  private readonly panels = new Map<string, HTMLElement>();
  private readonly disposables = new DisposableStore();
  private readonly disposeEmitter = new Emitter<void>();

  constructor(editor: CodeEditor) {
    this.editor = editor;
    this.disposables.add(editor.onDidDispose(() => this.dispose()));
  }

  register(plugin: EditorPlugin): { dispose(): void } {
    if (!isFeatureEnabled("plugins")) {
      return { dispose: () => {} };
    }
    const cleanups: Array<() => void> = [];
    const context: PluginContext = {
      editor: this.editor,
      registerCommand: (id, handler) => {
        const disposable = registerCommand(id, handler);
        cleanups.push(() => disposable.dispose());
        return disposable;
      },
      addPanel: (panel) => {
        this.panels.set(panel.id, panel.element);
        panel.element.classList.add("he-plugin-panel");
        panel.element.dataset.pluginPanel = panel.id;
        if (panel.title) {
          panel.element.setAttribute("aria-label", panel.title);
        }
        this.editor.getDomNode().appendChild(panel.element);
        const disposable = {
          dispose: () => {
            panel.element.remove();
            this.panels.delete(panel.id);
          },
        };
        cleanups.push(() => disposable.dispose());
        return disposable;
      },
      onDidDispose: (listener) => {
        const disposable = this.disposeEmitter.event(listener);
        cleanups.push(() => disposable.dispose());
        return disposable;
      },
    };
    const result = plugin.activate(context);
    if (typeof result === "function") {
      cleanups.push(result);
    }
    const disposable = {
      dispose: () => {
        for (const cleanup of cleanups.splice(0)) {
          cleanup();
        }
      },
    };
    this.disposables.add(disposable);
    return disposable;
  }

  getPanels(): string[] {
    return Array.from(this.panels.keys());
  }

  dispose(): void {
    this.disposeEmitter.fire();
    this.disposables.dispose();
  }
}

export interface WorkspaceFile {
  uri: string;
  name: string;
  model: TextModel;
}

export interface WorkspaceOptions {
  container: HTMLElement;
  editorOptions?: IStandaloneEditorConstructionOptions;
  editorFactory: (
    container: HTMLElement,
    options: IStandaloneEditorConstructionOptions,
  ) => CodeEditor;
  files?: WorkspaceFile[];
  showFileTree?: boolean;
}

/** Multi-file workspace with tabs, file tree, and optional split view. */
export class EditorWorkspace {
  private readonly container: HTMLElement;
  private readonly root: HTMLDivElement;
  private readonly sidebar: HTMLDivElement;
  private readonly tabBar: HTMLDivElement;
  private readonly panes: HTMLDivElement;
  private readonly editorOptions: IStandaloneEditorConstructionOptions;
  private readonly editorFactory: WorkspaceOptions["editorFactory"];
  private readonly files = new Map<string, WorkspaceFile>();
  private readonly tabs: string[] = [];
  private readonly editors: CodeEditor[] = [];
  private activeUri: string | null = null;
  private activeEditor: CodeEditor | null = null;
  private readonly changeEmitter = new Emitter<string | null>();

  private readonly disabled: boolean;

  constructor(options: WorkspaceOptions) {
    ensureStyles();
    this.disabled = !isFeatureEnabled("workspace");
    this.container = options.container;
    this.editorOptions = options.editorOptions ?? {};
    this.editorFactory = options.editorFactory;
    this.root = createElement("div", "he-workspace");
    this.sidebar = createElement("div", "he-workspace-files");
    this.tabBar = createElement("div", "he-workspace-tabs");
    this.panes = createElement("div", "he-workspace-panes");
    this.root.append(this.sidebar, this.tabBar, this.panes);
    this.container.appendChild(this.root);
    if (options.showFileTree === false) {
      this.sidebar.style.display = "none";
    }
    if (!this.disabled) {
      for (const file of options.files ?? []) {
        this.addFile(file);
      }
    }
    if (this.files.size === 0) {
      this.panes.appendChild(createElement("div", "he-workspace-empty"));
    }
  }

  addFile(file: WorkspaceFile): void {
    this.files.set(file.uri, file);
    this.renderFiles();
  }

  openFile(uri: string): CodeEditor | null {
    if (this.disabled) {
      return null;
    }
    const file = this.files.get(uri);
    if (!file) {
      return null;
    }
    if (!this.tabs.includes(uri)) {
      this.tabs.push(uri);
    }
    this.activeUri = uri;
    this.renderTabs();
    if (this.editors.length === 0) {
      const pane = createElement("div", "he-workspace-pane");
      this.panes.replaceChildren(pane);
      const editor = this.editorFactory(pane, {
        ...this.editorOptions,
        model: file.model,
        automaticLayout: this.editorOptions.automaticLayout ?? false,
      });
      this.editors.push(editor);
      this.activeEditor = editor;
    } else {
      this.activeEditor?.setModel(file.model);
    }
    this.changeEmitter.fire(uri);
    return this.activeEditor;
  }

  closeFile(uri: string): void {
    const index = this.tabs.indexOf(uri);
    if (index === -1) {
      return;
    }
    this.tabs.splice(index, 1);
    if (this.activeUri === uri) {
      const next = this.tabs[Math.min(index, this.tabs.length - 1)];
      if (next) {
        this.openFile(next);
      } else {
        this.activeUri = null;
        this.activeEditor?.setModel(null);
        this.changeEmitter.fire(null);
      }
    }
    this.renderTabs();
  }

  split(): CodeEditor {
    const pane = createElement("div", "he-workspace-pane");
    this.panes.appendChild(pane);
    const model = this.activeUri ? this.files.get(this.activeUri)?.model : null;
    const editor = this.editorFactory(pane, {
      ...this.editorOptions,
      model: model ?? null,
      automaticLayout: this.editorOptions.automaticLayout ?? false,
    });
    this.editors.push(editor);
    this.panes.classList.add("he-workspace-split");
    return editor;
  }

  private renderFiles(): void {
    this.sidebar.replaceChildren();
    for (const file of this.files.values()) {
      const row = createElement("button", "he-workspace-file");
      row.type = "button";
      row.textContent = file.name;
      row.title = file.uri;
      row.addEventListener("click", () => this.openFile(file.uri));
      this.sidebar.appendChild(row);
    }
  }

  private renderTabs(): void {
    this.tabBar.replaceChildren();
    for (const uri of this.tabs) {
      const file = this.files.get(uri);
      if (!file) {
        continue;
      }
      const tab = createElement(
        "div",
        uri === this.activeUri ? "he-workspace-tab active" : "he-workspace-tab",
      );
      const label = createElement("span");
      label.textContent = file.name;
      const close = createElement("button", "he-workspace-tab-close");
      close.type = "button";
      close.textContent = "×";
      close.addEventListener("click", (event) => {
        event.stopPropagation();
        this.closeFile(uri);
      });
      tab.append(label, close);
      tab.addEventListener("click", () => this.openFile(uri));
      this.tabBar.appendChild(tab);
    }
  }

  getFiles(): WorkspaceFile[] {
    return Array.from(this.files.values());
  }

  getActiveUri(): string | null {
    return this.activeUri;
  }

  getActiveEditor(): CodeEditor | null {
    return this.activeEditor;
  }

  getEditors(): CodeEditor[] {
    return [...this.editors];
  }

  getDomNode(): HTMLElement {
    return this.root;
  }

  onDidChangeActiveFile = this.changeEmitter.event;

  serialize(): Array<{ uri: string; name: string; languageId: string; value: string }> {
    return Array.from(this.files.values()).map((file) => ({
      uri: file.uri,
      name: file.name,
      languageId: file.model.getLanguageId(),
      value: file.model.getValue(),
    }));
  }

  dispose(): void {
    for (const editor of this.editors) {
      editor.dispose();
    }
    this.editors.length = 0;
    this.activeEditor = null;
    this.root.remove();
    this.changeEmitter.dispose();
  }
}

export function renderMarkdownPreview(markdown: string): string {
  return renderMarkdown(markdown);
}

export function tokenStyleFor(
  editor: CodeEditor,
  tokenType: string,
): { color?: string; fontStyle?: string } {
  const theme = (editor.getOption("theme") as string | undefined) ?? getThemeName();
  return getTokenStyle(tokenType, theme);
}

/** Find colors and return text model ranges ready for decorations. */
export function getColorDecorations(model: TextModel): Array<{ range: Range; color: ColorMatch }> {
  return findColors(model).map((color) => ({
    range: new Range(color.lineNumber, color.startColumn, color.lineNumber, color.endColumn),
    color,
  }));
}

export function formatColor(color: ColorMatch): string {
  return colorToCss(color);
}

export { escapeHtmlText };
