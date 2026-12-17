import { Range } from "../../core/range";
import type { TextModel } from "../../model/textModel";
import { type IMarkerData, MarkerSeverity } from "../../model/types";

export function bracketDiagnostics(model: TextModel): IMarkerData[] {
  const text = model.getValue();
  const stack: Array<{ char: string; offset: number }> = [];
  const pairs: Record<string, string> = { ")": "(", "]": "[", "}": "{" };
  const openers: Record<string, string> = { "(": ")", "[": "]", "{": "}" };
  const markers: IMarkerData[] = [];
  type State = "code" | "single" | "double" | "template" | "line-comment" | "block-comment";
  let state: State = "code";
  for (let index = 0; index < text.length; index++) {
    const char = text[index]!;
    const next = text[index + 1];
    if (state === "line-comment") {
      if (char === "\n") {
        state = "code";
      }
      continue;
    }
    if (state === "block-comment") {
      if (char === "*" && next === "/") {
        state = "code";
        index++;
      }
      continue;
    }
    if (state === "single" || state === "double" || state === "template") {
      if (char === "\\") {
        index++;
        continue;
      }
      if (
        (state === "single" && char === "'") ||
        (state === "double" && char === '"') ||
        (state === "template" && char === "`")
      ) {
        state = "code";
      } else if (state !== "template" && char === "\n") {
        const position = model.getPositionAt(index);
        markers.push({
          severity: MarkerSeverity.Error,
          message: "Unterminated string literal.",
          startLineNumber: position.lineNumber,
          startColumn: position.column,
          endLineNumber: position.lineNumber,
          endColumn: position.column + 1,
          source: "syntax",
          code: "unterminated-string",
        });
        state = "code";
      }
      continue;
    }
    if (char === "/" && next === "/") {
      state = "line-comment";
      index++;
      continue;
    }
    if (char === "/" && next === "*") {
      state = "block-comment";
      index++;
      continue;
    }
    if (char === "'" || char === '"' || char === "`") {
      state = char === "'" ? "single" : char === '"' ? "double" : "template";
      continue;
    }
    if (openers[char]) {
      stack.push({ char, offset: index });
    } else if (pairs[char]) {
      const top = stack[stack.length - 1];
      if (!top || top.char !== pairs[char]) {
        const position = model.getPositionAt(index);
        markers.push({
          severity: MarkerSeverity.Error,
          message: `Unexpected closing bracket '${char}'.`,
          startLineNumber: position.lineNumber,
          startColumn: position.column,
          endLineNumber: position.lineNumber,
          endColumn: position.column + 1,
          source: "syntax",
          code: "unexpected-bracket",
        });
      } else {
        stack.pop();
      }
    }
  }
  if (state === "single" || state === "double" || state === "template") {
    const end = model.getPositionAt(text.length);
    markers.push({
      severity: MarkerSeverity.Error,
      message: "Unterminated string literal.",
      startLineNumber: end.lineNumber,
      startColumn: Math.max(1, end.column - 1),
      endLineNumber: end.lineNumber,
      endColumn: end.column,
      source: "syntax",
      code: "unterminated-string",
    });
  }
  for (const item of stack) {
    const position = model.getPositionAt(item.offset);
    markers.push({
      severity: MarkerSeverity.Error,
      message: `Expected closing '${openers[item.char]}' for '${item.char}'.`,
      startLineNumber: position.lineNumber,
      startColumn: position.column,
      endLineNumber: position.lineNumber,
      endColumn: position.column + 1,
      source: "syntax",
      code: "unclosed-bracket",
    });
  }
  return markers;
}

export function formatModelText(
  text: string,
  options: { tabSize: number; insertSpaces: boolean },
  useBraces = true,
): string {
  const unit = options.insertSpaces ? " ".repeat(Math.max(1, options.tabSize)) : "\t";
  const lines = text.split(/\r\n|\r|\n/);
  let depth = 0;
  const result: string[] = [];
  for (const raw of lines) {
    const trimmed = raw.trim();
    if (!trimmed) {
      result.push("");
      continue;
    }
    const leadingClose = /^[}\])]/.test(trimmed) ? 1 : 0;
    const level = Math.max(0, depth - leadingClose);
    result.push(`${unit.repeat(level)}${trimmed}`);
    if (useBraces) {
      const opens = (trimmed.match(/[{([]/g) ?? []).length;
      const closes = (trimmed.match(/[})\]]/g) ?? []).length;
      depth = Math.max(0, depth + opens - closes);
    }
  }
  return result.join("\n");
}

export function wordRange(model: TextModel, position: { lineNumber: number; column: number }) {
  const word = model.getWordAtPosition(position);
  if (!word) {
    return null;
  }
  return {
    word,
    startColumn: word.startColumn,
    endColumn: word.endColumn,
  };
}

export function locationFor(
  model: TextModel,
  lineNumber: number,
  startColumn: number,
  endColumn: number,
) {
  return {
    uri: model.uri,
    range: new Range(lineNumber, startColumn, lineNumber, endColumn),
  };
}
