import { DisposableStore } from "../core/disposable";
import { Emitter } from "../core/events";
import { Range } from "../core/range";
import { isFeatureEnabled } from "../editor/config";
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
  ignoreAllWhitespace = false,
  ignoreCase = false,
): IDiffComputationResult {
  const normalize = (line: string) => {
    let value = line;
    if (ignoreAllWhitespace) {
      value = value.replace(/\s+/gu, "");
    } else if (ignoreTrimWhitespace) {
      value = value.replace(/\s+$/u, "").trim();
    }
    return ignoreCase ? value.toLowerCase() : value;
  };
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

export interface WordDiffPart {
  value: string;
  kind: "same" | "change";
}

/** Compute a word-level diff between two lines. */
export function computeWordDiff(
  originalLine: string,
  modifiedLine: string,
): { original: WordDiffPart[]; modified: WordDiffPart[] } {
  const originalTokens = originalLine.match(/\s+|\w+|[^\w\s]+/g) ?? [];
  const modifiedTokens = modifiedLine.match(/\s+|\w+|[^\w\s]+/g) ?? [];
  const pairs = lcsPairs(originalTokens, modifiedTokens);
  const original: WordDiffPart[] = [];
  const modified: WordDiffPart[] = [];
  const push = (parts: WordDiffPart[], value: string, kind: WordDiffPart["kind"]) => {
    const last = parts[parts.length - 1];
    if (last && last.kind === kind) {
      last.value += value;
    } else {
      parts.push({ value, kind });
    }
  };
  let oi = 0;
  let mi = 0;
  const appendGap = (oEnd: number, mEnd: number) => {
    for (; oi < oEnd; oi++) {
      push(original, originalTokens[oi] ?? "", "change");
    }
    for (; mi < mEnd; mi++) {
      push(modified, modifiedTokens[mi] ?? "", "change");
    }
  };
  for (const [i, j] of pairs ?? []) {
    appendGap(i, j);
    push(original, originalTokens[i] ?? "", "same");
    push(modified, modifiedTokens[j] ?? "", "same");
    oi = i + 1;
    mi = j + 1;
  }
  appendGap(originalTokens.length, modifiedTokens.length);
  return { original, modified };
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

  /** Accept one change from the modified side into the original model. */
  acceptChange(index: number): boolean {
    const change = this.getLineChanges()[index];
    if (!change) {
      return false;
    }
    const originalLines = this.originalModel.getLinesContent();
    const modifiedLines = this.modifiedModel.getLinesContent();
    const replacement = modifiedLines.slice(
      change.modifiedStartLineNumber - 1,
      Math.max(change.modifiedStartLineNumber - 1, change.modifiedEndLineNumber),
    );
    const start = change.originalStartLineNumber - 1;
    const end = Math.max(start, change.originalEndLineNumber);
    const next = [...originalLines.slice(0, start), ...replacement, ...originalLines.slice(end)];
    this.originalModel.setValue(next.join("\n"));
    return true;
  }

  /** Reject one change from the modified side and restore the original text. */
  rejectChange(index: number): boolean {
    const change = this.getLineChanges()[index];
    if (!change) {
      return false;
    }
    const originalLines = this.originalModel.getLinesContent();
    const modifiedLines = this.modifiedModel.getLinesContent();
    const replacement = originalLines.slice(
      change.originalStartLineNumber - 1,
      Math.max(change.originalStartLineNumber - 1, change.originalEndLineNumber),
    );
    const start = Math.max(0, change.modifiedStartLineNumber - 1);
    const end = Math.min(modifiedLines.length, Math.max(start, change.modifiedEndLineNumber));
    const next = [...modifiedLines.slice(0, start), ...replacement, ...modifiedLines.slice(end)];
    this.modifiedModel.setValue(next.join("\n"));
    return true;
  }

  acceptAllChanges(): void {
    this.modifiedModel.setValue(this.modifiedModel.getValue());
    this.originalModel.setValue(this.modifiedModel.getValue());
  }

  rejectAllChanges(): void {
    this.modifiedModel.setValue(this.originalModel.getValue());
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
      Boolean(this.options.ignoreAllWhitespace),
      Boolean(this.options.ignoreCase),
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
      Boolean(this.options.ignoreAllWhitespace),
      Boolean(this.options.ignoreCase),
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
    if (this.options.enableWordLevelDiff !== false && isFeatureEnabled("diffWordLevel")) {
      for (const change of result.changes) {
        if (change.kind !== "replace") {
          continue;
        }
        for (
          let line = change.modifiedStartLineNumber;
          line <= Math.min(change.modifiedEndLineNumber, change.modifiedStartLineNumber + 80);
          line++
        ) {
          const originalLineNumber =
            change.originalStartLineNumber + (line - change.modifiedStartLineNumber);
          if (
            line > this.modifiedModel.getLineCount() ||
            originalLineNumber > this.originalModel.getLineCount()
          ) {
            continue;
          }
          const words = computeWordDiff(
            this.originalModel.getLineContent(originalLineNumber),
            this.modifiedModel.getLineContent(line),
          );
          let column = 1;
          for (const part of words.original) {
            if (part.kind === "change") {
              originalEdits.push({
                range: new Range(
                  originalLineNumber,
                  column,
                  originalLineNumber,
                  column + part.value.length,
                ),
                options: {
                  isWholeLine: false,
                  className: "he-diff-word-delete",
                  linesDecorationsClassName: "",
                },
              });
            }
            column += part.value.length;
          }
          column = 1;
          for (const part of words.modified) {
            if (part.kind === "change") {
              modifiedEdits.push({
                range: new Range(line, column, line, column + part.value.length),
                options: {
                  isWholeLine: false,
                  className: "he-diff-word-insert",
                  linesDecorationsClassName: "",
                },
              });
            }
            column += part.value.length;
          }
        }
      }
    }
    if (this.options.renderActions && isFeatureEnabled("diffActions")) {
      for (const change of result.changes) {
        const line = Math.max(1, change.modifiedStartLineNumber);
        modifiedEdits.push({
          range: new Range(line, 1, line, 1),
          options: {
            isWholeLine: false,
            className: "he-diff-change-action",
            linesDecorationsClassName: "he-diff-action-glyph",
          },
        });
      }
    }
    this.originalDecorations?.set(originalEdits);
    this.modifiedDecorations?.set(modifiedEdits);
    this.updateEmitter.fire({ changes: result.changes, identical: result.identical });
  }
}
