import { Emitter } from "../core/events";
import type { ProviderKind } from "./types";

const providerStore = new Map<string, Map<string, unknown[]>>();
const providerChangeEmitter = new Emitter<{ kind: string; languageId: string }>();
export const onDidChangeProviders = providerChangeEmitter.event;

export function registerProvider<T>(
  kind: ProviderKind,
  languageId: string,
  provider: T,
): { dispose(): void } {
  let byLanguage = providerStore.get(kind);
  if (!byLanguage) {
    byLanguage = new Map();
    providerStore.set(kind, byLanguage);
  }
  let list = byLanguage.get(languageId);
  if (!list) {
    list = [];
    byLanguage.set(languageId, list);
  }
  list.push(provider);
  providerChangeEmitter.fire({ kind, languageId });
  return {
    dispose() {
      const current = providerStore.get(kind)?.get(languageId);
      if (!current) {
        return;
      }
      const index = current.indexOf(provider);
      if (index >= 0) {
        current.splice(index, 1);
        providerChangeEmitter.fire({ kind, languageId });
      }
    },
  };
}

export function getProviders<T>(kind: ProviderKind, languageId: string): T[] {
  return ((providerStore.get(kind)?.get(languageId) ?? []) as T[]).slice();
}

export function getAllProviders<T>(kind: ProviderKind): T[] {
  const result: T[] = [];
  for (const list of providerStore.get(kind)?.values() ?? []) {
    result.push(...(list as T[]));
  }
  return result;
}
