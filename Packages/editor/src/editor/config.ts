import { Emitter } from "../core/events";

export interface EditorFeatureConfiguration {
  minimap?: boolean;
  folding?: boolean;
  find?: boolean;
  replace?: boolean;
  suggest?: boolean;
  quickSuggestions?: boolean;
  hover?: boolean;
  diagnostics?: boolean;
  formatting?: boolean;
  contextMenu?: boolean;
  quickCommand?: boolean;
  multiCursor?: boolean;
  bracketMatching?: boolean;
  autoClosing?: boolean;
  wordBasedSuggestions?: boolean;
  colorDecorators?: boolean;
  links?: boolean;
  stickyScroll?: boolean;
  codeActions?: boolean;
  parameterHints?: boolean;
  inlayHints?: boolean;
  semanticHighlighting?: boolean;
  codeLens?: boolean;
  occurrencesHighlight?: boolean;
  rename?: boolean;
  goToDefinition?: boolean;
  findReferences?: boolean;
  outline?: boolean;
  snippets?: boolean;
  emmet?: boolean;
  linkedEditing?: boolean;
  formatSelection?: boolean;
  onTypeFormatting?: boolean;
  autoSave?: boolean;
  markdownPreview?: boolean;
  mergeConflicts?: boolean;
  plugins?: boolean;
  workspace?: boolean;
  frameworks?: boolean;
  exportHtml?: boolean;
  colorPicker?: boolean;
  bracketGuides?: boolean;
  indentGuides?: boolean;
  touchMode?: boolean;
  accessibility?: boolean;
  largeFileOptimizations?: boolean;
  autoTypings?: boolean;
  lazyLanguages?: boolean;
  collaboration?: boolean;
  ghostText?: boolean;
  lsp?: boolean;
  diffWordLevel?: boolean;
  diffActions?: boolean;
  unicode?: boolean;
  wordWrap?: boolean;
}

export interface TypeScriptServiceConfiguration {
  enabled?: boolean;
  diagnostics?: boolean;
  completions?: boolean;
  hover?: boolean;
  format?: boolean;
  documentSymbols?: boolean;
  definitions?: boolean;
  references?: boolean;
  rename?: boolean;
  signatureHelp?: boolean;
  codeActions?: boolean;
  snippets?: boolean;
  wordBasedSuggestions?: boolean;
  maxDiagnostics?: number;
}

export interface JsonServiceConfiguration {
  enabled?: boolean;
  validation?: boolean;
  completions?: boolean;
  hover?: boolean;
  format?: boolean;
  documentSymbols?: boolean;
}

export interface CssServiceConfiguration {
  enabled?: boolean;
  completions?: boolean;
  hover?: boolean;
  colors?: boolean;
}

export interface HtmlServiceConfiguration {
  enabled?: boolean;
  completions?: boolean;
  hover?: boolean;
  autoClosing?: boolean;
}

export interface MarkdownServiceConfiguration {
  enabled?: boolean;
  completions?: boolean;
  folding?: boolean;
}

export interface EditorLanguageConfiguration {
  enabled?: boolean;
  disabled?: string[];
  typescript?: TypeScriptServiceConfiguration;
  json?: JsonServiceConfiguration;
  css?: CssServiceConfiguration;
  html?: HtmlServiceConfiguration;
  markdown?: MarkdownServiceConfiguration;
  extensions?: Record<string, string>;
}

export interface EditorConfiguration {
  defaultTheme?: string;
  defaultLanguage?: string;
  features: Required<EditorFeatureConfiguration>;
  languages: {
    enabled: boolean;
    disabled: string[];
    typescript: Required<TypeScriptServiceConfiguration>;
    json: Required<JsonServiceConfiguration>;
    css: Required<CssServiceConfiguration>;
    html: Required<HtmlServiceConfiguration>;
    markdown: Required<MarkdownServiceConfiguration>;
    extensions: Record<string, string>;
  };
}

const defaultConfiguration: EditorConfiguration = {
  defaultTheme: "vs-dark",
  defaultLanguage: "plaintext",
  features: {
    minimap: true,
    folding: true,
    find: true,
    replace: true,
    suggest: true,
    quickSuggestions: true,
    hover: true,
    diagnostics: true,
    formatting: true,
    contextMenu: true,
    quickCommand: true,
    multiCursor: true,
    bracketMatching: true,
    autoClosing: true,
    wordBasedSuggestions: true,
    colorDecorators: true,
    links: true,
    stickyScroll: true,
    codeActions: true,
    parameterHints: true,
    inlayHints: true,
    semanticHighlighting: true,
    codeLens: true,
    occurrencesHighlight: true,
    rename: true,
    goToDefinition: true,
    findReferences: true,
    outline: true,
    snippets: true,
    emmet: true,
    linkedEditing: true,
    formatSelection: true,
    onTypeFormatting: true,
    autoSave: true,
    markdownPreview: true,
    mergeConflicts: true,
    plugins: true,
    workspace: true,
    frameworks: true,
    exportHtml: true,
    colorPicker: true,
    bracketGuides: true,
    indentGuides: true,
    touchMode: true,
    accessibility: true,
    largeFileOptimizations: true,
    autoTypings: true,
    lazyLanguages: true,
    collaboration: true,
    ghostText: true,
    lsp: true,
    diffWordLevel: true,
    diffActions: true,
    unicode: true,
    wordWrap: true,
  },
  languages: {
    enabled: true,
    disabled: [],
    typescript: {
      enabled: true,
      diagnostics: true,
      completions: true,
      hover: true,
      format: true,
      documentSymbols: true,
      definitions: true,
      references: true,
      rename: true,
      signatureHelp: true,
      codeActions: true,
      snippets: true,
      wordBasedSuggestions: true,
      maxDiagnostics: 200,
    },
    json: {
      enabled: true,
      validation: true,
      completions: true,
      hover: true,
      format: true,
      documentSymbols: true,
    },
    css: {
      enabled: true,
      completions: true,
      hover: true,
      colors: true,
    },
    html: {
      enabled: true,
      completions: true,
      hover: true,
      autoClosing: true,
    },
    markdown: {
      enabled: true,
      completions: true,
      folding: true,
    },
    extensions: {},
  },
};

let currentConfig: EditorConfiguration = cloneConfiguration(defaultConfiguration);
const configEmitter = new Emitter<EditorConfiguration>();
export const onDidChangeEditorConfig = configEmitter.event;

function cloneConfiguration(config: EditorConfiguration): EditorConfiguration {
  return {
    defaultTheme: config.defaultTheme,
    defaultLanguage: config.defaultLanguage,
    features: { ...config.features },
    languages: {
      enabled: config.languages.enabled,
      disabled: [...config.languages.disabled],
      typescript: { ...config.languages.typescript },
      json: { ...config.languages.json },
      css: { ...config.languages.css },
      html: { ...config.languages.html },
      markdown: { ...config.languages.markdown },
      extensions: { ...config.languages.extensions },
    },
  };
}

/** Update global editor defaults and feature switches. Returns the merged configuration. */
export function configureEditor(
  config: Partial<EditorConfiguration> & {
    features?: Partial<EditorFeatureConfiguration>;
    languages?: Partial<
      Omit<
        EditorLanguageConfiguration,
        "typescript" | "json" | "css" | "html" | "markdown" | "extensions"
      >
    > & {
      typescript?: Partial<TypeScriptServiceConfiguration>;
      json?: Partial<JsonServiceConfiguration>;
      css?: Partial<CssServiceConfiguration>;
      html?: Partial<HtmlServiceConfiguration>;
      markdown?: Partial<MarkdownServiceConfiguration>;
      extensions?: Record<string, string>;
    };
  },
): EditorConfiguration {
  const next = cloneConfiguration(currentConfig);
  if (config.defaultTheme !== undefined) {
    next.defaultTheme = config.defaultTheme;
  }
  if (config.defaultLanguage !== undefined) {
    next.defaultLanguage = config.defaultLanguage;
  }
  if (config.features) {
    next.features = { ...next.features, ...config.features };
  }
  if (config.languages) {
    const languages = config.languages;
    if (languages.enabled !== undefined) {
      next.languages.enabled = languages.enabled;
    }
    if (languages.disabled !== undefined) {
      next.languages.disabled = [...languages.disabled];
    }
    if (languages.extensions) {
      next.languages.extensions = { ...next.languages.extensions, ...languages.extensions };
    }
    if (languages.typescript) {
      next.languages.typescript = { ...next.languages.typescript, ...languages.typescript };
    }
    if (languages.json) {
      next.languages.json = { ...next.languages.json, ...languages.json };
    }
    if (languages.css) {
      next.languages.css = { ...next.languages.css, ...languages.css };
    }
    if (languages.html) {
      next.languages.html = { ...next.languages.html, ...languages.html };
    }
    if (languages.markdown) {
      next.languages.markdown = { ...next.languages.markdown, ...languages.markdown };
    }
  }
  currentConfig = next;
  configEmitter.fire(cloneConfiguration(currentConfig));
  return cloneConfiguration(currentConfig);
}

export function getEditorConfig(): EditorConfiguration {
  return cloneConfiguration(currentConfig);
}

export function resetEditorConfig(): EditorConfiguration {
  currentConfig = cloneConfiguration(defaultConfiguration);
  configEmitter.fire(cloneConfiguration(currentConfig));
  return cloneConfiguration(currentConfig);
}

export function isFeatureEnabled(feature: keyof EditorFeatureConfiguration): boolean {
  return currentConfig.features[feature] !== false;
}

export function isLanguageEnabled(languageId: string): boolean {
  if (!currentConfig.languages.enabled) {
    return false;
  }
  return !currentConfig.languages.disabled.includes(languageId);
}

export function isTypeScriptServiceEnabled(): boolean {
  return currentConfig.languages.enabled && currentConfig.languages.typescript.enabled;
}

export function isJsonServiceEnabled(): boolean {
  return currentConfig.languages.enabled && currentConfig.languages.json.enabled;
}

export function isCssServiceEnabled(): boolean {
  return currentConfig.languages.enabled && currentConfig.languages.css.enabled;
}

export function isHtmlServiceEnabled(): boolean {
  return currentConfig.languages.enabled && currentConfig.languages.html.enabled;
}
