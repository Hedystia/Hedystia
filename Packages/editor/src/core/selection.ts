import { type IPosition, Position } from "./position";
import { Range } from "./range";

export enum SelectionDirection {
  LTR = 0,
  RTL = 1,
}

export interface ISelection {
  readonly selectionStartLineNumber: number;
  readonly selectionStartColumn: number;
  readonly positionLineNumber: number;
  readonly positionColumn: number;
}

export class Selection extends Range implements ISelection {
  readonly selectionStartLineNumber: number;
  readonly selectionStartColumn: number;
  readonly positionLineNumber: number;
  readonly positionColumn: number;

  constructor(
    selectionStartLineNumber: number,
    selectionStartColumn: number,
    positionLineNumber: number,
    positionColumn: number,
  ) {
    super(
      Math.min(selectionStartLineNumber, positionLineNumber),
      selectionStartLineNumber < positionLineNumber ||
        (selectionStartLineNumber === positionLineNumber && selectionStartColumn <= positionColumn)
        ? selectionStartColumn
        : positionColumn,
      Math.max(selectionStartLineNumber, positionLineNumber),
      selectionStartLineNumber < positionLineNumber ||
        (selectionStartLineNumber === positionLineNumber && selectionStartColumn <= positionColumn)
        ? positionColumn
        : selectionStartColumn,
    );
    this.selectionStartLineNumber = selectionStartLineNumber;
    this.selectionStartColumn = selectionStartColumn;
    this.positionLineNumber = positionLineNumber;
    this.positionColumn = positionColumn;
  }

  getSelectionStart(): Position {
    return new Position(this.selectionStartLineNumber, this.selectionStartColumn);
  }

  getPosition(): Position {
    return new Position(this.positionLineNumber, this.positionColumn);
  }

  getDirection(): SelectionDirection {
    if (this.selectionStartLineNumber === this.positionLineNumber) {
      return this.selectionStartColumn <= this.positionColumn
        ? SelectionDirection.LTR
        : SelectionDirection.RTL;
    }
    return this.selectionStartLineNumber < this.positionLineNumber
      ? SelectionDirection.LTR
      : SelectionDirection.RTL;
  }

  setEndPosition(position: IPosition): Selection {
    return new Selection(
      this.selectionStartLineNumber,
      this.selectionStartColumn,
      position.lineNumber,
      position.column,
    );
  }

  setStartPosition(position: IPosition): Selection {
    return new Selection(
      position.lineNumber,
      position.column,
      this.positionLineNumber,
      this.positionColumn,
    );
  }

  clone(): Selection {
    return new Selection(
      this.selectionStartLineNumber,
      this.selectionStartColumn,
      this.positionLineNumber,
      this.positionColumn,
    );
  }

  static fromRange(range: Range): Selection {
    return new Selection(
      range.startLineNumber,
      range.startColumn,
      range.endLineNumber,
      range.endColumn,
    );
  }

  static liftSelection(selection: ISelection): Selection {
    return selection instanceof Selection
      ? selection
      : new Selection(
          selection.selectionStartLineNumber,
          selection.selectionStartColumn,
          selection.positionLineNumber,
          selection.positionColumn,
        );
  }

  static isISelection(value: unknown): value is ISelection {
    if (!value || typeof value !== "object") {
      return false;
    }
    const item = value as ISelection;
    return (
      typeof item.selectionStartLineNumber === "number" &&
      typeof item.selectionStartColumn === "number" &&
      typeof item.positionLineNumber === "number" &&
      typeof item.positionColumn === "number"
    );
  }
}
