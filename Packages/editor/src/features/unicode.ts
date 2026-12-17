export interface GraphemeSegment {
  segment: string;
  index: number;
}

function segmenter(): Intl.Segmenter | null {
  if (typeof Intl === "undefined" || typeof Intl.Segmenter !== "function") {
    return null;
  }
  return new Intl.Segmenter(undefined, { granularity: "grapheme" });
}

export function splitGraphemes(text: string): GraphemeSegment[] {
  const instance = segmenter();
  if (!instance) {
    return Array.from(text).map((segment, index) => ({ segment, index }));
  }
  return Array.from(instance.segment(text), (item) => ({
    segment: item.segment,
    index: item.index,
  }));
}

export function graphemeLength(text: string): number {
  return splitGraphemes(text).length;
}

/** Move an offset by one visible character, including emoji and accents. */
export function moveOffsetByGrapheme(text: string, offset: number, direction: -1 | 1): number {
  const clamped = Math.max(0, Math.min(text.length, offset));
  if (direction === 1) {
    const next = splitGraphemes(text.slice(clamped))[0];
    return clamped + (next?.segment.length ?? 0);
  }
  const prefix = text.slice(0, clamped);
  const parts = splitGraphemes(prefix);
  const last = parts[parts.length - 1];
  return last ? last.index : clamped;
}

/** Return the offset range for deleting one visible character before the cursor. */
export function previousGraphemeRange(
  text: string,
  offset: number,
): { start: number; end: number } | null {
  const clamped = Math.max(0, Math.min(text.length, offset));
  if (clamped === 0) {
    return null;
  }
  const start = moveOffsetByGrapheme(text, clamped, -1);
  return { start, end: clamped };
}

/** Return the offset range for deleting one visible character after the cursor. */
export function nextGraphemeRange(
  text: string,
  offset: number,
): { start: number; end: number } | null {
  const clamped = Math.max(0, Math.min(text.length, offset));
  if (clamped >= text.length) {
    return null;
  }
  const end = moveOffsetByGrapheme(text, clamped, 1);
  return { start: clamped, end };
}

export function isBidirectional(character: string): boolean {
  return /[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF\u200F\u200E]/.test(character);
}
