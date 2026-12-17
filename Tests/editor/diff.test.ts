/** @vitest-environment happy-dom */

import { computeDiffChanges, DiffEditor, editor, TextModel } from "@hedystia/editor";
import { afterEach, describe, expect, it, vi } from "vitest";

function createContainer(): HTMLDivElement {
  const container = document.createElement("div");
  document.body.appendChild(container);
  Object.defineProperty(container, "clientWidth", { value: 800, configurable: true });
  Object.defineProperty(container, "clientHeight", { value: 400, configurable: true });
  return container;
}

afterEach(() => {
  document.body.replaceChildren();
});

describe("computeDiffChanges", () => {
  it("reports identical text", () => {
    const result = computeDiffChanges("a\nb\n", "a\nb\n");
    expect(result.identical).toBe(true);
    expect(result.changes).toEqual([]);
    expect(result.quitEarly).toBe(false);
  });

  it("detects insert, delete and replace changes", () => {
    const inserted = computeDiffChanges("a\nb\n", "a\nx\nb\n");
    expect(inserted.changes).toEqual([
      {
        originalStartLineNumber: 2,
        originalEndLineNumber: 1,
        modifiedStartLineNumber: 2,
        modifiedEndLineNumber: 2,
        kind: "insert",
      },
    ]);
    const deleted = computeDiffChanges("a\nb\nc\n", "a\nc\n");
    expect(deleted.changes[0]?.kind).toBe("delete");
    const replaced = computeDiffChanges("a\nb\nc\n", "a\nB\nc\n");
    expect(replaced.changes).toEqual([
      {
        originalStartLineNumber: 2,
        originalEndLineNumber: 2,
        modifiedStartLineNumber: 2,
        modifiedEndLineNumber: 2,
        kind: "replace",
      },
    ]);
  });

  it("supports ignoreTrimWhitespace", () => {
    expect(computeDiffChanges("a  \n", "a\n").identical).toBe(false);
    expect(computeDiffChanges("a  \n", "a\n", true).identical).toBe(true);
  });
});

describe("DiffEditor", () => {
  it("creates two editors and updates line changes", () => {
    const container = createContainer();
    const updated = vi.fn();
    const diff = editor.createDiffEditor(container, {
      original: "one\ntwo\n",
      modified: "one\nthree\n",
      language: "plaintext",
      automaticLayout: false,
    });
    diff.onDidUpdateDiff(updated);
    expect(diff.getOriginalEditor()).toBeInstanceOf(Object);
    expect(diff.getModifiedEditor()).toBeInstanceOf(Object);
    expect(diff.getOriginalEditor().getOptions().readOnly).toBe(true);
    expect(diff.getLineChanges()).toHaveLength(1);
    expect(diff.getLineChanges()[0]?.kind).toBe("replace");
    expect(diff.getDiffComputationResult().identical).toBe(false);
    expect(diff.getModel()?.original.getLanguageId()).toBe("plaintext");
    expect(diff.getId()).toBeTruthy();
    expect(diff.getDomNode()).toBe(container.firstElementChild);
    expect(editor.getDiffEditors()).toContain(diff);

    const modifiedModel = diff.getModifiedEditor().getModel();
    modifiedModel.setValue("one\ntwo\n");
    expect(diff.getLineChanges()).toEqual([]);
    diff.layout({ width: 600, height: 300 });
    diff.focus();
    diff.dispose();
    expect(editor.getDiffEditors()).not.toContain(diff);
    expect(container.childElementCount).toBe(0);
  });

  it("accepts two models, updates options and emits dispose", () => {
    const container = createContainer();
    const original = new TextModel("alpha\nbeta\n", "plaintext");
    const modified = new TextModel("alpha\ngamma\n", "plaintext");
    const diff = editor.createDiffEditor(container, {
      automaticLayout: false,
      originalEditable: false,
    });
    const disposed = vi.fn();
    diff.onDidDispose(disposed);
    diff.setModel(original, modified);
    expect(diff.getOriginalEditor().getValue()).toBe("alpha\nbeta\n");
    expect(diff.getModifiedEditor().getValue()).toBe("alpha\ngamma\n");

    diff.updateOptions({ renderSideBySide: false, isInline: true });
    expect(container.querySelector(".he-diff-inline")).toBeTruthy();
    diff.updateOptions({ renderSideBySide: true, isInline: false, readOnly: true });
    expect(container.querySelector(".he-diff-inline")).toBeNull();
    expect(diff.getModifiedEditor().getOptions().readOnly).toBe(true);

    diff.setModel({ original, modified: new TextModel("alpha\nbeta\ndelta\n", "plaintext") });
    expect(diff.getLineChanges()[0]?.kind).toBe("insert");
    diff.dispose();
    expect(disposed).toHaveBeenCalledTimes(1);
  });
});

describe("DiffEditor class", () => {
  it("can be created directly", () => {
    const container = createContainer();
    const diff = new DiffEditor(container, {
      original: "a\n",
      modified: "b\n",
      automaticLayout: false,
    });
    expect(diff.getLineChanges()).toHaveLength(1);
    diff.dispose();
  });
});
