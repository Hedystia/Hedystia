import { Emitter } from "../core/events";
import { type IPosition, Position } from "../core/position";
import { type IRange, Range } from "../core/range";
import { URI } from "../core/uri";
import type { ITextModelUpdateOptions } from "../types/options";
import type {
  FindMatch,
  IIdentifiedSingleEditOperation,
  IMarkerData,
  IModelContentChange,
  IModelContentChangedEvent,
  IModelDecoration,
  IModelDecorationOptions,
  IModelDeltaDecoration,
  ITextModelResolvedOptions,
  IWordAtPosition,
} from "./types";

let nextModelId = 0;
let nextDecorationId = 1;

function _computeLineStarts(text: string): number[] {
  const starts = [0];
  for (let index = 0; index < text.length; index++) {
    const char = text.charCodeAt(index);
    if (char === 13) {
      if (text.charCodeAt(index + 1) === 10) {
        index++;
      }
      starts.push(index + 1);
    } else if (char === 10) {
      starts.push(index + 1);
    }
  }
  return starts;
}

function splitLines(text: string): string[] {
  return text.split(/\r\n|\r|\n/);
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export class TextModel {
  readonly id: number;
  readonly uri: URI;
  private lines: string[];
  private eol: string;
  private languageId: string;
  private version = 1;
  private disposed = false;
  private options: ITextModelResolvedOptions;
  private decorations = new Map<
    string,
    {
      id: string;
      ownerId: number;
      offset: number;
      length: number;
      options: IModelDecorationOptions;
    }
  >();
  private ownerCounter = 0;
  private markers = new Map<string, IMarkerData[]>();
  private contentEmitter = new Emitter<IModelContentChangedEvent>();
  private decorationEmitter = new Emitter<{
    oldDecorations: string[];
    newDecorations: IModelDecoration[];
  }>();
  private languageEmitter = new Emitter<string>();
  private optionsEmitter = new Emitter<ITextModelResolvedOptions>();
  private disposeEmitter = new Emitter<void>();
  private markersEmitter = new Emitter<IModelDataMarkerEvent>();

  onDidChangeContent = this.contentEmitter.event;
  onDidChangeDecorations = (
    listener: (event: { oldDecorations: string[]; newDecorations: IModelDecoration[] }) => void,
  ) => this.decorationEmitter.event((event) => listener(event));
  onDidChangeLanguage = this.languageEmitter.event;
  onDidChangeOptions = this.optionsEmitter.event;
  onWillDispose = this.disposeEmitter.event;
  onDidChangeMarkers = this.markersEmitter.event;

  constructor(
    contents: string,
    languageId = "plaintext",
    uri?: URI,
    options?: {
      tabSize?: number;
      insertSpaces?: boolean;
      eol?: string;
      trimAutoWhitespace?: boolean;
    },
  ) {
    this.id = ++nextModelId;
    this.uri = uri ?? URI.parse(`inmemory://model/${this.id}`);
    this.lines = splitLines(contents);
    this.eol = options?.eol ?? (contents.includes("\r\n") ? "\r\n" : "\n");
    this.languageId = languageId;
    this.options = {
      tabSize: options?.tabSize ?? 4,
      indentSize: options?.tabSize ?? 4,
      insertSpaces: options?.insertSpaces ?? true,
      defaultEOL: this.eol,
      trimAutoWhitespace: options?.trimAutoWhitespace ?? true,
      bracketColorization: true,
    };
  }

  get versionId(): number {
    return this.version;
  }

  get isDisposed(): boolean {
    return this.disposed;
  }

  getLanguageId(): string {
    return this.languageId;
  }

  setLanguageId(languageId: string): void {
    if (!this.disposed && languageId !== this.languageId) {
      this.languageId = languageId;
      this.languageEmitter.fire(languageId);
    }
  }

  getOptions(): ITextModelResolvedOptions {
    return { ...this.options };
  }

  updateOptions(options: ITextModelUpdateOptions): void {
    if (this.disposed) {
      return;
    }
    const next = { ...this.options };
    if (typeof options.tabSize === "number") {
      next.tabSize = options.tabSize;
    }
    if (typeof options.insertSpaces === "boolean") {
      next.insertSpaces = options.insertSpaces;
    }
    if (typeof options.trimAutoWhitespace === "boolean") {
      next.trimAutoWhitespace = options.trimAutoWhitespace;
    }
    if (typeof options.bracketColorization === "boolean") {
      next.bracketColorization = options.bracketColorization;
    }
    if (typeof options.indentSize === "number") {
      next.indentSize = options.indentSize;
    } else if (options.indentSize === "tabSize") {
      next.indentSize = next.tabSize;
    }
    this.options = next;
    this.optionsEmitter.fire({ ...next });
  }

  getEOL(): string {
    return this.eol;
  }

  setEOL(eol: string): void {
    if (eol !== "\n" && eol !== "\r\n" && eol !== "\r") {
      return;
    }
    this.eol = eol;
  }

  pushEOL(eol: string): void {
    this.setEOL(eol);
  }

  getVersionId(): number {
    return this.version;
  }

  getValueLength(): number {
    return this.getValue().length;
  }

  getValue(eol = this.eol): string {
    return this.lines.join(eol);
  }

  setValue(value: string): void {
    if (this.disposed) {
      return;
    }
    const oldValue = this.getValue();
    if (oldValue === value) {
      return;
    }
    const oldRange = this.getFullModelRange();
    const oldOffset = this.getOffsetAt(oldRange.getStartPosition());
    const oldLength = oldValue.length;
    this.lines = splitLines(value);
    this.version++;
    this.contentEmitter.fire({
      changes: [
        {
          range: oldRange,
          rangeOffset: oldOffset,
          rangeLength: oldLength,
          text: value,
        },
      ],
      eol: this.eol,
      versionId: this.version,
      isUndoing: false,
      isRedoing: false,
      isFlush: true,
      isEolChange: false,
    });
  }

  getLineCount(): number {
    return this.lines.length;
  }

  getLineContent(lineNumber: number): string {
    return this.lines[lineNumber - 1] ?? "";
  }

  getLinesContent(): string[] {
    return this.lines.slice();
  }

  getLineLength(lineNumber: number): number {
    return this.getLineContent(lineNumber).length;
  }

  getLineMinColumn(_lineNumber: number): number {
    return 1;
  }

  getLineMaxColumn(lineNumber: number): number {
    return this.getLineLength(lineNumber) + 1;
  }

  getFullModelRange(): Range {
    const lastLine = this.getLineCount();
    return new Range(1, 1, lastLine, this.getLineMaxColumn(lastLine));
  }

  getLineFirstNonWhitespaceColumn(lineNumber: number): number {
    const match = /\S/.exec(this.getLineContent(lineNumber));
    return match ? match.index + 1 : 0;
  }

  getLineLastNonWhitespaceColumn(lineNumber: number): number {
    const line = this.getLineContent(lineNumber);
    const trimmed = line.replace(/\s+$/, "");
    return trimmed.length;
  }

  getOffsetAt(position: IPosition): number {
    const validated = this.validatePosition(position);
    let offset = 0;
    for (let line = 1; line < validated.lineNumber; line++) {
      offset += (this.lines[line - 1] ?? "").length + this.eol.length;
    }
    return offset + validated.column - 1;
  }

  getPositionAt(offset: number): Position {
    const value = this.getValue();
    const safe = clamp(offset, 0, value.length);
    let line = 1;
    let column = 1;
    for (let index = 0; index < safe; index++) {
      const char = value[index];
      if (char === "\r") {
        if (value[index + 1] === "\n") {
          index++;
        }
        line++;
        column = 1;
      } else if (char === "\n") {
        line++;
        column = 1;
      } else {
        column++;
      }
    }
    return new Position(line, column);
  }

  validatePosition(position: IPosition): Position {
    const lineNumber = clamp(Math.floor(position.lineNumber || 1), 1, this.getLineCount());
    const column = clamp(Math.floor(position.column || 1), 1, this.getLineMaxColumn(lineNumber));
    return new Position(lineNumber, column);
  }

  validateRange(range: IRange): Range {
    const start = this.validatePosition({
      lineNumber: range.startLineNumber,
      column: range.startColumn,
    });
    const end = this.validatePosition({
      lineNumber: range.endLineNumber,
      column: range.endColumn,
    });
    return Position.compare(start, end) <= 0
      ? new Range(start.lineNumber, start.column, end.lineNumber, end.column)
      : new Range(end.lineNumber, end.column, start.lineNumber, start.column);
  }

  getValueInRange(range: IRange): string {
    const validated = this.validateRange(range);
    const startOffset = this.getOffsetAt(validated.getStartPosition());
    const endOffset = this.getOffsetAt(validated.getEndPosition());
    return this.getValue().slice(startOffset, endOffset);
  }

  getValueLengthInRange(range: IRange): number {
    return this.getValueInRange(range).length;
  }

  applyEdits(
    operations: Array<IIdentifiedSingleEditOperation & { identifier?: unknown }>,
  ): Array<{ range: Range; text: string }> {
    if (this.disposed) {
      return [];
    }
    const normalized = operations
      .map((operation) => {
        const range = this.validateRange(operation.range);
        return {
          range,
          startOffset: this.getOffsetAt(range.getStartPosition()),
          endOffset: this.getOffsetAt(range.getEndPosition()),
          text: operation.text ?? "",
        };
      })
      .sort((a, b) => b.startOffset - a.startOffset || b.endOffset - a.endOffset);

    const value = this.getValue();
    let result = value;
    for (const edit of normalized) {
      result = result.slice(0, edit.startOffset) + edit.text + result.slice(edit.endOffset);
    }
    if (result === value) {
      return [];
    }
    const changes: IModelContentChange[] = normalized
      .slice()
      .reverse()
      .map((edit, _index, _items) => ({
        range: new Range(
          edit.range.startLineNumber,
          edit.range.startColumn,
          edit.range.endLineNumber,
          edit.range.endColumn,
        ),
        rangeOffset: edit.startOffset,
        rangeLength: edit.endOffset - edit.startOffset,
        text: edit.text,
      }));
    const oldLines = this.lines.slice();
    this.lines = splitLines(result);
    this.version++;
    this.shiftDecorations(oldLines, this.lines, changes);
    this.contentEmitter.fire({
      changes,
      eol: this.eol,
      versionId: this.version,
      isUndoing: false,
      isRedoing: false,
      isFlush: false,
      isEolChange: false,
    });
    return normalized
      .slice()
      .reverse()
      .map((edit) => ({ range: edit.range, text: edit.text }));
  }

  private shiftDecorations(
    _oldLines: string[],
    _newLines: string[],
    changes: IModelContentChange[],
  ): void {
    if (this.decorations.size === 0) {
      return;
    }
    for (const decoration of this.decorations.values()) {
      let offset = decoration.offset;
      for (const change of changes) {
        const changeEnd = change.rangeOffset + change.rangeLength;
        if (offset >= changeEnd) {
          offset += change.text.length - change.rangeLength;
        } else if (offset > change.rangeOffset) {
          offset = change.rangeOffset;
        }
      }
      decoration.offset = clamp(offset, 0, Math.max(0, this.getValue().length));
    }
  }

  pushEditOperations(
    beforeCursorState: unknown,
    editOperations: Array<IIdentifiedSingleEditOperation>,
    _cursorStateComputer?: unknown,
  ): unknown {
    this.applyEdits(editOperations);
    return beforeCursorState ?? null;
  }

  executeEdits(
    _source: string | null | undefined,
    edits: Array<IIdentifiedSingleEditOperation>,
    _endCursorState?: unknown,
  ): boolean {
    this.applyEdits(edits);
    return true;
  }

  insert(lineNumber: number, column: number, text: string): void {
    this.applyEdits([{ range: new Range(lineNumber, column, lineNumber, column), text }]);
  }

  delete(range: IRange): void {
    this.applyEdits([{ range, text: "" }]);
  }

  replace(range: IRange, text: string): void {
    this.applyEdits([{ range, text }]);
  }

  append(text: string): void {
    const end = this.getFullModelRange().getEndPosition();
    this.applyEdits([
      { range: new Range(end.lineNumber, end.column, end.lineNumber, end.column), text },
    ]);
  }

  findMatches(
    searchString: string,
    searchScope?: IRange | null,
    isRegex = false,
    matchCase = false,
    _wordSeparators?: string | null,
    captureMatches = false,
    limitResultCount = 0,
  ): FindMatch[] {
    if (!searchString) {
      return [];
    }
    const scope = searchScope ? this.validateRange(searchScope) : this.getFullModelRange();
    const text = this.getValueInRange(scope);
    const flags = matchCase ? "g" : "gi";
    let pattern: RegExp;
    try {
      const source = isRegex ? searchString : escapeRegExp(searchString);
      pattern = new RegExp(source, flags);
    } catch {
      return [];
    }
    const startOffset = this.getOffsetAt(scope.getStartPosition());
    const matches: FindMatch[] = [];
    let match = pattern.exec(text);
    let guard = 0;
    while (match !== null) {
      if (match[0].length === 0) {
        pattern.lastIndex++;
        match = pattern.exec(text);
        continue;
      }
      const matchStart = startOffset + match.index;
      const matchEnd = matchStart + match[0].length;
      matches.push({
        range: new Range(
          this.getPositionAt(matchStart).lineNumber,
          this.getPositionAt(matchStart).column,
          this.getPositionAt(matchEnd).lineNumber,
          this.getPositionAt(matchEnd).column,
        ),
        matches: captureMatches ? Array.from(match) : null,
      });
      if (limitResultCount > 0 && matches.length >= limitResultCount) {
        break;
      }
      if (++guard > 100000) {
        break;
      }
      match = pattern.exec(text);
    }
    return matches;
  }

  findNextMatch(
    searchString: string,
    searchStart?: IPosition,
    isRegex = false,
    matchCase = false,
    wordSeparators?: string | null,
    captureMatches = false,
  ): FindMatch | null {
    const matches = this.findMatches(
      searchString,
      null,
      isRegex,
      matchCase,
      wordSeparators,
      captureMatches,
    );
    if (matches.length === 0) {
      return null;
    }
    const start = searchStart ? this.validatePosition(searchStart) : new Position(1, 1);
    return (
      matches.find(
        (match) => Position.compare(Range.lift(match.range).getStartPosition(), start) >= 0,
      ) ?? matches[0]!
    );
  }

  findPreviousMatch(
    searchString: string,
    searchEnd?: IPosition,
    isRegex = false,
    matchCase = false,
    wordSeparators?: string | null,
    captureMatches = false,
  ): FindMatch | null {
    const matches = this.findMatches(
      searchString,
      null,
      isRegex,
      matchCase,
      wordSeparators,
      captureMatches,
    );
    if (matches.length === 0) {
      return null;
    }
    const end = searchEnd
      ? this.validatePosition(searchEnd)
      : this.validatePosition(this.getPositionAt(Number.MAX_SAFE_INTEGER));
    for (let index = matches.length - 1; index >= 0; index--) {
      const match = matches[index]!;
      if (Position.compare(Range.lift(match.range).getEndPosition(), end) <= 0) {
        return match;
      }
    }
    return matches[matches.length - 1]!;
  }

  getWordAtPosition(position: IPosition): IWordAtPosition | null {
    const validated = this.validatePosition(position);
    const line = this.getLineContent(validated.lineNumber);
    const columnIndex = validated.column - 1;
    const isWordChar = (char: string) => /[a-zA-Z0-9_$]/.test(char);
    if (columnIndex < line.length && !isWordChar(line[columnIndex] ?? "")) {
      if (columnIndex > 0 && !isWordChar(line[columnIndex - 1] ?? "")) {
        return null;
      }
    }
    let start = columnIndex;
    while (start > 0 && isWordChar(line[start - 1] ?? "")) {
      start--;
    }
    let end = columnIndex;
    while (end < line.length && isWordChar(line[end] ?? "")) {
      end++;
    }
    if (start === end) {
      return null;
    }
    return { word: line.slice(start, end), startColumn: start + 1, endColumn: end + 1 };
  }

  getWordUntilPosition(position: IPosition): IWordAtPosition {
    const validated = this.validatePosition(position);
    const line = this.getLineContent(validated.lineNumber);
    let start = validated.column - 1;
    while (start > 0 && /[a-zA-Z0-9_$]/.test(line[start - 1] ?? "")) {
      start--;
    }
    return {
      word: line.slice(start, validated.column - 1),
      startColumn: start + 1,
      endColumn: validated.column,
    };
  }

  private nextOwnerId(): number {
    return ++this.ownerCounter;
  }

  deltaDecorations(oldDecorations: string[], newDecorations: IModelDeltaDecoration[]): string[] {
    const removed = new Set(oldDecorations);
    const oldList = Array.from(removed);
    for (const id of removed) {
      this.decorations.delete(id);
    }
    const ownerId = this.nextOwnerId();
    const created: string[] = [];
    for (const decoration of newDecorations) {
      const range = this.validateRange(decoration.range);
      const startOffset = this.getOffsetAt(range.getStartPosition());
      const endOffset = this.getOffsetAt(range.getEndPosition());
      const id = `d${nextDecorationId++}`;
      this.decorations.set(id, {
        id,
        ownerId,
        offset: startOffset,
        length: Math.max(0, endOffset - startOffset),
        options: decoration.options,
      });
      created.push(id);
    }
    const newList = created
      .map((id) => this.decorations.get(id))
      .filter((item): item is NonNullable<typeof item> => Boolean(item))
      .map((item) => this.toDecoration(item));
    this.decorationEmitter.fire({ oldDecorations: oldList, newDecorations: newList });
    return created;
  }

  createDecorationsCollection(decorations?: IModelDeltaDecoration[]): {
    get decorations(): IModelDecoration[];
    set(newDecorations: IModelDeltaDecoration[]): void;
    clear(): void;
    getRange(index: number): Range | null;
  } {
    let ids: string[] = decorations ? this.deltaDecorations([], decorations) : [];
    const collection = {
      get decorations(): IModelDecoration[] {
        return ids
          .map((id) => collection_model.toDecorationById(id))
          .filter((item): item is IModelDecoration => Boolean(item));
      },
      set: (next: IModelDeltaDecoration[]) => {
        ids = this.deltaDecorations(ids, next);
      },
      clear: () => {
        ids = this.deltaDecorations(ids, []);
      },
      getRange: (index: number): Range | null => {
        const id = ids[index];
        return id ? this.getDecorationRange(id) : null;
      },
      _ids: () => ids,
    };
    const collection_model = this;
    return collection;
  }

  private toDecoration(item: {
    id: string;
    ownerId: number;
    offset: number;
    length: number;
    options: IModelDecorationOptions;
  }): IModelDecoration {
    const range = this.offsetRangeToRange(item.offset, item.length);
    return { id: item.id, ownerId: item.ownerId, range, options: item.options };
  }

  private toDecorationById(id: string): IModelDecoration | null {
    const item = this.decorations.get(id);
    return item ? this.toDecoration(item) : null;
  }

  private offsetRangeToRange(offset: number, length: number): Range {
    const start = this.getPositionAt(offset);
    const end = this.getPositionAt(offset + length);
    return new Range(start.lineNumber, start.column, end.lineNumber, end.column);
  }

  getDecorationRange(id: string): Range | null {
    const item = this.decorations.get(id);
    return item ? this.offsetRangeToRange(item.offset, item.length) : null;
  }

  getAllDecorations(ownerId = 0): IModelDecoration[] {
    return Array.from(this.decorations.values())
      .filter((item) => !ownerId || item.ownerId === ownerId)
      .map((item) => this.toDecoration(item));
  }

  getDecorationsInRange(range: IRange, ownerId = 0, _filterOutOfRange = true): IModelDecoration[] {
    const target = this.validateRange(range);
    return this.getAllDecorations(ownerId).filter((decoration) => {
      const range = Range.lift(decoration.range);
      const start = range.getStartPosition();
      const end = range.getEndPosition();
      return (
        Position.compare(end, target.getStartPosition()) >= 0 &&
        Position.compare(start, target.getEndPosition()) <= 0
      );
    });
  }

  getLineDecorations(
    lineNumber: number,
    ownerId = 0,
    _filterOutOfRange = true,
  ): IModelDecoration[] {
    return this.getDecorationsInRange(
      new Range(lineNumber, 1, lineNumber, this.getLineMaxColumn(lineNumber)),
      ownerId,
    );
  }

  getMarkers(owner?: string): IMarkerData[] {
    if (owner) {
      return (this.markers.get(owner) ?? []).slice();
    }
    const all: IMarkerData[] = [];
    for (const list of this.markers.values()) {
      all.push(...list);
    }
    return all;
  }

  setMarkers(owner: string, markers: IMarkerData[]): void {
    this.markers.set(
      owner,
      markers.map((marker) => ({ ...marker })),
    );
    this.markersEmitter.fire({ owner, markers: this.getMarkers(owner) });
  }

  removeMarkers(owner: string): void {
    const previous = this.markers.get(owner) ?? [];
    this.markers.delete(owner);
    if (previous.length > 0) {
      this.markersEmitter.fire({ owner, markers: [] });
    }
  }

  dispose(): void {
    if (this.disposed) {
      return;
    }
    this.disposed = true;
    this.disposeEmitter.fire();
    this.contentEmitter.dispose();
    this.decorationEmitter.dispose();
    this.languageEmitter.dispose();
    this.optionsEmitter.dispose();
    this.markersEmitter.dispose();
    this.disposeEmitter.dispose();
  }
}

export interface IModelDataMarkerEvent {
  owner: string;
  markers: IMarkerData[];
}
