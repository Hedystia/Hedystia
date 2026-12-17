import { Emitter } from "../core/events";
import { isFeatureEnabled } from "../editor/config";

export type Registry = "jsdelivr" | "unpkg";

export interface AutoTypingsOptions {
  source?: string;
  registry?: Registry;
  cache?: Map<string, string>;
  fetch?: typeof fetch;
  log?: (message: string) => void;
  fileRootPath?: string;
  onlySpecifiedPackages?: string[];
  versions?: Record<string, string>;
  preload?: boolean;
  onError?: (error: Error) => void;
  onLoaded?: (packageName: string, source: string) => void;
}

export interface AutoTypingsLikeModel {
  getValue(): string;
  onDidChangeContent(listener: () => void): { dispose(): void };
}

interface AutoTypingsConfig {
  enabled?: boolean;
  registry?: Registry;
  source?: string;
  onlySpecifiedPackages?: string[];
  versions?: Record<string, string>;
  preload?: boolean;
}

declare module "../editor/config" {
  interface EditorLanguageConfiguration {
    autoTypings?: AutoTypingsConfig;
  }
}

function packageNameFromSpecifier(specifier: string): string | null {
  if (
    specifier.startsWith(".") ||
    specifier.startsWith("/") ||
    specifier.startsWith("http:") ||
    specifier.startsWith("https:") ||
    specifier.startsWith("node:") ||
    specifier.startsWith("@/")
  ) {
    return null;
  }
  const parts = specifier.split("/");
  if (specifier.startsWith("@")) {
    return parts.length >= 2 ? `${parts[0]}/${parts[1]}` : null;
  }
  return parts[0] ?? null;
}

/** Extract package names from ES imports, re-exports, and CommonJS requires. */
export function extractImportPackages(source: string): string[] {
  const names = new Set<string>();
  const patterns = [
    /\b(?:import|export)\s+(?:[^'"]*?\s+from\s+)?["']([^"']+)["']/g,
    /\bimport\s*\(\s*["']([^"']+)["']\s*\)/g,
    /\brequire\s*\(\s*["']([^"']+)["']\s*\)/g,
  ];
  for (const pattern of patterns) {
    let match = pattern.exec(source);
    while (match !== null) {
      const name = packageNameFromSpecifier(match[1] ?? "");
      if (name) {
        names.add(name);
      }
      match = pattern.exec(source);
    }
  }
  return Array.from(names);
}

/** Extract dependencies from package.json text. */
export function parsePackageJson(source: string): {
  dependencies: Record<string, string>;
  devDependencies: Record<string, string>;
} {
  try {
    const parsed = JSON.parse(source) as {
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
    };
    return {
      dependencies: parsed.dependencies ?? {},
      devDependencies: parsed.devDependencies ?? {},
    };
  } catch {
    return { dependencies: {}, devDependencies: {} };
  }
}

const sharedDeclarations = new Map<string, string>();

export function setSharedTypings(packageName: string, source: string): void {
  sharedDeclarations.set(packageName, source);
}

export function getSharedTypings(): Record<string, string> {
  return Object.fromEntries(sharedDeclarations);
}

export function clearSharedTypings(): void {
  sharedDeclarations.clear();
}

export interface TypingSymbol {
  name: string;
  signature: string;
  packageName: string;
}

export function extractTypingSymbols(source: string, packageName = ""): TypingSymbol[] {
  const symbols: TypingSymbol[] = [];
  const pattern =
    /(?:declare\s+)?(?:export\s+)?(?:function|const|let|var|class|interface|type|enum|namespace)\s+([A-Za-z_$][\w$]*)[^\n;{]*/g;
  let match = pattern.exec(source);
  const seen = new Set<string>();
  while (match !== null) {
    const name = match[1];
    if (name && !seen.has(name)) {
      seen.add(name);
      symbols.push({
        name,
        signature: match[0].trim().slice(0, 180),
        packageName,
      });
    }
    match = pattern.exec(source);
  }
  return symbols;
}

export function getAutoTypingCompletions(): TypingSymbol[] {
  const symbols: TypingSymbol[] = [];
  for (const [packageName, source] of sharedDeclarations) {
    symbols.push(...extractTypingSymbols(source, packageName));
  }
  return symbols;
}

function normalizeVersion(version: string): string {
  const cleaned =
    version
      .trim()
      .replace(/^[\^~>=<v\s]+/, "")
      .split(/\s+/)[0] ?? "";
  return cleaned || "latest";
}

export function typeSourceUrl(pack: string, registry: Registry = "jsdelivr"): string {
  if (registry === "unpkg") {
    return `https://unpkg.com/${pack}/package.json`;
  }
  return `https://cdn.jsdelivr.net/npm/${pack}/package.json`;
}

export function typeFileUrl(pack: string, path: string, registry: Registry = "jsdelivr"): string {
  if (registry === "unpkg") {
    return `https://unpkg.com/${pack}/${path.replace(/^\.?\//, "")}`;
  }
  return `https://cdn.jsdelivr.net/npm/${pack}/${path.replace(/^\.?\//, "")}`;
}

interface TypePackage {
  name: string;
  version: string;
  types: string;
  dependencies: string[];
}

/**
 * Automatic type acquisition for TypeScript and JavaScript editors.
 * It scans imports, downloads package.json and .d.ts files, and adds them to
 * the built-in TypeScript/JavaScript completion model.
 */
export class AutoTypings {
  private readonly model: AutoTypingsLikeModel;
  private readonly options: AutoTypingsOptions;
  private readonly cache: Map<string, string>;
  private readonly loadedPackages = new Map<string, TypePackage>();
  private readonly requestedPackages = new Set<string>();
  private readonly declarations = new Map<string, string>();
  private readonly emitter = new Emitter<{ packageName: string; source: string }>();
  private readonly disposeEmitter = new Emitter<void>();
  private readonly subscription: { dispose(): void };
  private timer: ReturnType<typeof setTimeout> | null = null;
  private disposed = false;

  readonly onDidLoadTypes = this.emitter.event;
  readonly onDidDispose = this.disposeEmitter.event;

  static async create(
    model: AutoTypingsLikeModel,
    options: AutoTypingsOptions = {},
  ): Promise<AutoTypings> {
    const instance = new AutoTypings(model, options);
    await instance.scan();
    return instance;
  }

  constructor(model: AutoTypingsLikeModel, options: AutoTypingsOptions = {}) {
    this.model = model;
    this.options = options;
    this.cache = options.cache ?? new Map();
    this.subscription = model.onDidChangeContent(() => this.schedule());
    this.scan().catch((error: unknown) => this.reportError(error));
  }

  static isSupportedLanguage(languageId: string): boolean {
    return (
      languageId === "javascript" ||
      languageId === "typescript" ||
      languageId === "jsx" ||
      languageId === "tsx"
    );
  }

  private reportError(error: unknown): void {
    const normalized = error instanceof Error ? error : new Error(String(error));
    this.options.onError?.(normalized);
    this.options.log?.(normalized.message);
  }

  private schedule(): void {
    if (this.disposed || !isFeatureEnabled("autoTypings")) {
      return;
    }
    if (this.timer) {
      clearTimeout(this.timer);
    }
    this.timer = setTimeout(() => {
      this.scan().catch((error: unknown) => this.reportError(error));
    }, 150);
  }

  private async fetchText(url: string): Promise<string | null> {
    const cached = this.cache.get(url);
    if (cached !== undefined) {
      return cached;
    }
    const fetcher = this.options.fetch ?? (typeof fetch !== "undefined" ? fetch : null);
    if (!fetcher) {
      return null;
    }
    const response = await fetcher(url);
    if (!response.ok) {
      return null;
    }
    const text = await response.text();
    this.cache.set(url, text);
    return text;
  }

  private async resolvePackage(specifier: string): Promise<TypePackage | null> {
    const name = packageNameFromSpecifier(specifier);
    if (!name) {
      return null;
    }
    const [packageName, rawVersion] = (() => {
      if (name.startsWith("@") && specifier.split("/").length > 2) {
        return [name, specifier.split("/")[2] ?? "latest"] as const;
      }
      if (!name.startsWith("@") && specifier.split("/").length > 1) {
        return [name, specifier.split("/")[1] ?? "latest"] as const;
      }
      return [name, "latest"] as const;
    })();
    const version = normalizeVersion(
      this.options.versions?.[packageName] ??
        (rawVersion === "latest"
          ? (this.options.versions?.[packageName] ?? rawVersion)
          : rawVersion),
    );
    const pack = `${packageName}@${version}`;
    const cached = this.loadedPackages.get(pack);
    if (cached) {
      return cached;
    }
    const registry = this.options.registry ?? "jsdelivr";
    const manifestText = await this.fetchText(typeSourceUrl(pack, registry));
    if (!manifestText) {
      return null;
    }
    const manifest = parsePackageJson(manifestText);
    const typesPath = this.resolveTypesPath(manifestText);
    const dependencies = Object.keys(manifest.dependencies);
    const result: TypePackage = {
      name: packageName,
      version,
      types: typesPath,
      dependencies,
    };
    this.loadedPackages.set(pack, result);
    return result;
  }

  private resolveTypesPath(manifestText: string): string {
    try {
      const manifest = JSON.parse(manifestText) as {
        types?: string;
        typings?: string;
        main?: string;
        exports?: unknown;
      };
      return (
        manifest.types ??
        manifest.typings ??
        manifest.main?.replace(/\.js$/, ".d.ts") ??
        "index.d.ts"
      );
    } catch {
      return "index.d.ts";
    }
  }

  private async loadPackageDeclaration(specifier: string): Promise<void> {
    if (!isFeatureEnabled("autoTypings")) {
      return;
    }
    const pack = await this.resolvePackage(specifier);
    if (!pack) {
      return;
    }
    const registry = this.options.registry ?? "jsdelivr";
    const urlPack = `${pack.name}@${pack.version}`;
    if (this.requestedPackages.has(urlPack)) {
      return;
    }
    this.requestedPackages.add(urlPack);
    const declaration = await this.fetchText(typeFileUrl(urlPack, pack.types, registry));
    if (declaration) {
      this.declarations.set(pack.name, declaration);
      this.cache.set(`hedystia-autotypings:${pack.name}`, declaration);
      setSharedTypings(pack.name, declaration);
      this.options.onLoaded?.(pack.name, declaration);
      this.emitter.fire({ packageName: pack.name, source: declaration });
    }
    await Promise.all(
      pack.dependencies.map((dependency) => this.loadPackageDeclaration(dependency)),
    );
  }

  /** Scan current editor content for imports and load their declaration files. */
  async scan(): Promise<string[]> {
    if (this.disposed || !isFeatureEnabled("autoTypings")) {
      return [];
    }
    const allowed = this.options.onlySpecifiedPackages;
    const imports = extractImportPackages(this.model.getValue()).filter(
      (name) => !allowed || allowed.includes(name),
    );
    await Promise.all(
      imports.map((name) =>
        this.loadPackageDeclaration(name).catch((error: unknown) => this.reportError(error)),
      ),
    );
    return imports;
  }

  /** Get enqueued declaration files as a map of package name to .d.ts source. */
  getTypeSource(): Record<string, string> {
    return Object.fromEntries(this.declarations);
  }

  /** Get load status for current imports. */
  getLoadedPackages(): string[] {
    return Array.from(this.declarations.keys());
  }

  /** Add or replace declaration source manually. */
  addDeclaration(packageName: string, source: string): void {
    this.declarations.set(packageName, source);
    this.cache.set(`hedystia-autotypings:${packageName}`, source);
    setSharedTypings(packageName, source);
    this.emitter.fire({ packageName, source });
  }

  /** Load declarations saved in the cache. */
  async loadFromCache(): Promise<void> {
    for (const [key, value] of this.cache) {
      if (key.startsWith("hedystia-autotypings:")) {
        const name = key.slice("hedystia-autotypings:".length);
        this.declarations.set(name, value);
        this.requestedPackages.add(name);
      }
    }
  }

  dispose(): void {
    if (this.disposed) {
      return;
    }
    this.disposed = true;
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    this.subscription.dispose();
    this.declarations.clear();
    this.requestedPackages.clear();
    this.emitter.dispose();
    this.disposeEmitter.fire();
    this.disposeEmitter.dispose();
  }
}

export function createAutoTypings(
  model: AutoTypingsLikeModel,
  options: AutoTypingsOptions = {},
): AutoTypings | null {
  if (!isFeatureEnabled("autoTypings")) {
    return null;
  }
  return new AutoTypings(model, options);
}
