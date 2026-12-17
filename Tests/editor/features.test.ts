// @vitest-environment happy-dom

import {
  AutoTypings,
  CollaborationSession,
  computeDiffChanges,
  computeWordDiff,
  configureEditor,
  createMemoryTransportPair,
  EditorWorkspace,
  editor,
  expandEmmet,
  extractImportPackages,
  extractTypingSymbols,
  findColors,
  GhostTextController,
  graphemeLength,
  LspClient,
  MarkdownPreview,
  MergeConflictResolver,
  parseMergeConflicts,
  parseSnippet,
  renderMarkdown,
  resetEditorConfig,
  TextModel,
} from "@hedystia/editor";
import { describe, expect, it } from "vitest";

function container(): HTMLDivElement {
  const element = document.createElement("div");
  Object.defineProperty(element, "clientWidth", { value: 600, configurable: true });
  Object.defineProperty(element, "clientHeight", { value: 400, configurable: true });
  document.body.appendChild(element);
  return element;
}

describe("editor features", () => {
  it("parses snippet placeholders and expands Emmet", () => {
    const snippet = parseSnippet("console.log($" + "{1:value});$0");
    expect(snippet.text).toBe("console.log(value);");
    expect(snippet.tabStops.length).toBeGreaterThan(0);
    expect(expandEmmet("div.card>h2.title+button*2").text).toContain('<div class="card">');
    expect(expandEmmet("d:f", "css").text).toBe("display: flex;");
  });

  it("handles Unicode graphemes", () => {
    expect(graphemeLength("👨‍👩‍👧‍👦a")).toBe(2);
  });

  it("renders safe Markdown", () => {
    const html = renderMarkdown("# Title\n\n<script>alert(1)</script>\n\n- a\n- b");
    expect(html).toContain("<h1>Title</h1>");
    expect(html).toContain("&lt;script&gt;");
    expect(html).toContain("<ul>");
  });

  it("parses and resolves merge conflicts", () => {
    const text = "start\n<<<<<<< HEAD\nours\n=======\ntheirs\n>>>>>>> branch\nend";
    expect(parseMergeConflicts(text)).toHaveLength(1);
    const model = new TextModel(text, "plaintext");
    const resolver = new MergeConflictResolver(model);
    expect(resolver.resolveCurrent("both")).toBe(true);
    expect(model.getValue()).toBe("start\nours\ntheirs\nend");
  });

  it("finds CSS colors and parses typing packages", () => {
    const model = new TextModel("color: #ff0000; background: rgba(0, 0, 0, 0.5);", "css");
    expect(findColors(model).map((color) => color.value)).toContain("#ff0000");
    expect(
      extractImportPackages('import { x } from "pkg";\nconst y = require("@scope/lib/sub");'),
    ).toEqual(["pkg", "@scope/lib"]);
    expect(extractTypingSymbols("export declare function hello(): void;", "pkg")[0]?.name).toBe(
      "hello",
    );
  });

  it("loads typings from a fetch stub", async () => {
    const files: Record<string, string> = {
      "https://cdn.jsdelivr.net/npm/demo@1.0.0/package.json": JSON.stringify({
        types: "index.d.ts",
      }),
      "https://cdn.jsdelivr.net/npm/demo@1.0.0/index.d.ts":
        "export declare function demo(): number;",
    };
    const model = new TextModel('import { demo } from "demo";', "typescript");
    const typings = await AutoTypings.create(model, {
      cache: new Map(),
      versions: { demo: "1.0.0" },
      fetch: async (url) => {
        const value = files[String(url)];
        return {
          ok: value !== undefined,
          text: async () => value ?? "",
        } as Response;
      },
    });
    expect(typings.getLoadedPackages()).toContain("demo");
    expect(typings.getTypeSource().demo).toContain("function demo");
    typings.dispose();
  });

  it("supports word-level diff", () => {
    const words = computeWordDiff("hello world", "hello brave world");
    expect(words.modified.map((part) => part.value).join("")).toBe("hello brave world");
    const result = computeDiffChanges("Hello", "hello", false, false, true);
    expect(result.identical).toBe(true);
  });

  it("can disable features with configuration and per-editor options", () => {
    configureEditor({ features: { stickyScroll: false, snippets: false } });
    const instance = editor.create(container(), {
      value: "const value = 1;",
      language: "typescript",
      features: { emmet: false },
    });
    expect(instance.isFeatureEnabled("stickyScroll")).toBe(false);
    expect(instance.isFeatureEnabled("snippets")).toBe(false);
    expect(instance.isFeatureEnabled("emmet")).toBe(false);
    expect(instance.isFeatureEnabled("folding")).toBe(true);
    instance.dispose();
    resetEditorConfig();
  });

  it("opens markdown preview, collaboration, ghost text, LSP and workspace", async () => {
    const host = container();
    const instance = editor.create(host, { value: "# Hello", language: "markdown" });
    const preview = new MarkdownPreview(instance);
    expect(preview.getDomNode().textContent).toContain("Hello");
    preview.dispose();

    const [left, right] = createMemoryTransportPair();
    const secondHost = container();
    const second = editor.create(secondHost, { value: "shared", language: "plaintext" });
    const sessionA = new CollaborationSession(instance, {
      clientId: "a",
      name: "A",
      transport: left,
    });
    const sessionB = new CollaborationSession(second, {
      clientId: "b",
      name: "B",
      transport: right,
    });
    expect(sessionA.getPresence()).toHaveLength(1);
    instance.setValue("updated");
    expect(second.getValue()).toBe("updated");
    sessionA.dispose();
    sessionB.dispose();

    const ghost = new GhostTextController(instance, {
      provider: () => " completion",
      autoTrigger: false,
    });
    expect(await ghost.trigger()).toBe(" completion");
    expect(ghost.accept()).toBe(true);
    expect(instance.getValue()).toContain("completion");
    ghost.dispose();

    const client = new LspClient({
      transport: {
        send: () => {},
        onMessage: () => ({ dispose: () => {} }),
        close: () => {},
      },
    });
    expect(client.getState()).toBe("stopped");
    client.dispose();

    const fileModel = new TextModel("file", "plaintext");
    const workspace = new EditorWorkspace({
      container: container(),
      files: [{ uri: "file:///a.txt", name: "a.txt", model: fileModel }],
      editorFactory: (element, options) => editor.create(element, options),
    });
    expect(workspace.openFile("file:///a.txt")).not.toBeNull();
    workspace.dispose();
    instance.dispose();
    second.dispose();
  });
});
