import { Position, Range, Selection, TextModel, URI, Uri } from "@hedystia/editor";
import { describe, expect, it, vi } from "vitest";

describe("Editor core primitives", () => {
  it("parses and builds URIs", () => {
    const uri = URI.parse("file:///workspace/src/main.ts?x=1#top");
    expect(uri.scheme).toBe("file");
    expect(uri.path).toBe("/workspace/src/main.ts");
    expect(uri.query).toBe("x=1");
    expect(uri.fragment).toBe("top");
    expect(URI.file("src/main.ts").toString()).toBe("file:///src/main.ts");
    expect(Uri.parse("untitled:test").toString()).toBe("untitled:test");
  });

  it("handles positions, ranges and selections", () => {
    const a = new Position(1, 3);
    const b = new Position(2, 1);
    expect(a.isBefore(b)).toBe(true);
    expect(b.isAfter(a)).toBe(true);
    expect(a.compare(new Position(1, 2))).toBeGreaterThan(0);
    const range = new Range(1, 1, 2, 5);
    expect(range.getStartPosition().equals(new Position(1, 1))).toBe(true);
    expect(range.getEndPosition().equals(new Position(2, 5))).toBe(true);
    expect(range.containsPosition(new Position(2, 4))).toBe(true);
    expect(Range.lift(range).equals(range)).toBe(true);
    expect(Range.fromPositions(a, b).isEmpty()).toBe(false);
    const selection = Selection.fromRange(range, 1);
    expect(selection.selectionStartLineNumber).toBe(1);
    expect(selection.positionLineNumber).toBe(2);
    expect(selection.getStartPosition().lineNumber).toBe(1);
  });
});

describe("TextModel", () => {
  it("stores text, language, EOL and version metadata", () => {
    const model = new TextModel("one\ntwo\nthree", "plaintext", Uri.parse("file:///demo.txt"));
    expect(model.getLineCount()).toBe(3);
    expect(model.getLineContent(2)).toBe("two");
    expect(model.getLinesContent()).toEqual(["one", "two", "three"]);
    expect(model.getEOL()).toBe("\n");
    expect(model.getValueLength()).toBe(13);
    expect(model.getVersionId()).toBe(1);
    model.setEOL("\r\n");
    expect(model.getEOL()).toBe("\r\n");
    expect(model.getValue()).toBe("one\r\ntwo\r\nthree");
    model.pushEOL("\n");
    expect(model.getEOL()).toBe("\n");
    model.setLanguageId("typescript");
    expect(model.getLanguageId()).toBe("typescript");
    model.updateOptions({ tabSize: 2, insertSpaces: false });
    expect(model.getOptions().tabSize).toBe(2);
    expect(model.getOptions().insertSpaces).toBe(false);
  });

  it("maps positions and offsets", () => {
    const model = new TextModel("abc\ndef");
    expect(model.getOffsetAt(new Position(2, 2))).toBe(5);
    expect(model.getPositionAt(5).equals(new Position(2, 2))).toBe(true);
    expect(model.validatePosition({ lineNumber: 99, column: 99 }).equals(new Position(2, 4))).toBe(
      true,
    );
    expect(model.validatePosition({ lineNumber: 0, column: 0 }).equals(new Position(1, 1))).toBe(
      true,
    );
    expect(model.getLineMinColumn(2)).toBe(1);
    expect(model.getLineMaxColumn(2)).toBe(4);
    expect(model.getLineFirstNonWhitespaceColumn(2)).toBe(1);
    expect(model.getLineLastNonWhitespaceColumn(2)).toBe(3);
  });

  it("applies edits and keeps listeners notified", () => {
    const model = new TextModel("hello world");
    const contentListener = vi.fn();
    const decorationListener = vi.fn();
    const markerListener = vi.fn();
    model.onDidChangeContent(contentListener);
    model.onDidChangeDecorations(decorationListener);
    model.onDidChangeMarkers(markerListener);

    const edits = model.applyEdits([{ range: new Range(1, 7, 1, 12), text: "editor" }]);
    expect(model.getValue()).toBe("hello editor");
    expect(edits).toHaveLength(1);
    expect(contentListener).toHaveBeenCalledTimes(1);
    expect(model.getVersionId()).toBe(2);

    model.insert(1, 1, ">> ");
    expect(model.getValue()).toBe(">> hello editor");
    model.delete(new Range(1, 1, 1, 4));
    expect(model.getValue()).toBe("hello editor");
    model.setValue("first\nsecond");
    expect(model.getLineCount()).toBe(2);
    expect(model.getFullModelRange().equals(new Range(1, 1, 2, 7))).toBe(true);

    model.setValue("same");
    const version = model.getVersionId();
    model.setValue("same");
    expect(model.getVersionId()).toBe(version);
  });

  it("supports edit operations, ranges, find and words", () => {
    const model = new TextModel("const value = 1;\nconst other = value;");
    expect(model.getValueInRange(new Range(1, 7, 1, 12))).toBe("value");
    expect(model.getValueLengthInRange(new Range(1, 1, 2, 1))).toBe(17);

    model.executeEdits("test", [{ range: new Range(2, 1, 2, 6), text: "let" }]);
    expect(model.getLineContent(2)).toBe("let other = value;");
    model.pushEditOperations([], [{ range: new Range(1, 1, 1, 6), text: "let" }]);
    expect(model.getLineContent(1)).toBe("let value = 1;");

    expect(model.findMatches("value", null, false, true)).toHaveLength(2);
    expect(model.findMatches("VALUE", null, false, true)).toHaveLength(0);
    expect(model.findMatches("VALUE", null, false, false)).toHaveLength(2);
    expect(model.findMatches("v\\w+", null, true, true)).toHaveLength(2);
    expect(model.findNextMatch("value", new Position(1, 1))).not.toBeNull();
    expect(model.findPreviousMatch("value", new Position(1, 13))).not.toBeNull();

    expect(model.getWordAtPosition(new Position(1, 1))?.word).toBe("let");
    expect(model.getWordUntilPosition(new Position(1, 2))).toEqual({
      word: "l",
      startColumn: 1,
      endColumn: 2,
    });
    expect(model.getWordAtPosition(new Position(1, 11))).toBeNull();
  });

  it("manages decorations and markers", () => {
    const model = new TextModel("alpha\nbeta\ngamma");
    const listener = vi.fn();
    model.onDidChangeDecorations(listener);
    const ids = model.deltaDecorations(
      [],
      [
        { range: new Range(1, 1, 1, 6), options: { className: "first" } },
        { range: new Range(2, 1, 2, 5), options: { className: "second" } },
      ],
    );
    expect(ids).toHaveLength(2);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(model.getAllDecorations()).toHaveLength(2);
    expect(model.getDecorationRange(ids[0]!)?.equals(new Range(1, 1, 1, 6))).toBe(true);
    expect(model.getLineDecorations(2)).toHaveLength(1);
    expect(model.getDecorationsInRange(new Range(2, 1, 3, 1))).toHaveLength(1);
    const next = model.deltaDecorations(ids, [
      { range: new Range(3, 1, 3, 2), options: { className: "third" } },
    ]);
    expect(next).toHaveLength(1);
    model.deltaDecorations(next, []);
    expect(model.getAllDecorations()).toHaveLength(0);

    const collection = model.createDecorationsCollection([
      { range: new Range(1, 1, 1, 2), options: { className: "collection" } },
    ]);
    expect(collection.decorations).toHaveLength(1);
    expect(collection.getRange(0)?.equals(new Range(1, 1, 1, 2))).toBe(true);
    collection.set([{ range: new Range(2, 1, 2, 2), options: { className: "updated" } }]);
    expect(collection.getRange(0)?.startLineNumber).toBe(2);
    collection.clear();
    expect(collection.decorations).toHaveLength(0);

    const markerListener = vi.fn();
    model.onDidChangeMarkers(markerListener);
    model.setMarkers("owner", [
      {
        severity: 8,
        message: "bad",
        startLineNumber: 1,
        startColumn: 1,
        endLineNumber: 1,
        endColumn: 2,
      },
    ]);
    expect(markerListener).toHaveBeenCalledTimes(1);
    expect(model.getMarkers()).toHaveLength(1);
    expect(model.getMarkers("owner")).toHaveLength(1);
    model.removeMarkers("owner");
    expect(model.getMarkers()).toHaveLength(0);
    expect(markerListener).toHaveBeenCalledTimes(2);
  });

  it("disposes safely and once", () => {
    const model = new TextModel("text");
    const listener = vi.fn();
    model.onWillDispose(listener);
    model.dispose();
    model.dispose();
    expect(listener).toHaveBeenCalledTimes(1);
    expect(model.isDisposed).toBe(true);
  });
});
