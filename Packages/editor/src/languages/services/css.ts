import type { Position } from "../../core/position";
import { Range } from "../../core/range";
import { getEditorConfig, isCssServiceEnabled, isFeatureEnabled } from "../../editor/config";
import type { TextModel } from "../../model/textModel";
import { languages } from "../index";
import type { CompletionItem, Hover } from "../types";

type ColorInformation = {
  color: { red: number; green: number; blue: number; alpha: number };
  range: Range;
};

const CSS_PROPERTIES: Array<{ name: string; detail: string; values?: string[] }> = [
  {
    name: "align-items",
    detail: "Aligns flex or grid items on the cross axis.",
    values: ["stretch", "flex-start", "flex-end", "center", "baseline"],
  },
  {
    name: "background",
    detail: "Shorthand for background properties.",
    values: ["none", "transparent", "red", "blue", "#fff"],
  },
  {
    name: "background-color",
    detail: "Sets the background color.",
    values: ["transparent", "currentColor", "#fff", "#000", "rgb(0, 0, 0)"],
  },
  {
    name: "border",
    detail: "Shorthand for border width, style and color.",
    values: ["none", "1px solid #000", "1px solid transparent"],
  },
  {
    name: "border-radius",
    detail: "Rounds the corners of an element.",
    values: ["0", "4px", "8px", "50%"],
  },
  {
    name: "color",
    detail: "Sets the text color.",
    values: ["inherit", "currentColor", "#fff", "#000"],
  },
  {
    name: "cursor",
    detail: "Sets the mouse cursor shown over an element.",
    values: ["pointer", "default", "text", "move", "not-allowed"],
  },
  {
    name: "display",
    detail: "Sets the element's display type.",
    values: ["block", "inline", "inline-block", "flex", "inline-flex", "grid", "none", "contents"],
  },
  {
    name: "flex",
    detail: "Shorthand for flex-grow, flex-shrink and flex-basis.",
    values: ["1", "1 1 auto", "0 0 auto", "none"],
  },
  {
    name: "flex-direction",
    detail: "Sets the direction of flex items.",
    values: ["row", "row-reverse", "column", "column-reverse"],
  },
  {
    name: "font-family",
    detail: "Sets the font family list.",
    values: ["system-ui", "sans-serif", "serif", "monospace"],
  },
  {
    name: "font-size",
    detail: "Sets the font size.",
    values: ["12px", "14px", "16px", "1rem", "1.5rem"],
  },
  {
    name: "font-weight",
    detail: "Sets the font weight.",
    values: ["400", "500", "600", "700", "bold"],
  },
  {
    name: "gap",
    detail: "Sets spacing between flex or grid items.",
    values: ["0", "4px", "8px", "16px"],
  },
  {
    name: "grid-template-columns",
    detail: "Defines grid column tracks.",
    values: ["repeat(3, 1fr)", "1fr 1fr", "none"],
  },
  {
    name: "height",
    detail: "Sets the element height.",
    values: ["auto", "100%", "100vh", "fit-content"],
  },
  {
    name: "justify-content",
    detail: "Aligns flex or grid items on the main axis.",
    values: ["flex-start", "flex-end", "center", "space-between", "space-around", "space-evenly"],
  },
  {
    name: "left",
    detail: "Sets the left offset for positioned elements.",
    values: ["0", "auto", "50%"],
  },
  { name: "line-height", detail: "Sets the line height.", values: ["normal", "1", "1.5", "24px"] },
  { name: "margin", detail: "Sets outer spacing on all sides.", values: ["0", "auto", "8px"] },
  {
    name: "max-width",
    detail: "Sets the maximum element width.",
    values: ["none", "100%", "1200px"],
  },
  { name: "opacity", detail: "Sets element transparency.", values: ["0", "0.5", "1"] },
  {
    name: "overflow",
    detail: "Controls content overflow.",
    values: ["visible", "hidden", "auto", "scroll"],
  },
  { name: "padding", detail: "Sets inner spacing on all sides.", values: ["0", "8px", "16px"] },
  {
    name: "position",
    detail: "Sets how an element is positioned.",
    values: ["static", "relative", "absolute", "fixed", "sticky"],
  },
  {
    name: "text-align",
    detail: "Sets horizontal text alignment.",
    values: ["left", "center", "right", "justify"],
  },
  {
    name: "text-decoration",
    detail: "Sets decorations on text.",
    values: ["none", "underline", "line-through"],
  },
  {
    name: "top",
    detail: "Sets the top offset for positioned elements.",
    values: ["0", "auto", "50%"],
  },
  {
    name: "transform",
    detail: "Applies 2D or 3D transformations.",
    values: ["none", "translate(-50%, -50%)", "scale(1.05)", "rotate(45deg)"],
  },
  {
    name: "transition",
    detail: "Animates changes to CSS properties.",
    values: ["all 0.2s ease", "none", "opacity 0.2s ease"],
  },
  {
    name: "width",
    detail: "Sets the element width.",
    values: ["auto", "100%", "100vw", "fit-content"],
  },
  {
    name: "z-index",
    detail: "Sets stacking order for positioned elements.",
    values: ["0", "1", "10", "100"],
  },
];

const CSS_TAGS = [
  "@media",
  "@supports",
  "@keyframes",
  "@font-face",
  "@import",
  "@layer",
  "@container",
];

function enabled(
  setting: keyof ReturnType<typeof getEditorConfig>["languages"]["css"],
  feature?: string,
): boolean {
  if (!isCssServiceEnabled()) {
    return false;
  }
  if (feature && !isFeatureEnabled(feature as never)) {
    return false;
  }
  return getEditorConfig().languages.css[setting] !== false;
}

export function registerCssServices(): { dispose(): void }[] {
  const disposables: Array<{ dispose(): void }> = [];
  disposables.push(
    languages.registerCompletionItemProvider("css", {
      triggerCharacters: ["-", ":", "@", "#"],
      provideCompletionItems(model: unknown, position: Position) {
        if (!enabled("completions", "suggest")) {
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
        const propertyMatch = /([a-zA-Z-]+)\s*:\s*([^;{]*)$/.exec(before);
        if (propertyMatch) {
          const property = CSS_PROPERTIES.find((item) => item.name === propertyMatch[1]);
          const current = (propertyMatch[2] ?? "").trim().toLowerCase();
          for (const value of property?.values ?? []) {
            if (!current || value.toLowerCase().startsWith(current)) {
              suggestions.push({
                label: value,
                kind: 12,
                detail: property?.name,
                insertText: value,
                range,
              });
            }
          }
          return { suggestions };
        }
        if (/@\w*$/.test(before)) {
          for (const tag of CSS_TAGS) {
            suggestions.push({
              label: tag,
              kind: 14,
              detail: "CSS at-rule",
              insertText: tag,
              range,
            });
          }
          return { suggestions };
        }
        const prefix = word.word.toLowerCase();
        for (const property of CSS_PROPERTIES) {
          if (!prefix || property.name.startsWith(prefix)) {
            suggestions.push({
              label: property.name,
              kind: 9,
              detail: property.detail,
              documentation: `${property.detail}${property.values ? `\n\nValues: ${property.values.join(", ")}` : ""}`,
              insertText: property.name,
              range,
            });
          }
        }
        return { suggestions };
      },
    }),
    languages.registerHoverProvider("css", {
      provideHover(model: unknown, position: Position): Hover | null {
        if (!enabled("hover", "hover")) {
          return null;
        }
        const textModel = model as TextModel;
        const word = textModel.getWordAtPosition(position);
        if (!word) {
          return null;
        }
        const property = CSS_PROPERTIES.find((item) => item.name === word.word);
        if (!property) {
          return null;
        }
        return {
          contents: [
            {
              value: `**${property.name}**\n\n${property.detail}${property.values ? `\n\nValues: \`${property.values.join("`, `")}\`` : ""}`,
            },
          ],
          range: new Range(
            position.lineNumber,
            word.startColumn,
            position.lineNumber,
            word.endColumn,
          ),
        };
      },
    }),
    languages.registerColorProvider("css", {
      provideDocumentColors(model: unknown): ColorInformation[] {
        if (!enabled("colors", "colorDecorators")) {
          return [];
        }
        const textModel = model as TextModel;
        const text = textModel.getValue();
        const colors: ColorInformation[] = [];
        const hexPattern = /#([0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})\b/g;
        let match = hexPattern.exec(text);
        while (match !== null) {
          const raw = match[1]!;
          const expand = (value: string) => (value.length === 1 ? `${value}${value}` : value);
          const normalized = raw.length <= 4 ? raw.split("").map(expand).join("") : raw;
          const r = Number.parseInt(normalized.slice(0, 2), 16) / 255;
          const g = Number.parseInt(normalized.slice(2, 4), 16) / 255;
          const b = Number.parseInt(normalized.slice(4, 6), 16) / 255;
          const a = normalized.length === 8 ? Number.parseInt(normalized.slice(6, 8), 16) / 255 : 1;
          const start = textModel.getPositionAt(match.index);
          const end = textModel.getPositionAt(match.index + match[0].length);
          colors.push({
            range: new Range(start.lineNumber, start.column, end.lineNumber, end.column),
            color: { red: r, green: g, blue: b, alpha: a },
          });
          match = hexPattern.exec(text);
        }
        return colors;
      },
    }),
  );
  return disposables;
}
