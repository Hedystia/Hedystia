export interface SnippetTabStop {
  index: number;
  start: number;
  end: number;
}

export interface ParsedSnippet {
  text: string;
  tabStops: SnippetTabStop[];
}

/**
 * Expand common snippet placeholders such as `${1:name}`, `$1` and `$0`.
 * Returns plain text and the ranges of the placeholders in that text.
 */
export function parseSnippet(source: string): ParsedSnippet {
  let text = "";
  const tabStops: SnippetTabStop[] = [];
  let index = 0;

  while (index < source.length) {
    const char = source[index]!;
    if (char === "\\" && index + 1 < source.length) {
      text += source[index + 1];
      index += 2;
      continue;
    }
    if (char === "$" && source[index + 1] === "{") {
      const close = source.indexOf("}", index + 2);
      if (close !== -1) {
        const body = source.slice(index + 2, close);
        const colon = body.indexOf(":");
        const rawIndex = colon === -1 ? body : body.slice(0, colon);
        const placeholderText = colon === -1 ? "" : body.slice(colon + 1);
        const number = Number(rawIndex);
        if (/^\d+$/.test(rawIndex) && Number.isFinite(number)) {
          const start = text.length;
          const parsedPlaceholder = parseSnippet(placeholderText);
          text += parsedPlaceholder.text;
          const end = text.length;
          tabStops.push({ index: number, start, end });
          for (const nested of parsedPlaceholder.tabStops) {
            tabStops.push({
              index: nested.index,
              start: start + nested.start,
              end: start + nested.end,
            });
          }
          index = close + 1;
          continue;
        }
      }
    }
    if (char === "$" && /\d/.test(source[index + 1] ?? "")) {
      let endIndex = index + 1;
      while (endIndex < source.length && /\d/.test(source[endIndex] ?? "")) {
        endIndex++;
      }
      const number = Number(source.slice(index + 1, endIndex));
      const position = text.length;
      tabStops.push({ index: number, start: position, end: position });
      index = endIndex;
      continue;
    }
    text += char;
    index++;
  }

  tabStops.sort((a, b) => a.index - b.index || a.start - b.start);
  return { text, tabStops };
}

/** Convert plain text to a snippet string by adding one field. */
export function toSnippet(text: string, placeholder = "value"): string {
  return `${text}\${1:${placeholder}}`;
}

const VOID_TAGS = new Set([
  "area",
  "base",
  "br",
  "col",
  "embed",
  "hr",
  "img",
  "input",
  "link",
  "meta",
  "param",
  "source",
  "track",
  "wbr",
]);

function expandHtmlPart(part: string): string {
  const textMatch = /^\{(.*)\}$/.exec(part);
  if (textMatch) {
    return textMatch[1] ?? "";
  }
  if (part === "!") {
    return "<!DOCTYPE html>";
  }
  const repeatMatch = /\*(\d+)$/.exec(part);
  const repeat = repeatMatch ? Math.max(1, Math.min(100, Number(repeatMatch[1]))) : 1;
  const clean = repeatMatch ? part.slice(0, -repeatMatch[0].length) : part;
  const match = /^([a-zA-Z][\w-]*)?((?:[.#][\w-]+)*)$/.exec(clean);
  if (!match) {
    return part;
  }
  const tag = match[1] ?? "div";
  const suffix = match[2] ?? "";
  let id = "";
  const classes: string[] = [];
  for (const token of suffix.match(/[.#][\w-]+/g) ?? []) {
    if (token.startsWith("#")) {
      id = token.slice(1);
    } else {
      classes.push(token.slice(1));
    }
  }
  const attributes: string[] = [];
  if (id) {
    attributes.push(`id="${id}"`);
  }
  if (classes.length > 0) {
    attributes.push(`class="${classes.join(" ")}"`);
  }
  const open = `<${tag}${attributes.length > 0 ? ` ${attributes.join(" ")}` : ""}>`;
  const element = VOID_TAGS.has(tag) ? open.replace(/>$/, " />") : `${open}</${tag}>`;
  return element.repeat(repeat);
}

export interface EmmetResult {
  text: string;
  kind: "html" | "css";
}

const CSS_SHORTCUTS: Record<string, string> = {
  d: "display",
  m: "margin",
  mt: "margin-top",
  mr: "margin-right",
  mb: "margin-bottom",
  ml: "margin-left",
  mx: "margin-left",
  my: "margin-top",
  p: "padding",
  pt: "padding-top",
  pr: "padding-right",
  pb: "padding-bottom",
  pl: "padding-left",
  bg: "background",
  bgc: "background-color",
  c: "color",
  f: "font",
  fs: "font-size",
  fw: "font-weight",
  w: "width",
  h: "height",
  pos: "position",
  ta: "text-align",
};

const CSS_VALUES: Record<string, string> = {
  d: "display",
  f: "flex",
  b: "block",
  i: "inline",
  n: "none",
  g: "grid",
  a: "center",
  l: "left",
  r: "right",
  j: "justify",
  sb: "space-between",
  rel: "relative",
  abs: "absolute",
  fix: "fixed",
  st: "static",
};

/** Expand a small useful subset of Emmet abbreviations. */
export function expandEmmet(abbreviation: string, kind: "html" | "css" = "html"): EmmetResult {
  const trimmed = abbreviation.trim();
  if (kind === "css") {
    const match = /^([a-z]+)([-]?)(\d+)$/i.exec(trimmed);
    if (match) {
      const property = CSS_SHORTCUTS[match[1]!.toLowerCase()] ?? match[1]!.toLowerCase();
      const value = `${match[3]}px`;
      return { kind, text: `${property}: ${value};` };
    }
    const pair = /^([a-z]+):(.+)$/i.exec(trimmed);
    if (pair) {
      const property = CSS_SHORTCUTS[pair[1]!.toLowerCase()] ?? pair[1]!.toLowerCase();
      const rawValue = pair[2]!;
      const value = CSS_VALUES[rawValue.toLowerCase()] ?? rawValue;
      return { kind, text: `${property}: ${value};` };
    }
    const shorthand = /^([a-z]+)$/i.exec(trimmed);
    if (shorthand) {
      const property = CSS_SHORTCUTS[shorthand[1]!.toLowerCase()];
      if (property) {
        return { kind, text: `${property}: ;` };
      }
    }
    return { kind, text: `${trimmed};` };
  }
  const parts = trimmed.split(">");
  const build = (index: number): string => {
    const part = parts[index]?.trim() ?? "";
    const html = expandHtmlPart(part);
    if (
      index < parts.length - 1 &&
      !VOID_TAGS.has((part.match(/^[a-zA-Z][\w-]*/) ?? ["div"])[0]!)
    ) {
      const child = build(index + 1);
      return html.replace(
        /<\/[a-zA-Z][\w-]*>$/,
        `${child}</${(part.match(/^[a-zA-Z][\w-]*/) ?? ["div"])[0]}>`,
      );
    }
    return html;
  };
  return { kind, text: build(0) };
}

export function isEmmetAbbreviation(value: string): boolean {
  return /^[a-zA-Z][\w-]*(?:[.#][\w-]+)*(?:\*\d+)?(?:>[a-zA-Z][\w-]*(?:[.#][\w-]+)*(?:\*\d+)?)*$/.test(
    value,
  );
}
