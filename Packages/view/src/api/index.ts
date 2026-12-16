/**
 * Component API for @hedystia/view.
 *
 * Uses View's fine-grained signals and direct real DOM nodes. There is no
 * virtual DOM and no tree diffing.
 */

import { ctx } from "../context";
import {
  collectComponentRecords,
  disposeComponentRecords,
  Fragment,
  getElementProps,
  jsx,
  renderComponentElement,
} from "../jsx/element";
import { hydrate as hydrateView, mount } from "../render/engine";
import {
  flushPending,
  resolveNodes,
  Portal as ViewPortal,
  Suspense as ViewSuspense,
} from "../render/flow";
import type { Owner } from "../types";
import {
  startTransition,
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
} from "./hooks";
import {
  renderToPipeableStream,
  renderToReadableStream,
  renderToStaticMarkup,
  renderToString,
} from "./server";

export {
  startTransition,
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
};

const MEMO_TYPE = Symbol.for("react.memo");
const FORWARD_REF_TYPE = Symbol.for("react.forward_ref");
const CONTEXT_TYPE = Symbol.for("react.context");
const PROVIDER_TYPE = Symbol.for("react.provider");
const PORTAL_TYPE = Symbol.for("react.portal");
const FRAGMENT_MARKER = Symbol("view.fragment");

const pendingSubtree = new WeakMap<Comment, PromiseLike<any>>();

function collectPending(
  value: any,
  result: PromiseLike<any>[] = [],
  seen = new Set<any>(),
): PromiseLike<any>[] {
  if (value === null || value === undefined || typeof value === "boolean") {
    return result;
  }
  if (Array.isArray(value)) {
    for (const item of value) {
      collectPending(item, result, seen);
    }
    return result;
  }
  if (typeof value === "function") {
    return result;
  }
  if (typeof Node !== "undefined" && value instanceof Node) {
    if (seen.has(value)) {
      return result;
    }
    seen.add(value);
    if (value instanceof Comment) {
      const pending = pendingSubtree.get(value);
      if (pending) {
        result.push(pending);
      }
      return result;
    }
    for (const child of Array.from(value.childNodes)) {
      collectPending(child, result, seen);
    }
  }
  return result;
}

export const version = "19.0.0";

interface HookComponentInstance {
  _record?: {
    pendingCallbacks?: Array<() => void>;
    rerender: (force?: boolean) => void;
    nodes?: Node[];
    disposed?: boolean;
  };
}

/** Component base class backed by direct element rerenders. */
export class Component<P = {}, S = {}> {
  props: P;
  state: S;
  context: any;

  constructor(props?: P, context?: any) {
    this.props = (props ?? {}) as P;
    this.context = context;
    this.state = {} as S;
  }

  setState(
    update: Partial<S> | ((previous: S, props: P) => Partial<S> | null) | null,
    callback?: () => void,
  ): void {
    const partial = typeof update === "function" ? update(this.state, this.props) : update;
    if (partial != null) {
      this.state = { ...this.state, ...partial };
    }
    const record = (this as unknown as HookComponentInstance)._record;
    if (record) {
      if (callback) {
        record.pendingCallbacks?.push(callback);
      }
      record.rerender();
    } else {
      callback?.();
    }
  }

  forceUpdate(callback?: () => void): void {
    const record = (this as unknown as HookComponentInstance)._record;
    if (record) {
      if (callback) {
        record.pendingCallbacks?.push(callback);
      }
      record.rerender(true);
    } else {
      callback?.();
    }
  }

  render(): any {
    return null;
  }
}

function shallowDiffers(a: Record<string, any>, b: Record<string, any>): boolean {
  if (a === b) {
    return false;
  }
  for (const key in a) {
    if (!Object.hasOwn(a, key) || !Object.is(a[key], b[key])) {
      return true;
    }
  }
  for (const key in b) {
    if (!Object.hasOwn(b, key)) {
      return true;
    }
  }
  return false;
}

export class PureComponent<P = {}, S = {}> extends Component<P, S> {
  shouldComponentUpdate(nextProps: P, nextState: S): boolean {
    return (
      shallowDiffers(this.props as Record<string, any>, nextProps as Record<string, any>) ||
      shallowDiffers(this.state as Record<string, any>, nextState as Record<string, any>)
    );
  }
}

export interface RefObject<T> {
  current: T | null;
}

export function createRef<T = any>(): RefObject<T> {
  return { current: null };
}

export function createElement(
  type: any,
  props?: Record<string, any> | null,
  ...children: any[]
): any {
  const nextProps: Record<string, any> = props ? { ...props } : {};
  if (children.length > 0) {
    nextProps.children = children.length === 1 ? children[0] : children;
  }
  if (type === Fragment || type === "fragment" || type === "Fragment") {
    const result = jsx(type, nextProps);
    if (Array.isArray(result)) {
      Object.defineProperty(result, FRAGMENT_MARKER, { value: true, configurable: true });
    }
    return result;
  }
  if (type && typeof type === "object" && type.$$typeof === MEMO_TYPE) {
    return jsx(type.type, nextProps);
  }
  return jsx(type, nextProps);
}

export function createFactory(type: any): any {
  return createElement.bind(null, type);
}

export function cloneElement(
  element: any,
  props?: Record<string, any> | null,
  ...children: any[]
): any {
  const info =
    element && typeof element === "object" && "nodeType" in element
      ? getElementProps(element as Node)
      : undefined;
  if (info) {
    const nextProps: Record<string, any> = { ...info.props, ...(props ?? {}) };
    if (children.length > 0) {
      nextProps.children = children.length === 1 ? children[0] : children;
    }
    return createElement(info.type, nextProps);
  }
  if (element && typeof element.cloneNode === "function") {
    const clone = element.cloneNode(true) as HTMLElement;
    if (props) {
      for (const key in props) {
        if (key === "children" || key === "key" || key === "ref") {
          continue;
        }
        const value = props[key];
        if (key.startsWith("on") && typeof value === "function") {
          clone.addEventListener(key.slice(2).toLowerCase(), value);
        } else if (value === true) {
          clone.setAttribute(key === "className" ? "class" : key, "");
        } else if (value !== false && value != null) {
          clone.setAttribute(key === "className" ? "class" : key, String(value));
        }
      }
    }
    if (children.length > 0) {
      clone.replaceChildren(
        ...(resolveNodes(children.length === 1 ? children[0] : children) as any),
      );
    }
    return clone;
  }
  return element;
}

function normalizeChildren(children: any, result: any[] = []): any[] {
  if (children === null || children === undefined || typeof children === "boolean") {
    return result;
  }
  if (Array.isArray(children)) {
    for (const child of children) {
      normalizeChildren(child, result);
    }
    return result;
  }
  if (typeof children === "function") {
    return result;
  }
  result.push(children);
  return result;
}

export const Children = {
  map(children: any, fn: (child: any, index: number) => any, context?: any): any[] {
    return normalizeChildren(children).map((child, index) => fn.call(context, child, index));
  },
  forEach(children: any, fn: (child: any, index: number) => void, context?: any): void {
    normalizeChildren(children).forEach((child, index) => {
      fn.call(context, child, index);
    });
  },
  count(children: any): number {
    return normalizeChildren(children).length;
  },
  only(children: any): any {
    const normalized = normalizeChildren(children);
    if (normalized.length !== 1) {
      throw new Error("Children.only expected to receive a single child element.");
    }
    return normalized[0];
  },
  toArray(children: any): any[] {
    return normalizeChildren(children);
  },
};

export function createContext<T>(defaultValue?: T): any {
  const base = ctx<T>(defaultValue as T);
  const BaseProvider = base.Provider;
  const Provider = (props: { value: any; children?: any }) => {
    const result = BaseProvider(props as any);
    const nodes = Array.isArray(result) ? result : [result];
    for (const node of nodes) {
      if (node !== null && typeof node === "object" && "nodeType" in node) {
        for (const record of collectComponentRecords(node as Node)) {
          if (record.contextIds.has(base._id)) {
            record.rerender();
          }
        }
      }
    }
    return result;
  };
  const context: any = {
    _id: base._id,
    _defaultValue: defaultValue,
    $$typeof: CONTEXT_TYPE,
    Provider,
    Consumer(props: { children: any }) {
      const value = useContext(context);
      return typeof props.children === "function" ? props.children(value) : props.children;
    },
  };
  (context.Provider as any).$$typeof = PROVIDER_TYPE;
  return context;
}

export function memo<P extends Record<string, any> = {}>(
  component: any,
  compare?: (previous: P, next: P) => boolean,
): any {
  const target =
    component && typeof component === "object" && component.$$typeof === MEMO_TYPE
      ? component.type
      : component;
  function Memoized(props: P): any {
    return typeof target === "function" ? target(props) : renderComponentElement(target, props);
  }
  (Memoized as any).displayName = `Memo(${target?.displayName || target?.name || ""})`;
  (Memoized as any).type = target;
  (Memoized as any).compare = compare;
  (Memoized as any).$$typeof = MEMO_TYPE;
  return Memoized;
}

export function forwardRef(render: (props: any, ref: any) => any): any {
  const Forwarded: any = function Forwarded(props: any): any {
    const { ref, ...rest } = props || {};
    return render(rest, ref ?? null);
  };
  Forwarded.$$typeof = FORWARD_REF_TYPE;
  Forwarded.render = render;
  Forwarded.displayName = `ForwardRef(${(render as any).displayName || render.name || ""})`;
  return Forwarded;
}

export function isValidElement(element: any): boolean {
  if (element === null || element === undefined) {
    return false;
  }
  if (typeof element !== "object" && typeof element !== "function") {
    return false;
  }
  if (Array.isArray(element)) {
    return true;
  }
  if (typeof Node !== "undefined" && element instanceof Node) {
    return true;
  }
  return typeof (element as any).$$typeof === "symbol";
}

export function isElement(element: any): boolean {
  return isValidElement(element);
}

export function isFragment(element: any): boolean {
  return (
    element === Fragment || (Array.isArray(element) && Boolean((element as any)[FRAGMENT_MARKER]))
  );
}

export function isMemo(element: any): boolean {
  if (element === null || element === undefined) {
    return false;
  }
  if (typeof element === "function") {
    return (
      typeof element.displayName === "string" &&
      element.displayName.startsWith("Memo(") &&
      (element as any).type !== undefined
    );
  }
  if (typeof element === "object") {
    return (element as any).$$typeof === MEMO_TYPE;
  }
  return false;
}

export function createPortal(children: any, container: Element, _key?: any): any {
  const marker = ViewPortal({ mount: container as HTMLElement, children });
  if (marker && typeof marker === "object" && "nodeType" in marker) {
    Object.defineProperty(marker, "$$typeof", { value: PORTAL_TYPE, configurable: true });
    Object.defineProperty(marker, "containerInfo", { value: container, configurable: true });
  }
  return marker;
}

export function render(element: any, container: Element): void {
  const target = container as HTMLElement;
  disposeComponentRecords(target);
  target.replaceChildren();
  let content = element;
  if (
    typeof content === "function" ||
    (content && typeof content === "object" && content.$$typeof === FORWARD_REF_TYPE)
  ) {
    content = renderComponentElement(content, {});
  }
  const nodes = resolveNodes(content);
  for (const node of nodes) {
    target.appendChild(node);
  }
  flushPending(nodes);
}

export function hydrate(element: any, container: Element): void {
  const target = container as HTMLElement;
  let content = element;
  if (
    typeof content === "function" ||
    (content && typeof content === "object" && content.$$typeof === FORWARD_REF_TYPE)
  ) {
    content = renderComponentElement(content, {});
  }
  if (target.childNodes.length > 0) {
    // Adopt existing native DOM without replacing it when the shape matches.
    const nodes = resolveNodes(content);
    const expected = nodes.length;
    if (expected > 0 && target.childNodes.length >= expected) {
      for (let index = 0; index < expected; index++) {
        const template = nodes[index]!;
        const current = target.childNodes[index]!;
        if (
          template.nodeType === current.nodeType &&
          (template.nodeType !== 1 ||
            (template as Element).localName === (current as Element).localName)
        ) {
          if (template.nodeType === 1) {
            const elementNode = template as Element;
            const currentElement = current as Element;
            for (const attr of Array.from(elementNode.attributes)) {
              if (currentElement.getAttribute(attr.name) !== attr.value) {
                currentElement.setAttribute(attr.name, attr.value);
              }
            }
            // Preserve live children when server markup already matches.
            if (elementNode.childNodes.length === 0 && currentElement.childNodes.length > 0) {
              continue;
            }
          } else if (template.nodeType === 3) {
            continue;
          }
          template.parentNode?.removeChild(template);
          continue;
        }
        template.parentNode?.removeChild(template);
      }
      return;
    }
  }
  render(content, target);
}

export function unmountComponentAtNode(container: Element): boolean {
  const target = container as HTMLElement;
  const records = collectComponentRecords(target);
  if (records.length === 0 && target.childNodes.length === 0) {
    return false;
  }
  disposeComponentRecords(target);
  target.replaceChildren();
  return true;
}

export function findDOMNode(component: any): Element | null {
  if (component === null || component === undefined) {
    return null;
  }
  if (typeof Node !== "undefined" && component instanceof Element) {
    return component;
  }
  const record = component?._record;
  if (record?.nodes) {
    for (const node of record.nodes) {
      if (node instanceof Element) {
        return node;
      }
    }
  }
  return null;
}

export function flushSync<T>(callback: (arg?: T) => T, arg?: T): T {
  return callback(arg);
}

export function unstable_batchedUpdates<T>(callback: (arg?: T) => T, arg?: T): T {
  return callback(arg);
}

export function lazy(loader: () => PromiseLike<any>): any {
  let status = 0;
  let resolved: any;
  let failure: any;
  let loadPromise: PromiseLike<any> | undefined;
  const waiters = new Set<() => void>();
  const notifyWaiters = () => {
    for (const notify of waiters) {
      notify();
    }
    waiters.clear();
  };
  const load = () => {
    if (status !== 0) {
      return;
    }
    status = 1;
    let result: PromiseLike<any>;
    try {
      result = loader();
    } catch (error) {
      failure = error;
      status = 3;
      return;
    }
    loadPromise = Promise.resolve(result).then(
      (module) => {
        resolved = module?.default ? module.default : module;
        status = 2;
        notifyWaiters();
      },
      (reason) => {
        failure = reason;
        status = 3;
        notifyWaiters();
      },
    );
  };
  function LazyComponent(props: any): any {
    const [, setVersion] = useState(0);
    if (status === 0) {
      load();
    }
    useEffect(() => {
      if (status === 1) {
        const notify = () => setVersion((value: number) => value + 1);
        waiters.add(notify);
        return () => {
          waiters.delete(notify);
        };
      }
      return undefined;
    }, []);
    if (status === 2) {
      return renderComponentElement(resolved, props);
    }
    if (status === 3) {
      throw failure;
    }
    if (typeof document !== "undefined") {
      const marker = document.createComment("view:pending");
      if (loadPromise) {
        pendingSubtree.set(marker, loadPromise);
      }
      return marker;
    }
    return null;
  }
  (LazyComponent as any).$typeof = MEMO_TYPE;
  (LazyComponent as any).type = resolved;
  return LazyComponent;
}

export function Suspense(props: { fallback?: any; children: any }): any {
  if (typeof props.children === "function") {
    return ViewSuspense(props);
  }
  const [, forceUpdate] = useState(0);
  const pending = collectPending(props.children);
  useEffect(
    () => {
      if (pending.length === 0) {
        return undefined;
      }
      let cancelled = false;
      Promise.all(pending).then(
        () => {
          if (!cancelled) {
            forceUpdate((value: number) => value + 1);
          }
        },
        () => {
          if (!cancelled) {
            forceUpdate((value: number) => value + 1);
          }
        },
      );
      return () => {
        cancelled = true;
      };
    },
    pending.length === 0 ? [] : pending,
  );
  if (pending.length > 0) {
    return props.fallback ?? null;
  }
  return props.children;
}

export const StrictMode = Fragment;
export const __SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED = {};
export const VNodes = undefined;
export const options = {};

export function createRoot(container: Element): {
  render: (children: any) => void;
  unmount: () => void;
} {
  return {
    render(children: any) {
      render(children, container);
    },
    unmount() {
      unmountComponentAtNode(container);
    },
  };
}

export function hydrateRoot(
  container: Element,
  children: any,
): { render: (children: any) => void; unmount: () => void } {
  hydrate(children, container);
  return createRoot(container);
}

/** Legacy View mount kept available from the compatibility entry. */
export function mountView(component: any, target: HTMLElement) {
  return mount(component, target);
}

export {
  Fragment,
  hydrateView,
  mount,
  renderToPipeableStream,
  renderToReadableStream,
  renderToStaticMarkup,
  renderToString,
  ViewPortal as Portal,
};

export default {
  version,
  Children,
  Component,
  PureComponent,
  Fragment,
  Suspense,
  StrictMode,
  createElement,
  createFactory,
  cloneElement,
  createRef,
  createContext,
  createPortal,
  createRoot,
  hydrateRoot,
  isValidElement,
  isElement,
  isFragment,
  isMemo,
  memo,
  forwardRef,
  lazy,
  render,
  hydrate,
  unmountComponentAtNode,
  findDOMNode,
  flushSync,
  unstable_batchedUpdates,
  startTransition,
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
  renderToPipeableStream,
  renderToReadableStream,
  renderToString,
  renderToStaticMarkup,
  __SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED,
};

export type OwnerType = Owner;
