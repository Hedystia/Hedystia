import type { Position } from "../../core/position";
import { Range } from "../../core/range";
import { getEditorConfig, isFeatureEnabled, isHtmlServiceEnabled } from "../../editor/config";
import type { TextModel } from "../../model/textModel";
import { languages } from "../index";
import type { CompletionItem, Hover } from "../types";

const HTML_TAGS: Array<{ name: string; detail: string }> = [
  { name: "a", detail: "Creates a hyperlink to a URL or page." },
  { name: "article", detail: "Self-contained composition in a document." },
  { name: "aside", detail: "Content tangentially related to surrounding content." },
  { name: "audio", detail: "Embeds sound content." },
  { name: "body", detail: "Contains the visible document content." },
  { name: "button", detail: "Clickable button control." },
  { name: "canvas", detail: "Bitmap area for drawing graphics." },
  { name: "code", detail: "Inline fragment of computer code." },
  { name: "div", detail: "Generic flow container." },
  { name: "footer", detail: "Footer for a section or page." },
  { name: "form", detail: "Collects and submits user input." },
  { name: "h1", detail: "Top-level heading." },
  { name: "h2", detail: "Second-level heading." },
  { name: "h3", detail: "Third-level heading." },
  { name: "head", detail: "Metadata about the document." },
  { name: "header", detail: "Introductory content for a page or section." },
  { name: "html", detail: "Root element of an HTML document." },
  { name: "img", detail: "Embeds an image." },
  { name: "input", detail: "Single-line input control." },
  { name: "label", detail: "Caption for a form control." },
  { name: "li", detail: "List item." },
  { name: "link", detail: "Links external resources such as stylesheets." },
  { name: "main", detail: "Dominant content of the document." },
  { name: "meta", detail: "Metadata such as charset and viewport." },
  { name: "nav", detail: "Section with navigation links." },
  { name: "ol", detail: "Ordered list." },
  { name: "option", detail: "Option inside a select control." },
  { name: "p", detail: "Paragraph of text." },
  { name: "pre", detail: "Preformatted text." },
  { name: "script", detail: "Embeds or links executable script." },
  { name: "section", detail: "Generic standalone section." },
  { name: "select", detail: "Drop-down selection control." },
  { name: "span", detail: "Generic inline container." },
  { name: "strong", detail: "Strong importance text." },
  { name: "style", detail: "Embeds CSS styles." },
  { name: "table", detail: "Tabular data container." },
  { name: "tbody", detail: "Table body rows." },
  { name: "td", detail: "Table data cell." },
  { name: "textarea", detail: "Multi-line text input control." },
  { name: "th", detail: "Table header cell." },
  { name: "title", detail: "Document title shown in the browser tab." },
  { name: "tr", detail: "Table row." },
  { name: "ul", detail: "Unordered list." },
  { name: "video", detail: "Embeds video content." },
];

const HTML_ATTRIBUTES: Array<{ name: string; detail: string }> = [
  { name: "class", detail: "Space-separated list of CSS classes." },
  { name: "id", detail: "Unique identifier for the element." },
  { name: "style", detail: "Inline CSS declarations." },
  { name: "href", detail: "URL the link points to." },
  { name: "src", detail: "URL of an embedded resource." },
  { name: "alt", detail: "Alternative text for images." },
  { name: "title", detail: "Advisory tooltip text." },
  { name: "type", detail: "Type of input, button or script." },
  { name: "name", detail: "Name submitted with form data." },
  { name: "value", detail: "Value of a form control." },
  { name: "placeholder", detail: "Hint text shown inside an input." },
  { name: "disabled", detail: "Disables the element." },
  { name: "checked", detail: "Marks a checkbox or radio as selected." },
  { name: "selected", detail: "Marks an option as selected." },
  { name: "required", detail: "Marks a form control as required." },
  { name: "target", detail: "Browsing context for a link." },
  { name: "rel", detail: "Relationship of the linked resource." },
  { name: "data-*", detail: "Custom data attribute." },
  { name: "aria-label", detail: "Accessible name for assistive technology." },
  { name: "role", detail: "ARIA role of the element." },
  { name: "tabindex", detail: "Tab order of the element." },
];

function htmlEnabled(
  setting: keyof ReturnType<typeof getEditorConfig>["languages"]["html"],
  feature?: string,
): boolean {
  if (!isHtmlServiceEnabled()) {
    return false;
  }
  if (feature && !isFeatureEnabled(feature as never)) {
    return false;
  }
  return getEditorConfig().languages.html[setting] !== false;
}

export function registerHtmlServices(): { dispose(): void }[] {
  const disposables: Array<{ dispose(): void }> = [];
  disposables.push(
    languages.registerCompletionItemProvider("html", {
      triggerCharacters: ["<", "/", " ", "=", '"', "'"],
      provideCompletionItems(model: unknown, position: Position) {
        if (!htmlEnabled("completions", "suggest")) {
          return { suggestions: [] };
        }
        const textModel = model as TextModel;
        const line = textModel.getLineContent(position.lineNumber);
        const before = line.slice(0, Math.max(0, position.column - 1));
        const word = textModel.getWordUntilPosition(position);
        const range = new Range(
          position.lineNumber,
          word.startColumn,
          position.lineNumber,
          position.column,
        );
        const suggestions: CompletionItem[] = [];
        const tagMatch = /<([a-zA-Z][\w-]*)(?:\s+[^<>]*)?\s+([a-zA-Z-]*)$/.exec(before);
        if (tagMatch) {
          for (const attribute of HTML_ATTRIBUTES) {
            if (!attribute.name.startsWith(word.word.toLowerCase())) {
              continue;
            }
            suggestions.push({
              label: attribute.name,
              kind: 9,
              detail: attribute.detail,
              insertText: attribute.name,
              range,
            });
          }
          if (/^\s*$/.test(before.slice(-1))) {
            for (const tag of HTML_TAGS) {
              suggestions.push({
                label: tag.name,
                kind: 25,
                detail: `Close </${tag.name}>`,
                insertText: `</${tag.name}>`,
                range,
              });
            }
          }
          return { suggestions };
        }
        if (/<\/?([a-zA-Z][\w-]*)?$/.test(before)) {
          for (const tag of HTML_TAGS) {
            const prefix = /<\/?([a-zA-Z][\w-]*)?$/.exec(before)?.[1]?.toLowerCase() ?? "";
            if (prefix && !tag.name.startsWith(prefix)) {
              continue;
            }
            suggestions.push({
              label: tag.name,
              kind: 25,
              detail: tag.detail,
              documentation: tag.detail,
              insertText: `<${tag.name}>`,
              range,
            });
          }
        }
        return { suggestions };
      },
    }),
    languages.registerHoverProvider("html", {
      provideHover(model: unknown, position: Position): Hover | null {
        if (!htmlEnabled("hover", "hover")) {
          return null;
        }
        const textModel = model as TextModel;
        const word = textModel.getWordAtPosition(position);
        if (!word) {
          return null;
        }
        const tag = HTML_TAGS.find((item) => item.name === word.word);
        if (tag) {
          return {
            contents: [{ value: `**<${tag.name}>**\n\n${tag.detail}` }],
            range: new Range(
              position.lineNumber,
              word.startColumn,
              position.lineNumber,
              word.endColumn,
            ),
          };
        }
        const attribute = HTML_ATTRIBUTES.find((item) => item.name === word.word);
        if (attribute) {
          return {
            contents: [{ value: `**${attribute.name}**\n\n${attribute.detail}` }],
            range: new Range(
              position.lineNumber,
              word.startColumn,
              position.lineNumber,
              word.endColumn,
            ),
          };
        }
        return null;
      },
    }),
  );
  return disposables;
}
