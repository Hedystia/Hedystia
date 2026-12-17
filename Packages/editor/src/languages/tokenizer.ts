import type { IMonarchLanguage, IMonarchLanguageRuleAction, ITokenizeLineResult } from "./types";

interface CompiledRule {
  regex: RegExp;
  action: string | IMonarchLanguageRuleAction;
}

function cloneSticky(regex: RegExp): RegExp {
  const flags = `${regex.flags.replace(/[gy]/g, "")}y`;
  return new RegExp(regex.source, flags);
}

function compileRules(
  language: IMonarchLanguage,
  stateName: string,
  seen = new Set<string>(),
): CompiledRule[] {
  if (seen.has(stateName)) {
    return [];
  }
  seen.add(stateName);
  const rules = language.tokenizer[stateName] ?? [];
  const compiled: CompiledRule[] = [];
  for (const rule of rules) {
    if (Array.isArray(rule)) {
      const [regex, action] = rule;
      compiled.push({
        regex: cloneSticky(regex as RegExp),
        action: action as string | IMonarchLanguageRuleAction,
      });
    } else if (rule instanceof RegExp) {
      compiled.push({ regex: cloneSticky(rule), action: "defaultToken" });
    } else if (typeof rule === "string" && rule.startsWith("@")) {
      const includeName = rule.slice(1);
      compiled.push(...compileRules(language, includeName, seen));
    } else if (typeof rule === "object" && rule && "include" in rule) {
      const includeName = String((rule as { include?: string }).include ?? "").replace(/^@/, "");
      compiled.push(...compileRules(language, includeName, seen));
    }
  }
  return compiled;
}

export class MonarchTokenizer {
  private readonly language: IMonarchLanguage;
  private readonly languageId: string;
  private readonly states = new Map<string, CompiledRule[]>();

  constructor(languageId: string, language: IMonarchLanguage) {
    this.languageId = languageId;
    this.language = language;
  }

  private getRules(state: string): CompiledRule[] {
    let rules = this.states.get(state);
    if (!rules) {
      rules = compileRules(this.language, state);
      this.states.set(state, rules);
    }
    return rules;
  }

  tokenize(line: string, stateStack: string[] = ["root"]): ITokenizeLineResult {
    const stack = stateStack.length > 0 ? stateStack.slice() : ["root"];
    const tokens: Array<{ offset: number; type: string }> = [];
    let position = 0;
    let guard = 0;
    const defaultToken = this.language.defaultToken ?? "";
    const postfix = this.language.tokenPostfix ?? `.${this.languageId}`;

    const pushToken = (offset: number, type: string) => {
      const last = tokens[tokens.length - 1];
      if (last && last.offset === offset) {
        last.type = type;
        return;
      }
      if (last && last.type === type) {
        return;
      }
      tokens.push({ offset, type });
    };

    while (position <= line.length) {
      const state = stack[stack.length - 1] ?? "root";
      const rules = this.getRules(state);
      let matched = false;

      if (position === line.length) {
        pushToken(position, defaultToken);
        break;
      }

      for (const rule of rules) {
        rule.regex.lastIndex = position;
        const match = rule.regex.exec(line);
        if (!match || match.index !== position) {
          continue;
        }
        const matchedText = match[0];
        if (matchedText.length === 0) {
          continue;
        }
        let action = rule.action;
        let token = typeof action === "string" ? action : (action.token ?? defaultToken);
        if (typeof action === "object" && action.cases) {
          let caseAction = action.cases[matchedText];
          if (caseAction === undefined) {
            const keywords = this.language.keywords;
            const typeKeywords = this.language.typeKeywords;
            if (Array.isArray(keywords) && keywords.includes(matchedText)) {
              caseAction = action.cases["@keywords"];
            } else if (Array.isArray(typeKeywords) && typeKeywords.includes(matchedText)) {
              caseAction = action.cases["@typeKeywords"];
            }
            if (caseAction === undefined) {
              caseAction = action.cases["@default"];
            }
          }
          if (caseAction !== undefined) {
            if (typeof caseAction === "string") {
              token = caseAction;
            } else {
              token = caseAction.token ?? token;
              action = { ...action, ...caseAction };
            }
          }
        }
        if (token === "$S2" || token === "@defaultToken") {
          token = defaultToken;
        }
        if (typeof token === "string" && token.includes("$")) {
          token = token.replace(/\$(\d+)/g, (_all, index) => match[Number(index)] ?? "");
        }
        const tokenType = token ? `${token}${postfix}` : defaultToken;
        pushToken(position, tokenType);

        if (typeof action === "object") {
          if (action.push) {
            stack.push(action.push);
          }
          if (action.pop) {
            for (let count = 0; count < action.pop; count++) {
              if (stack.length > 1) {
                stack.pop();
              }
            }
          }
          if (action.switchTo) {
            stack[stack.length - 1] = action.switchTo;
          } else if (action.next === "@pop") {
            if (stack.length > 1) {
              stack.pop();
            }
          } else if (action.next && action.next !== "@push") {
            stack[stack.length - 1] = action.next;
          } else if (action.next === undefined && action.pop === undefined) {
            // keep state
          }
        }

        position += matchedText.length;
        matched = true;
        break;
      }

      if (!matched) {
        const char = line[position] ?? "";
        pushToken(position, defaultToken);
        position += Math.max(1, char.length);
      }
      if (++guard > 100000) {
        break;
      }
    }

    return { tokens, ruleStack: stack };
  }
}

export function defaultTokenizeLine(
  line: string,
  languageId: string,
  stack: string[] = ["root"],
): ITokenizeLineResult {
  const provider = new MonarchTokenizer(languageId, {
    tokenizer: {
      root: [
        [/\/\/.*$/, "comment"],
        [/\/\*/, { token: "comment", next: "comment" }],
        [/\s+/, "white"],
        [/\d+(?:\.\d+)?/, "number"],
        [/[{}()[\]]/, "delimiter"],
        [/[a-zA-Z_$][\w$]*/, "identifier"],
      ],
      comment: [
        [/[^/*]+/, "comment"],
        [/\*\//, { token: "comment", next: "@pop" }],
        [/[/*]/, "comment"],
      ],
    },
  });
  try {
    return provider.tokenize(line, stack);
  } catch {
    return { tokens: [{ offset: 0, type: "" }], ruleStack: stack };
  }
}

export function tokenizeLines(
  lines: string[],
  _languageId: string,
  tokenizer: (line: string, stack: string[]) => ITokenizeLineResult,
): Array<{ offset: number; type: string }>[] {
  let stack = ["root"];
  const result: Array<{ offset: number; type: string }>[] = [];
  for (const line of lines) {
    const tokenized = tokenizer(line, stack);
    result.push(tokenized.tokens);
    stack = tokenized.ruleStack;
  }
  return result;
}
