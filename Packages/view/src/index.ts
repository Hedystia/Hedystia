/**
 * @hedystia/view — Reactive UI engine
 *
 * Fine-grained signals, no Virtual DOM, real DOM nodes.
 */

// Component API
export {
  Children,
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
  PureComponent,
  render,
  renderToPipeableStream,
  renderToReadableStream,
  renderToStaticMarkup,
  startTransition,
  unmountComponentAtNode,
  unstable_batchedUpdates,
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
  version,
} from "./api";
// Context
export { ctx, use } from "./context";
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
  Suspense,
  Switch,
} from "./render";
// Scheduler
export { forceFlush, nextFrame, tick } from "./scheduler";
export type { Computed as ComputedSignal, Owner, ReadonlySignal, Signal } from "./signal";
// Signal system
export { batch, createRoot, getOwner, memo, peek, set, sig, untrack, update, val } from "./signal";
// Store
export { patch, reset, snap, store } from "./store";
// Style
export { merge, style, toCssString } from "./style";
// Component types
export type {
  Action,
  Component,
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
