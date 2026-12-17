import { editorCss } from "../styles/editorCss";

let stylesInjected = false;
let measureCanvas: HTMLCanvasElement | null = null;

export function ensureStyles(): void {
  if (stylesInjected || typeof document === "undefined") {
    return;
  }
  stylesInjected = true;
  const style = document.createElement("style");
  style.setAttribute("data-hedystia-editor", "");
  style.textContent = editorCss;
  document.head.appendChild(style);
}

export function createElement<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  if (className) {
    element.className = className;
  }
  return element;
}

export function measureCharWidth(fontFamily: string, fontSize: number): number {
  if (typeof document === "undefined") {
    return fontSize * 0.6;
  }
  if (typeof measureCanvas === "undefined" || measureCanvas === null) {
    measureCanvas = document.createElement("canvas");
  }
  const context = measureCanvas.getContext("2d");
  if (!context) {
    return fontSize * 0.6;
  }
  context.font = `${fontSize}px ${fontFamily}`;
  const width = context.measureText("M").width;
  return width > 0 ? width : fontSize * 0.6;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function isTextInput(element: Element | null): boolean {
  if (!element) {
    return false;
  }
  const tag = element.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || (element as HTMLElement).isContentEditable;
}
