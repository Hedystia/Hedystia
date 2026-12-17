import { Position } from "../../core/position";
import { Range } from "../../core/range";
import { getEditorConfig, isFeatureEnabled, isJsonServiceEnabled } from "../../editor/config";
import type { TextModel } from "../../model/textModel";
import { type IMarkerData, MarkerSeverity } from "../../model/types";
import { languages } from "../index";
import type { CompletionItem, DocumentSymbol, Hover, TextEdit } from "../types";

function jsonServiceEnabled(
  setting: keyof ReturnType<typeof getEditorConfig>["languages"]["json"],
  feature?: string,
): boolean {
  if (!isJsonServiceEnabled()) {
    return false;
  }
  if (feature && !isFeatureEnabled(feature as never)) {
    return false;
  }
  return getEditorConfig().languages.json[setting] !== false;
}

function stripJsonc(text: string): string {
  let output = "";
  let inString = false;
  let escaped = false;
  for (let index = 0; index < text.length; index++) {
    const char = text[index]!;
    const next = text[index + 1];
    if (inString) {
      output += char;
      if (escaped) {
        escaped = false;
      } else if (char === "\\") {
        escaped = true;
      } else if (char === '"') {
        inString = false;
      }
      continue;
    }
    if (char === '"') {
      inString = true;
      output += char;
      continue;
    }
    if (char === "/" && next === "/") {
      while (index < text.length && text[index] !== "\n") {
        index++;
      }
      output += "\n";
      continue;
    }
    if (char === "/" && next === "*") {
      index += 2;
      while (index < text.length && !(text[index] === "*" && text[index + 1] === "/")) {
        index++;
      }
      index++;
      continue;
    }
    output += char;
  }
  return output.replace(/,(\s*[}\]])/g, "$1");
}

function parseJson(text: string, isJsonc: boolean): unknown {
  return JSON.parse(isJsonc ? stripJsonc(text) : text);
}

function jsonDiagnostics(model: TextModel, isJsonc = false): IMarkerData[] {
  const text = model.getValue();
  if (text.trim() === "") {
    return [];
  }
  try {
    parseJson(text, isJsonc);
    return [];
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const positionMatch = /position\s+(\d+)/i.exec(message);
    const lineColumnMatch = /line\s+(\d+)\s+column\s+(\d+)/i.exec(message);
    let position = model.getPositionAt(text.length);
    if (lineColumnMatch) {
      position = new Position(Number(lineColumnMatch[1]), Number(lineColumnMatch[2]));
    } else if (positionMatch) {
      position = model.getPositionAt(Number(positionMatch[1]));
    }
    return [
      {
        severity: MarkerSeverity.Error,
        message: `JSON: ${message}`,
        startLineNumber: position.lineNumber,
        startColumn: position.column,
        endLineNumber: position.lineNumber,
        endColumn: position.column + 1,
        source: "json",
        code: "invalid-json",
      },
    ];
  }
}

function collectKeys(text: string): string[] {
  const keys = new Set<string>();
  const pattern = /"([^"]+)"\s*:/g;
  let match = pattern.exec(text);
  while (match !== null) {
    if (match[1]) {
      keys.add(match[1]);
    }
    match = pattern.exec(text);
  }
  return Array.from(keys);
}

function valueType(value: unknown): string {
  if (value === null) {
    return "null";
  }
  if (Array.isArray(value)) {
    return "array";
  }
  return typeof value;
}

export function registerJsonServices(): { dispose(): void }[] {
  const disposables: Array<{ dispose(): void }> = [];
  for (const languageId of ["json", "jsonc"]) {
    const isJsonc = languageId === "jsonc";
    disposables.push(
      languages.registerDiagnosticsProvider(languageId, {
        provideDiagnostics(model: unknown) {
          if (!jsonServiceEnabled("validation", "diagnostics")) {
            return [];
          }
          return jsonDiagnostics(model as TextModel, isJsonc);
        },
      }),
      languages.registerCompletionItemProvider(languageId, {
        triggerCharacters: ['"', ":", ",", "{"],
        provideCompletionItems(model: unknown, position: Position) {
          if (!jsonServiceEnabled("completions", "suggest")) {
            return { suggestions: [] };
          }
          const textModel = model as TextModel;
          const word = textModel.getWordUntilPosition(position);
          const range = new Range(
            position.lineNumber,
            word.startColumn,
            position.lineNumber,
            position.column,
          );
          const text = textModel.getValue();
          const line = textModel.getLineContent(position.lineNumber);
          const beforeColumn = line.slice(0, Math.max(0, position.column - 1));
          const suggestions: CompletionItem[] = [];
          if (/:\s*$/.test(beforeColumn)) {
            const values: Array<{
              label: string;
              kind: number;
              detail: string;
              insertText: string;
            }> = [
              { label: "true", kind: 17, detail: "boolean", insertText: "true" },
              { label: "false", kind: 17, detail: "boolean", insertText: "false" },
              { label: "null", kind: 17, detail: "null", insertText: "null" },
              { label: '""', kind: 18, detail: "string", insertText: '""' },
              { label: "[]", kind: 18, detail: "array", insertText: "[]" },
              { label: "{}", kind: 18, detail: "object", insertText: "{}" },
            ];
            for (const item of values) {
              suggestions.push({ ...item, range });
            }
            return { suggestions };
          }
          for (const key of collectKeys(text)) {
            const quoted = `"${key}"`;
            if (word.word && !key.toLowerCase().startsWith(word.word.toLowerCase())) {
              continue;
            }
            suggestions.push({
              label: quoted,
              kind: 5,
              detail: "property key",
              insertText: quoted,
              range: new Range(
                position.lineNumber,
                position.column - (beforeColumn.endsWith('"') ? 0 : 0),
                position.lineNumber,
                position.column,
              ),
            });
          }
          return { suggestions };
        },
      }),
      languages.registerHoverProvider(languageId, {
        provideHover(model: unknown, position: Position): Hover | null {
          if (!jsonServiceEnabled("hover", "hover")) {
            return null;
          }
          const textModel = model as TextModel;
          const text = textModel.getValue();
          const offset = textModel.getOffsetAt(position);
          const lineStart = text.lastIndexOf("\n", offset - 1) + 1;
          let lineEnd = text.indexOf("\n", offset);
          if (lineEnd < 0) {
            lineEnd = text.length;
          }
          const line = text.slice(lineStart, lineEnd);
          const keyMatch = /"([^"]+)"\s*:\s*(.*?),?\s*$/.exec(line);
          if (!keyMatch) {
            return null;
          }
          const key = keyMatch[1]!;
          let value: unknown;
          try {
            value = JSON.parse(text);
            const parts = key.split(".");
            for (const part of parts) {
              if (
                value &&
                typeof value === "object" &&
                part in (value as Record<string, unknown>)
              ) {
                value = (value as Record<string, unknown>)[part];
              } else {
                value = undefined;
                break;
              }
            }
          } catch {
            value = undefined;
          }
          const preview = value === undefined ? keyMatch[2] : JSON.stringify(value);
          return {
            contents: [
              {
                value: `**"${key}"** \`${value === undefined ? "value" : valueType(value)}\`\n\n\`\`\`json\n${(preview ?? "").slice(0, 300)}\n\`\`\``,
              },
            ],
          };
        },
      }),
      languages.registerDocumentFormattingEditProvider(languageId, {
        provideDocumentFormattingEdits(model: unknown, options): TextEdit[] {
          if (!jsonServiceEnabled("format", "formatting")) {
            return [];
          }
          const textModel = model as TextModel;
          try {
            const parsed = parseJson(textModel.getValue(), isJsonc);
            const unit = options.insertSpaces ? " ".repeat(Math.max(1, options.tabSize)) : "\t";
            const formatted = JSON.stringify(parsed, null, unit);
            if (formatted === textModel.getValue()) {
              return [];
            }
            return [{ range: textModel.getFullModelRange(), text: formatted }];
          } catch {
            return [];
          }
        },
      }),
      languages.registerDocumentSymbolProvider(languageId, {
        provideDocumentSymbols(model: unknown): DocumentSymbol[] {
          if (!jsonServiceEnabled("documentSymbols")) {
            return [];
          }
          const textModel = model as TextModel;
          try {
            const parsed = parseJson(textModel.getValue(), isJsonc);
            if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
              return [];
            }
            const symbols: DocumentSymbol[] = [];
            const lines = textModel.getValue().split(/\r?\n/);
            for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
              const lineIndex = lines.findIndex((line) =>
                new RegExp(`"${key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"\\s*:`).test(line),
              );
              if (lineIndex < 0) {
                continue;
              }
              const column = lines[lineIndex]!.indexOf(`"${key}"`) + 1;
              const range = new Range(
                lineIndex + 1,
                column,
                lineIndex + 1,
                column + key.length + 2,
              );
              symbols.push({
                name: key,
                detail: valueType(value),
                kind: Array.isArray(value) ? 18 : value && typeof value === "object" ? 19 : 13,
                range,
                selectionRange: range,
              });
            }
            return symbols;
          } catch {
            return [];
          }
        },
      }),
    );
  }
  return disposables;
}
