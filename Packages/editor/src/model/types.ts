import type { IRange } from "../core/range";
import type { ISelection } from "../core/selection";

export interface IModelContentChange {
  readonly range: IRange;
  readonly rangeOffset: number;
  readonly rangeLength: number;
  readonly text: string;
}

export interface IModelContentChangedEvent {
  readonly changes: IModelContentChange[];
  readonly eol: string;
  readonly versionId: number;
  readonly isUndoing: boolean;
  readonly isRedoing: boolean;
  readonly isFlush: boolean;
  readonly isEolChange: boolean;
}

export interface IModelDecorationOptions {
  inlineClassName?: string;
  inlineClassNameAffectsLetterSpacing?: boolean;
  className?: string;
  glyphMarginClassName?: string;
  glyphMarginHoverMessage?: unknown;
  linesDecorationsClassName?: string;
  linesDecorationsTooltip?: string;
  marginClassName?: string;
  beforeContentClassName?: string;
  afterContentClassName?: string;
  overviewRuler?: unknown;
  minimap?: unknown;
  stickiness?: number;
  zIndex?: number;
  isWholeLine?: boolean;
  showIfCollapsed?: boolean;
  hoverMessage?: unknown;
  description?: string;
}

export interface IModelDeltaDecoration {
  range: IRange;
  options: IModelDecorationOptions;
}

export interface IModelDecoration {
  readonly id: string;
  readonly ownerId: number;
  readonly range: IRange;
  readonly options: IModelDecorationOptions;
}

export interface IIdentifiedSingleEditOperation {
  range: IRange;
  text?: string | null;
  forceMoveMarkers?: boolean;
}

export interface ISingleEditOperation extends IIdentifiedSingleEditOperation {
  forceMoveMarkers?: boolean;
}

export interface FindMatch {
  range: IRange;
  matches: string[] | null;
}

export enum MarkerSeverity {
  Hint = 1,
  Info = 2,
  Warning = 4,
  Error = 8,
}

export enum MarkerTag {
  Unnecessary = 1,
  Deprecated = 2,
}

export interface IMarkerData {
  severity: MarkerSeverity;
  message: string;
  startLineNumber: number;
  startColumn: number;
  endLineNumber: number;
  endColumn: number;
  code?: string | { value: string; target?: unknown };
  source?: string;
  tags?: MarkerTag[];
  relatedInformation?: Array<{
    resource: unknown;
    message: string;
    startLineNumber: number;
    startColumn: number;
    endLineNumber: number;
    endColumn: number;
  }>;
}

export interface IMarker extends IMarkerData {
  resource: unknown;
  owner: string;
}

export interface ITextModelResolvedOptions {
  tabSize: number;
  indentSize: number;
  insertSpaces: boolean;
  defaultEOL: string;
  trimAutoWhitespace: boolean;
  bracketColorization: boolean;
}

export interface IWordAtPosition {
  word: string;
  startColumn: number;
  endColumn: number;
}

export interface IModelDecorationOptionsInput {
  inlineClassName?: string;
  className?: string;
  glyphMarginClassName?: string;
  isWholeLine?: boolean;
  overviewRuler?: unknown;
  minimap?: unknown;
  stickiness?: number;
  zIndex?: number;
  marginClassName?: string;
  linesDecorationsClassName?: string;
  beforeContentClassName?: string;
  afterContentClassName?: string;
  hoverMessage?: unknown;
  description?: string;
}

export type ModelCursorState = ISelection[] | null;
