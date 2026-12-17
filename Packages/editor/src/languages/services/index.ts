import { registerCssServices } from "./css";
import { registerGenericServices } from "./generic";
import { registerHtmlServices } from "./html";
import { registerJsonServices } from "./json";
import { registerMarkdownServices } from "./markdown";
import { registerTypeScriptServices } from "./typescript";

let registeredDisposables: Array<{ dispose(): void }> | null = null;

/** Register all built-in language services. Providers read the live configuration on every request. */
export function registerBuiltinServices(): Array<{ dispose(): void }> {
  if (registeredDisposables) {
    return registeredDisposables;
  }
  registeredDisposables = [
    ...registerTypeScriptServices(),
    ...registerJsonServices(),
    ...registerCssServices(),
    ...registerHtmlServices(),
    ...registerMarkdownServices(),
    ...registerGenericServices(),
  ];
  return registeredDisposables;
}

export function disposeBuiltinServices(): void {
  if (!registeredDisposables) {
    return;
  }
  for (const disposable of registeredDisposables) {
    disposable.dispose();
  }
  registeredDisposables = null;
}
