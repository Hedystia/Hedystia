import {
  configureEditor,
  editor,
  languages,
  Position,
  resetEditorConfig,
  TextModel,
  Uri,
} from "@hedystia/editor";
import { afterEach, describe, expect, it } from "vitest";

afterEach(() => {
  resetEditorConfig();
});

describe("Built-in languages", () => {
  it("registers all built-in languages and tokenizes them", () => {
    const ids = languages.getLanguages().map((language) => language.id);
    expect(ids.length).toBeGreaterThanOrEqual(44);
    for (const expected of [
      "javascript",
      "typescript",
      "json",
      "html",
      "css",
      "markdown",
      "python",
      "rust",
      "php",
      "ruby",
      "kotlin",
      "swift",
      "scala",
      "dart",
      "lua",
      "luau",
      "dockerfile",
      "toml",
      "yml",
      "yaml",
      "jsonc",
      "astro",
      "tsx",
      "graphql",
      "vue",
      "svelte",
      "latex",
      "plaintext",
    ]) {
      expect(ids).toContain(expected);
    }
    for (const id of ids) {
      const tokens = languages.tokenize("const value = 1; // note\nfunction run() {}", id);
      expect(Array.isArray(tokens)).toBe(true);
      expect(tokens.length).toBeGreaterThan(0);
      for (const token of tokens) {
        expect(typeof token.type).toBe("string");
        expect(token.offset).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it("maps file extensions to language ids", () => {
    expect(languages.languageIdForFile("main.ts")).toBe("typescript");
    expect(languages.languageIdForFile("main.js")).toBe("javascript");
    expect(languages.languageIdForFile("index.php")).toBe("php");
    expect(languages.languageIdForFile("Dockerfile")).toBe("dockerfile");
    expect(languages.languageIdForFile("main.py")).toBe("python");
    expect(languages.languageIdForFile("main.rs")).toBe("rust");
    expect(languages.languageIdForFile("Cargo.toml")).toBe("toml");
    expect(languages.languageIdForFile("config.yml")).toBe("yml");
    expect(languages.languageIdForFile("tsconfig.jsonc")).toBe("jsonc");
    expect(languages.languageIdForFile("init.lua")).toBe("lua");
    expect(languages.languageIdForFile("init.luau")).toBe("luau");
    expect(languages.languageIdForFile("App.astro")).toBe("astro");
    expect(languages.languageIdForFile("App.tsx")).toBe("tsx");
    expect(languages.languageIdForFile("unknown.unknown")).toBe("plaintext");
  });

  it("tokenizes the requested languages", () => {
    const cases: Array<[string, string, string]> = [
      ["python", "def run():\n  return True", "keyword"],
      ["rust", "fn main() { let x = 1; }", "keyword"],
      ["toml", '[package]\nname = "demo"\nversion = 0.1', "key"],
      ["yml", "name: demo\nenabled: true", "key"],
      ["jsonc", '{\n  // comment\n  "name": "demo",\n}', "comment"],
      ["lua", "local function run() return true end", "keyword"],
      ["luau", "export type User = { name: string }\nlocal x = 1", "keyword"],
      ["astro", '---\nconst title = "Hi";\n---\n<h1>{title}</h1>', "delimiter"],
      ["tsx", 'const App = () => <div className="x">Hi</div>;', "keyword"],
    ];
    for (const [languageId, sample, expectedToken] of cases) {
      const tokens = languages.tokenize(sample, languageId);
      expect(tokens.length).toBeGreaterThan(0);
      expect(tokens.some((token) => token.type.startsWith(expectedToken))).toBe(true);
    }
  });

  it("registers custom languages and tokens providers", () => {
    const disposable = languages.register({
      id: "custom-lang",
      extensions: [".custom"],
      aliases: ["Custom"],
    });
    expect(languages.getLanguage("custom-lang")?.id).toBe("custom-lang");
    expect(languages.languageIdForFile("file.custom")).toBe("custom-lang");
    const tokensDisposable = languages.setMonarchTokensProvider("custom-lang", {
      keywords: ["let"],
      tokenizer: {
        root: [
          [/let/, "keyword"],
          [/\d+/, "number"],
          [/[a-zA-Z_]\w*/, "identifier"],
          [/\s+/, "white"],
        ],
      },
    });
    const tokens = languages.tokenize("let value = 42", "custom-lang");
    expect(tokens.some((token) => token.type.startsWith("keyword"))).toBe(true);
    expect(tokens.some((token) => token.type.startsWith("number"))).toBe(true);
    tokensDisposable.dispose();
    disposable.dispose();
    expect(languages.getLanguage("custom-lang")).toBeUndefined();
  });

  it("applies language enable and disable configuration", () => {
    expect(languages.getLanguage("typescript")).toBeDefined();
    configureEditor({ languages: { disabled: ["typescript"] } });
    expect(languages.getLanguage("typescript")).toBeUndefined();
    expect(languages.languageIdForFile("main.ts")).toBe("plaintext");
    expect(
      languages.tokenize("const x = 1;", "typescript").every((token) => token.type === ""),
    ).toBe(true);
    configureEditor({ languages: { enabled: false } });
    expect(languages.getLanguage("javascript")).toBeUndefined();
    resetEditorConfig();
    expect(languages.getLanguage("typescript")).toBeDefined();
  });
});

describe("Built-in language services", () => {
  it("provides TypeScript completions, hover, symbols, rename and signature help", async () => {
    const model = new TextModel(
      "function greet(name) {\n  return name;\n}\nconst x = greet(1);",
      "typescript",
    );
    const completion = editor.getProvidersForLanguage("completion", "typescript")[0]!;
    const completionResult = await completion.provideCompletionItems(
      model,
      new Position(4, 7),
      { triggerKind: 0 },
      {},
    );
    expect(completionResult.suggestions.length).toBeGreaterThan(0);
    expect(
      completionResult.suggestions.some((item: { label: string | { label: string } }) =>
        String(typeof item.label === "string" ? item.label : item.label.label).includes("greet"),
      ),
    ).toBe(true);

    const hover = editor.getProvidersForLanguage("hover", "typescript")[0]!;
    expect(await hover.provideHover(model, new Position(4, 11), {})).not.toBeNull();

    const symbols = editor.getProvidersForLanguage("documentSymbol", "typescript")[0]!;
    const symbolList = await symbols.provideDocumentSymbols(model, {});
    expect(symbolList.map((symbol: { name: string }) => symbol.name)).toEqual(["greet", "x"]);

    const definition = editor.getProvidersForLanguage("definition", "typescript")[0]!;
    expect(await definition.provideDefinition(model, new Position(4, 11), {})).not.toBeNull();

    const references = editor.getProvidersForLanguage("reference", "typescript")[0]!;
    expect(
      (await references.provideReferences(model, new Position(1, 11), {}, {})).length,
    ).toBeGreaterThan(1);

    const rename = editor.getProvidersForLanguage("rename", "typescript")[0]!;
    const renameResult = await rename.provideRenameEdits(model, new Position(1, 11), "hello", {});
    expect(renameResult.edits.length).toBeGreaterThan(1);
    expect(renameResult.edits[0].textEdit.text).toBe("hello");

    const signature = editor.getProvidersForLanguage("signature", "typescript")[0]!;
    const signatureResult = await signature.provideSignatureHelp(
      model,
      new Position(4, 17),
      {},
      {},
    );
    expect(signatureResult?.signatures[0]?.label).toContain("greet");
  });

  it("reports TypeScript and JSON diagnostics and formats code", async () => {
    const broken = new TextModel("function run() {\nreturn 1;", "typescript");
    const diagnostics = editor.getProvidersForLanguage("diagnostics", "typescript")[0]!;
    const messages = await diagnostics.provideDiagnostics(broken, {});
    expect(messages.length).toBeGreaterThan(0);
    expect(messages[0].message).toContain("closing");

    const valid = new TextModel("function run() {\n  return 1;\n}", "typescript");
    expect(await diagnostics.provideDiagnostics(valid, {})).toEqual([]);

    const formatting = editor.getProvidersForLanguage("formatting", "typescript")[0]!;
    const edits = await formatting.provideDocumentFormattingEdits(
      new TextModel("function run() {\nreturn 1;\n}", "typescript"),
      { tabSize: 2, insertSpaces: true },
      {},
    );
    expect(edits).toHaveLength(1);
    expect(edits[0].text).toBe("function run() {\n  return 1;\n}");

    const jsonModel = new TextModel('{"a": 1,}', "json");
    const jsonDiagnostics = editor.getProvidersForLanguage("diagnostics", "json")[0]!;
    expect((await jsonDiagnostics.provideDiagnostics(jsonModel, {})).length).toBe(1);

    const jsonValid = new TextModel('{"a":1,"b":[true]}', "json");
    expect(await jsonDiagnostics.provideDiagnostics(jsonValid, {})).toEqual([]);
    const jsonFormat = editor.getProvidersForLanguage("formatting", "json")[0]!;
    const jsonEdits = await jsonFormat.provideDocumentFormattingEdits(
      jsonValid,
      {
        tabSize: 2,
        insertSpaces: true,
      },
      {},
    );
    expect(jsonEdits[0].text).toBe('{\n  "a": 1,\n  "b": [\n    true\n  ]\n}');
  });

  it("provides CSS, HTML, JSON and Markdown features", async () => {
    const css = new TextModel("a {\n  display: flex;\n  color: #ff0000;\n}", "css");
    const cssCompletion = editor.getProvidersForLanguage("completion", "css")[0]!;
    const cssResult = await cssCompletion.provideCompletionItems(
      css,
      new Position(2, 5),
      { triggerKind: 0 },
      {},
    );
    expect(cssResult.suggestions.some((item: { label: string }) => item.label === "display")).toBe(
      true,
    );
    const cssHover = editor.getProvidersForLanguage("hover", "css")[0]!;
    expect(await cssHover.provideHover(css, new Position(2, 5), {})).not.toBeNull();
    const colors = editor.getProvidersForLanguage("color", "css")[0]!;
    const colorList = await colors.provideDocumentColors(css, {});
    expect(colorList).toHaveLength(1);
    expect(colorList[0].color).toEqual({ red: 1, green: 0, blue: 0, alpha: 1 });

    const html = new TextModel("<div><button>Go</button></div>", "html");
    const htmlCompletion = editor.getProvidersForLanguage("completion", "html")[0]!;
    const htmlResult = await htmlCompletion.provideCompletionItems(
      html,
      new Position(1, 12),
      { triggerKind: 0 },
      {},
    );
    expect(htmlResult.suggestions.length).toBeGreaterThan(0);
    const htmlHover = editor.getProvidersForLanguage("hover", "html")[0]!;
    expect(await htmlHover.provideHover(html, new Position(1, 3), {})).not.toBeNull();

    const json = new TextModel('{"alpha": 1}', "json");
    const jsonCompletion = editor.getProvidersForLanguage("completion", "json")[0]!;
    const jsonResult = await jsonCompletion.provideCompletionItems(
      json,
      new Position(1, 11),
      { triggerKind: 0 },
      {},
    );
    expect(jsonResult.suggestions.length).toBeGreaterThan(0);
    const jsonHover = editor.getProvidersForLanguage("hover", "json")[0]!;
    expect(await jsonHover.provideHover(json, new Position(1, 4), {})).not.toBeNull();

    const jsonc = new TextModel('{\n  // comment\n  "alpha": 1,\n}', "jsonc");
    const jsoncDiagnostics = editor.getProvidersForLanguage("diagnostics", "jsonc")[0]!;
    expect(await jsoncDiagnostics.provideDiagnostics(jsonc, {})).toEqual([]);
    const jsoncCompletion = editor.getProvidersForLanguage("completion", "jsonc")[0]!;
    expect(
      (
        await jsoncCompletion.provideCompletionItems(
          jsonc,
          new Position(3, 12),
          { triggerKind: 0 },
          {},
        )
      ).suggestions.length,
    ).toBeGreaterThan(0);

    const markdown = new TextModel("# Title\n\n```ts\nconst a = 1;\n```\n", "markdown");
    const markdownCompletion = editor.getProvidersForLanguage("completion", "markdown")[0]!;
    const mdResult = await markdownCompletion.provideCompletionItems(
      markdown,
      new Position(1, 3),
      { triggerKind: 0 },
      {},
    );
    expect(mdResult.suggestions.length).toBeGreaterThan(0);
    const folding = editor.getProvidersForLanguage("folding", "markdown")[0]!;
    expect((await folding.provideFoldingRanges(markdown, {}, {})).length).toBeGreaterThan(0);
  });

  it("respects disabled service configuration", async () => {
    const model = new TextModel("const value = 1;", "typescript");
    const completion = editor.getProvidersForLanguage("completion", "typescript")[0]!;
    expect(
      (await completion.provideCompletionItems(model, new Position(1, 3), {}, {})).suggestions
        .length,
    ).toBeGreaterThan(0);
    configureEditor({
      features: { suggest: false },
      languages: { typescript: { completions: false, diagnostics: false, snippets: false } },
    });
    expect(
      (await completion.provideCompletionItems(model, new Position(1, 3), {}, {})).suggestions,
    ).toEqual([]);
    const diagnostics = editor.getProvidersForLanguage("diagnostics", "typescript")[0]!;
    expect(
      await diagnostics.provideDiagnostics(new TextModel("function x() {", "typescript"), {}),
    ).toEqual([]);
    resetEditorConfig();
    expect(
      (await completion.provideCompletionItems(model, new Position(1, 3), {}, {})).suggestions
        .length,
    ).toBeGreaterThan(0);
  });

  it("exposes colorize and tokenize helpers", () => {
    const tokens = editor.tokenize("const x = 1;", "javascript");
    expect(tokens.length).toBeGreaterThan(0);
    const html = editor.colorize("const x = 1;", "javascript", "vs-dark");
    expect(html).toContain("<span");
    expect(html).toContain("const");
    const element = { textContent: "const y = 2;", innerHTML: "" } as HTMLElement;
    editor.colorizeElement(element, { language: "javascript", theme: "vs-dark" });
    expect(element.innerHTML).toContain("<span");
  });

  it("tracks models with URIs and markers", () => {
    const uri = Uri.parse("file:///tests/model.ts");
    const model = editor.createModel("const value = 1;", "typescript", uri);
    expect(editor.getModel(uri)).toBe(model);
    expect(editor.createModel("other", "typescript", uri)).toBe(model);
    editor.setModelMarkers(model, "unit", [
      {
        severity: 4,
        message: "warning",
        startLineNumber: 1,
        startColumn: 1,
        endLineNumber: 1,
        endColumn: 5,
      },
    ]);
    expect(editor.getModelMarkers({ resource: uri, owner: "unit" })).toHaveLength(1);
    editor.removeMarkers(model, "unit");
    expect(editor.getModelMarkers({ resource: uri, owner: "unit" })).toHaveLength(0);
    model.dispose();
    expect(editor.getModel(uri)).toBeNull();
  });
});
