import { isFeatureEnabled } from "../editor/config";
import { ensureStyles } from "../editor/dom";
import type { CodeEditor } from "../editor/editor";

export function escapeMarkdownHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function safeUrl(url: string): string {
  const trimmed = url.trim();
  if (/^(?:https?:|mailto:|#|\/)/i.test(trimmed)) {
    return escapeMarkdownHtml(trimmed);
  }
  return "#";
}

function inlineMarkdown(text: string): string {
  let output = escapeMarkdownHtml(text);
  output = output.replace(/`([^`]+)`/g, "<code>$1</code>");
  output = output.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  output = output.replace(/\*([^*]+)\*/g, "<em>$1</em>");
  output = output.replace(/~~([^~]+)~~/g, "<del>$1</del>");
  output = output.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_all, label: string, url: string) => {
    return `<a href="${safeUrl(url)}" target="_blank" rel="noopener noreferrer">${label}</a>`;
  });
  return output;
}

/** Render Markdown to safe HTML without external dependencies. */
export function renderMarkdown(markdown: string): string {
  const lines = markdown.replace(/\r\n?/g, "\n").split("\n");
  const output: string[] = [];
  let inCode = false;
  let codeLanguage = "";
  let codeLines: string[] = [];
  let inList = false;
  let listType: "ul" | "ol" = "ul";

  const closeList = () => {
    if (inList) {
      output.push(`</${listType}>`);
      inList = false;
    }
  };

  for (const line of lines) {
    const fence = /^```\s*([\w-]*)\s*$/.exec(line);
    if (fence) {
      if (inCode) {
        output.push(
          `<pre><code${codeLanguage ? ` class="language-${escapeMarkdownHtml(codeLanguage)}"` : ""}>${escapeMarkdownHtml(codeLines.join("\n"))}</code></pre>`,
        );
        inCode = false;
        codeLines = [];
        codeLanguage = "";
      } else {
        closeList();
        inCode = true;
        codeLanguage = fence[1] ?? "";
      }
      continue;
    }
    if (inCode) {
      codeLines.push(line);
      continue;
    }
    const heading = /^(#{1,6})\s+(.*)$/.exec(line);
    if (heading) {
      closeList();
      const level = heading[1]!.length;
      output.push(`<h${level}>${inlineMarkdown(heading[2] ?? "")}</h${level}>`);
      continue;
    }
    if (/^\s*(?:---|\*\*\*|___)\s*$/.test(line)) {
      closeList();
      output.push("<hr />");
      continue;
    }
    const quote = /^\s*>\s?(.*)$/.exec(line);
    if (quote) {
      closeList();
      output.push(`<blockquote>${inlineMarkdown(quote[1] ?? "")}</blockquote>`);
      continue;
    }
    const unordered = /^\s*[-*+]\s+(.*)$/.exec(line);
    const ordered = /^\s*\d+[.)]\s+(.*)$/.exec(line);
    if (unordered || ordered) {
      const nextType = ordered ? "ol" : "ul";
      if (inList && listType !== nextType) {
        closeList();
      }
      if (!inList) {
        inList = true;
        listType = nextType;
        output.push(`<${listType}>`);
      }
      output.push(`<li>${inlineMarkdown((unordered ?? ordered)![1] ?? "")}</li>`);
      continue;
    }
    if (line.trim() === "") {
      closeList();
      continue;
    }
    closeList();
    output.push(`<p>${inlineMarkdown(line)}</p>`);
  }
  if (inCode) {
    output.push(`<pre><code>${escapeMarkdownHtml(codeLines.join("\n"))}</code></pre>`);
  }
  closeList();
  return output.join("\n");
}

export interface MarkdownPreviewOptions {
  className?: string;
  open?: boolean;
}

/** Split or overlay Markdown preview bound to an editor model. */
export class MarkdownPreview {
  private readonly editor: CodeEditor;
  private readonly root: HTMLDivElement;
  private readonly content: HTMLDivElement;
  private readonly subscriptions: Array<{ dispose(): void }> = [];
  private open: boolean;

  constructor(editor: CodeEditor, options: MarkdownPreviewOptions = {}) {
    this.editor = editor;
    this.open = options.open ?? true;
    ensureStyles();
    this.root = document.createElement("div");
    this.root.className = `he-markdown-preview${options.className ? ` ${options.className}` : ""}`;
    this.content = document.createElement("div");
    this.content.className = "he-markdown-preview-content";
    this.root.appendChild(this.content);
    const host = editor.getDomNode().parentElement ?? document.body;
    host.appendChild(this.root);
    this.subscriptions.push(
      editor.getModel().onDidChangeContent(() => this.update()),
      editor.onDidChangeModel(() => {
        this.update();
      }),
    );
    this.root.style.display = this.open && isFeatureEnabled("markdownPreview") ? "block" : "none";
    this.update();
  }

  update(): void {
    if (!this.open || !isFeatureEnabled("markdownPreview")) {
      return;
    }
    this.content.innerHTML = renderMarkdown(this.editor.getModel().getValue());
  }

  show(): void {
    this.open = true;
    this.root.style.display = "block";
    this.update();
  }

  hide(): void {
    this.open = false;
    this.root.style.display = "none";
  }

  toggle(): boolean {
    if (this.open) {
      this.hide();
    } else {
      this.show();
    }
    return this.open;
  }

  getDomNode(): HTMLElement {
    return this.root;
  }

  isOpen(): boolean {
    return this.open;
  }

  dispose(): void {
    for (const subscription of this.subscriptions.splice(0)) {
      subscription.dispose();
    }
    this.root.remove();
  }
}
