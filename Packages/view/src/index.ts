/**
 * @hedystia/view — Reactive UI engine
 *
 * Fine-grained signals, no Virtual DOM, real DOM nodes.
 */

import * as ComponentApi from "./api";
import {
  Suspense as ApiSuspense,
  memo as componentMemo,
  createRoot as createComponentRoot,
} from "./api";
import type { Computed } from "./signal";
import { memo as computedMemo, createRoot as createSignalRoot } from "./signal";
import type { Owner as OwnerType } from "./types";

// Component API
export {
  __SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED,
  Children,
  Component,
  cloneElement,
  createContext,
  createElement,
  createFactory,
  createPortal,
  createRef,
  findDOMNode,
  flushSync,
  forwardRef,
  hydrateRoot,
  isElement,
  isFragment,
  isMemo,
  isValidElement,
  lazy,
  mountView,
  options,
  PureComponent,
  render,
  renderToPipeableStream,
  renderToReadableStream,
  renderToStaticMarkup,
  StrictMode,
  startTransition,
  unmountComponentAtNode,
  unstable_batchedUpdates,
  use,
  useCallback,
  useContext,
  useDebugValue,
  useDeferredValue,
  useEffect,
  useEffectEvent,
  useId,
  useImperativeHandle,
  useInsertionEffect,
  useLayoutEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  useSyncExternalStore,
  useTransition,
  VNodes,
  version,
} from "./api";
// Context
export { ctx } from "./context";
// Fetch
export { action, load } from "./fetch";
// JSX runtime exports (for programmatic use)
export {
  type ElementType,
  effect,
  Fragment,
  type FunctionComponent,
  jsx,
  jsxs,
} from "./jsx/element";
// JSX types
export type { JSX } from "./jsx.d";
// Lifecycle
export { onCleanup, onMount, onReady } from "./lifecycle";
export type { ViewApp } from "./render";
// Render
export {
  ErrorBoundary,
  For,
  hydrate,
  Index,
  Match,
  mount,
  Portal,
  renderToString,
  Show,
  Switch,
} from "./render";
// Scheduler
export { forceFlush, nextFrame, tick } from "./scheduler";
export type { Computed as ComputedSignal, Owner, ReadonlySignal, Signal } from "./signal";
// Signal system
export { batch, getOwner, peek, set, sig, untrack, update, val } from "./signal";

/** Create a detached reactive root, or a render root for a container element. */
export function createRoot<T>(fn: (dispose: () => void) => T, detachedOwner?: OwnerType | null): T;
export function createRoot(container: Element): {
  render: (children: any) => void;
  unmount: () => void;
};
export function createRoot<T>(
  first: ((dispose: () => void) => T) | Element,
  detachedOwner?: OwnerType | null,
): T | { render: (children: any) => void; unmount: () => void } {
  if (typeof first === "function") {
    return createSignalRoot(first, detachedOwner);
  }
  return createComponentRoot(first);
}

/** Create a derived signal, or wrap a component as memoized. */
export function memo<T>(fn: () => T): Computed<T>;
export function memo<P extends Record<string, any> = {}>(
  component: any,
  compare?: (previous: P, next: P) => boolean,
): any;
export function memo(fn: any, compare?: any): any {
  if (
    compare !== undefined ||
    (typeof fn === "function" &&
      (fn.length > 0 ||
        /\b(?:jsx|jsxs|jsxDEV|createElement)\b/.test(Function.prototype.toString.call(fn))))
  ) {
    return componentMemo(fn, compare);
  }
  return computedMemo(fn);
}

/** View-compatible Suspense that also waits for lazy components. */
export const Suspense = ApiSuspense;
export type { RefObject } from "./api";
// Store
export { patch, reset, snap, store } from "./store";
// Style
export { merge, style, toCssString } from "./style";
// Component types
export type {
  Action,
  Component as ViewComponent,
  ComputedStyle,
  Context,
  FlowComponent,
  ParentComponent,
  Resource,
  Store,
  StoreNode,
  StoreValue,
  StyleProps,
} from "./types";
// Watch
export { on, once, watch, watchAll } from "./watch";

/** Full component API object for default imports and package aliasing. */
const View = {
  ...ComponentApi,
  createRoot,
  memo,
  Suspense,
};

export default View;
