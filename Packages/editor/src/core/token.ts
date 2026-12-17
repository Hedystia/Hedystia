export enum TokenType {
  Other = 0,
  Comment = 1,
  Keyword = 2,
  String = 3,
  Number = 4,
  Regex = 5,
  Type = 6,
  Identifier = 7,
  Delimiter = 8,
  Function = 9,
  Variable = 10,
  Tag = 11,
  Attribute = 12,
  Metatag = 13,
  Error = 14,
  Annotation = 15,
}

export interface IToken {
  readonly offset: number;
  readonly type: string;
  readonly language: string;
}

export class Token implements IToken {
  readonly offset: number;
  readonly type: string;
  readonly language: string;

  constructor(offset: number, type: string, language: string) {
    this.offset = offset;
    this.type = type;
    this.language = language;
  }

  toString(): string {
    return `(${this.offset},${this.type})`;
  }
}
