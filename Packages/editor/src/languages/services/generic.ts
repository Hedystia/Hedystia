import type { Position } from "../../core/position";
import type { Range } from "../../core/range";
import { isFeatureEnabled, isLanguageEnabled } from "../../editor/config";
import {
  GENERIC_SERVICE_LANGUAGES,
  genericCodeActions,
  genericDiagnostics,
  genericFoldingRanges,
  genericHover,
  genericSymbols,
} from "../../features/genericLanguages";
import type { TextModel } from "../../model/textModel";
import { languages } from "../index";

function enabled(languageId: string): boolean {
  return isLanguageEnabled(languageId);
}

function providerEnabled(feature: string): boolean {
  return isFeatureEnabled(feature as never);
}

/** Register lightweight diagnostics, hover, symbols, folding and code actions. */
export function registerGenericServices(): { dispose(): void }[] {
  const disposables: Array<{ dispose(): void }> = [];
  for (const languageId of GENERIC_SERVICE_LANGUAGES) {
    if (languageId === "yml") {
      continue;
    }
    disposables.push(
      languages.registerDiagnosticsProvider(languageId, {
        provideDiagnostics(model: unknown) {
          if (!enabled(languageId) || !providerEnabled("diagnostics")) {
            return [];
          }
          return genericDiagnostics(model as TextModel, languageId) as never;
        },
      }),
      languages.registerHoverProvider(languageId, {
        provideHover(model: unknown, position: Position) {
          if (!enabled(languageId) || !providerEnabled("hover")) {
            return null;
          }
          return genericHover(
            model as TextModel,
            languageId,
            position.lineNumber,
            position.column,
          ) as never;
        },
      }),
      languages.registerDocumentSymbolProvider(languageId, {
        provideDocumentSymbols(model: unknown) {
          if (!enabled(languageId)) {
            return [];
          }
          return genericSymbols(model as TextModel, languageId) as never;
        },
      }),
      languages.registerFoldingRangeProvider(languageId, {
        provideFoldingRanges(model: unknown) {
          if (!enabled(languageId) || !providerEnabled("folding")) {
            return [];
          }
          return genericFoldingRanges(model as TextModel, languageId) as never;
        },
      }),
      languages.registerCodeActionsProvider(languageId, {
        provideCodeActions(model: unknown, _range: Range) {
          if (!enabled(languageId) || !providerEnabled("codeActions")) {
            return [];
          }
          return genericCodeActions(model as TextModel, languageId) as never;
        },
      }),
    );
  }
  return disposables;
}
