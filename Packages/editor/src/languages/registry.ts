import { Emitter } from "../core/events";
import { Token } from "../core/token";
import { isLanguageEnabled } from "../editor/config";
import { builtinLanguages } from "./builtin";
import { extraBuiltinLanguages } from "./extra";
import { MonarchTokenizer } from "./tokenizer";
import type {
  ILanguageExtensionPoint,
  IMonarchLanguage,
  ITokenizeLineResult,
  LanguageConfiguration,
  TokensProvider,
} from "./types";

const languageMap = new Map<string, ILanguageExtensionPoint>();
const monarchMap = new Map<string, IMonarchLanguage>();
const tokenizerMap = new Map<
  string,
  { tokenize(line: string, stack?: string[]): ITokenizeLineResult }
>();
const configurationMap = new Map<string, LanguageConfiguration>();
const languageRegisteredEmitter = new Emitter<string>();
const languageChangedEmitter = new Emitter<string>();

export const onDidRegisterLanguage = languageRegisteredEmitter.event;
export const onDidChangeLanguage = languageChangedEmitter.event;

function defaultConfiguration(): LanguageConfiguration {
  return {
    comments: { lineComment: "//", blockComment: ["/*", "*/"] },
    brackets: [
      ["{", "}"],
      ["[", "]"],
      ["(", ")"],
    ],
    autoClosingPairs: [
      ["{", "}"],
      ["[", "]"],
      ["(", ")"],
      ["'", "'"],
      ['"', '"'],
      ["`", "`"],
    ],
    surroundingPairs: [
      ["{", "}"],
      ["[", "]"],
      ["(", ")"],
      ["'", "'"],
      ['"', '"'],
      ["`", "`"],
    ],
    colorizedBracketPairs: [
      ["{", "}"],
      ["[", "]"],
      ["(", ")"],
    ],
  };
}

export function registerLanguage(extension: ILanguageExtensionPoint): { dispose(): void } {
  const previous = languageMap.get(extension.id);
  languageMap.set(extension.id, { ...previous, ...extension });
  if (!configurationMap.has(extension.id)) {
    configurationMap.set(extension.id, defaultConfiguration());
  }
  languageRegisteredEmitter.fire(extension.id);
  languageChangedEmitter.fire(extension.id);
  return {
    dispose() {
      if (previous) {
        languageMap.set(extension.id, previous);
      } else {
        languageMap.delete(extension.id);
      }
      languageChangedEmitter.fire(extension.id);
    },
  };
}

export function getLanguages(): ILanguageExtensionPoint[] {
  return Array.from(languageMap.values())
    .filter((language) => isLanguageEnabled(language.id))
    .map((language) => ({
      ...language,
      aliases: language.aliases?.slice(),
      extensions: language.extensions?.slice(),
    }));
}

export function getLanguage(id: string): ILanguageExtensionPoint | undefined {
  if (!isLanguageEnabled(id)) {
    return undefined;
  }
  const language = languageMap.get(id);
  return language ? { ...language } : undefined;
}

export function onLanguage(languageId: string) {
  return (listener: (id: string) => void) => {
    const disposables = [
      languageRegisteredEmitter.event((id) => {
        if (id === languageId) {
          listener(id);
        }
      }),
      languageChangedEmitter.event((id) => {
        if (id === languageId) {
          listener(id);
        }
      }),
    ];
    return {
      dispose() {
        for (const disposable of disposables) {
          disposable.dispose();
        }
      },
    };
  };
}

export function setMonarchTokensProvider(
  languageId: string,
  language: IMonarchLanguage,
): { dispose(): void } {
  const tokenizer = new MonarchTokenizer(languageId, language);
  monarchMap.set(languageId, language);
  tokenizerMap.set(languageId, tokenizer);
  languageChangedEmitter.fire(languageId);
  return {
    dispose() {
      monarchMap.delete(languageId);
      tokenizerMap.delete(languageId);
      languageChangedEmitter.fire(languageId);
    },
  };
}

export function setTokensProvider(
  languageId: string,
  provider: TokensProvider | (() => TokensProvider),
): { dispose(): void } {
  const resolved = typeof provider === "function" ? provider() : provider;
  const runner = {
    tokenize(line: string, stack: string[] = []) {
      const state = stack.length > 0 ? stack[stack.length - 1]! : null;
      const result = resolved.tokenize(line, state);
      return {
        tokens: result.tokens ?? [],
        ruleStack: result.ruleStack ? [String(result.ruleStack)] : stack,
      };
    },
  };
  tokenizerMap.set(languageId, runner);
  languageChangedEmitter.fire(languageId);
  return {
    dispose() {
      tokenizerMap.delete(languageId);
      languageChangedEmitter.fire(languageId);
    },
  };
}

export function registerTokensProviderFactory(
  languageId: string,
  factory: { create(): TokensProvider },
) {
  return setTokensProvider(languageId, () => factory.create());
}

export function getTokenizer(languageId: string): {
  tokenize(line: string, stack?: string[]): ITokenizeLineResult;
} {
  if (!isLanguageEnabled(languageId)) {
    return {
      tokenize: (_line: string, stack: string[] = ["root"]) => ({
        tokens: [{ offset: 0, type: "" }],
        ruleStack: stack,
      }),
    };
  }
  return (
    tokenizerMap.get(languageId) ?? {
      tokenize(_line: string, stack: string[] = ["root"]) {
        return { tokens: [{ offset: 0, type: "" }], ruleStack: stack };
      },
    }
  );
}

export function tokenizeLine(
  languageId: string,
  line: string,
  stack: string[] = ["root"],
): ITokenizeLineResult {
  return getTokenizer(languageId).tokenize(line, stack);
}

export function tokenize(text: string, languageId: string): Token[] {
  const lines = text.split(/\r\n|\r|\n/);
  const tokenizer = getTokenizer(languageId);
  let stack = ["root"];
  let offset = 0;
  const result: Token[] = [];
  for (const line of lines) {
    const tokenized = tokenizer.tokenize(line, stack);
    for (const token of tokenized.tokens) {
      result.push(new Token(offset + token.offset, token.type, languageId));
    }
    stack = tokenized.ruleStack;
    offset += line.length + 1;
  }
  return result;
}

export function setLanguageConfiguration(
  languageId: string,
  configuration: LanguageConfiguration,
): { dispose(): void } {
  const previous = configurationMap.get(languageId);
  configurationMap.set(languageId, configuration);
  languageChangedEmitter.fire(languageId);
  return {
    dispose() {
      if (previous) {
        configurationMap.set(languageId, previous);
      } else {
        configurationMap.delete(languageId);
      }
      languageChangedEmitter.fire(languageId);
    },
  };
}

export function getLanguageConfiguration(languageId: string): LanguageConfiguration {
  return configurationMap.get(languageId) ?? defaultConfiguration();
}

export function languageIdForFile(fileName: string): string {
  const lower = fileName.toLowerCase();
  for (const language of languageMap.values()) {
    if (!isLanguageEnabled(language.id)) {
      continue;
    }
    for (const extension of language.extensions ?? []) {
      if (lower.endsWith(extension.toLowerCase())) {
        return language.id;
      }
    }
    for (const filename of language.filenames ?? []) {
      if (lower.endsWith(filename.toLowerCase())) {
        return language.id;
      }
    }
  }
  return "plaintext";
}

export function registerBuiltinLanguages(): void {
  for (const builtin of [...builtinLanguages, ...extraBuiltinLanguages]) {
    if (!languageMap.has(builtin.extension.id)) {
      languageMap.set(builtin.extension.id, builtin.extension);
    }
    if (builtin.configuration) {
      configurationMap.set(builtin.extension.id, builtin.configuration);
    }
    if (builtin.monarch) {
      monarchMap.set(builtin.extension.id, builtin.monarch);
      tokenizerMap.set(
        builtin.extension.id,
        new MonarchTokenizer(builtin.extension.id, builtin.monarch),
      );
    }
  }
}

registerBuiltinLanguages();
