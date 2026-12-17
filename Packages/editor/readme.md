# @hedystia/editor

Browser code editor with models, languages, syntax tokens, themes, decorations, find and replace, minimap, folding, completions, hover, commands and diff editing. It has **zero runtime dependencies**.

```sh
npm install @hedystia/editor
```

## Quick start

```ts
import { editor } from "@hedystia/editor";

const instance = editor.create(document.getElementById("editor")!, {
  value: "const answer = 42;\nconsole.log(answer);",
  language: "typescript",
  theme: "vs-dark",
  automaticLayout: true,
});

instance.onDidChangeModelContent(() => {
  console.log(instance.getValue());
});

instance.focus();
```

## Models and URIs

```ts
import { Uri, editor } from "@hedystia/editor";

const uri = Uri.parse("file:///src/main.ts");
const model = editor.createModel("export const ready = true;", "typescript", uri);

const existing = editor.getModel(uri);
console.log(existing === model); // true
console.log(editor.getModels().length);
```

Models hold text, language, options, decorations and markers. Use `pushEditOperations` or `applyEdits` to change text, and listen to `onDidChangeContent`.

## Editor API

```ts
const instance = editor.create(container, {
  value: "",
  language: "javascript",
  theme: "vs-dark",
  readOnly: false,
  minimap: { enabled: true },
  lineNumbers: "on",
  folding: true,
  wordWrap: "off",
  tabSize: 2,
  fontSize: 14,
  fontFamily: "monospace",
  automaticLayout: true,
});

instance.setValue("const list = [1, 2, 3];");
instance.setPosition({ lineNumber: 1, column: 7 });
instance.setSelection({
  startLineNumber: 1,
  startColumn: 7,
  endLineNumber: 1,
  endColumn: 11,
});
instance.addCommand(2048 | 49, () => console.log("save"));
instance.trigger("api", "editor.action.formatDocument");
instance.updateOptions({ fontSize: 16 });
instance.layout();
instance.focus();
instance.dispose();
```

Main instance APIs:

- Text and model: `getValue`, `setValue`, `getModel`, `setModel`, `getSelection`, `setSelection`, `getSelections`, `setSelections`, `getPosition`, `setPosition`, `getOffset`, `executeEdits`.
- Options and layout: `getOptions`, `updateOptions`, `getLayoutInfo`, `layout`, `focus`, `hasTextFocus`, `hasWidgetFocus`.
- Content and actions: `trigger`, `addAction`, `addCommand`, `getAction`, `getSupportedActions`, `executeCommand`.
- Decorations: `deltaDecorations`, `createDecorationsCollection`, `getDecorations`, `getDecorationRange`, `getLineDecorations`.
- View widgets: `changeViewZones`, `addContentWidget`, `addOverlayWidget`, `removeContentWidget`, `removeOverlayWidget`.
- Events: `onDidChangeModelContent`, `onDidChangeCursorPosition`, `onDidChangeCursorSelection`, `onDidChangeModel`, `onDidScrollChange`, `onDidFocusEditorText`, `onDidBlurEditorText`, `onDidFocusEditorWidget`, `onDidBlurEditorWidget`, `onDidPaste`, `onKeyDown`, `onKeyUp`, `onMouseDown`, `onMouseUp`, `onContextMenu`, `onDidDispose`, and more.

## Languages and tokenization

```ts
import { editor, languages } from "@hedystia/editor";

languages.register({ id: "myLang", extensions: [".mine"], aliases: ["Mine"] });
languages.setMonarchTokensProvider("myLang", {
  keywords: ["let", "return"],
  tokenizer: {
    root: [
      [/let|return/, "keyword"],
      [/\d+/, "number"],
      [/[a-zA-Z_]\w*/, "identifier"],
      [/".*?"/, "string"],
    ],
  },
});

const tokens = editor.tokenize("let value = 1;", "myLang");
```

Built-in languages include JavaScript, TypeScript, JSX/TSX (`tsx`), JSON, JSON with Comments (`jsonc`), HTML, CSS, Markdown, Python (`python`), shell, SQL, YAML (`yaml`), YML (`yml`), XML, C, C++, C#, Java, Go, Rust (`rust`), PHP, Ruby, Kotlin, Swift, Scala, Dart, Lua (`lua`), Luau (`luau`), Perl, R, PowerShell, Dockerfile, INI, TOML (`toml`), GraphQL, Protocol Buffers, LaTeX, Vue, Svelte, Handlebars, Astro (`astro`), Julia, Elixir, Erlang, Haskell, Clojure, Diff, Makefile and plain text.

Built-in language services are also included with zero external dependencies:

- TypeScript/JavaScript: completions, snippets, hover, formatting, diagnostics, document symbols, definitions, references, rename, signature help and code actions.
- JSON and JSONC: validation, completions, hover, formatting and document symbols. JSONC accepts comments and trailing commas.
- CSS: property/value completions, hover and color information.
- HTML: tag/attribute completions and hover.
- Markdown: snippet completions and heading/code-fence folding.

Register completion, hover, formatting, definition, reference, rename, signature, code action, document symbol, semantic token, inlay hint, folding, link and highlight providers with `languages.register*Provider`.

## Additional features

Every feature can be disabled globally with `configureEditor({ features: { name: false } })` or per editor with `editor.create(container, { features: { name: false } })`.

- Snippets (`parseSnippet`, `toSnippet`) and Emmet (`expandEmmet`, `tryEmmetExpansion`).
- Word wrap, indent guides, bracket guides and bracket pair colorization, sticky scroll, clickable minimap, color picker, linked editing, accessibility announcements, touch mode, large-file viewport rendering.
- `AutosaveController`, `MergeConflictResolver`, safe `renderMarkdown` and `MarkdownPreview`.
- `PluginHost`, `EditorWorkspace` with tabs, file tree and split view, HTML export (`exportHtml`, `exportHtmlFragment`) and `createReadOnlyViewer`.
- React, Vue and Svelte adapters (`createReactEditor`, `createVueEditor`, `svelteEditor`, `bindEditorToElement`).
- `CollaborationSession` with WebSocket and memory transports, presence and remote cursors, plus `GhostTextController` for inline suggestions.
- `LspClient` JSON-RPC client for WebSocket, Worker and custom transports, lazy language and theme loading (`registerLazyLanguage`, `loadLanguage`, `loadTheme`), and Unicode grapheme helpers.
- `AutoTypings` automatic declaration loading for imports (`AutoTypings.create`, `createAutoTypings`).
- Diff editor word-level diff, whitespace/case options and accept/reject change helpers.
- Generic diagnostics, hover, symbols, folding and code actions for Python, Rust, Go, YAML, TOML, Lua, Luau, Astro and TSX.

## Configuration

Use `configureEditor` to enable or disable editor features and built-in language services. Configuration is global and providers read it live, so updates take effect immediately.

```ts
import { configureEditor, getEditorConfig, resetEditorConfig } from "@hedystia/editor";

configureEditor({
  defaultTheme: "vs-dark",
  defaultLanguage: "typescript",
  features: {
    minimap: true,
    folding: true,
    find: true,
    replace: true,
    suggest: true,
    hover: true,
    diagnostics: true,
    formatting: true,
    contextMenu: true,
    autoClosing: true,
    multiCursor: true,
    colorDecorators: true,
  },
  languages: {
    // Disable individual languages by id.
    disabled: ["latex", "markdown"],
    typescript: {
      enabled: true,
      diagnostics: true,
      completions: true,
      hover: true,
      format: true,
      documentSymbols: true,
      definitions: true,
      references: true,
      rename: true,
      signatureHelp: true,
      codeActions: true,
      snippets: true,
      maxDiagnostics: 200,
    },
    json: { validation: true, completions: true, hover: true, format: true },
    css: { completions: true, hover: true, colors: true },
    html: { completions: true, hover: true, autoClosing: true },
    markdown: { completions: true, folding: true },
  },
});

console.log(getEditorConfig());
resetEditorConfig(); // restore defaults
```

You can also call `editor.configure(...)`, `editor.getConfiguration()` or `editor.resetConfiguration()`, and subscribe with `editor.onDidChangeConfiguration`.

## Themes

```ts
import { editor } from "@hedystia/editor";

editor.defineTheme("my-theme", {
  base: "vs-dark",
  inherit: true,
  rules: [{ token: "keyword", foreground: "C586C0" }],
  colors: { "editor.background": "#1e1e1e" },
});

editor.setTheme("my-theme");
editor.setTheme("vs-light");
```

Built-in themes are `vs`, `vs-dark`, `hc-black` and `hc-light`.

## Diff editor

```ts
const diff = editor.createDiffEditor(container, {
  theme: "vs-dark",
  renderSideBySide: true,
  automaticLayout: true,
});

diff.setModel(
  editor.createModel("one\ntwo\n", "plaintext"),
  editor.createModel("one\nthree\n", "plaintext"),
);

console.log(diff.getOriginalEditor().getValue());
console.log(diff.getModifiedEditor().getValue());

diff.dispose();
```

## Markers, commands and tokens

```ts
import { MarkerSeverity, editor } from "@hedystia/editor";

editor.setModelMarkers(model, "my-checker", [
  {
    severity: MarkerSeverity.Warning,
    message: "Check this value",
    startLineNumber: 1,
    startColumn: 7,
    endLineNumber: 1,
    endColumn: 12,
  },
]);

editor.registerCommand("my.command", () => "done");
await editor.trigger("api", "my.command");

const colored = editor.colorize("const n = 1;", "typescript", "vs-dark");
console.log(colored);
```

## Notes

- The package has no external runtime dependencies.
- All DOM and styling code is included. No worker, language server or external highlighter is required.
- It follows the browser editor API style and VS Code-like layout, but it is an independent Hedystia implementation.

[MIT](LICENSE)
