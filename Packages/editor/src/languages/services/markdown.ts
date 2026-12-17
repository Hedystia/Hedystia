import type { Position } from "../../core/position";
import { Range } from "../../core/range";
import { getEditorConfig, isFeatureEnabled } from "../../editor/config";
import type { TextModel } from "../../model/textModel";
import { languages } from "../index";
import type { CompletionItem, FoldingRange } from "../types";

const snippet = (value: string) => value.replaceAll("~", "$");

const MARKDOWN_SNIPPETS: Array<{ label: string; insertText: string; detail: string }> = [
  { label: "h1", insertText: snippet("# ~{1:Heading}"), detail: "Heading level 1" },
  { label: "h2", insertText: snippet("## ~{1:Heading}"), detail: "Heading level 2" },
  { label: "h3", insertText: snippet("### ~{1:Heading}"), detail: "Heading level 3" },
  { label: "link", insertText: snippet("[~{1:text}](~{2:url})"), detail: "Link" },
  { label: "image", insertText: snippet("![~{1:alt}](~{2:url})"), detail: "Image" },
  { label: "code", insertText: snippet("```~{1:ts}\n~{2}\n```"), detail: "Fenced code block" },
  {
    label: "table",
    insertText: snippet(
      "| ~{1:Column} | ~{2:Column} |\n| --- | --- |\n| ~{3:value} | ~{4:value} |",
    ),
    detail: "Table",
  },
  { label: "task", insertText: snippet("- [ ] ~{1:task}"), detail: "Task list item" },
  { label: "quote", insertText: snippet("> ~{1:quote}"), detail: "Blockquote" },
  {
    label: "details",
    insertText: snippet("<details>\n<summary>~{1:Summary}</summary>\n\n~{2}\n</details>"),
    detail: "Collapsible details",
  },
  {
    label: "frontmatter",
    insertText: snippet("---\ntitle: ~{1:Title}\n---\n"),
    detail: "YAML frontmatter",
  },
];

function markdownEnabled(
  setting: keyof ReturnType<typeof getEditorConfig>["languages"]["markdown"],
  feature?: string,
): boolean {
  if (
    !getEditorConfig().languages.enabled ||
    getEditorConfig().languages.markdown.enabled === false
  ) {
    return false;
  }
  if (feature && !isFeatureEnabled(feature as never)) {
    return false;
  }
  return getEditorConfig().languages.markdown[setting] !== false;
}

export function registerMarkdownServices(): { dispose(): void }[] {
  const disposables: Array<{ dispose(): void }> = [];
  disposables.push(
    languages.registerCompletionItemProvider("markdown", {
      triggerCharacters: ["#", "[", "!", "`", ">", "-"],
      provideCompletionItems(model: unknown, position: Position) {
        if (!markdownEnabled("completions", "suggest")) {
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
        const suggestions: CompletionItem[] = [];
        for (const snippet of MARKDOWN_SNIPPETS) {
          if (word.word && !snippet.label.startsWith(word.word.toLowerCase())) {
            continue;
          }
          suggestions.push({
            label: snippet.label,
            kind: 27,
            detail: snippet.detail,
            insertText: snippet.insertText,
            range,
          });
        }
        return { suggestions };
      },
    }),
    languages.registerFoldingRangeProvider("markdown", {
      provideFoldingRanges(model: unknown): FoldingRange[] {
        if (!markdownEnabled("folding", "folding")) {
          return [];
        }
        const textModel = model as TextModel;
        const ranges: FoldingRange[] = [];
        const lines = textModel.getValue().split(/\r?\n/);
        const headings: Array<{ line: number; level: number }> = [];
        for (let index = 0; index < lines.length; index++) {
          const match = /^(#{1,6})\s+/.exec(lines[index] ?? "");
          if (!match) {
            continue;
          }
          const level = match[1]!.length;
          while (headings.length > 0 && headings[headings.length - 1]!.level >= level) {
            const current = headings.pop()!;
            ranges.push({ start: current.line, end: index });
          }
          headings.push({ line: index + 1, level });
        }
        for (const current of headings) {
          ranges.push({ start: current.line, end: lines.length });
        }
        for (let index = 0; index < lines.length; index++) {
          if (/^```/.test(lines[index] ?? "")) {
            const end = lines.findIndex(
              (line, lineIndex) => lineIndex > index && /^```/.test(line),
            );
            if (end > index) {
              ranges.push({ start: index + 1, end: end + 1 });
            }
          }
        }
        return ranges;
      },
    }),
  );
  return disposables;
}
