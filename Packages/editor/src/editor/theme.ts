import { Emitter } from "../core/events";

export interface ITokenThemeRule {
  token: string;
  foreground?: string;
  background?: string;
  fontStyle?: string;
}

export interface IColors {
  [colorId: string]: string;
}

export interface IStandaloneThemeData {
  base: "vs" | "vs-dark" | "hc-black" | "hc-light";
  inherit: boolean;
  rules: ITokenThemeRule[];
  colors?: IColors;
}

export interface ITheme {
  base: "vs" | "vs-dark" | "hc-black" | "hc-light";
  inherit: boolean;
  rules: ITokenThemeRule[];
  colors: IColors;
}

const defaultDarkColors: IColors = {
  "editor.background": "#1e1e1e",
  "editor.foreground": "#d4d4d4",
  "editorLineNumber.foreground": "#858585",
  "editorLineNumber.activeForeground": "#c6c6c6",
  "editor.lineHighlightBackground": "#2a2d2e",
  "editor.selectionBackground": "#264f78",
  "editor.inactiveSelectionBackground": "#3a3d41",
  "editorCursor.foreground": "#aeafad",
  "editorWidget.background": "#252526",
  "editorWidget.border": "#454545",
  "editorInput.background": "#3c3c3c",
  "editorInput.border": "#3c3c3c",
  focusBorder: "#007fd4",
  "list.activeSelectionBackground": "#04395e",
  "list.activeSelectionForeground": "#ffffff",
  "editor.findMatchBackground": "#515c6a",
  "editor.findMatchBorder": "#74879f",
  "editor.findMatchHighlightBackground": "#ea5c0055",
  "editor.findMatchHighlightBorder": "#ea5c00",
  "editorWhitespace.foreground": "#3b3b3b",
  "editorOverviewRuler.background": "#1e1e1e",
  "minimap.background": "#1e1e1e",
  "minimapSlider.background": "#79797933",
  "scrollbarSlider.background": "#79797966",
  "editorError.foreground": "#f14c4c",
  "editorWarning.foreground": "#cca700",
  "editorInfo.foreground": "#3794ff",
  "diffEditor.insertedTextBackground": "#9bb95533",
  "diffEditor.removedTextBackground": "#ff000033",
};

const defaultLightColors: IColors = {
  "editor.background": "#ffffff",
  "editor.foreground": "#000000",
  "editorLineNumber.foreground": "#237893",
  "editorLineNumber.activeForeground": "#0b216f",
  "editor.lineHighlightBackground": "#f3f3f3",
  "editor.selectionBackground": "#add6ff",
  "editor.inactiveSelectionBackground": "#e5ebf1",
  "editorCursor.foreground": "#000000",
  "editorWidget.background": "#f3f3f3",
  "editorWidget.border": "#c8c8c8",
  "editorInput.background": "#ffffff",
  "editorInput.border": "#cecece",
  focusBorder: "#0090f1",
  "list.activeSelectionBackground": "#0060c0",
  "list.activeSelectionForeground": "#ffffff",
  "editor.findMatchBackground": "#a8ac94",
  "editor.findMatchBorder": "#515c6a",
  "editor.findMatchHighlightBackground": "#ea5c0055",
  "editor.findMatchHighlightBorder": "#ea5c00",
  "editorWhitespace.foreground": "#b3b3b3",
  "editorOverviewRuler.background": "#ffffff",
  "minimap.background": "#ffffff",
  "minimapSlider.background": "#64646433",
  "scrollbarSlider.background": "#64646466",
  "editorError.foreground": "#e51400",
  "editorWarning.foreground": "#bf8803",
  "editorInfo.foreground": "#1a85ff",
  "diffEditor.insertedTextBackground": "#9bb95533",
  "diffEditor.removedTextBackground": "#ff000033",
};

const darkRules: ITokenThemeRule[] = [
  { token: "comment", foreground: "6A9955", fontStyle: "italic" },
  { token: "keyword", foreground: "C586C0" },
  { token: "keyword.operator", foreground: "D4D4D4" },
  { token: "string", foreground: "CE9178" },
  { token: "string.escape", foreground: "D7BA7D" },
  { token: "string.link", foreground: "CE9178" },
  { token: "number", foreground: "B5CEA8" },
  { token: "number.hex", foreground: "B5CEA8" },
  { token: "regexp", foreground: "D16969" },
  { token: "type", foreground: "4EC9B0" },
  { token: "type.identifier", foreground: "4EC9B0" },
  { token: "identifier", foreground: "9CDCFE" },
  { token: "identifier.function", foreground: "DCDCAA" },
  { token: "function", foreground: "DCDCAA" },
  { token: "variable", foreground: "9CDCFE" },
  { token: "attribute.name", foreground: "9CDCFE" },
  { token: "attribute.value", foreground: "CE9178" },
  { token: "tag", foreground: "569CD6" },
  { token: "metatag", foreground: "569CD6" },
  { token: "key", foreground: "9CDCFE" },
  { token: "operator", foreground: "D4D4D4" },
  { token: "delimiter", foreground: "D4D4D4" },
  { token: "delimiter.bracket", foreground: "FFD700" },
  { token: "text", foreground: "D4D4D4" },
  { token: "emphasis", foreground: "D4D4D4", fontStyle: "italic" },
  { token: "error", foreground: "F44747" },
];

const lightRules: ITokenThemeRule[] = [
  { token: "comment", foreground: "008000", fontStyle: "italic" },
  { token: "keyword", foreground: "0000FF" },
  { token: "string", foreground: "A31515" },
  { token: "number", foreground: "098658" },
  { token: "regexp", foreground: "811F3F" },
  { token: "type", foreground: "267F99" },
  { token: "type.identifier", foreground: "267F99" },
  { token: "identifier", foreground: "001080" },
  { token: "identifier.function", foreground: "795E26" },
  { token: "function", foreground: "795E26" },
  { token: "variable", foreground: "001080" },
  { token: "attribute.name", foreground: "E50000" },
  { token: "attribute.value", foreground: "0451A5" },
  { token: "tag", foreground: "800000" },
  { token: "metatag", foreground: "800000" },
  { token: "key", foreground: "0451A5" },
  { token: "operator", foreground: "000000" },
  { token: "delimiter", foreground: "000000" },
  { token: "text", foreground: "000000" },
  { token: "emphasis", foreground: "000000", fontStyle: "italic" },
  { token: "error", foreground: "E51400" },
];

const themes = new Map<string, ITheme>();
const themeEmitter = new Emitter<string>();
export const onDidChangeTheme = themeEmitter.event;

let currentTheme = "vs-dark";

function makeTheme(data: IStandaloneThemeData): ITheme {
  const baseColors =
    data.base === "vs" || data.base === "hc-light" ? defaultLightColors : defaultDarkColors;
  const baseRules = data.base === "vs" || data.base === "hc-light" ? lightRules : darkRules;
  const inherited = data.inherit ? baseRules : [];
  const ruleMap = new Map<string, ITokenThemeRule>();
  for (const rule of inherited) {
    ruleMap.set(rule.token, { ...rule });
  }
  for (const rule of data.rules) {
    const previous = ruleMap.get(rule.token);
    ruleMap.set(rule.token, { ...previous, ...rule });
  }
  return {
    base: data.base,
    inherit: data.inherit,
    rules: Array.from(ruleMap.values()),
    colors: { ...baseColors, ...(data.colors ?? {}) },
  };
}

themes.set("vs", makeTheme({ base: "vs", inherit: true, rules: [], colors: {} }));
themes.set("vs-dark", makeTheme({ base: "vs-dark", inherit: true, rules: [], colors: {} }));
themes.set(
  "hc-black",
  makeTheme({
    base: "hc-black",
    inherit: true,
    rules: [],
    colors: {
      "editor.background": "#000000",
      "editor.foreground": "#ffffff",
      "editor.lineHighlightBackground": "#000000",
    },
  }),
);
themes.set(
  "hc-light",
  makeTheme({
    base: "hc-light",
    inherit: true,
    rules: [],
    colors: {
      "editor.background": "#ffffff",
      "editor.foreground": "#000000",
      "editor.lineHighlightBackground": "#ffffff",
    },
  }),
);

export function defineTheme(themeName: string, themeData: IStandaloneThemeData): void {
  const theme = makeTheme(themeData);
  if (themeData.base === "hc-black") {
    theme.colors = {
      ...defaultDarkColors,
      ...theme.colors,
      "editor.background": "#000000",
      "editor.foreground": "#ffffff",
    };
  }
  themes.set(themeName, theme);
}

export function setTheme(themeName: string): void {
  if (!themes.has(themeName)) {
    return;
  }
  currentTheme = themeName;
  themeEmitter.fire(themeName);
}

export function getThemeName(): string {
  return currentTheme;
}

export function getTheme(themeName = currentTheme): ITheme {
  return themes.get(themeName) ?? themes.get("vs-dark")!;
}

export function getTokenStyle(
  tokenType: string,
  themeName?: string,
): { color?: string; fontStyle?: string } {
  const theme = getTheme(themeName);
  const normalized = tokenType.replace(/\.[^.]+$/, "");
  const parts = tokenType.split(".");
  let best: ITokenThemeRule | undefined;
  for (const rule of theme.rules) {
    if (rule.token === tokenType || normalized === rule.token || parts[0] === rule.token) {
      if (!best || rule.token.length > best.token.length) {
        best = rule;
      }
    }
    if (rule.token.startsWith(`${parts[0]}.`) && tokenType.startsWith(rule.token)) {
      if (!best || rule.token.length > best.token.length) {
        best = rule;
      }
    }
  }
  if (!best) {
    return {};
  }
  return {
    color: best.foreground ? `#${best.foreground}` : undefined,
    fontStyle: best.fontStyle,
  };
}

export function colorToHex(color: string): string {
  return color.startsWith("#") ? color : `#${color}`;
}

export function getThemeCssVariables(themeName = currentTheme): Record<string, string> {
  const theme = getTheme(themeName);
  const colors = theme.colors;
  const isLight = theme.base === "vs" || theme.base === "hc-light";
  const token = (name: string, fallback: string): string => {
    const style = getTokenStyleForTheme(theme, name);
    return style.color ?? fallback;
  };
  return {
    "--he-bg": colors["editor.background"] ?? "#1e1e1e",
    "--he-fg": colors["editor.foreground"] ?? "#d4d4d4",
    "--he-fg-muted": isLight ? "#6a6a6a" : "#9d9d9d",
    "--he-line-number": colors["editorLineNumber.foreground"] ?? "#858585",
    "--he-active-line-number": colors["editorLineNumber.activeForeground"] ?? "#c6c6c6",
    "--he-current-line": colors["editor.lineHighlightBackground"] ?? "transparent",
    "--he-selection": colors["editor.selectionBackground"] ?? "#264f78",
    "--he-cursor": colors["editorCursor.foreground"] ?? "#aeafad",
    "--he-cursor-secondary": colors["editorCursor.foreground"] ?? "#aeafad",
    "--he-widget-bg": colors["editorWidget.background"] ?? "#252526",
    "--he-widget-border": colors["editorWidget.border"] ?? "#454545",
    "--he-widget-shadow": isLight ? "0 2px 8px rgba(0,0,0,.16)" : "0 2px 8px rgba(0,0,0,.36)",
    "--he-input-bg": colors["editorInput.background"] ?? "#3c3c3c",
    "--he-input-border": colors["editorInput.border"] ?? "#3c3c3c",
    "--he-focus-border": colors["focusBorder"] ?? "#007fd4",
    "--he-list-active": colors["list.activeSelectionBackground"] ?? "#04395e",
    "--he-list-active-fg": colors["list.activeSelectionForeground"] ?? "#ffffff",
    "--he-find-match": colors["editor.findMatchBackground"] ?? "#515c6a",
    "--he-find-match-border": colors["editor.findMatchBorder"] ?? "#74879f",
    "--he-find-match-current": colors["editor.findMatchHighlightBackground"] ?? "#ea5c0055",
    "--he-find-match-current-border": colors["editor.findMatchHighlightBorder"] ?? "#ea5c00",
    "--he-word-highlight": isLight ? "#d9d9d9" : "#3a3d41",
    "--he-whitespace": colors["editorWhitespace.foreground"] ?? "#3b3b3b",
    "--he-minimap-bg": colors["minimap.background"] ?? colors["editor.background"] ?? "#1e1e1e",
    "--he-minimap-width": "76px",
    "--he-minimap-slider": colors["minimapSlider.background"] ?? "#79797933",
    "--he-overview-bg": colors["editorOverviewRuler.background"] ?? "#1e1e1e",
    "--he-scrollbar": colors["scrollbarSlider.background"] ?? "#79797966",
    "--he-border": colors["editorWidget.border"] ?? "#454545",
    "--he-toolbar-hover": isLight ? "#e8e8e8" : "#3a3d41",
    "--he-toolbar-active": isLight ? "#d0d0d0" : "#505050",
    "--he-comment": token("comment", "#6a9955"),
    "--he-keyword": token("keyword", "#c586c0"),
    "--he-string": token("string", "#ce9178"),
    "--he-number": token("number", "#b5cea8"),
    "--he-type": token("type", "#4ec9b0"),
    "--he-function": token("function", "#dcdcaa"),
    "--he-variable": token("variable", "#9cdcfe"),
    "--he-attribute": token("attribute.name", "#9cdcfe"),
    "--he-tag": token("tag", "#569cd6"),
    "--he-metatag": token("metatag", "#569cd6"),
    "--he-operator": token("operator", "#d4d4d4"),
    "--he-regex": token("regexp", "#d16969"),
    "--he-error": colors["editorError.foreground"] ?? "#f14c4c",
    "--he-warning": colors["editorWarning.foreground"] ?? "#cca700",
    "--he-info": colors["editorInfo.foreground"] ?? "#3794ff",
    "--he-diff-insert": colors["diffEditor.insertedTextBackground"] ?? "#9bb95533",
    "--he-diff-delete": colors["diffEditor.removedTextBackground"] ?? "#ff000033",
    "--he-symbol-icon": isLight ? "#007acc" : "#75beff",
  };
}

function getTokenStyleForTheme(
  theme: ITheme,
  tokenType: string,
): { color?: string; fontStyle?: string } {
  const normalized = tokenType.split(".")[0] ?? tokenType;
  let best: ITokenThemeRule | undefined;
  for (const rule of theme.rules) {
    if (
      rule.token === tokenType ||
      rule.token === normalized ||
      tokenType.startsWith(`${rule.token}.`)
    ) {
      if (!best || rule.token.length > best.token.length) {
        best = rule;
      }
    }
  }
  return best
    ? { color: best.foreground ? `#${best.foreground}` : undefined, fontStyle: best.fontStyle }
    : {};
}
