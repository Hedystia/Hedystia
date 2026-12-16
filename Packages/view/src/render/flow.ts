/**
 * Flow components for @hedystia/view
 *
 * Provides Show, For, Index, Switch, Match, Portal, Suspense, ErrorBoundary.
 */

import { effect } from "../jsx/element";
import { tick } from "../scheduler";
import { isRawHTML } from "../server/trusted";
import { createDetachedRoot, onCleanup as signalOnCleanup, val } from "../signal";
import type { Accessor } from "../types";
import { adoptedNode, isHydrating, onHydrate, stageNode } from "./hydration";

/** @internal - A rendered branch with its own reactive owner. */
interface Branch {
  nodes: Node[];
  dispose: () => void;
}

/** @internal - Render content in an isolated reactive root (never tracked by the caller). */
function createBranch(content: () => any): Branch {
  let nodes: Node[] = [];
  let dispose: (() => void) | undefined;
  createDetachedRoot((stop) => {
    dispose = stop;
    nodes = resolveNodes(content());
  });
  return {
    nodes,
    dispose: () => dispose?.(),
  };
}

/** @internal - Dispose a branch's reactive work and remove its DOM nodes. */
function clearBranch(branch: Branch | null): void {
  if (!branch) {
    return;
  }
  branch.dispose();
  removeNodes(branch.nodes);
}

/** @internal - Place branch nodes in order directly after a marker. */
function placeBranches(container: Comment, branches: Branch[]): void {
  const nodes: Node[] = [];
  for (const branch of branches) {
    nodes.push(...branch.nodes);
  }
  if (!container.parentNode) {
    insertNodesAfter(container, nodes);
    return;
  }
  let cursor: Node | null = container.nextSibling;
  for (const node of nodes) {
    if (node === cursor) {
      cursor = cursor.nextSibling;
    } else {
      container.parentNode.insertBefore(node, cursor);
    }
  }
  flushPending(nodes);
}

/**
 * Check if running in browser
 */
const isBrowser = typeof document !== "undefined";

/** @internal - Map of markers with pending insertions (for nested flow components) */
const pendingInsertions = new Map<Comment, () => void>();

/** @internal - After inserting nodes, flush any pending insertions for markers among them */
export function flushPending(nodes: Node[]): void {
  for (const node of nodes) {
    if (node instanceof Comment && pendingInsertions.has(node)) {
      const pending = pendingInsertions.get(node)!;
      pendingInsertions.delete(node);
      pending();
    }
  }
}

/** @internal - Insert multiple nodes sequentially after a marker */
function insertNodesAfter(marker: Comment, nodes: Node[]): void {
  const doInsert = () => {
    if (marker.parentNode) {
      let ref: Node = marker;
      for (const node of nodes) {
        if (!node.parentNode) {
          marker.parentNode!.insertBefore(node, ref.nextSibling);
        }
        ref = node;
      }
      flushPending(nodes);
    }
  };

  if (marker.parentNode) {
    doInsert();
  } else {
    // If no parent yet, we wait a bit, but also we can check if it's attached later.
    pendingInsertions.set(marker, doInsert);
    signalOnCleanup(() => pendingInsertions.delete(marker));
    // Use queueMicrotask as a fallback
    queueMicrotask(() => {
      if (pendingInsertions.has(marker) && marker.parentNode) {
        pendingInsertions.delete(marker);
        doInsert();
      }
    });
  }
}

/** @internal - Remove a node from the DOM if attached */
function removeNode(node: Node | null): void {
  if (node?.parentNode) {
    node.parentNode.removeChild(node);
  }
}

/** @internal - Remove multiple nodes from the DOM */
function removeNodes(nodes: Node[]): void {
  for (const node of nodes) {
    removeNode(node);
  }
}

/** @internal - Resolve any content value into an array of DOM nodes */
export function resolveNodes(content: any): Node[] {
  if (isRawHTML(content)) {
    const template = document.createElement("template");
    template.innerHTML = content.html;
    return Array.from(template.content.childNodes);
  }
  if (content == null || content === false) {
    return [];
  }
  if (typeof content === "function") {
    // Use val() to unwrap and register dependencies if it's a reactive accessor
    return resolveNodes(val(content));
  }
  if (Array.isArray(content)) {
    const result: Node[] = [];
    for (const item of content) {
      result.push(...resolveNodes(item));
    }
    return result;
  }
  if (content instanceof DocumentFragment) {
    return Array.from(content.childNodes);
  }
  if (
    content instanceof HTMLElement ||
    content instanceof Text ||
    content instanceof Comment ||
    (typeof SVGElement !== "undefined" && content instanceof SVGElement)
  ) {
    return [stageNode(adoptedNode(content))];
  }
  if (typeof content === "string" || typeof content === "number") {
    return [document.createTextNode(String(content))];
  }
  return [];
}

/**
 * Conditionally render children based on a condition
 */
export function Show<T>(props: { when: T | Accessor<T>; fallback?: any; children: any }): any {
  // SSR mode: evaluate condition and return appropriate content
  if (!isBrowser) {
    const cond = val(props.when);
    if (cond && props.children) {
      return typeof props.children === "function" ? props.children() : props.children;
    }
    if (props.fallback) {
      return typeof props.fallback === "function" ? props.fallback() : props.fallback;
    }
    return "";
  }

  let container = document.createComment("show");
  let branch: Branch | null = null;
  onHydrate((resolve) => {
    container = resolve(container);
    if (branch) {
      branch.nodes = branch.nodes.map(resolve);
    }
  });

  const renderBranch = (content: any) => {
    const previous = branch;
    branch = null;
    clearBranch(previous);
    const next = createBranch(() => content);
    branch = next;
    if (next.nodes.length > 0) {
      insertNodesAfter(container, next.nodes);
    }
  };

  signalOnCleanup(() => {
    const previous = branch;
    branch = null;
    clearBranch(previous);
  });

  let rendered = false;
  let open = false;
  effect(() => {
    // Only the condition is tracked. Children run in their own root and
    // their signal reads never subscribe this effect.
    const nextOpen = Boolean(val(props.when));
    if (rendered && nextOpen === open) {
      // Keep the existing branch DOM when truthiness did not change.
      return;
    }
    rendered = true;
    open = nextOpen;
    renderBranch(nextOpen ? props.children : props.fallback);
  });

  return container;
}

/**
 * Render a list with keyed items for efficient updates
 */
export function For<T>(props: {
  each: T[] | Accessor<T[]>;
  key?: (item: T) => string | number;
  children: (item: T, index: number) => any;
}): any {
  // SSR mode: render all items
  if (!isBrowser) {
    const items = val(props.each);
    if (!Array.isArray(items) || items.length === 0) {
      return "";
    }
    return items.map((item, i) => {
      return props.children(item, i);
    });
  }

  let container = document.createComment("for");
  let records: Array<{ key: any; item: T; index: number; branch: Branch }> = [];
  onHydrate((resolve) => {
    container = resolve(container);
    for (const record of records) {
      record.branch.nodes = record.branch.nodes.map(resolve);
    }
  });

  signalOnCleanup(() => {
    for (const record of records) {
      clearBranch(record.branch);
    }
    records = [];
  });

  effect(() => {
    const items = val(props.each);
    const list = Array.isArray(items) ? items : [];
    const previous = records.slice();
    const used = new Set<(typeof records)[number]>();
    const next: typeof records = [];

    for (let i = 0; i < list.length; i++) {
      const item = list[i]!;
      const key = props.key ? props.key(item) : item;
      let match: (typeof records)[number] | undefined;
      for (const record of previous) {
        if (used.has(record)) {
          continue;
        }
        if (record.index === i && Object.is(record.key, key) && Object.is(record.item, item)) {
          match = record;
          break;
        }
      }
      if (match) {
        used.add(match);
        next.push(match);
      } else {
        next.push({
          key,
          item,
          index: i,
          branch: createBranch(() => props.children(item, i)),
        });
      }
    }

    for (const record of previous) {
      if (!used.has(record)) {
        clearBranch(record.branch);
      }
    }

    records = next;
    placeBranches(
      container,
      next.map((record) => record.branch),
    );
  });

  return container;
}

/**
 * Render a list with index-based tracking
 */
export function Index<T>(props: {
  each: T[] | Accessor<T[]>;
  children: (item: T, index: number) => any;
}): any {
  // SSR mode: render all items by index
  if (!isBrowser) {
    const items = val(props.each);
    if (!Array.isArray(items) || items.length === 0) {
      return "";
    }
    return items.map((item, i) => {
      return props.children(item, i);
    });
  }

  let container = document.createComment("index");
  let records: Array<{ item: T; index: number; branch: Branch }> = [];
  onHydrate((resolve) => {
    container = resolve(container);
    for (const record of records) {
      record.branch.nodes = record.branch.nodes.map(resolve);
    }
  });

  signalOnCleanup(() => {
    for (const record of records) {
      clearBranch(record.branch);
    }
    records = [];
  });

  effect(() => {
    const items = val(props.each);
    const list = Array.isArray(items) ? items : [];
    const previous = records;
    const next: typeof records = [];

    for (let i = 0; i < list.length; i++) {
      const item = list[i]!;
      const old = previous[i];
      if (old && old.index === i && Object.is(old.item, item)) {
        next.push(old);
        continue;
      }
      if (old) {
        clearBranch(old.branch);
      }
      next.push({
        item,
        index: i,
        branch: createBranch(() => props.children(item, i)),
      });
    }
    for (let i = list.length; i < previous.length; i++) {
      clearBranch(previous[i]!.branch);
    }

    records = next;
    placeBranches(
      container,
      next.map((record) => record.branch),
    );
  });

  return container;
}

/**
 * Switch component for mutually exclusive conditions
 */
export function Switch(props: { fallback?: any; children: any }): any {
  // SSR mode: evaluate matches
  if (!isBrowser) {
    const children = props.children;
    if (Array.isArray(children)) {
      for (const child of children) {
        if (child && typeof child === "object" && "_matchWhen" in child) {
          const when = (child as any)._matchWhen;
          const condition = val(when);
          if (condition) {
            return (child as any)._matchChildren;
          }
        }
      }
    }
    return props.fallback || "";
  }

  let container = document.createComment("switch");
  let branch: Branch | null = null;
  onHydrate((resolve) => {
    container = resolve(container);
    if (branch) {
      branch.nodes = branch.nodes.map(resolve);
    }
  });

  const renderBranch = (content: any) => {
    const previous = branch;
    branch = null;
    clearBranch(previous);
    const next = createBranch(() => content);
    branch = next;
    if (next.nodes.length > 0) {
      insertNodesAfter(container, next.nodes);
    }
  };

  signalOnCleanup(() => {
    const previous = branch;
    branch = null;
    clearBranch(previous);
  });

  let rendered = false;
  let currentMatch: any = null;
  effect(() => {
    const children = props.children;
    let match: any = null;
    let content: any = props.fallback;

    if (Array.isArray(children)) {
      for (const child of children) {
        if (child && (child as any)._matchWhen) {
          const when = (child as any)._matchWhen;
          const condition = val(when);
          if (condition) {
            match = child;
            content = (child as any)._matchChildren;
            break;
          }
        }
      }
    }

    if (rendered && match === currentMatch) {
      return;
    }
    rendered = true;
    currentMatch = match;
    renderBranch(content);
  });

  return container;
}

/**
 * Match component for use inside Switch
 */
export function Match<T>(props: { when: T | Accessor<T>; children: any }): any {
  // SSR mode: return marker object
  if (!isBrowser) {
    const marker: Record<string, unknown> = {};
    marker._matchWhen = props.when;
    marker._matchChildren = props.children;
    return marker;
  }

  const marker = document.createComment("match");
  (marker as any)._matchWhen = props.when;
  (marker as any)._matchChildren = props.children;
  return marker;
}

/**
 * Portal component for rendering outside the current DOM hierarchy
 */
export function Portal(props: { mount?: HTMLElement; children: any }): any {
  // SSR mode: just render children inline
  if (!isBrowser) {
    if (typeof props.children === "function") {
      return props.children();
    }
    return props.children;
  }

  let container = document.createComment("portal");
  const mountPoint = props.mount || document.body;
  let branch: Branch | null = null;
  onHydrate((resolve) => {
    container = resolve(container);
    if (branch) {
      branch.nodes = branch.nodes.map(resolve);
      for (const node of branch.nodes) {
        mountPoint.appendChild(node);
      }
    }
  });

  const doRender = () => {
    const previous = branch;
    branch = null;
    clearBranch(previous);
    const next = createBranch(() => props.children);
    branch = next;
    if (isHydrating()) {
      insertNodesAfter(container, next.nodes);
    } else {
      for (const node of next.nodes) {
        mountPoint.appendChild(node);
      }
    }
  };

  effect(() => {
    if (container.parentNode) {
      doRender();
    } else {
      pendingInsertions.set(container, doRender);
      signalOnCleanup(() => pendingInsertions.delete(container));
    }
  });

  signalOnCleanup(() => {
    pendingInsertions.delete(container);
    const previous = branch;
    branch = null;
    clearBranch(previous);
  });

  return container;
}

/**
 * Suspense component for async loading states
 */
export function Suspense(props: { fallback?: any; children: any }): any {
  if (!isBrowser) {
    if (typeof props.children === "function") {
      return props.children();
    }
    return props.children;
  }

  let container = document.createComment("suspense");
  let renderedBranch: Branch | null = null;
  let fallbackBranch: Branch | null = null;
  onHydrate((resolve) => {
    container = resolve(container);
    if (renderedBranch) {
      renderedBranch.nodes = renderedBranch.nodes.map(resolve);
    }
    if (fallbackBranch) {
      fallbackBranch.nodes = fallbackBranch.nodes.map(resolve);
    }
  });

  signalOnCleanup(() => {
    const rendered = renderedBranch;
    const fallback = fallbackBranch;
    renderedBranch = null;
    fallbackBranch = null;
    clearBranch(rendered);
    clearBranch(fallback);
  });

  initialRender(() => {
    try {
      if (fallbackBranch) {
        clearBranch(fallbackBranch);
        fallbackBranch = null;
      }
      if (!renderedBranch && props.children) {
        const next = createBranch(() => props.children);
        renderedBranch = next;
        if (next.nodes.length > 0) {
          insertNodesAfter(container, next.nodes);
        }
      }
    } catch {
      if (renderedBranch) {
        clearBranch(renderedBranch);
        renderedBranch = null;
      }
      if (props.fallback && !fallbackBranch) {
        const next = createBranch(() => props.fallback);
        fallbackBranch = next;
        if (next.nodes.length > 0) {
          insertNodesAfter(container, next.nodes);
        }
      }
    }
  });

  return container;
}

/**
 * ErrorBoundary component for catching render errors
 */
export function ErrorBoundary(props: {
  fallback: (err: Error, reset: () => void) => any;
  children: any;
}): any {
  if (!isBrowser) {
    try {
      if (typeof props.children === "function") {
        return props.children();
      }
      return props.children;
    } catch (e) {
      const error = e instanceof Error ? e : new Error(String(e));
      return props.fallback(error, () => {});
    }
  }

  let container = document.createComment("error-boundary");
  let branch: Branch | null = null;
  let error: Error | null = null;
  onHydrate((resolve) => {
    container = resolve(container);
    if (branch) {
      branch.nodes = branch.nodes.map(resolve);
    }
  });

  const renderBranch = (content: any) => {
    const previous = branch;
    branch = null;
    clearBranch(previous);
    const next = createBranch(() => content);
    branch = next;
    if (next.nodes.length > 0) {
      insertNodesAfter(container, next.nodes);
    }
  };

  signalOnCleanup(() => {
    const previous = branch;
    branch = null;
    clearBranch(previous);
  });

  const reset = () => {
    error = null;
    tick(() => {
      try {
        renderBranch(props.children);
      } catch (e) {
        error = e instanceof Error ? e : new Error(String(e));
        clearBranch(branch);
        branch = null;
        renderBranch(props.fallback(error, reset));
      }
    });
  };

  initialRender(() => {
    try {
      renderBranch(props.children);
    } catch (e) {
      error = e instanceof Error ? e : new Error(String(e));
      renderBranch(props.fallback(error, reset));
    }
  });

  return container;
}

/** Prepare initial async-flow DOM before adoption while retaining scheduled ordinary mounts. */
function initialRender(fn: () => void): void {
  if (isHydrating()) {
    fn();
  } else {
    tick(fn);
  }
}
