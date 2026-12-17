export interface IPosition {
  readonly lineNumber: number;
  readonly column: number;
}

export class Position implements IPosition {
  readonly lineNumber: number;
  readonly column: number;

  constructor(lineNumber: number, column: number) {
    this.lineNumber = lineNumber;
    this.column = column;
  }

  with(lineNumber?: number, column?: number): Position {
    return new Position(lineNumber ?? this.lineNumber, column ?? this.column);
  }

  equals(other: IPosition): boolean {
    return this.lineNumber === other.lineNumber && this.column === other.column;
  }

  isBefore(other: IPosition): boolean {
    return (
      this.lineNumber < other.lineNumber ||
      (this.lineNumber === other.lineNumber && this.column < other.column)
    );
  }

  isBeforeOrEqual(other: IPosition): boolean {
    return this.isBefore(other) || this.equals(other);
  }

  isAfter(other: IPosition): boolean {
    return !this.isBeforeOrEqual(other);
  }

  isAfterOrEqual(other: IPosition): boolean {
    return !this.isBefore(other);
  }

  compare(other: IPosition): number {
    if (this.lineNumber !== other.lineNumber) {
      return this.lineNumber - other.lineNumber;
    }
    return this.column - other.column;
  }

  clone(): Position {
    return new Position(this.lineNumber, this.column);
  }

  toString(): string {
    return `(${this.lineNumber},${this.column})`;
  }

  static lift(position: IPosition): Position {
    return position instanceof Position
      ? position
      : new Position(position.lineNumber, position.column);
  }

  static isIPosition(value: unknown): value is IPosition {
    return (
      typeof value === "object" &&
      value !== null &&
      typeof (value as IPosition).lineNumber === "number" &&
      typeof (value as IPosition).column === "number"
    );
  }

  static compare(a: IPosition, b: IPosition): number {
    if (a.lineNumber !== b.lineNumber) {
      return a.lineNumber - b.lineNumber;
    }
    return a.column - b.column;
  }
}
