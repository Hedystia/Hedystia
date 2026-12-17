import type { Position } from "../core/position";
import type { Range } from "../core/range";

export interface ILanguageExtensionPoint {
  id: string;
  extensions?: string[];
  filenames?: string[];
  filenamePatterns?: string[];
  firstLine?: string;
  aliases?: string[];
  mimetypes?: string[];
  configuration?: string;
}

export interface IMonarchLanguageRuleAction {
  token?: string;
  next?: string;
  nextEmbedded?: string;
  push?: string;
  pop?: number;
  switchTo?: string;
  cases?: Record<string, string | IMonarchLanguageRuleAction>;
}

export type IMonarchLanguageRule =
  | RegExp
  | [RegExp, string]
  | [RegExp, string | IMonarchLanguageRuleAction]
  | { include?: string }
  | string;

export interface IMonarchLanguage {
  defaultToken?: string;
  tokenPostfix?: string;
  ignoreCase?: boolean;
  unicode?: boolean;
  keywords?: string[];
  typeKeywords?: string[];
  builtins?: string[];
  operators?: string[];
  symbols?: RegExp;
  escapes?: RegExp;
  digits?: RegExp;
  whitespace?: RegExp;
  wordPattern?: RegExp;
  tokenizer: Record<string, IMonarchLanguageRule[]>;
  [key: string]: unknown;
}

export interface ITokenizeLineResult {
  tokens: { offset: number; type: string }[];
  ruleStack: string[];
}

export interface ITokenizeLineResult2 {
  tokens: number[];
  ruleStack: string[];
}

export interface TokensProvider {
  getInitialState(): string | null;
  tokenize(line: string, state: string | null): ITokenizeLineResult;
}

export interface IMonarchTokensProvider {
  tokenizer: Record<string, unknown[]>;
  [key: string]: unknown;
}

export interface IAutoClosingPair {
  open: string;
  close: string;
  notIn?: string[];
}

export interface LanguageConfiguration {
  comments?: { lineComment?: string; blockComment?: [string, string] };
  brackets?: [string, string][];
  autoClosingPairs?: Array<[string, string] | IAutoClosingPair>;
  surroundingPairs?: Array<[string, string] | IAutoClosingPair>;
  wordPattern?: RegExp;
  indentationRules?: { increaseIndentPattern?: RegExp; decreaseIndentPattern?: RegExp };
  folding?: { offSide?: boolean; markers?: { start?: RegExp; end?: RegExp } };
  colorizedBracketPairs?: [string, string][];
  onEnterRules?: unknown[];
}

export interface CompletionItemLabel {
  label: string;
  detail?: string;
  description?: string;
}

export interface CompletionItem {
  label: string | CompletionItemLabel;
  kind: number;
  detail?: string;
  documentation?: string | { value: string; isTrusted?: boolean };
  sortText?: string;
  filterText?: string;
  insertText: string;
  range?: Range;
  command?: Command;
  tags?: number[];
  preselect?: boolean;
}

export interface CompletionList {
  suggestions: CompletionItem[];
  incomplete?: boolean;
  dispose?(): void;
}

export interface CompletionContext {
  triggerKind: number;
  triggerCharacter?: string;
}

export interface CompletionItemProvider {
  triggerCharacters?: string[];
  provideCompletionItems(
    model: unknown,
    position: Position,
    context: CompletionContext,
    token: unknown,
  ): CompletionList | Promise<CompletionList>;
  resolveCompletionItem?(
    item: CompletionItem,
    token: unknown,
  ): CompletionItem | Promise<CompletionItem>;
}

export interface Hover {
  contents: Array<{ value: string } | string>;
  range?: Range;
}

export interface HoverProvider {
  provideHover(
    model: unknown,
    position: Position,
    token: unknown,
  ): Hover | null | Promise<Hover | null>;
}

export interface TextEdit {
  range: Range;
  text: string;
}

export interface FormattingOptions {
  tabSize: number;
  insertSpaces: boolean;
  [key: string]: unknown;
}

export interface DocumentFormattingEditProvider {
  provideDocumentFormattingEdits(
    model: unknown,
    options: FormattingOptions,
    token: unknown,
  ): TextEdit[] | Promise<TextEdit[]>;
}

export interface DocumentRangeFormattingEditProvider {
  provideDocumentRangeFormattingEdits(
    model: unknown,
    range: Range,
    options: FormattingOptions,
    token: unknown,
  ): TextEdit[] | Promise<TextEdit[]>;
}

export interface Location {
  range: Range;
  uri: unknown;
}

export interface DefinitionProvider {
  provideDefinition(
    model: unknown,
    position: Position,
    token: unknown,
  ): Location | Location[] | null | Promise<Location | Location[] | null>;
}

export type DeclarationProvider = DefinitionProvider;
export type ImplementationProvider = DefinitionProvider;
export type TypeDefinitionProvider = DefinitionProvider;

export interface ReferenceContext {
  includeDeclaration: boolean;
}

export interface ReferenceProvider {
  provideReferences(
    model: unknown,
    position: Position,
    context: ReferenceContext,
    token: unknown,
  ): Location[] | Promise<Location[]>;
}

export interface WorkspaceEdit {
  edits: Array<{ resource: unknown; versionId?: number; textEdit: TextEdit }>;
}

export interface RenameProvider {
  provideRenameEdits(
    model: unknown,
    position: Position,
    newName: string,
    token: unknown,
  ): WorkspaceEdit | Promise<WorkspaceEdit>;
  resolveRenameLocation?(model: unknown, position: Position, token: unknown): unknown;
}

export interface SignatureHelp {
  signatures: Array<{
    label: string;
    documentation?: string;
    parameters: Array<{ label: string; documentation?: string }>;
  }>;
  activeSignature?: number;
  activeParameter?: number;
}

export interface SignatureHelpProvider {
  triggerCharacters?: string[];
  retriggerCharacters?: string[];
  provideSignatureHelp(
    model: unknown,
    position: Position,
    token: unknown,
    context: unknown,
  ): SignatureHelp | null | Promise<SignatureHelp | null>;
}

export interface Command {
  id: string;
  title: string;
  arguments?: unknown[];
}

export interface CodeAction {
  title: string;
  kind?: string;
  edit?: WorkspaceEdit;
  command?: Command;
  diagnostics?: unknown[];
  isPreferred?: boolean;
}

export interface CodeActionContext {
  markers: unknown[];
  only?: string[];
  triggerKind?: number;
}

export interface CodeActionProvider {
  providedCodeActionKinds?: string[];
  provideCodeActions(
    model: unknown,
    range: Range,
    context: CodeActionContext,
    token: unknown,
  ): Array<CodeAction | Command> | Promise<Array<CodeAction | Command>>;
}

export interface DocumentSymbol {
  name: string;
  detail?: string;
  kind: number;
  tags?: number[];
  range: Range;
  selectionRange: Range;
  children?: DocumentSymbol[];
}

export interface DocumentSymbolProvider {
  provideDocumentSymbols(
    model: unknown,
    token: unknown,
  ): DocumentSymbol[] | Promise<DocumentSymbol[]>;
}

export interface SemanticTokensLegend {
  tokenTypes: string[];
  tokenModifiers: string[];
}

export interface SemanticTokens {
  data: number[];
  resultId?: string;
}

export interface SemanticTokensProvider {
  legend: SemanticTokensLegend;
  provideDocumentSemanticTokens(
    model: unknown,
    lastResultId: string | null,
    token: unknown,
  ): SemanticTokens | null | Promise<SemanticTokens | null>;
  provideDocumentSemanticTokensEdits?(
    model: unknown,
    lastResultId: string,
    token: unknown,
  ): unknown;
  provideDocumentRangeSemanticTokens?(
    model: unknown,
    range: Range,
    token: unknown,
  ): SemanticTokens | null | Promise<SemanticTokens | null>;
  releaseDocumentSemanticTokens?(resultId: string): void;
}

export interface InlayHint {
  position: Position;
  label: string | Array<{ value: string }>;
  kind?: number;
  tooltip?: string;
  paddingLeft?: boolean;
  paddingRight?: boolean;
}

export interface InlayHintProvider {
  provideInlayHints(
    model: unknown,
    range: Range,
    token: unknown,
  ): InlayHint[] | Promise<InlayHint[]>;
}

export interface FoldingRange {
  start: number;
  end: number;
  kind?: string;
}

export interface FoldingRangeProvider {
  provideFoldingRanges(
    model: unknown,
    context: unknown,
    token: unknown,
  ): FoldingRange[] | Promise<FoldingRange[]>;
}

export interface Link {
  range: Range;
  url?: string;
  tooltip?: string;
}

export interface LinkProvider {
  provideLinks(model: unknown, token: unknown): Link[] | Promise<Link[]>;
  resolveLink?(link: Link, token: unknown): Link | Promise<Link>;
}

export interface DocumentHighlight {
  range: Range;
  kind: number;
}

export interface DocumentHighlightProvider {
  provideDocumentHighlights(
    model: unknown,
    position: Position,
    token: unknown,
  ): DocumentHighlight[] | null | Promise<DocumentHighlight[] | null>;
}

export interface SelectionRange {
  range: Range;
  parent?: SelectionRange;
}

export interface SelectionRangeProvider {
  provideSelectionRanges(
    model: unknown,
    positions: Position[],
    token: unknown,
  ): SelectionRange[] | Promise<SelectionRange[]>;
}

export interface OnTypeFormattingEditProvider {
  autoFormatTriggerCharacters: string[];
  provideOnTypeFormattingEdits(
    model: unknown,
    position: Position,
    ch: string,
    options: FormattingOptions,
    token: unknown,
  ): TextEdit[] | Promise<TextEdit[]>;
}

export interface LinkedEditingRangeProvider {
  provideLinkedEditingRanges(
    model: unknown,
    position: Position,
    token: unknown,
  ):
    | { ranges: Range[]; wordPattern?: RegExp | null }
    | null
    | Promise<{ ranges: Range[]; wordPattern?: RegExp | null } | null>;
}

export interface DocumentColorProvider {
  provideDocumentColors(
    model: unknown,
    token: unknown,
  ):
    | Array<{ color: { red: number; green: number; blue: number; alpha: number }; range: Range }>
    | Promise<
        Array<{ color: { red: number; green: number; blue: number; alpha: number }; range: Range }>
      >;
}

export interface DocumentPasteEditProvider {
  prepareDocumentPaste?(
    model: unknown,
    ranges: Range[],
    dataTransfer: unknown,
    token: unknown,
  ): unknown;
  provideDocumentPasteEdits?(
    model: unknown,
    ranges: Range[],
    dataTransfer: unknown,
    context: unknown,
    token: unknown,
  ): unknown;
}

export interface DiagnosticsProvider {
  provideDiagnostics(
    model: unknown,
    token: unknown,
  ): import("../model/types").IMarkerData[] | Promise<import("../model/types").IMarkerData[]>;
}

export type ProviderKind =
  | "diagnostics"
  | "completion"
  | "hover"
  | "formatting"
  | "rangeFormatting"
  | "definition"
  | "reference"
  | "rename"
  | "signature"
  | "codeAction"
  | "documentSymbol"
  | "semanticTokens"
  | "inlayHints"
  | "folding"
  | "link"
  | "highlight"
  | "selectionRange"
  | "onTypeFormatting"
  | "linkedEditing"
  | "color"
  | "declaration"
  | "implementation"
  | "typeDefinition"
  | "callHierarchy"
  | "documentPaste";
