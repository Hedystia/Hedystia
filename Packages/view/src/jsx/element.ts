/**
 * JSX element creation for @hedystia/view
 *
 * Creates real DOM nodes directly from JSX, no Virtual DOM.
 * Supports both intrinsic elements (strings) and functional components.
 */

import { SVG_ATTR_MAP, SVG_ELEMENTS, SVG_NS } from "../dom/svg";

export { SVG_ATTR_MAP, SVG_ELEMENTS, SVG_NS } from "../dom/svg";

import {
  beginHooks,
  cleanupHookRecord,
  createHookRecord,
  finishHooks,
  flushCommitEffects,
  getActiveHookRecord,
  type HookRecord,
  setActiveHookRecord,
} from "../api/hooks";
import type { JSX } from "../jsx.d";
import { flushPending, resolveNodes } from "../render/flow";
import { onHydrate, stageNode } from "../render/hydration";
import { tick } from "../scheduler";
import { isRawHTML } from "../server/trusted";
import {
  addOwnerCleanup,
  adopt,
  createScope,
  Listener,
  Owner,
  onCleanup,
  runComputation,
  setListener,
  setOwner,
  val,
} from "../signal";
import { createStaticNode } from "../static/node";
import type { Accessor, Computation, Owner as OwnerType } from "../types";

const MEMO_TYPE = Symbol.for("react.memo");
const FORWARD_REF_TYPE = Symbol.for("react.forward_ref");

/** @internal */
export interface ComponentRecord extends HookRecord {
  type: any;
  props: any;
  scope: { owner: OwnerType; dispose: () => void } | null;
  parentOwner: OwnerType | null;
  startMarker: Comment | null;
  endMarker: Comment | null;
  nodes: Node[];
  dispose: () => void;
  rerender: (force?: boolean) => void;
  isClass?: boolean;
  instance?: any;
  classState?: any;
  mounted?: boolean;
  pendingCallbacks?: Array<() => void>;
}

const componentMarkerRecords = new WeakMap<Comment, ComponentRecord>();
const elementProps = new WeakMap<Node, { type: string; props: Record<string, any> }>();

/** @internal */
export function getElementProps(
  node: Node,
): { type: string; props: Record<string, any> } | undefined {
  return elementProps.get(node);
}

/** @internal */
export function collectComponentRecords(root: Node): ComponentRecord[] {
  const found = new Set<ComponentRecord>();
  const visit = (node: Node) => {
    if (node instanceof Comment) {
      const record = componentMarkerRecords.get(node);
      if (record) {
        found.add(record);
      }
    }
    const children = (node as any).childNodes;
    if (children) {
      for (let index = 0; index < children.length; index++) {
        visit(children[index]);
      }
    }
  };
  visit(root);
  return Array.from(found);
}

/** @internal */
export function disposeComponentRecords(root: Node): void {
  for (const record of collectComponentRecords(root)) {
    record.dispose();
  }
}

function removeRecordNodes(record: ComponentRecord): void {
  for (const node of record.nodes) {
    node.parentNode?.removeChild(node);
  }
  record.nodes = [];
  if (record.startMarker) {
    componentMarkerRecords.delete(record.startMarker);
    record.startMarker.parentNode?.removeChild(record.startMarker);
    record.startMarker = null;
  }
  if (record.endMarker) {
    record.endMarker.parentNode?.removeChild(record.endMarker);
    record.endMarker = null;
  }
}

/** @internal - Invoke a function or class component with compatible hooks and direct element updates. */
export function renderComponentElement(type: any, props: any): JSX.Element {
  // Exotic component wrappers (memo/forwardRef).
  if (type && typeof type === "object") {
    if (type.$$typeof === FORWARD_REF_TYPE) {
      const render = type.render;
      return renderComponentElement(
        (componentProps: any) => render(componentProps, componentProps.ref ?? null),
        props,
      );
    }
    if (type.$$typeof === MEMO_TYPE) {
      return renderComponentElement(type.type, props);
    }
  }
  if (typeof type === "function" && type.prototype && typeof type.prototype.render === "function") {
    return mountClassComponent(type, props);
  }
  if (!isBrowser) {
    const parentRecord = getActiveHookRecord();
    const record = createHookRecord(() => {}, parentRecord) as ComponentRecord;
    const previousActive = setActiveHookRecord(record);
    try {
      beginHooks(record);
      const result = type(props);
      finishHooks(record);
      return result;
    } finally {
      setActiveHookRecord(previousActive);
    }
  }
  return invokeFunctionComponent(type, props);
}

function invokeFunctionComponent(type: any, props: any): JSX.Element {
  const parentRecord = getActiveHookRecord();
  const parentOwner = Owner;
  const parentListener = Listener;
  const record = createHookRecord(() => record.rerender(), parentRecord) as ComponentRecord;
  record.type = type;
  record.props = props;
  record.scope = null;
  record.parentOwner = parentOwner;
  record.startMarker = null;
  record.endMarker = null;
  record.nodes = [];
  record.dispose = () => {
    if (record.disposed) {
      return;
    }
    cleanupHookRecord(record);
    const scope = record.scope;
    record.scope = null;
    if (scope) {
      scope.dispose();
    }
    if (record.startMarker || record.nodes.length > 0) {
      removeRecordNodes(record);
    }
  };
  record.onFirstHook = () => {
    if (record.scope) {
      return;
    }
    addOwnerCleanup(parentOwner, () => record.dispose());
    const scope = createScope(parentOwner);
    record.scope = scope;
    setOwner(scope.owner);
    setListener(null);
  };
  record.rerender = () => {
    if (record.disposed || record.rendering || !record.startMarker || !record.endMarker) {
      return;
    }
    const previousScope = record.scope;
    record.scope = null;
    if (previousScope) {
      previousScope.dispose();
    }
    for (const node of record.nodes) {
      node.parentNode?.removeChild(node);
    }
    record.nodes = [];

    const scope = createScope(parentOwner);
    record.scope = scope;
    const renderOwner = Owner;
    const renderListener = Listener;
    const previousActive = setActiveHookRecord(record);
    setOwner(scope.owner);
    setListener(null);
    let result: any;
    try {
      beginHooks(record);
      result = type(record.props);
    } finally {
      finishHooks(record);
      setActiveHookRecord(previousActive);
      setOwner(renderOwner);
      setListener(renderListener);
    }
    const nodes = resolveNodes(result);
    const parent = record.endMarker.parentNode ?? record.startMarker.parentNode;
    if (parent) {
      for (const node of nodes) {
        parent.insertBefore(node, record.endMarker);
      }
      flushPending(nodes);
    }
    record.nodes = nodes;
    flushCommitEffects(record);
  };

  const previousActive = setActiveHookRecord(record);
  let result: any;
  try {
    beginHooks(record);
    result = type(props);
  } catch (error) {
    finishHooks(record);
    setActiveHookRecord(previousActive);
    setOwner(parentOwner);
    setListener(parentListener);
    const failedScope = record.scope as { owner: OwnerType; dispose: () => void } | null;
    record.scope = null;
    failedScope?.dispose();
    throw error;
  }
  finishHooks(record);
  setActiveHookRecord(previousActive);
  setOwner(parentOwner);
  setListener(parentListener);

  if (!record.usedHooks) {
    return result;
  }

  const nodes = resolveNodes(result);
  const start = document.createComment("view:component");
  const end = document.createComment("view:component:end");
  componentMarkerRecords.set(start, record);
  record.startMarker = start;
  record.endMarker = end;
  record.nodes = nodes;
  const fragment = document.createDocumentFragment();
  fragment.appendChild(start);
  for (const node of nodes) {
    fragment.appendChild(node);
  }
  fragment.appendChild(end);
  flushCommitEffects(record);
  return fragment as unknown as JSX.Element;
}

function mountClassComponent(type: any, props: any): JSX.Element {
  const parentOwner = Owner;
  const parentListener = Listener;
  const parentRecord = getActiveHookRecord();
  const record = createHookRecord(() => record.rerender(), parentRecord) as ComponentRecord;
  record.type = type;
  record.props = props;
  record.scope = null;
  record.parentOwner = parentOwner;
  record.startMarker = null;
  record.endMarker = null;
  record.nodes = [];
  record.isClass = true;
  record.mounted = false;
  record.pendingCallbacks = [];

  const scope = createScope(parentOwner);
  record.scope = scope;
  addOwnerCleanup(parentOwner, () => record.dispose());

  const instance = new type(props);
  instance.props = props;
  instance.state = instance.state ?? {};
  instance._record = record;
  record.instance = instance;
  if (type.contextType) {
    let owner: OwnerType | null = parentOwner;
    while (owner) {
      if (owner._context && type.contextType._id in owner._context) {
        instance.context = val(owner._context[type.contextType._id]);
        break;
      }
      owner = owner._owner;
    }
    if (instance.context === undefined) {
      instance.context = type.contextType._defaultValue;
    }
  }
  if (typeof type.getDerivedStateFromProps === "function") {
    const derived = type.getDerivedStateFromProps(props, instance.state);
    if (derived != null) {
      instance.state = { ...instance.state, ...derived };
    }
  }

  record.dispose = () => {
    if (record.disposed) {
      return;
    }
    if (record.mounted && typeof instance.componentWillUnmount === "function") {
      instance.componentWillUnmount();
    }
    record.disposed = true;
    cleanupHookRecord(record);
    const currentScope = record.scope;
    record.scope = null;
    if (currentScope) {
      currentScope.dispose();
    }
    if (record.startMarker || record.nodes.length > 0) {
      removeRecordNodes(record);
    }
  };

  record.rerender = (force?: boolean) => {
    if (record.disposed || record.rendering) {
      return;
    }
    const start = record.startMarker;
    const end = record.endMarker;
    if (start && end) {
      const previousProps = instance.props;
      const previousState = instance.state;
      if (typeof type.getDerivedStateFromProps === "function") {
        const derived = type.getDerivedStateFromProps(previousProps, previousState);
        if (derived != null) {
          instance.state = { ...previousState, ...derived };
        }
      }
      if (!force && typeof instance.shouldComponentUpdate === "function") {
        if (!instance.shouldComponentUpdate(previousProps, instance.state, instance.context)) {
          return;
        }
      }
      if (typeof instance.componentWillUpdate === "function") {
        instance.componentWillUpdate(previousProps, instance.state, instance.context);
      }
      const previousScope = record.scope;
      record.scope = null;
      if (previousScope) {
        previousScope.dispose();
      }
      for (const node of record.nodes) {
        node.parentNode?.removeChild(node);
      }
      record.nodes = [];
      const nextScope = createScope(parentOwner);
      record.scope = nextScope;
      const renderOwner = Owner;
      const renderListener = Listener;
      setOwner(nextScope.owner);
      setListener(null);
      let result: any;
      try {
        result = instance.render();
      } finally {
        setOwner(renderOwner);
        setListener(renderListener);
      }
      const nodes = resolveNodes(result);
      const parent = end.parentNode ?? start.parentNode;
      if (parent) {
        for (const node of nodes) {
          parent.insertBefore(node, end);
        }
        flushPending(nodes);
      }
      record.nodes = nodes;
      const snapshot =
        typeof instance.getSnapshotBeforeUpdate === "function"
          ? instance.getSnapshotBeforeUpdate(previousProps, previousState)
          : undefined;
      if (typeof instance.componentDidUpdate === "function") {
        instance.componentDidUpdate(previousProps, previousState, snapshot);
      }
      const callbacks = record.pendingCallbacks?.splice(0) ?? [];
      for (const callback of callbacks) {
        callback();
      }
      return;
    }
  };

  let result: any;
  const previousActive = setActiveHookRecord(record);
  setOwner(scope.owner);
  setListener(null);
  try {
    if (typeof instance.componentWillMount === "function") {
      instance.componentWillMount();
    }
    result = instance.render();
  } finally {
    setActiveHookRecord(previousActive);
    setOwner(parentOwner);
    setListener(parentListener);
  }
  const nodes = resolveNodes(result);
  const start = document.createComment("view:component");
  const end = document.createComment("view:component:end");
  componentMarkerRecords.set(start, record);
  record.startMarker = start;
  record.endMarker = end;
  record.nodes = nodes;
  record.mounted = true;
  record.rendering = false;
  const fragment = document.createDocumentFragment();
  fragment.appendChild(start);
  for (const node of nodes) {
    fragment.appendChild(node);
  }
  fragment.appendChild(end);
  if (typeof instance.componentDidMount === "function") {
    instance.componentDidMount();
  }
  const callbacks = record.pendingCallbacks?.splice(0) ?? [];
  for (const callback of callbacks) {
    callback();
  }
  return fragment as unknown as JSX.Element;
}

/**
 * Function component type
 */
export type FunctionComponent<P = {}> = (props: P & { children?: JSX.Element }) => JSX.Element;

/**
 * Element type - can be a string (intrinsic) or a function component
 */
export type ElementType<P = {}> = string | ((props: P) => JSX.Element);

/**
 * Check if running in browser environment
 */
const isBrowser = typeof document !== "undefined";

/**
 * Create a real DOM element from JSX props
 * @param {ElementType} type - The element type (string or function component)
 * @param {Record<string, any>} props - The element props
 * @returns {JSX.Element} The created DOM element or component result
 * @example
 * const div = jsx("div", { className: "card", children: "Hello" });
 * const MyComponent = (props: { text: string }) => <div>{props.text}</div>;
 * const component = jsx(MyComponent, { text: "Hello" });
 */
export function jsx<P>(type: ElementType<P>, props: P): JSX.Element {
  const { children, ...rest } = (props || {}) as Record<string, any>;

  // Handle function components and exotic component objects
  if (
    typeof type === "function" ||
    (type && typeof type === "object" && "$$typeof" in (type as any))
  ) {
    return renderComponentElement(type, props);
  }

  // SSR mode: return serializable element representation
  if (!isBrowser) {
    return createStaticNode(type, { children, ...rest }) as unknown as JSX.Element;
  }

  // Handle intrinsic elements (strings)
  const isSvg = SVG_ELEMENTS.has(type);
  const element = isSvg ? document.createElementNS(SVG_NS, type) : document.createElement(type);

  for (const key in rest) {
    if (!Object.hasOwn(rest, key)) {
      continue;
    }
    const value = (rest as Record<string, any>)[key];
    applyProp(element, key, value, isSvg);
  }

  if (children !== undefined && children !== null) {
    applyChildren(element, children);
  }

  elementProps.set(element, { type, props: { children, ...rest } });
  return element as unknown as JSX.Element;
}

/**
 * Create a fragment (multiple children without wrapper)
 * @param {ElementType} type - The element type (string or function component)
 * @param {Record<string, any>} props - The element props
 * @returns {JSX.Element | (HTMLElement | Text | Comment)[]} The fragment children or element
 * @example
 * const fragment = jsxs("fragment", { children: [div1, div2] });
 * const MyComponent = (props: { items: string[] }) => <>{props.items.map(item => <span>{item}</span>)}</>;
 * const component = jsxs(MyComponent, { items: ["a", "b"] });
 */
export function jsxs<P>(
  type: ElementType<P>,
  props: P,
): JSX.Element | (HTMLElement | SVGElement | Text | Comment)[] {
  const { children, ...rest } = (props || {}) as Record<string, any>;

  // Handle function components and exotic component objects
  if (
    typeof type === "function" ||
    (type && typeof type === "object" && "$$typeof" in (type as any))
  ) {
    return renderComponentElement(type, props);
  }

  // Handle Fragment
  if (type === "fragment" || type === "Fragment") {
    if (!isBrowser) {
      return children ?? null;
    }
    if (Array.isArray(children)) {
      return flattenChildren(children);
    }
    return children ?? null;
  }

  // SSR mode
  if (!isBrowser) {
    return createStaticNode(type, { children, ...rest }) as unknown as JSX.Element;
  }

  // Handle intrinsic elements (strings)
  const isSvg = SVG_ELEMENTS.has(type);
  const element = isSvg ? document.createElementNS(SVG_NS, type) : document.createElement(type);

  for (const key in rest) {
    if (!Object.hasOwn(rest, key)) {
      continue;
    }
    const value = (rest as Record<string, any>)[key];
    applyProp(element, key, value, isSvg);
  }

  if (children !== undefined && children !== null) {
    applyChildren(element, children);
  }

  elementProps.set(element, { type, props: { children, ...rest } });
  return element as unknown as JSX.Element;
}

/**
 * Fragment component for multiple children
 */
export function Fragment(props: {
  children?: JSX.Children;
}): JSX.Element | (HTMLElement | SVGElement | Text | Comment)[] {
  const { children } = props;
  if (!isBrowser) {
    return children as JSX.Element;
  }
  if (children == null) {
    return null;
  }
  if (Array.isArray(children)) {
    return flattenChildren(children);
  }
  if (typeof children === "function") {
    const container = document.createDocumentFragment();
    applyReactiveChild(container, children as () => JSX.Child | JSX.Child[]);
    return container;
  }
  return children as JSX.Element;
}

/** @internal - Eager effect for DOM side effects (unlike memo which is lazy) */
export function effect(fn: () => void): void {
  const computation: Computation<any> = {
    _fn: () => {
      fn();
      return undefined;
    },
    _value: undefined,
    _sources: null,
    _sourceSlots: null,
    _observers: null,
    _observerSlots: null,
    _owner: Owner,
    _owned: null,
    _cleanups: null,
    _context: null,
    _suspense: null,
    _user: true,
    _pure: false,
    _state: 0,
    _updatedAt: null,
  };
  adopt(computation);
  runComputation(computation);
}

/** @internal */
function applyProp(element: Element, key: string, value: any, isSvg = false): void {
  if (value === undefined || value === null) {
    return;
  }
  onHydrate((resolve) => {
    element = resolve(element);
  });

  const attrName = isSvg ? SVG_ATTR_MAP[key] || key : key === "htmlFor" ? "for" : key;

  if (key.startsWith("on") && typeof value === "function") {
    const eventName = key.slice(2).toLowerCase();
    element.addEventListener(eventName, value);
    let original: Element | undefined = element;
    onHydrate(() => {
      if (original && element !== original) {
        original.removeEventListener(eventName, value);
        element.addEventListener(eventName, value);
      }
      original = undefined;
    });
    onCleanup(() => element.removeEventListener(eventName, value));
  } else if (key === "style") {
    const el = element as HTMLElement | SVGElement;
    if (typeof value === "string") {
      el.style.cssText = value;
    } else if (typeof value === "object") {
      applyStyle(el, value);
    } else if (typeof value === "function") {
      applyReactiveStyle(el, value);
    }
  } else if (key === "classList" && typeof value === "object" && value !== null) {
    for (const className in value) {
      const condition = value[className];
      if (typeof condition === "function") {
        effect(() => {
          const isTrue = val(condition);
          element.classList.toggle(className, !!isTrue);
        });
      } else {
        element.classList.toggle(className, !!condition);
      }
    }
  } else if (key === "class" || key === "className") {
    const normalize = (v: any) => {
      if (Array.isArray(v)) {
        return v
          .map((i) => (typeof i === "function" ? val(i) : i))
          .filter(Boolean)
          .join(" ");
      }
      return String(v ?? "");
    };

    if (
      typeof value === "function" ||
      (Array.isArray(value) && value.some((i) => typeof i === "function"))
    ) {
      effect(() => {
        element.setAttribute("class", normalize(typeof value === "function" ? value() : value));
      });
    } else {
      element.setAttribute("class", normalize(value));
    }
  } else if (key === "dangerouslySetInnerHTML") {
    const html = value && typeof value === "object" ? value.__html : value;
    if (typeof html === "function") {
      effect(() => {
        const next = html();
        (element as HTMLElement).innerHTML = next == null ? "" : String(next);
      });
    } else {
      (element as HTMLElement).innerHTML = html == null ? "" : String(html);
    }
  } else if (key === "innerHTML" || key === "innerText" || key === "textContent") {
    if (typeof value === "function") {
      effect(() => {
        const val = value();
        (element as HTMLElement)[key] = val == null ? "" : String(val);
      });
    } else {
      (element as HTMLElement)[key] = String(value);
    }
  } else if (
    key === "ref" &&
    value !== null &&
    (typeof value === "function" || typeof value === "object")
  ) {
    let cancelled = false;
    onCleanup(() => {
      cancelled = true;
      if (typeof value === "object" && "current" in value) {
        value.current = null;
      }
    });
    tick(() => {
      if (!cancelled) {
        if (typeof value === "function") {
          value(element);
        } else if ("current" in value) {
          value.current = element;
        }
      }
    });
  } else if ((key === "value" || key === "checked") && !isSvg && key in element) {
    const setProp = (v: any) => {
      if (key === "checked") {
        if (v) {
          if (!element.hasAttribute(attrName)) {
            element.setAttribute(attrName, "");
          }
        } else if (element.hasAttribute(attrName)) {
          element.removeAttribute(attrName);
        }
      } else if (element.tagName !== "TEXTAREA") {
        const s = v == null ? "" : String(v);
        if (element.getAttribute(attrName) !== s) {
          element.setAttribute(attrName, s);
        }
      }
      try {
        if (key === "checked") {
          (element as HTMLInputElement).checked = !!v;
        } else {
          const s = v == null ? "" : String(v);
          const el = element as HTMLInputElement;
          if (el.value !== s) {
            el.value = s;
          }
        }
      } catch {}
    };
    if (typeof value === "function") {
      effect(() => setProp(value()));
    } else {
      setProp(value);
    }
  } else if (key === "children") {
    return;
  } else if (typeof value === "function" && !key.startsWith("on")) {
    applyReactiveProp(element, attrName, value);
  } else {
    if (typeof value === "boolean") {
      if (value) {
        element.setAttribute(attrName, "");
      }
    } else {
      element.setAttribute(attrName, String(value));
    }
  }
}

/** @internal */
function applyStyle(element: HTMLElement | SVGElement, style: Record<string, any>): void {
  for (const key in style) {
    if (!Object.hasOwn(style, key)) {
      continue;
    }
    const value = style[key];
    if (value !== undefined && value !== null) {
      const cssKey = camelToKebab(key);
      element.style.setProperty(cssKey, String(value));
    }
  }
}

/** @internal */
function applyReactiveStyle(
  element: HTMLElement | SVGElement,
  accessor: Accessor<Record<string, any>>,
): void {
  onHydrate((resolve) => {
    element = resolve(element);
  });
  let applied: string[] = [];
  effect(() => {
    const style = accessor();
    const next: string[] = [];
    if (style !== null && typeof style === "object") {
      for (const key in style) {
        if (!Object.hasOwn(style, key)) {
          continue;
        }
        const value = style[key];
        if (value !== undefined && value !== null) {
          next.push(camelToKebab(key));
        }
      }
    }
    for (const cssKey of applied) {
      if (!next.includes(cssKey)) {
        element.style.removeProperty(cssKey);
      }
    }
    if (style !== null && typeof style === "object") {
      applyStyle(element, style);
    }
    applied = next;
  });
}

/** @internal */
function applyReactiveProp(element: Element, key: string, accessor: Accessor<any>): void {
  onHydrate((resolve) => {
    element = resolve(element);
  });
  effect(() => {
    const value = accessor();
    if (value === undefined || value === null || value === false) {
      element.removeAttribute(key);
    } else if (value === true) {
      element.setAttribute(key, "");
    } else {
      element.setAttribute(key, String(value));
    }
  });
}

/** @internal */
function applyChildren(element: Element | DocumentFragment, children: JSX.Children): void {
  if (Array.isArray(children)) {
    for (let i = 0; i < children.length; i++) {
      appendSingleChild(element, children[i]);
    }
  } else {
    appendSingleChild(element, children);
  }
}

/** @internal */
function appendSingleChild(element: Element | DocumentFragment, child: JSX.Child): void {
  if (child === null || child === undefined || child === false) {
    return;
  }
  if (isRawHTML(child)) {
    const template = document.createElement("template");
    template.innerHTML = child.html;
    element.appendChild(template.content);
  } else if (Array.isArray(child)) {
    for (let i = 0; i < child.length; i++) {
      appendSingleChild(element, child[i]);
    }
  } else if (typeof child === "function") {
    applyReactiveChild(element, child);
  } else if (typeof child === "string" || typeof child === "number") {
    element.appendChild(document.createTextNode(String(child)));
  } else if (
    child instanceof HTMLElement ||
    child instanceof Text ||
    child instanceof Comment ||
    child instanceof DocumentFragment ||
    (typeof SVGElement !== "undefined" && child instanceof SVGElement)
  ) {
    element.appendChild(stageNode(child));
    if (child instanceof Comment || child instanceof DocumentFragment) {
      flushPending([child]);
    }
  }
}

/** @internal */
function applyReactiveChild(
  element: Element | DocumentFragment,
  accessor: () => JSX.Child | JSX.Child[],
): void {
  let marker = document.createComment("");
  element.appendChild(marker);
  let currentNodes: Node[] = [];
  onHydrate((resolve) => {
    marker = resolve(marker);
    currentNodes = currentNodes.map(resolve);
  });

  effect(() => {
    const value = accessor();

    if (
      (typeof value === "string" || typeof value === "number") &&
      currentNodes.length === 1 &&
      currentNodes[0]!.nodeType === 3
    ) {
      const text = String(value);
      if (currentNodes[0]!.textContent !== text) {
        currentNodes[0]!.textContent = text;
      }
      return;
    }
    const next = resolveNodes(value);
    if (
      next.length === currentNodes.length &&
      next.every((node, index) => node === currentNodes[index])
    ) {
      return;
    }
    for (const node of currentNodes) {
      if (!next.includes(node)) {
        node.parentNode?.removeChild(node);
      }
    }
    let anchor: Node = marker;
    for (let index = next.length - 1; index >= 0; index--) {
      const node = next[index]!;
      if (node.parentNode !== marker.parentNode || node.nextSibling !== anchor) {
        marker.parentNode!.insertBefore(node, anchor);
      }
      anchor = node;
    }
    currentNodes = next;
    flushPending(next);
  });
}

/** @internal */
function flattenChildren(children: JSX.Child[]): Array<HTMLElement | SVGElement | Text | Comment> {
  const result: Array<HTMLElement | SVGElement | Text | Comment> = [];
  for (let i = 0; i < children.length; i++) {
    const child = children[i];
    if (typeof child === "function") {
      const fragment = document.createDocumentFragment();
      applyReactiveChild(fragment, child);
      result.push(
        ...(Array.from(fragment.childNodes) as Array<HTMLElement | SVGElement | Text | Comment>),
      );
    } else if (Array.isArray(child)) {
      result.push(...flattenChildren(child));
    } else if (child !== null && child !== undefined && child !== false) {
      if (
        child instanceof HTMLElement ||
        child instanceof Text ||
        child instanceof Comment ||
        (typeof SVGElement !== "undefined" && child instanceof SVGElement)
      ) {
        result.push(stageNode(child));
      } else if (typeof child === "string" || typeof child === "number") {
        result.push(document.createTextNode(String(child)));
      }
    }
  }
  return result;
}

/** @internal */
function camelToKebab(str: string): string {
  return str.replace(/([a-z])([A-Z])/g, "$1-$2").toLowerCase();
}
