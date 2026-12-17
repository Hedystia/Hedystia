/** @vitest-environment happy-dom */

import {
  editor,
  KeyMod,
  Position,
  Range,
  resetEditorConfig,
  Selection,
  TextModel,
} from "@hedystia/editor";
import { afterEach, describe, expect, it, vi } from "vitest";

function createContainer(width = 800, height = 400): HTMLDivElement {
  const container = document.createElement("div");
  document.body.appendChild(container);
  Object.defineProperty(container, "clientWidth", { value: width, configurable: true });
  Object.defineProperty(container, "clientHeight", { value: height, configurable: true });
  return container;
}

afterEach(() => {
  resetEditorConfig();
  document.body.replaceChildren();
});

describe("CodeEditor basics", () => {
  it("creates, edits, lays out and disposes an editor", async () => {
    const container = createContainer();
    const contentChanged = vi.fn();
    const disposed = vi.fn();
    const instance = editor.create(container, {
      value: "const answer = 42;",
      language: "typescript",
      theme: "vs-dark",
      automaticLayout: false,
    });
    instance.onDidChangeModelContent(contentChanged);
    instance.onDidDispose(disposed);

    expect(instance.getValue()).toBe("const answer = 42;");
    expect(instance.getLanguageId()).toBe("typescript");
    expect(instance.getLayoutInfo().width).toBeGreaterThan(0);
    instance.layout({ width: 640, height: 320 });
    expect(instance.getLayoutInfo().width).toBe(640);

    instance.setValue("const value = 1;");
    expect(instance.getValue()).toBe("const value = 1;");
    expect(contentChanged).toHaveBeenCalledTimes(1);

    expect(instance.getPosition().equals(new Position(1, 1))).toBe(true);
    instance.setPosition({ lineNumber: 1, column: 7 });
    expect(instance.getPosition().equals(new Position(1, 7))).toBe(true);
    instance.setSelection(new Range(1, 7, 1, 12));
    expect(instance.getSelectedText()).toBe("value");
    instance.setSelections([new Selection(1, 1, 1, 6), new Selection(1, 7, 1, 12)]);
    expect(instance.getSelections()).toHaveLength(2);

    instance.focus();
    expect(instance.hasTextFocus()).toBe(true);
    expect(instance.hasWidgetFocus()).toBe(true);

    expect(editor.getEditors()).toContain(instance);
    instance.dispose();
    expect(disposed).toHaveBeenCalledTimes(1);
    expect(editor.getEditors()).not.toContain(instance);
    expect(container.childElementCount).toBe(0);
  });

  it("runs edits, undo, redo and formatting actions", async () => {
    const container = createContainer();
    const instance = editor.create(container, {
      value: "const value = 1;",
      language: "typescript",
      automaticLayout: false,
      tabSize: 2,
    });
    expect(instance.executeEdits("test", [{ range: new Range(1, 7, 1, 12), text: "total" }])).toBe(
      true,
    );
    expect(instance.getValue()).toBe("const total = 1;");
    instance.undo();
    expect(instance.getValue()).toBe("const value = 1;");
    instance.redo();
    expect(instance.getValue()).toBe("const total = 1;");

    instance.setValue("function run() {\nreturn 1;\n}");
    const action = instance.getAction("editor.action.formatDocument");
    expect(action).not.toBeNull();
    expect(instance.getSupportedActions().length).toBeGreaterThan(10);
    await action?.run(instance);
    expect(instance.getValue()).toBe("function run() {\n  return 1;\n}");
    instance.undo();
    expect(instance.getValue()).toBe("function run() {\nreturn 1;\n}");

    const custom = vi.fn();
    const disposable = instance.addAction({
      id: "test.custom",
      label: "Custom",
      run: custom,
    });
    instance.trigger("api", "test.custom");
    expect(custom).toHaveBeenCalledTimes(1);
    disposable.dispose();
    expect(instance.getAction("test.custom")).toBeNull();

    const command = vi.fn();
    const commandId = instance.addCommand(KeyMod.CtrlCmd | 42, command);
    expect(commandId).toBeTruthy();
    editor.registerCommand("test.global", () => "ok");
    expect(editor.trigger("api", "test.global")).toBe("ok");
    instance.dispose();
  });
});

describe("CodeEditor features", () => {
  it("manages decorations, markers and events", () => {
    const container = createContainer();
    const instance = editor.create(container, {
      value: "alpha\nbeta",
      language: "plaintext",
      automaticLayout: false,
    });
    const model = instance.getModel();
    const ids = instance.deltaDecorations(
      [],
      [{ range: new Range(1, 1, 1, 6), options: { className: "deco" } }],
    );
    expect(ids).toHaveLength(1);
    expect(instance.getDecorations().length).toBeGreaterThanOrEqual(1);
    expect(instance.getDecorationRange(ids[0]!)?.startLineNumber).toBe(1);
    expect(instance.getLineDecorations(1).length).toBeGreaterThanOrEqual(1);
    expect(instance.getDecorationsInRange(new Range(1, 1, 2, 5)).length).toBeGreaterThanOrEqual(1);
    const collection = instance.createDecorationsCollection([
      { range: new Range(2, 1, 2, 5), options: { className: "collection" } },
    ]);
    expect(collection.decorations.length).toBe(1);
    collection.clear();

    const markerEvents = vi.fn();
    const unsub = model.onDidChangeMarkers(markerEvents);
    instance.setModelMarkers("test", [
      {
        severity: 8,
        message: "error",
        startLineNumber: 1,
        startColumn: 1,
        endLineNumber: 1,
        endColumn: 3,
      },
    ]);
    expect(markerEvents).toHaveBeenCalled();
    expect(model.getMarkers("test")).toHaveLength(1);
    unsub.dispose();
    instance.dispose();
  });

  it("supports content and overlay widgets and view zones", () => {
    const container = createContainer();
    const instance = editor.create(container, {
      value: "one\ntwo\nthree",
      language: "plaintext",
      automaticLayout: false,
    });
    const widgetNode = document.createElement("div");
    widgetNode.textContent = "widget";
    const widget = {
      getId: () => "test-widget",
      getDomNode: () => widgetNode,
      getPosition: () => ({ position: new Position(1, 1) }),
    };
    instance.addContentWidget(widget);
    expect(instance.container?.contains?.(widgetNode) ?? container.contains(widgetNode)).toBe(true);
    instance.layoutContentWidget(widget);
    instance.removeContentWidget(widget);
    expect(container.contains(widgetNode)).toBe(false);

    const overlayNode = document.createElement("div");
    const overlay = {
      getId: () => "test-overlay",
      getDomNode: () => overlayNode,
      getPosition: () => ({ preference: [] }),
    };
    instance.addOverlayWidget(overlay);
    expect(container.contains(overlayNode)).toBe(true);
    instance.layoutOverlayWidget(overlay);
    instance.removeOverlayWidget(overlay);
    expect(container.contains(overlayNode)).toBe(false);

    let zoneId = "";
    const zoneNode = document.createElement("div");
    zoneNode.textContent = "zone";
    instance.changeViewZones((accessor) => {
      zoneId = accessor.addZone({ afterLineNumber: 1, heightInLines: 1, domNode: zoneNode });
      expect(zoneId).toBeTruthy();
      accessor.layoutZone(zoneId);
      accessor.removeZone(zoneId);
    });
    instance.dispose();
  });

  it("supports scrolling, reveal and folding APIs", () => {
    const container = createContainer();
    const instance = editor.create(container, {
      value: "function run() {\n  return 1;\n}\n\nconst value = 2;",
      language: "typescript",
      automaticLayout: false,
      folding: true,
    });
    expect(instance.getVisibleRanges().length).toBeGreaterThan(0);
    instance.revealLine(2);
    instance.revealLineInCenter(2);
    instance.revealLineInCenterIfOutsideViewport(2);
    instance.revealPosition(new Position(2, 1));
    instance.revealPositionInCenter(new Position(2, 1));
    instance.revealRange(new Range(1, 1, 2, 1));
    instance.revealRangeInCenter(new Range(1, 1, 2, 1));
    expect(typeof instance.getTopForLineNumber(2)).toBe("number");
    expect(instance.getTopForPosition(2, 1)).toBeGreaterThanOrEqual(0);
    expect(instance.getScrolledVisiblePosition(new Position(1, 1)).height).toBeGreaterThan(0);
    instance.setScrollPosition({ scrollTop: 10, scrollLeft: 0 });
    expect(instance.getScrollTop()).toBe(10);
    instance.setScrollTop(0);
    expect(instance.getScrollTop()).toBe(0);

    expect(instance.getFoldedRanges()).toEqual([]);
    instance.foldAll();
    expect(instance.getFoldedRanges().length).toBeGreaterThan(0);
    instance.unfoldAll();
    expect(instance.getFoldedRanges()).toEqual([]);
    instance.fold(1);
    expect(instance.getFoldedRanges().length).toBeGreaterThan(0);
    instance.unfold(1);
    expect(instance.getFoldedRanges()).toEqual([]);
    instance.dispose();
  });

  it("opens find, context menu and suggests actions", async () => {
    const container = createContainer();
    const contextEvent = vi.fn();
    const instance = editor.create(container, {
      value: "const value = 1;\nconst other = value;",
      language: "typescript",
      automaticLayout: false,
    });
    instance.onContextMenu(contextEvent);
    instance.trigger("api", "editor.action.find");
    const findInput = container.querySelector(".he-find-widget input") as HTMLInputElement;
    expect(findInput).toBeTruthy();
    findInput.value = "value";
    findInput.dispatchEvent(new Event("input", { bubbles: true }));
    expect(container.querySelector(".he-find-count")?.textContent).toContain("1");
    instance.findNext();
    instance.findPrevious();
    instance.closeFind();

    const root = container.querySelector(".he-editor") as HTMLElement;
    root.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, clientX: 10, clientY: 10 }));
    expect(contextEvent).toHaveBeenCalledTimes(1);
    const menu = container.querySelector(".he-context-menu") as HTMLElement;
    expect(menu.style.display).toBe("block");

    instance.setPosition({ lineNumber: 1, column: 7 });
    await instance.trigger("api", "editor.action.triggerSuggest");
    const suggest = container.querySelector(".he-suggest-widget") as HTMLElement;
    expect(suggest.style.display).toBe("block");
    expect(suggest.children.length).toBeGreaterThan(0);
    instance.dispose();
  });

  it("switches models, updates options and emits model change events", () => {
    const container = createContainer();
    const modelA = new TextModel("first", "plaintext");
    const modelB = new TextModel("second", "javascript");
    const instance = editor.create(container, { model: modelA, automaticLayout: false });
    const modelChanged = vi.fn();
    instance.onDidChangeModel(modelChanged);
    instance.setModel(modelB);
    expect(modelChanged).toHaveBeenCalledTimes(1);
    expect(instance.getValue()).toBe("second");
    expect(instance.getLanguageId()).toBe("javascript");

    instance.updateOptions({ readOnly: true, fontSize: 16, tabSize: 2, insertSpaces: true });
    expect(instance.getOptions().readOnly).toBe(true);
    expect(instance.getOption("fontSize")).toBe(16);
    expect(instance.getModel().getOptions().tabSize).toBe(2);
    expect(instance.getContribution("find")).not.toBeNull();
    expect(instance.getContribution("suggest")).not.toBeNull();
    expect(instance.getTargetAtClientPoint(10, 10)).toBeDefined();
    instance.dispose();
    modelA.dispose();
    modelB.dispose();
  });
});
