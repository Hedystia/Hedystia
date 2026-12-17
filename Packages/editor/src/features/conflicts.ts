import { Range } from "../core/range";
import { isFeatureEnabled } from "../editor/config";
import type { TextModel } from "../model/textModel";

export type ConflictChoice = "ours" | "theirs" | "both";

export interface MergeConflict {
  index: number;
  startLine: number;
  endLine: number;
  ours: string;
  theirs: string;
  base: string;
  startOffset: number;
  endOffset: number;
}

/** Parse Git-style conflict markers in text. */
export function parseMergeConflicts(text: string): MergeConflict[] {
  const lines = text.split(/\r\n|\r|\n/);
  const conflicts: MergeConflict[] = [];
  let offset = 0;
  let index = 0;
  while (index < lines.length) {
    const line = lines[index]!;
    if (line.startsWith("<<<<<<<")) {
      const startLine = index + 1;
      const startOffset = offset;
      const oursLines: string[] = [];
      const baseLines: string[] = [];
      const theirsLines: string[] = [];
      let section: "ours" | "base" | "theirs" = "ours";
      let cursor = index + 1;
      let currentOffset = offset + line.length + 1;
      while (cursor < lines.length) {
        const current = lines[cursor]!;
        if (current.startsWith("|||||||")) {
          section = "base";
          currentOffset += current.length + 1;
          cursor++;
          continue;
        }
        if (current.startsWith("=======")) {
          section = "theirs";
          currentOffset += current.length + 1;
          cursor++;
          continue;
        }
        if (current.startsWith(">>>>>>>")) {
          conflicts.push({
            index: conflicts.length,
            startLine,
            endLine: cursor + 1,
            ours: oursLines.join("\n"),
            theirs: theirsLines.join("\n"),
            base: baseLines.join("\n"),
            startOffset,
            endOffset: currentOffset + current.length,
          });
          offset = currentOffset + current.length + 1;
          index = cursor + 1;
          break;
        }
        if (section === "ours") {
          oursLines.push(current);
        } else if (section === "base") {
          baseLines.push(current);
        } else {
          theirsLines.push(current);
        }
        currentOffset += current.length + 1;
        cursor++;
      }
      if (index === startLine - 1 && cursor >= lines.length) {
        break;
      }
      if (index !== cursor + 1) {
        index = cursor;
      }
      continue;
    }
    offset += line.length + 1;
    index++;
  }
  return conflicts;
}

export interface ConflictResolution {
  text: string;
  removed: number;
}

export function resolveConflictText(
  conflict: MergeConflict,
  choice: ConflictChoice,
): ConflictResolution {
  if (choice === "ours") {
    return { text: conflict.ours, removed: 1 };
  }
  if (choice === "theirs") {
    return { text: conflict.theirs, removed: 1 };
  }
  return {
    text: [conflict.ours, conflict.theirs]
      .filter((part, index, array) => {
        if (part.length === 0) {
          return false;
        }
        return array.indexOf(part) === index;
      })
      .join("\n"),
    removed: 1,
  };
}

/** Navigate and resolve merge conflicts in a text model. */
export class MergeConflictResolver {
  private readonly model: TextModel;
  private currentIndex = -1;
  private readonly changeListeners = new Set<() => void>();

  constructor(model: TextModel) {
    this.model = model;
  }

  getConflicts(): MergeConflict[] {
    if (!isFeatureEnabled("mergeConflicts")) {
      return [];
    }
    return parseMergeConflicts(this.model.getValue());
  }

  getConflictCount(): number {
    return this.getConflicts().length;
  }

  getCurrentConflict(): MergeConflict | null {
    const conflicts = this.getConflicts();
    if (conflicts.length === 0) {
      this.currentIndex = -1;
      return null;
    }
    if (this.currentIndex < 0 || this.currentIndex >= conflicts.length) {
      this.currentIndex = 0;
    }
    return conflicts[this.currentIndex] ?? null;
  }

  nextConflict(): MergeConflict | null {
    const conflicts = this.getConflicts();
    if (conflicts.length === 0) {
      this.currentIndex = -1;
      return null;
    }
    this.currentIndex = (this.currentIndex + 1) % conflicts.length;
    return conflicts[this.currentIndex] ?? null;
  }

  previousConflict(): MergeConflict | null {
    const conflicts = this.getConflicts();
    if (conflicts.length === 0) {
      this.currentIndex = -1;
      return null;
    }
    this.currentIndex = (this.currentIndex - 1 + conflicts.length) % conflicts.length;
    return conflicts[this.currentIndex] ?? null;
  }

  resolve(index: number, choice: ConflictChoice): boolean {
    const conflict = this.getConflicts()[index];
    if (!conflict) {
      return false;
    }
    const text = this.model.getValue();
    const replacement = resolveConflictText(conflict, choice).text;
    this.model.setValue(
      `${text.slice(0, conflict.startOffset)}${replacement}${text.slice(conflict.endOffset)}`,
    );
    this.currentIndex = Math.min(index, Math.max(0, this.getConflicts().length - 1));
    for (const listener of this.changeListeners) {
      listener();
    }
    return true;
  }

  resolveCurrent(choice: ConflictChoice): boolean {
    const conflict = this.getCurrentConflict();
    if (!conflict) {
      return false;
    }
    return this.resolve(conflict.index, choice);
  }

  getConflictRange(): Range | null {
    const conflict = this.getCurrentConflict();
    if (!conflict) {
      return null;
    }
    return new Range(conflict.startLine, 1, conflict.endLine, 1);
  }

  onDidResolve(listener: () => void): { dispose(): void } {
    this.changeListeners.add(listener);
    return {
      dispose: () => {
        this.changeListeners.delete(listener);
      },
    };
  }
}
