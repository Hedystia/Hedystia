import { registerProvider } from "./features";
import {
  getLanguage,
  getLanguageConfiguration,
  getLanguages,
  getTokenizer,
  languageIdForFile,
  onDidChangeLanguage,
  onDidRegisterLanguage,
  onLanguage,
  registerBuiltinLanguages,
  registerLanguage,
  registerTokensProviderFactory,
  setLanguageConfiguration,
  setMonarchTokensProvider,
  setTokensProvider,
  tokenize,
  tokenizeLine,
} from "./registry";
import type {
  CodeActionProvider,
  CompletionItemProvider,
  DeclarationProvider,
  DefinitionProvider,
  DiagnosticsProvider,
  DocumentColorProvider,
  DocumentFormattingEditProvider,
  DocumentHighlightProvider,
  DocumentPasteEditProvider,
  DocumentRangeFormattingEditProvider,
  DocumentSymbolProvider,
  FoldingRangeProvider,
  HoverProvider,
  ImplementationProvider,
  InlayHintProvider,
  LinkedEditingRangeProvider,
  LinkProvider,
  OnTypeFormattingEditProvider,
  ReferenceProvider,
  RenameProvider,
  SelectionRangeProvider,
  SemanticTokensProvider,
  SignatureHelpProvider,
  TypeDefinitionProvider,
} from "./types";

export const languages = {
  register: registerLanguage,
  getLanguages,
  getLanguage,
  onLanguage,
  onDidChangeLanguage,
  onDidRegisterLanguage,
  setMonarchTokensProvider,
  setTokensProvider,
  registerTokensProviderFactory,
  setLanguageConfiguration,
  getLanguageConfiguration,
  getTokenizer,
  tokenize,
  tokenizeLine,
  languageIdForFile,
  registerBuiltinLanguages,
  registerDiagnosticsProvider(languageId: string, provider: DiagnosticsProvider) {
    return registerProvider("diagnostics", languageId, provider);
  },
  registerCompletionItemProvider(languageId: string, provider: CompletionItemProvider) {
    return registerProvider("completion", languageId, provider);
  },
  registerHoverProvider(languageId: string, provider: HoverProvider) {
    return registerProvider("hover", languageId, provider);
  },
  registerDocumentFormattingEditProvider(
    languageId: string,
    provider: DocumentFormattingEditProvider,
  ) {
    return registerProvider("formatting", languageId, provider);
  },
  registerDocumentRangeFormattingEditProvider(
    languageId: string,
    provider: DocumentRangeFormattingEditProvider,
  ) {
    return registerProvider("rangeFormatting", languageId, provider);
  },
  registerDefinitionProvider(languageId: string, provider: DefinitionProvider) {
    return registerProvider("definition", languageId, provider);
  },
  registerDeclarationProvider(languageId: string, provider: DeclarationProvider) {
    return registerProvider("declaration", languageId, provider);
  },
  registerImplementationProvider(languageId: string, provider: ImplementationProvider) {
    return registerProvider("implementation", languageId, provider);
  },
  registerTypeDefinitionProvider(languageId: string, provider: TypeDefinitionProvider) {
    return registerProvider("typeDefinition", languageId, provider);
  },
  registerReferenceProvider(languageId: string, provider: ReferenceProvider) {
    return registerProvider("reference", languageId, provider);
  },
  registerRenameProvider(languageId: string, provider: RenameProvider) {
    return registerProvider("rename", languageId, provider);
  },
  registerSignatureHelpProvider(languageId: string, provider: SignatureHelpProvider) {
    return registerProvider("signature", languageId, provider);
  },
  registerCodeActionsProvider(languageId: string, provider: CodeActionProvider) {
    return registerProvider("codeAction", languageId, provider);
  },
  registerDocumentSymbolProvider(languageId: string, provider: DocumentSymbolProvider) {
    return registerProvider("documentSymbol", languageId, provider);
  },
  registerDocumentSemanticTokensProvider(languageId: string, provider: SemanticTokensProvider) {
    return registerProvider("semanticTokens", languageId, provider);
  },
  registerInlayHintsProvider(languageId: string, provider: InlayHintProvider) {
    return registerProvider("inlayHints", languageId, provider);
  },
  registerFoldingRangeProvider(languageId: string, provider: FoldingRangeProvider) {
    return registerProvider("folding", languageId, provider);
  },
  registerLinkProvider(languageId: string, provider: LinkProvider) {
    return registerProvider("link", languageId, provider);
  },
  registerDocumentHighlightProvider(languageId: string, provider: DocumentHighlightProvider) {
    return registerProvider("highlight", languageId, provider);
  },
  registerSelectionRangeProvider(languageId: string, provider: SelectionRangeProvider) {
    return registerProvider("selectionRange", languageId, provider);
  },
  registerOnTypeFormattingProvider(languageId: string, provider: OnTypeFormattingEditProvider) {
    return registerProvider("onTypeFormatting", languageId, provider);
  },
  registerLinkedEditingRangeProvider(languageId: string, provider: LinkedEditingRangeProvider) {
    return registerProvider("linkedEditing", languageId, provider);
  },
  registerColorProvider(languageId: string, provider: DocumentColorProvider) {
    return registerProvider("color", languageId, provider);
  },
  registerDocumentPasteEditProvider(languageId: string, provider: DocumentPasteEditProvider) {
    return registerProvider("documentPaste", languageId, provider);
  },
};

export type { ProviderKind } from "./types";
export * from "./types";
