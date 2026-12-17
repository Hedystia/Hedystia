import { Emitter } from "../core/events";
import { isFeatureEnabled } from "../editor/config";
import { defineTheme, type IStandaloneThemeData, setTheme } from "../editor/theme";
import { languages } from "../languages/index";
import {
  registerLanguage,
  setLanguageConfiguration,
  setMonarchTokensProvider,
} from "../languages/registry";
import type {
  ILanguageExtensionPoint,
  IMonarchLanguage,
  LanguageConfiguration,
} from "../languages/types";

export interface LazyLanguageModule {
  monarch?: IMonarchLanguage;
  configuration?: LanguageConfiguration;
  services?: (languageId: string) => void | Promise<void>;
}

export interface LazyLanguageDefinition extends ILanguageExtensionPoint {
  load: () => Promise<LazyLanguageModule>;
}

const loaders = new Map<string, () => Promise<LazyLanguageModule>>();
const loaded = new Set<string>();
const loading = new Map<string, Promise<void>>();
const loadedEmitter = new Emitter<string>();

export const onDidLoadLanguage = loadedEmitter.event;

/** Register a language now and load its tokenizer and services on first use. */
export function registerLazyLanguage(definition: LazyLanguageDefinition): { dispose(): void } {
  const { load, ...extension } = definition;
  const registration = registerLanguage(extension);
  loaders.set(definition.id, load);
  return {
    dispose: () => {
      loaders.delete(definition.id);
      loaded.delete(definition.id);
      loading.delete(definition.id);
      registration.dispose();
    },
  };
}

/** Load the tokenizer, configuration, and services for a lazy language. */
export async function loadLanguage(languageId: string): Promise<boolean> {
  if (!isFeatureEnabled("lazyLanguages")) {
    return false;
  }
  if (loaded.has(languageId)) {
    return true;
  }
  const inFlight = loading.get(languageId);
  if (inFlight) {
    await inFlight;
    return true;
  }
  const loader = loaders.get(languageId);
  if (!loader) {
    return false;
  }
  const promise = (async () => {
    const module = await loader();
    if (module.monarch) {
      setMonarchTokensProvider(languageId, module.monarch);
    }
    if (module.configuration) {
      setLanguageConfiguration(languageId, module.configuration);
    }
    if (module.services) {
      await module.services(languageId);
    }
    loaded.add(languageId);
    loadedEmitter.fire(languageId);
  })();
  loading.set(languageId, promise);
  try {
    await promise;
    return true;
  } finally {
    loading.delete(languageId);
  }
}

export async function loadLanguages(languageIds: string[]): Promise<void> {
  await Promise.all(languageIds.map((id) => loadLanguage(id)));
}

export function isLanguageLoaded(languageId: string): boolean {
  return loaded.has(languageId) || !loaders.has(languageId);
}

export function getLazyLanguageIds(): string[] {
  return Array.from(loaders.keys());
}

/** Register a lazy tokenizer provider using dynamic import or a loader function. */
export function registerLazyTokensProvider(
  languageId: string,
  load: () => Promise<IMonarchLanguage>,
): { dispose(): void } {
  const extension = languages.getLanguage(languageId) ?? { id: languageId };
  if (!languages.getLanguage(languageId)) {
    registerLanguage(extension);
  }
  loaders.set(languageId, async () => ({ monarch: await load() }));
  return {
    dispose: () => {
      loaders.delete(languageId);
    },
  };
}

const themeIds = new Set<string>();

/** Define and apply a theme from a lazy module. */
export async function loadTheme(
  name: string,
  loader: () => Promise<IStandaloneThemeData>,
): Promise<boolean> {
  if (themeIds.has(name)) {
    setTheme(name);
    return true;
  }
  const data = await loader();
  defineTheme(name, { ...data, inherit: data.inherit ?? true });
  themeIds.add(name);
  setTheme(name);
  return true;
}

/** Load language modules from JSON descriptions at runtime. */
export async function loadLanguageJson(url: string, languageId: string): Promise<boolean> {
  const extension: ILanguageExtensionPoint = { id: languageId, extensions: [`.${languageId}`] };
  registerLanguage(extension);
  loaders.set(languageId, async () => {
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Failed to load language module: ${response.status}`);
    }
    const module = (await response.json()) as LazyLanguageModule;
    return module;
  });
  return loadLanguage(languageId);
}
