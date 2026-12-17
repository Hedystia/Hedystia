import { type IPosition, Position } from "./position";

export interface IRange {
  readonly startLineNumber: number;
  readonly startColumn: number;
  readonly endLineNumber: number;
  readonly endColumn: number;
}

export class Range implements IRange {
  readonly startLineNumber: number;
  readonly startColumn: number;
  readonly endLineNumber: number;
  readonly endColumn: number;

  constructor(
    startLineNumber: number,
    startColumn: number,
    endLineNumber: number,
    endColumn: number,
  ) {
    this.startLineNumber = startLineNumber;
    this.startColumn = startColumn;
    this.endLineNumber = endLineNumber;
    this.endColumn = endColumn;
  }

  getStartPosition(): Position {
    return new Position(this.startLineNumber, this.startColumn);
  }

  getEndPosition(): Position {
    return new Position(this.endLineNumber, this.endColumn);
  }

  isEmpty(): boolean {
    return this.startLineNumber === this.endLineNumber && this.startColumn === this.endColumn;
  }

  isSingleLine(): boolean {
    return this.startLineNumber === this.endLineNumber;
  }

  containsPosition(position: IPosition): boolean {
    return (
      Position.compare(position, this.getStartPosition()) >= 0 &&
      Position.compare(position, this.getEndPosition()) <= 0
    );
  }

  containsRange(range: IRange): boolean {
    return (
      Position.compare(
        { lineNumber: range.startLineNumber, column: range.startColumn },
        this.getStartPosition(),
      ) >= 0 &&
      Position.compare(
        { lineNumber: range.endLineNumber, column: range.endColumn },
        this.getEndPosition(),
      ) <= 0
    );
  }

  intersects(range: IRange): boolean {
    return !(
      Position.compare(this.getStartPosition(), {
        lineNumber: range.endLineNumber,
        column: range.endColumn,
      }) > 0 ||
      Position.compare(this.getEndPosition(), {
        lineNumber: range.startLineNumber,
        column: range.startColumn,
      }) < 0
    );
  }

  intersection(range: IRange): Range | null {
    const start =
      Position.compare(this.getStartPosition(), {
        lineNumber: range.startLineNumber,
        column: range.startColumn,
      }) >= 0
        ? this.getStartPosition()
        : new Position(range.startLineNumber, range.startColumn);
    const end =
      Position.compare(this.getEndPosition(), {
        lineNumber: range.endLineNumber,
        column: range.endColumn,
      }) <= 0
        ? this.getEndPosition()
        : new Position(range.endLineNumber, range.endColumn);
    if (Position.compare(start, end) > 0) {
      return null;
    }
    return new Range(start.lineNumber, start.column, end.lineNumber, end.column);
  }

  collapseToStart(): Range {
    return new Range(
      this.startLineNumber,
      this.startColumn,
      this.startLineNumber,
      this.startColumn,
    );
  }

  collapseToEnd(): Range {
    return new Range(this.endLineNumber, this.endColumn, this.endLineNumber, this.endColumn);
  }

  equalsRange(other: IRange | null | undefined): boolean {
    return Boolean(
      other &&
        this.startLineNumber === other.startLineNumber &&
        this.startColumn === other.startColumn &&
        this.endLineNumber === other.endLineNumber &&
        this.endColumn === other.endColumn,
    );
  }

  equals(other: IRange): boolean {
    return this.equalsRange(other);
  }

  plusRange(other: IRange): Range {
    const start = this.getStartPosition().isBeforeOrEqual({
      lineNumber: other.startLineNumber,
      column: other.startColumn,
    })
      ? this.getStartPosition()
      : new Position(other.startLineNumber, other.startColumn);
    const end = this.getEndPosition().isAfterOrEqual({
      lineNumber: other.endLineNumber,
      column: other.endColumn,
    })
      ? this.getEndPosition()
      : new Position(other.endLineNumber, other.endColumn);
    return new Range(start.lineNumber, start.column, end.lineNumber, end.column);
  }

  setStartPosition(position: IPosition): Range {
    return new Range(position.lineNumber, position.column, this.endLineNumber, this.endColumn);
  }

  setEndPosition(position: IPosition): Range {
    return new Range(this.startLineNumber, this.startColumn, position.lineNumber, position.column);
  }

  clone(): Range {
    return new Range(this.startLineNumber, this.startColumn, this.endLineNumber, this.endColumn);
  }

  static lift(range: IRange): Range {
    return range instanceof Range
      ? range
      : new Range(range.startLineNumber, range.startColumn, range.endLineNumber, range.endColumn);
  }

  static fromPositions(start: IPosition, end: IPosition = start): Range {
    return new Range(start.lineNumber, start.column, end.lineNumber, end.column);
  }

  static isEmpty(range: IRange): boolean {
    return range.startLineNumber === range.endLineNumber && range.startColumn === range.endColumn;
  }

  static containsPosition(range: IRange, position: IPosition): boolean {
    return Range.lift(range).containsPosition(position);
  }

  static containsRange(range: IRange, other: IRange): boolean {
    return Range.lift(range).containsRange(other);
  }

  static intersectRanges(a: IRange, b: IRange): Range {
    return (
      Range.lift(a).intersection(b) ??
      new Range(a.startLineNumber, a.startColumn, a.startLineNumber, a.startColumn)
    );
  }

  static compareRangesUsingStarts(a: IRange, b: IRange): number {
    return (
      Position.compare(
        { lineNumber: a.startLineNumber, column: a.startColumn },
        { lineNumber: b.startLineNumber, column: b.startColumn },
      ) ||
      Position.compare(
        { lineNumber: a.endLineNumber, column: a.endColumn },
        { lineNumber: b.endLineNumber, column: b.endColumn },
      )
    );
  }
}
