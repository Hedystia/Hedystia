import { DisposableStore } from "../core/disposable";
import { Emitter } from "../core/events";
import { Range } from "../core/range";
import { createElement, ensureStyles } from "../editor/dom";
import { CodeEditor } from "../editor/editor";
import { TextModel } from "../model/textModel";
import type { IDiffEditorConstructionOptions } from "../types/options";

export type DiffChangeKind = "insert" | "delete" | "replace";

export interface IDiffLineChange {
  originalStartLineNumber: number;
  originalEndLineNumber: number;
  modifiedStartLineNumber: number;
  modifiedEndLineNumber: number;
  kind: DiffChangeKind;
}

export interface IDiffComputationResult {
  identical: boolean;
  changes: IDiffLineChange[];
  quitEarly: boolean;
}

function splitLines(text: string): string[] {
  const lines = text.split(/\r\n|\r|\n/);
  if (lines.length > 1 && lines[lines.length - 1] === "") {
    lines.pop();
  }
  return lines;
}

function lcsPairs(a: string[], b: string[]): Array<[number, number]> | null {
  const n = a.length;
  const m = b.length;
  if (n === 0 || m === 0) {
    return [];
  }
  if (n * m > 4_000_000) {
    return null;
  }
  const width = m + 1;
  const table = new Uint32Array((n + 1) * width);
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      table[i * width + j] =
        a[i] === b[j]
          ? (table[(i + 1) * width + (j + 1)] ?? 0) + 1
          : Math.max(table[(i + 1) * width + j] ?? 0, table[i * width + (j + 1)] ?? 0);
    }
  }
  const pairs: Array<[number, number]> = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      pairs.push([i, j]);
      i++;
      j++;
    } else if ((table[(i + 1) * width + j] ?? 0) >= (table[i * width + (j + 1)] ?? 0)) {
      i++;
    } else {
      j++;
    }
  }
  return pairs;
}

/** Compute changed line blocks between two strings. */
export function computeDiffChanges(
  originalText: string,
  modifiedText: string,
  ignoreTrimWhitespace = false,
): IDiffComputationResult {
  const normalize = (line: string) =>
    ignoreTrimWhitespace ? line.replace(/\s+$/u, "").trim() : line;
  const original = splitLines(originalText).map(normalize);
  const modified = splitLines(modifiedText).map(normalize);
  const pairs = lcsPairs(original, modified);
  if (pairs === null) {
    const identical =
      original.length === modified.length &&
      original.every((line, index) => line === modified[index]);
    if (identical) {
      return { identical: true, changes: [], quitEarly: true };
    }
    if (original.length === 0) {
      return {
        identical: false,
        changes: [
          {
            originalStartLineNumber: 1,
            originalEndLineNumber: 0,
            modifiedStartLineNumber: 1,
            modifiedEndLineNumber: Math.max(1, modified.length),
            kind: "insert",
          },
        ],
        quitEarly: true,
      };
    }
    if (modified.length === 0) {
      return {
        identical: false,
        changes: [
          {
            originalStartLineNumber: 1,
            originalEndLineNumber: original.length,
            modifiedStartLineNumber: 1,
            modifiedEndLineNumber: 0,
            kind: "delete",
          },
        ],
        quitEarly: true,
      };
    }
    return {
      identical: false,
      changes: [
        {
          originalStartLineNumber: 1,
          originalEndLineNumber: original.length,
          modifiedStartLineNumber: 1,
          modifiedEndLineNumber: modified.length,
          kind: "replace",
        },
      ],
      quitEarly: true,
    };
  }
  const changes: IDiffLineChange[] = [];
  let prevI = -1;
  let prevJ = -1;
  const pushGap = (i: number, j: number) => {
    if (i === prevI + 1 && j === prevJ + 1) {
      prevI = i;
      prevJ = j;
      return;
    }
    const originalStart = prevI + 2;
    const originalEnd = i;
    const modifiedStart = prevJ + 2;
    const modifiedEnd = j;
    if (originalStart <= originalEnd && modifiedStart <= modifiedEnd) {
      changes.push({
        originalStartLineNumber: originalStart,
        originalEndLineNumber: originalEnd,
        modifiedStartLineNumber: modifiedStart,
        modifiedEndLineNumber: modifiedEnd,
        kind: "replace",
      });
    } else if (originalStart <= originalEnd) {
      changes.push({
        originalStartLineNumber: originalStart,
        originalEndLineNumber: originalEnd,
        modifiedStartLineNumber: modifiedStart,
        modifiedEndLineNumber: modifiedStart - 1,
        kind: "delete",
      });
    } else if (modifiedStart <= modifiedEnd) {
      changes.push({
        originalStartLineNumber: originalStart,
        originalEndLineNumber: originalStart - 1,
        modifiedStartLineNumber: modifiedStart,
        modifiedEndLineNumber: modifiedEnd,
        kind: "insert",
      });
    }
    prevI = i;
    prevJ = j;
  };
  for (const [i, j] of pairs) {
    pushGap(i, j);
  }
  pushGap(original.length, modified.length);
  return { identical: changes.length === 0, changes, quitEarly: false };
}

function createModelFromOption(
  value: string | null | undefined,
  language: string | undefined,
): TextModel {
  return new TextModel(value ?? "", language ?? "plaintext");
}

export interface IDiffEditorModel {
  original: TextModel;
  modified: TextModel;
}

export class DiffEditor {
  private readonly root: HTMLDivElement;
  private readonly originalPane: HTMLDivElement;
  private readonly modifiedPane: HTMLDivElement;
  private readonly originalEditor: CodeEditor;
  private readonly modifiedEditor: CodeEditor;
  private readonly store = new DisposableStore();
  private readonly updateEmitter = new Emitter<{
    changes: IDiffLineChange[];
    identical: boolean;
  }>();
  private readonly disposeEmitter = new Emitter<void>();
  private readonly originalModelDisposable: { dispose(): void } | null;
  private readonly modifiedModelDisposable: { dispose(): void } | null;
  private options: IDiffEditorConstructionOptions;
  private diffTimer: ReturnType<typeof setTimeout> | null = null;
  private originalDecorations: ReturnType<TextModel["createDecorationsCollection"]> | null = null;
  private modifiedDecorations: ReturnType<TextModel["createDecorationsCollection"]> | null = null;
  private originalModel: TextModel;
  private modifiedModel: TextModel;
  private disposed = false;

  readonly onDidUpdateDiff = this.updateEmitter.event;
  readonly onDidDispose = this.disposeEmitter.event;

  constructor(container: HTMLElement, options: IDiffEditorConstructionOptions = {}) {
    if (typeof document === "undefined") {
      throw new Error("@hedystia/editor requires a browser document to create a diff editor.");
    }
    if (!container) {
      throw new Error("Diff editor container is required.");
    }
    ensureStyles();
    this.options = { ...options };
    const originalLanguage = options.originalLanguage ?? options.language ?? "plaintext";
    const modifiedLanguage = options.modifiedLanguage ?? options.language ?? "plaintext";
    const hasOriginal = Boolean(options.originalModel);
    const hasModified = Boolean(options.modifiedModel);
    this.originalModel =
      options.originalModel ??
      createModelFromOption(options.original ?? options.originalValue, originalLanguage);
    this.modifiedModel =
      options.modifiedModel ??
      createModelFromOption(options.modified ?? options.modifiedValue, modifiedLanguage);
    this.originalModelDisposable = hasOriginal
      ? null
      : { dispose: () => this.originalModel.dispose() };
    this.modifiedModelDisposable = hasModified
      ? null
      : { dispose: () => this.modifiedModel.dispose() };

    this.root = createElement("div", "he-diff-editor");
    this.originalPane = createElement("div", "he-diff-pane he-diff-pane-original");
    this.modifiedPane = createElement("div", "he-diff-pane he-diff-pane-modified");
    this.root.appendChild(this.originalPane);
    this.root.appendChild(this.modifiedPane);
    container.appendChild(this.root);

    const sharedOptions = {
      ...options,
      original: undefined,
      modified: undefined,
      originalModel: undefined,
      modifiedModel: undefined,
      originalLanguage: undefined,
      modifiedLanguage: undefined,
      originalValue: undefined,
      modifiedValue: undefined,
      theme: options.theme,
      automaticLayout: true,
    } as never;
    this.originalEditor = new CodeEditor(this.originalPane, {
      ...(sharedOptions as object),
      model: this.originalModel,
      readOnly: options.originalEditable === true ? Boolean(options.readOnly) : true,
    } as never);
    this.modifiedEditor = new CodeEditor(this.modifiedPane, {
      ...(sharedOptions as object),
      model: this.modifiedModel,
    } as never);

    this.originalDecorations = this.originalModel.createDecorationsCollection([]);
    this.modifiedDecorations = this.modifiedModel.createDecorationsCollection([]);

    this.store.add(this.originalModel.onDidChangeContent(() => this.scheduleUpdate()));
    this.store.add(this.modifiedModel.onDidChangeContent(() => this.scheduleUpdate()));
    this.store.add(this.originalEditor.onDidChangeModel(() => this.scheduleUpdate()));
    this.store.add(this.modifiedEditor.onDidChangeModel(() => this.scheduleUpdate()));
    this.updateLayout();
    this.updateDiff();
  }

  getId(): string {
    if (!this.root.id) {
      this.root.id = `he-diff-${Math.random().toString(36).slice(2)}`;
    }
    return this.root.id;
  }

  getDomNode(): HTMLElement {
    return this.root;
  }

  getOriginalEditor(): CodeEditor {
    return this.originalEditor;
  }

  getModifiedEditor(): CodeEditor {
    return this.modifiedEditor;
  }

  getModel(): IDiffEditorModel | null {
    return { original: this.originalModel, modified: this.modifiedModel };
  }

  setModel(model: IDiffEditorModel | TextModel | null, modified?: TextModel | null): void {
    if (!model) {
      return;
    }
    const original = model instanceof TextModel ? model : model.original;
    const modifiedModel = model instanceof TextModel ? (modified ?? null) : model.modified;
    if (!original || !modifiedModel) {
      return;
    }
    this.originalModel = original;
    this.modifiedModel = modifiedModel;
    this.originalEditor.setModel(original);
    this.modifiedEditor.setModel(modifiedModel);
    this.originalDecorations = original.createDecorationsCollection([]);
    this.modifiedDecorations = modifiedModel.createDecorationsCollection([]);
    this.updateDiff();
  }

  updateOptions(options: IDiffEditorConstructionOptions): void {
    if (options.renderSideBySide !== undefined) {
      this.options.renderSideBySide = options.renderSideBySide;
      this.updateLayout();
    }
    if (options.isInline !== undefined) {
      this.options.isInline = options.isInline;
      this.updateLayout();
    }
    if (options.originalEditable !== undefined) {
      this.options.originalEditable = options.originalEditable;
      this.originalEditor.updateOptions({
        readOnly: options.originalEditable ? Boolean(options.readOnly) : true,
      });
    }
    if (options.readOnly !== undefined) {
      this.options.readOnly = options.readOnly;
      this.modifiedEditor.updateOptions({ readOnly: options.readOnly });
      this.originalEditor.updateOptions({
        readOnly: options.originalEditable ? options.readOnly : true,
      });
    }
    if (options.theme !== undefined) {
      this.originalEditor.updateOptions({ theme: options.theme });
      this.modifiedEditor.updateOptions({ theme: options.theme });
    }
    if (options.ignoreTrimWhitespace !== undefined) {
      this.options.ignoreTrimWhitespace = options.ignoreTrimWhitespace;
      this.updateDiff();
    }
    this.options = { ...this.options, ...options };
  }

  layout(dimension?: { width: number; height: number }): void {
    if (dimension) {
      this.root.style.width = `${dimension.width}px`;
      this.root.style.height = `${dimension.height}px`;
    }
    this.originalEditor.layout();
    this.modifiedEditor.layout();
  }

  focus(): void {
    this.modifiedEditor.focus();
  }

  getLineChanges(): IDiffLineChange[] {
    return computeDiffChanges(
      this.originalModel.getValue(),
      this.modifiedModel.getValue(),
      Boolean(this.options.ignoreTrimWhitespace),
    ).changes;
  }

  getDiffComputationResult(): IDiffComputationResult {
    return computeDiffChanges(
      this.originalModel.getValue(),
      this.modifiedModel.getValue(),
      Boolean(this.options.ignoreTrimWhitespace),
    );
  }

  dispose(): void {
    if (this.disposed) {
      return;
    }
    this.disposed = true;
    if (this.diffTimer) {
      clearTimeout(this.diffTimer);
    }
    this.store.dispose();
    this.originalDecorations?.clear();
    this.modifiedDecorations?.clear();
    this.originalEditor.dispose();
    this.modifiedEditor.dispose();
    this.originalModelDisposable?.dispose();
    this.modifiedModelDisposable?.dispose();
    this.root.remove();
    this.disposeEmitter.fire();
    this.updateEmitter.dispose();
    this.disposeEmitter.dispose();
  }

  private updateLayout(): void {
    const inline = this.options.isInline === true || this.options.renderSideBySide === false;
    this.root.classList.toggle("he-diff-inline", inline);
    this.originalPane.style.display = inline ? "none" : "block";
  }

  private scheduleUpdate(): void {
    if (this.diffTimer) {
      clearTimeout(this.diffTimer);
    }
    this.diffTimer = setTimeout(() => {
      this.updateDiff();
    }, 60);
  }

  private updateDiff(): void {
    if (this.disposed) {
      return;
    }
    const result = computeDiffChanges(
      this.originalModel.getValue(),
      this.modifiedModel.getValue(),
      Boolean(this.options.ignoreTrimWhitespace),
    );
    const originalEdits: Array<{
      range: Range;
      options: { isWholeLine: boolean; className: string; linesDecorationsClassName: string };
    }> = [];
    const modifiedEdits: Array<{
      range: Range;
      options: { isWholeLine: boolean; className: string; linesDecorationsClassName: string };
    }> = [];
    for (const change of result.changes) {
      if (change.originalStartLineNumber <= change.originalEndLineNumber) {
        for (
          let line = change.originalStartLineNumber;
          line <= change.originalEndLineNumber;
          line++
        ) {
          const length = this.originalModel.getLineMaxColumn(line);
          originalEdits.push({
            range: new Range(line, 1, line, length),
            options: {
              isWholeLine: true,
              className: "he-diff-deleted-line",
              linesDecorationsClassName: "he-diff-deleted-glyph",
            },
          });
        }
      }
      if (change.modifiedStartLineNumber <= change.modifiedEndLineNumber) {
        for (
          let line = change.modifiedStartLineNumber;
          line <= change.modifiedEndLineNumber;
          line++
        ) {
          const length = this.modifiedModel.getLineMaxColumn(line);
          modifiedEdits.push({
            range: new Range(line, 1, line, length),
            options: {
              isWholeLine: true,
              className: "he-diff-inserted-line",
              linesDecorationsClassName: "he-diff-inserted-glyph",
            },
          });
        }
      }
    }
    this.originalDecorations?.set(originalEdits);
    this.modifiedDecorations?.set(modifiedEdits);
    this.updateEmitter.fire({ changes: result.changes, identical: result.identical });
  }
}
