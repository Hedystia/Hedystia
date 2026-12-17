import { Range } from "../core/range";
import { isFeatureEnabled, isLanguageEnabled } from "../editor/config";
import type { CodeAction, DocumentSymbol, FoldingRange, Hover } from "../languages/types";
import type { TextModel } from "../model/textModel";
import { MarkerSeverity } from "../model/types";

function enabled(languageId: string, feature?: string): boolean {
  if (!isLanguageEnabled(languageId)) {
    return false;
  }
  return !feature || isFeatureEnabled(feature as never);
}

const LANGUAGE_KEYWORDS: Record<string, Record<string, string>> = {
  python: {
    def: "Define a function.",
    class: "Define a class.",
    import: "Import a module.",
    from: "Import names from a module.",
    return: "Return a value from a function.",
    yield: "Yield a value from a generator.",
    async: "Declare an asynchronous function.",
    await: "Wait for an awaitable value.",
    lambda: "Create an anonymous function.",
    with: "Use a context manager.",
    try: "Start a block that handles exceptions.",
    except: "Handle an exception.",
    finally: "Run code after try and except blocks.",
    if: "Conditional branch.",
    elif: "Alternative conditional branch.",
    else: "Fallback branch.",
    for: "Iterate over a sequence.",
    while: "Repeat while the condition is true.",
    pass: "Do nothing.",
  },
  rust: {
    fn: "Define a function.",
    let: "Bind a variable.",
    mut: "Allow mutation of a binding.",
    struct: "Define a struct.",
    enum: "Define an enum.",
    trait: "Define a trait.",
    impl: "Implement methods for a type.",
    use: "Import paths into scope.",
    mod: "Define or load a module.",
    pub: "Make an item public.",
    match: "Match a value against patterns.",
    if: "Conditional branch.",
    loop: "Loop indefinitely or until break.",
    return: "Return a value.",
    async: "Declare an asynchronous block or function.",
    await: "Suspend until a future resolves.",
  },
  go: {
    func: "Define a function.",
    package: "Declare the package name.",
    import: "Import packages.",
    var: "Declare a variable.",
    const: "Declare a constant.",
    type: "Declare a type.",
    struct: "Define a struct type.",
    interface: "Define an interface type.",
    go: "Run a function concurrently.",
    defer: "Run a call when the function returns.",
    return: "Return from a function.",
    if: "Conditional branch.",
    for: "Loop.",
  },
  yaml: {
    true: "Boolean true literal.",
    false: "Boolean false literal.",
    null: "No value.",
  },
  toml: {
    true: "Boolean true literal.",
    false: "Boolean false literal.",
  },
  lua: {
    function: "Define a function.",
    local: "Declare a local variable.",
    if: "Conditional branch.",
    else: "Fallback branch.",
    elseif: "Alternative condition.",
    for: "Loop.",
    while: "Repeat while the condition is true.",
    return: "Return values.",
    end: "Close a block.",
    require: "Load a module.",
  },
};

export const GENERIC_SERVICE_LANGUAGES = [
  "python",
  "rust",
  "go",
  "yaml",
  "yml",
  "toml",
  "lua",
  "luau",
  "astro",
  "tsx",
] as const;

export interface GenericProviderResult {
  diagnostics: Array<{
    startLineNumber: number;
    startColumn: number;
    endLineNumber: number;
    endColumn: number;
    message: string;
    severity: number;
    code?: string;
  }>;
}

/** Lightweight diagnostics for the generic service languages. */
export function genericDiagnostics(
  model: TextModel,
  languageId: string,
): GenericProviderResult["diagnostics"] {
  const text = model.getValue();
  const diagnostics: GenericProviderResult["diagnostics"] = [];
  const stack: Array<{ char: string; offset: number }> = [];
  const pairs: Record<string, string> = { ")": "(", "]": "[", "}": "{" };
  let inString = false;
  let quote = "";
  let inComment = false;
  const lineComment =
    languageId === "python" ||
    languageId === "yaml" ||
    languageId === "yml" ||
    languageId === "toml" ||
    languageId === "lua" ||
    languageId === "luau";
  for (let index = 0; index < text.length; index++) {
    const char = text[index] ?? "";
    if (char === "\n") {
      inComment = false;
      if (quote !== "`" && quote !== '"""' && quote !== "'''") {
        inString = false;
        quote = "";
      }
      continue;
    }
    if (inComment) {
      continue;
    }
    if (inString) {
      if (char === "\\") {
        index++;
      } else if (char === quote) {
        inString = false;
        quote = "";
      }
      continue;
    }
    if (languageId === "python" && text.slice(index, index + 3) === '"""') {
      inString = true;
      quote = '"""';
      index += 2;
      continue;
    }
    if (char === '"' || char === "'" || char === "`") {
      inString = true;
      quote = char;
      continue;
    }
    if (lineComment && char === "#") {
      inComment = true;
      continue;
    }
    if (!lineComment && char === "/" && text[index + 1] === "/") {
      inComment = true;
      index++;
      continue;
    }
    if (char === "(" || char === "[" || char === "{") {
      stack.push({ char, offset: index });
    } else if (char === ")" || char === "]" || char === "}") {
      const expected = pairs[char];
      const last = stack.pop();
      if (!last || last.char !== expected) {
        const position = model.getPositionAt(index);
        diagnostics.push({
          startLineNumber: position.lineNumber,
          startColumn: position.column,
          endLineNumber: position.lineNumber,
          endColumn: position.column + 1,
          message: `Unmatched '${char}'.`,
          severity: MarkerSeverity.Error,
          code: "unmatched-bracket",
        });
      }
    }
  }
  for (const item of stack) {
    const position = model.getPositionAt(item.offset);
    diagnostics.push({
      startLineNumber: position.lineNumber,
      startColumn: position.column,
      endLineNumber: position.lineNumber,
      endColumn: position.column + 1,
      message: `Unclosed '${item.char}'.`,
      severity: MarkerSeverity.Error,
      code: "unclosed-bracket",
    });
  }
  return diagnostics;
}

export function genericFoldingRanges(model: TextModel, languageId: string): FoldingRange[] {
  const ranges: FoldingRange[] = [];
  const text = model.getValue();
  const lines = text.split(/\r\n|\r|\n/);
  const indentBased = languageId === "python" || languageId === "yaml" || languageId === "yml";
  if (indentBased) {
    const stack: Array<{ line: number; indent: number }> = [];
    lines.forEach((line, index) => {
      if (line.trim() === "" || line.trim().startsWith("#")) {
        return;
      }
      const indent = line.search(/\S/);
      while (stack.length > 0 && (stack[stack.length - 1]?.indent ?? 0) >= indent) {
        const top = stack.pop();
        if (top && index - top.line > 1) {
          ranges.push({ start: top.line + 1, end: index, kind: "region" });
        }
      }
      stack.push({ line: index + 1, indent });
    });
    while (stack.length > 0) {
      const top = stack.pop();
      if (top && lines.length - top.line > 1) {
        ranges.push({ start: top.line, end: lines.length, kind: "region" });
      }
    }
    return ranges;
  }
  const openPattern = /\{|\b(?:function|def|class|interface|struct|enum|impl|func)\b/;
  const stack: number[] = [];
  lines.forEach((line, index) => {
    const trimmed = line.trim();
    if (trimmed.startsWith("//") || trimmed.startsWith("#")) {
      return;
    }
    const opens = (line.match(/\{/g) ?? []).length;
    const closes = (line.match(/\}/g) ?? []).length;
    if (openPattern.test(line) && opens > 0) {
      stack.push(index + 1);
    }
    for (let count = 0; count < closes; count++) {
      const start = stack.pop();
      if (start !== undefined && index + 1 - start >= 1) {
        ranges.push({ start, end: index + 1, kind: "region" });
      }
    }
  });
  return ranges;
}

export function genericSymbols(model: TextModel, languageId: string): DocumentSymbol[] {
  const text = model.getValue();
  const symbols: DocumentSymbol[] = [];
  const patterns: Record<string, RegExp> = {
    python: /^(?:async\s+)?(def|class)\s+([A-Za-z_][\w]*)/gm,
    rust: /^(?:pub\s+)?(fn|struct|enum|trait|impl|mod|type|const|static)\s+([A-Za-z_][\w]*)/gm,
    go: /^(?:func|type|var|const)\s+(?:\([^)]*\)\s*)?([A-Za-z_][\w]*)|^func\s+([A-Za-z_][\w]*)/gm,
    yaml: /^([A-Za-z_][\w.-]*):/gm,
    yml: /^([A-Za-z_][\w.-]*):/gm,
    toml: /^\[([^\]]+)\]/gm,
    lua: /^(?:local\s+)?(function|local)?\s*([A-Za-z_][\w.]*)\s*[=(]/gm,
    luau: /^(?:local\s+)?(function|local)?\s*([A-Za-z_][\w.]*)\s*[=(]/gm,
    astro: /^---|^(?:const|function|class|interface|type)\s+([A-Za-z_$][\w$]*)/gm,
  };
  const pattern = patterns[languageId];
  if (!pattern) {
    return symbols;
  }
  let match = pattern.exec(text);
  while (match !== null) {
    const kindWord = match[1] ?? "";
    const name = languageId === "go" ? (match[2] ?? match[1]) : (match[2] ?? match[1]);
    if (name) {
      const start = model.getPositionAt(match.index);
      const end = model.getPositionAt(match.index + match[0].length);
      const kind =
        kindWord === "class" ||
        kindWord === "struct" ||
        kindWord === "impl" ||
        kindWord === "interface"
          ? 4
          : kindWord === "function" ||
              kindWord === "def" ||
              kindWord === "fn" ||
              kindWord === "func"
            ? 11
            : kindWord === "const" || kindWord === "static"
              ? 13
              : /^[A-Z]/.test(name)
                ? 4
                : 13;
      symbols.push({
        name,
        detail: kindWord,
        kind,
        range: new Range(start.lineNumber, start.column, end.lineNumber, end.column),
        selectionRange: new Range(
          start.lineNumber,
          start.column,
          start.lineNumber,
          start.column + name.length,
        ),
      });
    }
    match = pattern.exec(text);
  }
  return symbols;
}

export function genericHover(
  model: TextModel,
  languageId: string,
  lineNumber: number,
  column: number,
): Hover | null {
  if (!enabled(languageId, "hover")) {
    return null;
  }
  const word = model.getWordAtPosition({ lineNumber, column });
  if (!word) {
    return null;
  }
  const keywords = LANGUAGE_KEYWORDS[languageId] ?? {};
  if (keywords[word.word]) {
    return {
      contents: [{ value: `**${word.word}** — ${keywords[word.word]}` }],
      range: new Range(lineNumber, word.startColumn, lineNumber, word.endColumn),
    };
  }
  return {
    contents: [{ value: `\`${word.word}\`` }],
    range: new Range(lineNumber, word.startColumn, lineNumber, word.endColumn),
  };
}

export function genericCodeActions(model: TextModel, languageId: string): CodeAction[] {
  if (!enabled(languageId, "codeActions")) {
    return [];
  }
  const actions: CodeAction[] = [];
  const text = model.getValue();
  if (
    genericDiagnostics(model, languageId).some(
      (diagnostic) => diagnostic.code === "unclosed-bracket",
    )
  ) {
    actions.push({
      title: "Add missing closing bracket",
      kind: "quickfix",
      command: { id: "hedystia.editor.fixBrackets", title: "Fix brackets" },
      edit: {
        edits: [
          {
            resource: model.uri,
            textEdit: {
              range: new Range(
                model.getLineCount(),
                model.getLineMaxColumn(model.getLineCount()),
                model.getLineCount(),
                model.getLineMaxColumn(model.getLineCount()),
              ),
              text: "\n}",
            },
          },
        ],
      },
    });
  }
  if (/\s+$/m.test(text)) {
    actions.push({
      title: "Trim trailing whitespace",
      kind: "source.fixAll",
      edit: {
        edits: [
          {
            resource: model.uri,
            textEdit: {
              range: model.getFullModelRange(),
              text: text.replace(/[ \t]+$/gm, ""),
            },
          },
        ],
      },
    });
  }
  return actions;
}

export { enabled as genericServiceEnabled };
