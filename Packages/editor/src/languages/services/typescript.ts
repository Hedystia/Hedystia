import type { Position } from "../../core/position";
import { Range } from "../../core/range";
import { getEditorConfig, isFeatureEnabled, isTypeScriptServiceEnabled } from "../../editor/config";
import { getAutoTypingCompletions } from "../../features/autoTypings";
import type { TextModel } from "../../model/textModel";
import { languages } from "../index";
import type {
  CodeAction,
  CompletionItem,
  DocumentSymbol,
  Hover,
  Location,
  SignatureHelp,
  TextEdit,
} from "../types";
import { bracketDiagnostics, formatModelText, locationFor } from "./common";

const KEYWORDS: Record<string, string> = {
  abstract: "Modifier for classes and methods that must be implemented by subclasses.",
  async: "Marks a function that returns a Promise and can use await.",
  await: "Pauses async execution until a Promise settles.",
  break: "Exits the current loop or switch statement.",
  case: "Marks a branch in a switch statement.",
  catch: "Handles an error thrown inside a try block.",
  class: "Declares a class with a constructor, fields and methods.",
  const: "Declares a block-scoped constant binding.",
  continue: "Skips to the next iteration of the current loop.",
  default: "Default branch of a switch statement or default export.",
  delete: "Removes a property from an object.",
  do: "Runs a block repeatedly while a condition is true.",
  else: "Alternative branch of an if statement.",
  enum: "Declares a named set of constant values.",
  export: "Exports a declaration from the current module.",
  extends: "Inherits from a base class.",
  false: "Boolean false literal.",
  finally: "Runs after try/catch regardless of errors.",
  for: "Repeats a block using a loop header.",
  from: "Specifies the source module in an import or export.",
  function: "Declares a function.",
  if: "Runs a block when a condition is true.",
  implements: "Declares that a class implements an interface.",
  import: "Imports bindings from another module.",
  in: "Checks whether a property exists in an object or iterates keys.",
  instanceof: "Checks whether a value is an instance of a constructor.",
  interface: "Declares a named object shape.",
  let: "Declares a block-scoped mutable binding.",
  namespace: "Declares a named scope for declarations.",
  new: "Creates an instance of a class or constructor.",
  null: "Null literal that represents no object value.",
  private: "Restricts access to the declaring class.",
  protected: "Allows access from subclasses.",
  public: "Allows access from any scope.",
  readonly: "Prevents assignment after initialization.",
  return: "Returns a value from a function.",
  static: "Belongs to the class itself rather than instances.",
  super: "Refers to the parent class.",
  switch: "Selects a branch by matching a value.",
  this: "Refers to the current object or class instance.",
  throw: "Throws an error value.",
  true: "Boolean true literal.",
  try: "Starts a block whose errors can be caught.",
  type: "Declares a type alias.",
  typeof: "Returns the runtime type of a value as a string.",
  undefined: "Represents a missing value.",
  var: "Declares a function-scoped mutable binding.",
  void: "Represents the absence of a return value.",
  while: "Repeats a block while a condition is true.",
  with: "Extends the scope chain for a statement.",
  yield: "Pauses and resumes a generator function.",
  as: "Asserts or aliases a type.",
  satisfies: "Validates that an expression matches a type.",
  declare: "Declares an ambient value or type.",
  keyof: "Produces the union of property names of a type.",
};

const BUILTINS: Record<string, { kind: number; detail: string; documentation: string }> = {
  console: { kind: 8, detail: "Console", documentation: "Browser and Node console for logging." },
  Math: {
    kind: 8,
    detail: "Math",
    documentation: "Built-in object with mathematical constants and functions.",
  },
  JSON: { kind: 8, detail: "JSON", documentation: "JSON parsing and serialization helpers." },
  array: { kind: 1, detail: "<T[]>(length?: number) => T[]", documentation: "Creates an array." },
  Array: { kind: 5, detail: "Array<T>", documentation: "Creates or checks an array." },
  Object: { kind: 5, detail: "Object", documentation: "Base object constructor and helpers." },
  String: { kind: 5, detail: "String", documentation: "String constructor and helpers." },
  Number: { kind: 5, detail: "Number", documentation: "Number constructor and helpers." },
  Boolean: { kind: 5, detail: "Boolean", documentation: "Boolean constructor." },
  Promise: { kind: 5, detail: "Promise<T>", documentation: "Represents an asynchronous result." },
  Map: { kind: 5, detail: "Map<K, V>", documentation: "Key-value collection." },
  Set: { kind: 5, detail: "Set<T>", documentation: "Collection of unique values." },
  Date: { kind: 5, detail: "Date", documentation: "Date and time values." },
  RegExp: { kind: 5, detail: "RegExp", documentation: "Regular expression object." },
  Error: { kind: 5, detail: "Error", documentation: "Base error object." },
  fetch: {
    kind: 1,
    detail: "(input: RequestInfo, init?: RequestInit) => Promise<Response>",
    documentation: "Makes an HTTP request.",
  },
  setTimeout: {
    kind: 1,
    detail: "(handler: Function, timeout?: number) => number",
    documentation: "Runs a callback after a delay.",
  },
  setInterval: {
    kind: 1,
    detail: "(handler: Function, timeout?: number) => number",
    documentation: "Runs a callback repeatedly.",
  },
  clearTimeout: { kind: 1, detail: "(id?: number) => void", documentation: "Cancels a timeout." },
  clearInterval: {
    kind: 1,
    detail: "(id?: number) => void",
    documentation: "Cancels an interval.",
  },
  parseInt: {
    kind: 1,
    detail: "(string: string, radix?: number) => number",
    documentation: "Parses an integer.",
  },
  parseFloat: {
    kind: 1,
    detail: "(string: string) => number",
    documentation: "Parses a floating-point number.",
  },
  isNaN: { kind: 1, detail: "(number: number) => boolean", documentation: "Checks for NaN." },
  require: { kind: 1, detail: "(id: string) => any", documentation: "Loads a CommonJS module." },
  process: { kind: 8, detail: "NodeJS.Process", documentation: "Node process object." },
};

const TYPE_KEYWORDS = [
  "string",
  "number",
  "boolean",
  "any",
  "unknown",
  "never",
  "void",
  "object",
  "bigint",
  "symbol",
];
const snippet = (value: string) => value.replaceAll("~", "$");

const SNIPPETS: Array<{ label: string; insertText: string; detail: string }> = [
  { label: "log", insertText: snippet("console.log(~{1:value});"), detail: "console.log" },
  {
    label: "function",
    insertText: snippet("function ~{1:name}(~{2:params}) {\n  ~{3}\n}"),
    detail: "Function declaration",
  },
  { label: "if", insertText: snippet("if (~{1:condition}) {\n  ~{2}\n}"), detail: "If statement" },
  {
    label: "for",
    insertText: snippet("for (let ~{1:i} = 0; ~{1:i} < ~{2:length}; ~{1:i}++) {\n  ~{3}\n}"),
    detail: "For loop",
  },
  {
    label: "foreach",
    insertText: snippet("~{1:items}.forEach((~{2:item}) => {\n  ~{3}\n});"),
    detail: "forEach loop",
  },
  {
    label: "try",
    insertText: snippet("try {\n  ~{1}\n} catch (~{2:error}) {\n  ~{3}\n}"),
    detail: "Try/catch block",
  },
  {
    label: "class",
    insertText: snippet("class ~{1:Name} {\n  ~{2}\n}"),
    detail: "Class declaration",
  },
  {
    label: "interface",
    insertText: snippet("interface ~{1:Name} {\n  ~{2}\n}"),
    detail: "Interface declaration",
  },
];

const propertyCompletions: Record<
  string,
  Array<{ label: string; insertText: string; detail: string }>
> = {
  string: [
    "length",
    "charAt",
    "charCodeAt",
    "concat",
    "includes",
    "endsWith",
    "startsWith",
    "indexOf",
    "lastIndexOf",
    "slice",
    "split",
    "replace",
    "replaceAll",
    "toLowerCase",
    "toUpperCase",
    "trim",
    "padStart",
    "padEnd",
    "repeat",
    "match",
    "search",
    "substring",
  ].map((name) => ({ label: name, insertText: name, detail: "string" })),
  array: [
    "length",
    "push",
    "pop",
    "shift",
    "unshift",
    "slice",
    "splice",
    "map",
    "filter",
    "reduce",
    "forEach",
    "find",
    "findIndex",
    "includes",
    "indexOf",
    "join",
    "sort",
    "reverse",
    "some",
    "every",
    "flat",
    "flatMap",
    "at",
  ].map((name) => ({ label: name, insertText: name, detail: "array" })),
  object: [
    "hasOwnProperty",
    "toString",
    "valueOf",
    "keys",
    "values",
    "entries",
    "assign",
    "freeze",
    "create",
  ].map((name) => ({ label: name, insertText: name, detail: "object" })),
  promise: ["then", "catch", "finally"].map((name) => ({
    label: name,
    insertText: name,
    detail: "Promise",
  })),
};

function isTypeScriptLike(languageId: string): boolean {
  return (
    languageId === "javascript" ||
    languageId === "typescript" ||
    languageId === "jsx" ||
    languageId === "tsx"
  );
}

function serviceEnabled(languageId: string): boolean {
  return (
    isTypeScriptLike(languageId) && isTypeScriptServiceEnabled() && isFeatureEnabled("suggest")
  );
}

function providerEnabled<
  T extends keyof ReturnType<typeof getEditorConfig>["languages"]["typescript"],
>(setting: T, feature?: string): boolean {
  if (!isTypeScriptServiceEnabled()) {
    return false;
  }
  if (feature && !isFeatureEnabled(feature as never)) {
    return false;
  }
  return getEditorConfig().languages.typescript[setting] !== false;
}

function collectIdentifiers(model: TextModel): string[] {
  const text = model.getValue();
  const names = new Set<string>();
  const pattern =
    /\b(?:const|let|var|function|class|interface|type|enum|namespace)\s+([A-Za-z_$][\w$]*)/g;
  let match = pattern.exec(text);
  while (match !== null) {
    if (match[1]) {
      names.add(match[1]);
    }
    match = pattern.exec(text);
  }
  return Array.from(names);
}

function previousNonWhitespace(text: string, offset: number): string {
  let index = offset - 1;
  while (index >= 0 && /\s/.test(text[index] ?? "")) {
    index--;
  }
  return index >= 0 ? (text[index] ?? "") : "";
}

function tokenBefore(text: string, offset: number): string {
  let index = offset - 1;
  while (index >= 0 && /[A-Za-z0-9_$]/.test(text[index] ?? "")) {
    index--;
  }
  return text.slice(index + 1, offset);
}

function guessObjectTypeBeforeDot(text: string, dotOffset: number): string {
  const before = text.slice(0, dotOffset);
  const token = tokenBefore(text, dotOffset);
  if (token === "Math") {
    return "Math";
  }
  if (token === "JSON") {
    return "JSON";
  }
  if (/["'`]/.test(before.trimEnd().slice(-1))) {
    return "string";
  }
  if (/[[][^\]]*\]\s*$/.test(before.trimEnd())) {
    return "array";
  }
  if (/\b(?:const|let|var)\s+[A-Za-z_$][\w$]*\s*=\s*new\s+Promise/.test(before.slice(-200))) {
    return "promise";
  }
  return "property";
}

function wordAtLineColumn(model: TextModel, position: Position) {
  return model.getWordAtPosition(position);
}

function _colToOffset(line: string, column: number): number {
  return Math.max(0, Math.min(line.length, column - 1));
}

export function registerTypeScriptServices(): { dispose(): void }[] {
  const disposables: Array<{ dispose(): void }> = [];
  const languageIds = ["javascript", "typescript", "jsx", "tsx"];

  for (const languageId of languageIds) {
    disposables.push(
      languages.registerCompletionItemProvider(languageId, {
        triggerCharacters: [".", '"', "'", "`", "/", "@", "<", "#"],
        provideCompletionItems(model: unknown, position: Position) {
          if (!serviceEnabled(languageId) || !providerEnabled("completions")) {
            return { suggestions: [] };
          }
          const textModel = model as TextModel;
          const offset = textModel.getOffsetAt(position);
          const text = textModel.getValue();
          const word = textModel.getWordUntilPosition(position);
          const prefix = word.word.toLowerCase();
          const suggestions: CompletionItem[] = [];
          const range = new Range(
            position.lineNumber,
            word.startColumn,
            position.lineNumber,
            position.column,
          );

          if (previousNonWhitespace(text, offset) === ".") {
            const type = guessObjectTypeBeforeDot(text, offset - 1);
            const items = propertyCompletions[type] ?? propertyCompletions.object ?? [];
            for (const item of items) {
              if (!prefix || item.label.toLowerCase().startsWith(prefix)) {
                suggestions.push({
                  label: item.label,
                  kind: 0,
                  detail: item.detail,
                  insertText: item.insertText,
                  filterText: item.label,
                  range,
                });
              }
            }
            const special: Record<
              string,
              Array<{ label: string; kind: number; detail: string; insertText: string }>
            > = {
              Math: [
                { label: "PI", kind: 14, detail: "number", insertText: "PI" },
                { label: "E", kind: 14, detail: "number", insertText: "E" },
                {
                  label: "max",
                  kind: 1,
                  detail: "(...values: number[]) => number",
                  insertText: "max",
                },
                {
                  label: "min",
                  kind: 1,
                  detail: "(...values: number[]) => number",
                  insertText: "min",
                },
                { label: "floor", kind: 1, detail: "(x: number) => number", insertText: "floor" },
                { label: "ceil", kind: 1, detail: "(x: number) => number", insertText: "ceil" },
                { label: "round", kind: 1, detail: "(x: number) => number", insertText: "round" },
                { label: "random", kind: 1, detail: "() => number", insertText: "random" },
                { label: "sqrt", kind: 1, detail: "(x: number) => number", insertText: "sqrt" },
                {
                  label: "pow",
                  kind: 1,
                  detail: "(x: number, y: number) => number",
                  insertText: "pow",
                },
                { label: "abs", kind: 1, detail: "(x: number) => number", insertText: "abs" },
              ],
              JSON: [
                { label: "parse", kind: 1, detail: "(text: string) => any", insertText: "parse" },
                {
                  label: "stringify",
                  kind: 1,
                  detail: "(value: any, null, space?: number) => string",
                  insertText: "stringify",
                },
              ],
            };
            for (const item of special[type] ?? []) {
              if (!prefix || item.label.toLowerCase().startsWith(prefix)) {
                suggestions.push({ ...item, range });
              }
            }
            return { suggestions };
          }

          for (const name of collectIdentifiers(textModel)) {
            if (prefix && !name.toLowerCase().startsWith(prefix)) {
              continue;
            }
            suggestions.push({
              label: name,
              kind: 6,
              detail: "local identifier",
              insertText: name,
              sortText: `0${name}`,
              range,
            });
          }
          for (const [name, kind] of Object.entries(KEYWORDS)) {
            if (prefix && !name.toLowerCase().startsWith(prefix)) {
              continue;
            }
            suggestions.push({
              label: name,
              kind: 17,
              detail: "keyword",
              documentation: kind,
              insertText: name,
              sortText: `1${name}`,
              range,
            });
          }
          for (const name of TYPE_KEYWORDS) {
            if (prefix && !name.toLowerCase().startsWith(prefix)) {
              continue;
            }
            suggestions.push({
              label: name,
              kind: 24,
              detail: "type",
              insertText: name,
              sortText: `1${name}`,
              range,
            });
          }
          for (const [name, info] of Object.entries(BUILTINS)) {
            if (prefix && !name.toLowerCase().startsWith(prefix)) {
              continue;
            }
            suggestions.push({
              label: name,
              kind: info.kind,
              detail: info.detail,
              documentation: info.documentation,
              insertText: name,
              sortText: `2${name}`,
              range,
            });
          }
          if (isFeatureEnabled("autoTypings")) {
            for (const typing of getAutoTypingCompletions()) {
              if (prefix && !typing.name.toLowerCase().startsWith(prefix)) {
                continue;
              }
              suggestions.push({
                label: typing.name,
                kind: 5,
                detail: typing.packageName || "typed package",
                documentation: `\`\`\`ts\n${typing.signature}\n\`\`\``,
                insertText: typing.name,
                sortText: `0${typing.name}`,
                range,
              });
            }
          }
          if (getEditorConfig().languages.typescript.snippets !== false) {
            for (const snippet of SNIPPETS) {
              if (prefix && !snippet.label.toLowerCase().startsWith(prefix)) {
                continue;
              }
              suggestions.push({
                label: snippet.label,
                kind: 27,
                detail: snippet.detail,
                insertText: snippet.insertText,
                sortText: `3${snippet.label}`,
                range,
              });
            }
          }
          return { suggestions };
        },
      }),
      languages.registerHoverProvider(languageId, {
        provideHover(model: unknown, position: Position): Hover | null {
          if (!providerEnabled("hover", "hover")) {
            return null;
          }
          const textModel = model as TextModel;
          const word = wordAtLineColumn(textModel, position);
          if (!word) {
            return null;
          }
          const range = new Range(
            position.lineNumber,
            word.startColumn,
            position.lineNumber,
            word.endColumn,
          );
          if (KEYWORDS[word.word]) {
            return { contents: [{ value: `**${word.word}** — ${KEYWORDS[word.word]}` }], range };
          }
          if (isFeatureEnabled("autoTypings")) {
            const typing = getAutoTypingCompletions().find((item) => item.name === word.word);
            if (typing) {
              return {
                contents: [{ value: `\`\`\`ts\n${typing.signature}\n\`\`\`` }],
                range,
              };
            }
          }
          const builtin = BUILTINS[word.word];
          if (builtin) {
            return {
              contents: [
                { value: `**${word.word}** \`${builtin.detail}\`\n\n${builtin.documentation}` },
              ],
              range,
            };
          }
          const text = textModel.getValue();
          const declaration = new RegExp(
            `\\b(?:const|let|var|function|class|interface|type|enum)\\s+${word.word}\\b[^\\n]*`,
          ).exec(text);
          if (declaration) {
            return {
              contents: [{ value: `\`\`\`ts\n${declaration[0].trim()}\n\`\`\`` }],
              range,
            };
          }
          return { contents: [{ value: `\`${word.word}\`` }], range };
        },
      }),
      languages.registerDocumentFormattingEditProvider(languageId, {
        provideDocumentFormattingEdits(model: unknown, options): TextEdit[] {
          if (!providerEnabled("format", "formatting")) {
            return [];
          }
          const textModel = model as TextModel;
          const formatted = formatModelText(textModel.getValue(), options, true);
          if (formatted === textModel.getValue()) {
            return [];
          }
          return [{ range: textModel.getFullModelRange(), text: formatted }];
        },
      }),
      languages.registerDocumentSymbolProvider(languageId, {
        provideDocumentSymbols(model: unknown): DocumentSymbol[] {
          if (!providerEnabled("documentSymbols")) {
            return [];
          }
          const textModel = model as TextModel;
          const symbols: DocumentSymbol[] = [];
          const pattern =
            /\b(class|interface|type|enum|function|namespace|const|let|var)\s+([A-Za-z_$][\w$]*)/g;
          const text = textModel.getValue();
          let match = pattern.exec(text);
          while (match !== null) {
            const kindWord = match[1]!;
            const name = match[2]!;
            const start = textModel.getPositionAt(match.index);
            const end = textModel.getPositionAt(match.index + match[0].length);
            const kind =
              kindWord === "class"
                ? 4
                : kindWord === "interface"
                  ? 10
                  : kindWord === "type"
                    ? 25
                    : kindWord === "enum"
                      ? 9
                      : kindWord === "function"
                        ? 11
                        : kindWord === "namespace"
                          ? 2
                          : 13;
            const range = new Range(start.lineNumber, start.column, end.lineNumber, end.column);
            symbols.push({
              name,
              detail: kindWord,
              kind,
              range,
              selectionRange: new Range(
                start.lineNumber,
                end.column - name.length,
                start.lineNumber,
                end.column,
              ),
            });
            match = pattern.exec(text);
          }
          return symbols;
        },
      }),
      languages.registerDefinitionProvider(languageId, {
        provideDefinition(model: unknown, position: Position): Location | null {
          if (!providerEnabled("definitions", "goToDefinition")) {
            return null;
          }
          const textModel = model as TextModel;
          const word = wordAtLineColumn(textModel, position);
          if (!word) {
            return null;
          }
          const text = textModel.getValue();
          const pattern = new RegExp(
            `\\b(?:const|let|var|function|class|interface|type|enum)\\s+${word.word}\\b`,
          );
          const match = pattern.exec(text);
          if (match) {
            const start = textModel.getPositionAt(match.index);
            return locationFor(
              textModel,
              start.lineNumber,
              start.column,
              start.column + match[0].length,
            );
          }
          return null;
        },
      }),
      languages.registerReferenceProvider(languageId, {
        provideReferences(model: unknown, position: Position) {
          if (!providerEnabled("references", "findReferences")) {
            return [];
          }
          const textModel = model as TextModel;
          const word = wordAtLineColumn(textModel, position);
          if (!word) {
            return [];
          }
          return textModel
            .findMatches(word.word, null, false, true, null, false, 1000)
            .map((match) => {
              const range = Range.lift(match.range);
              return locationFor(
                textModel,
                range.startLineNumber,
                range.startColumn,
                range.endColumn,
              );
            });
        },
      }),
      languages.registerRenameProvider(languageId, {
        provideRenameEdits(model: unknown, position: Position, newName: string) {
          if (!providerEnabled("rename", "rename")) {
            return { edits: [] };
          }
          const textModel = model as TextModel;
          const word = wordAtLineColumn(textModel, position);
          if (!word) {
            return { edits: [] };
          }
          const matches = textModel.findMatches(word.word, null, false, true, null, false, 5000);
          return {
            edits: matches.map((match) => ({
              resource: textModel.uri,
              textEdit: { range: Range.lift(match.range), text: newName },
            })),
          };
        },
      }),
      languages.registerSignatureHelpProvider(languageId, {
        provideSignatureHelp(model: unknown, position: Position): SignatureHelp | null {
          if (!providerEnabled("signatureHelp", "parameterHints")) {
            return null;
          }
          const textModel = model as TextModel;
          const text = textModel.getValue();
          const offset = textModel.getOffsetAt(position);
          let depth = 0;
          let openIndex = -1;
          for (let index = offset - 1; index >= 0; index--) {
            const char = text[index];
            if (char === ")") {
              depth++;
            } else if (char === "(") {
              if (depth === 0) {
                openIndex = index;
                break;
              }
              depth--;
            }
          }
          if (openIndex < 0) {
            return null;
          }
          const before = text.slice(Math.max(0, openIndex - 80), openIndex);
          const nameMatch = /([A-Za-z_$][\w$]*)\s*$/.exec(before);
          const callName = nameMatch?.[1] ?? "call";
          const between = text.slice(openIndex + 1, offset);
          let activeParameter = 0;
          let parenDepth = 0;
          let bracketDepth = 0;
          let braceDepth = 0;
          for (const char of between) {
            if (char === "(") {
              parenDepth++;
            } else if (char === ")") {
              parenDepth--;
            } else if (char === "[") {
              bracketDepth++;
            } else if (char === "]") {
              bracketDepth--;
            } else if (char === "{") {
              braceDepth++;
            } else if (char === "}") {
              braceDepth--;
            } else if (char === "," && parenDepth === 0 && bracketDepth === 0 && braceDepth === 0) {
              activeParameter++;
            }
          }
          const declaration = new RegExp(`function\\s+${callName}\\s*\\(([^)]*)\\)`).exec(text);
          const parameters = declaration?.[1]
            ? declaration[1].split(",").map((part) => ({ label: part.trim() }))
            : [{ label: "value: any" }];
          return {
            signatures: [
              {
                label: `${callName}(${parameters.map((parameter) => parameter.label).join(", ")})`,
                parameters,
              },
            ],
            activeSignature: 0,
            activeParameter: Math.min(activeParameter, Math.max(0, parameters.length - 1)),
          };
        },
      }),
      languages.registerCodeActionsProvider(languageId, {
        provideCodeActions(model: unknown, _range, context): CodeAction[] {
          if (!providerEnabled("codeActions", "codeActions")) {
            return [];
          }
          const textModel = model as TextModel;
          const actions: CodeAction[] = [];
          const markers =
            (
              context as {
                markers?: Array<{ code?: string | { value: string }; startLineNumber: number }>;
              }
            ).markers ?? [];
          for (const marker of markers) {
            const code = typeof marker.code === "string" ? marker.code : marker.code?.value;
            if (code === "unclosed-bracket") {
              actions.push({
                title: "Format document to re-indent code",
                kind: "source.fixAll",
                edit: {
                  edits: [
                    {
                      resource: textModel.uri,
                      textEdit: {
                        range: textModel.getFullModelRange(),
                        text: formatModelText(
                          textModel.getValue(),
                          { tabSize: 2, insertSpaces: true },
                          true,
                        ),
                      },
                    },
                  ],
                },
              });
            }
          }
          return actions;
        },
      }),
      languages.registerDiagnosticsProvider(languageId, {
        provideDiagnostics(model: unknown) {
          if (!providerEnabled("diagnostics", "diagnostics")) {
            return [];
          }
          const textModel = model as TextModel;
          const markers = bracketDiagnostics(textModel);
          const limit = getEditorConfig().languages.typescript.maxDiagnostics ?? 200;
          return markers.slice(0, limit);
        },
      }),
    );
  }
  return disposables;
}
