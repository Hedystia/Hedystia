export enum KeyMod {
  CtrlCmd = 2048,
  Shift = 1024,
  Alt = 512,
  WinCtrl = 256,
}

export enum KeyCode {
  Unknown = 0,
  Backspace = 1,
  Tab = 2,
  Enter = 3,
  Escape = 9,
  Space = 10,
  PageUp = 11,
  PageDown = 12,
  End = 13,
  Home = 14,
  LeftArrow = 15,
  UpArrow = 16,
  RightArrow = 17,
  DownArrow = 18,
  Delete = 20,
  Digit0 = 21,
  Digit1 = 22,
  Digit2 = 23,
  Digit3 = 24,
  Digit4 = 25,
  Digit5 = 26,
  Digit6 = 27,
  Digit7 = 28,
  Digit8 = 29,
  Digit9 = 30,
  KeyA = 31,
  KeyB = 32,
  KeyC = 33,
  KeyD = 34,
  KeyE = 35,
  KeyF = 36,
  KeyG = 37,
  KeyH = 38,
  KeyI = 39,
  KeyJ = 40,
  KeyK = 41,
  KeyL = 42,
  KeyM = 43,
  KeyN = 44,
  KeyO = 45,
  KeyP = 46,
  KeyQ = 47,
  KeyR = 48,
  KeyS = 49,
  KeyT = 50,
  KeyU = 51,
  KeyV = 52,
  KeyW = 53,
  KeyX = 54,
  KeyY = 55,
  KeyZ = 56,
  F1 = 59,
  F2 = 60,
  F3 = 61,
  F4 = 62,
  F5 = 63,
  F6 = 64,
  F7 = 65,
  F8 = 66,
  F9 = 67,
  F10 = 68,
  F11 = 69,
  F12 = 70,
  Semicolon = 80,
  Equal = 81,
  Comma = 82,
  Minus = 83,
  Period = 84,
  Slash = 85,
  Backquote = 86,
  BracketLeft = 87,
  Backslash = 88,
  BracketRight = 89,
  Quote = 90,
}

const KEYCODE_BY_CODE: Record<string, KeyCode> = {
  Backspace: KeyCode.Backspace,
  Tab: KeyCode.Tab,
  Enter: KeyCode.Enter,
  Escape: KeyCode.Escape,
  Space: KeyCode.Space,
  PageUp: KeyCode.PageUp,
  PageDown: KeyCode.PageDown,
  End: KeyCode.End,
  Home: KeyCode.Home,
  ArrowLeft: KeyCode.LeftArrow,
  ArrowUp: KeyCode.UpArrow,
  ArrowRight: KeyCode.RightArrow,
  ArrowDown: KeyCode.DownArrow,
  Delete: KeyCode.Delete,
  Semicolon: KeyCode.Semicolon,
  Equal: KeyCode.Equal,
  Comma: KeyCode.Comma,
  Minus: KeyCode.Minus,
  Period: KeyCode.Period,
  Slash: KeyCode.Slash,
  Backquote: KeyCode.Backquote,
  BracketLeft: KeyCode.BracketLeft,
  Backslash: KeyCode.Backslash,
  BracketRight: KeyCode.BracketRight,
  Quote: KeyCode.Quote,
};

export function keyCodeFromKeyboardEvent(event: KeyboardEvent): KeyCode {
  if (/^Key[A-Z]$/.test(event.code)) {
    return KeyCode[`Key${event.code.slice(3)}` as keyof typeof KeyCode] as unknown as KeyCode;
  }
  if (/^Digit[0-9]$/.test(event.code)) {
    return KeyCode[`Digit${event.code.slice(5)}` as keyof typeof KeyCode] as unknown as KeyCode;
  }
  if (/^F([1-9]|1[0-2])$/.test(event.code)) {
    return KeyCode[event.code as keyof typeof KeyCode] as unknown as KeyCode;
  }
  if (KEYCODE_BY_CODE[event.code] !== undefined) {
    return KEYCODE_BY_CODE[event.code]!;
  }
  return KeyCode.Unknown;
}

export function keyModFromEvent(event: KeyboardEvent | MouseEvent): number {
  let mod = 0;
  if (event.shiftKey) {
    mod |= KeyMod.Shift;
  }
  if (event.ctrlKey || event.metaKey) {
    mod |= KeyMod.CtrlCmd;
  }
  if (event.altKey) {
    mod |= KeyMod.Alt;
  }
  return mod;
}

export function keybindingFromEvent(event: KeyboardEvent): number {
  return keyModFromEvent(event) | keyCodeFromKeyboardEvent(event);
}

export class KeyChord {
  constructor(
    readonly modifiers: number,
    readonly keyCode: KeyCode,
    readonly secondaryModifiers?: number,
    readonly secondaryKeyCode?: KeyCode,
  ) {}

  static fromParts(
    modifiers: number,
    keyCode: KeyCode,
    secondaryModifiers?: number,
    secondaryKeyCode?: KeyCode,
  ): KeyChord {
    return new KeyChord(modifiers, keyCode, secondaryModifiers, secondaryKeyCode);
  }

  firstPart(): number {
    return this.modifiers | this.keyCode;
  }
}

export enum KeybindingWeight {
  Builtin = 0,
  EditorCore = 100,
  EditorContrib = 200,
  External = 1000,
  WorkbenchContrib = 200,
  EditorTextFocus = 100,
}
