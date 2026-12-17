/**
 * Component hooks backed by @hedystia/view slots and direct element updates.
 */

import { getOwner, val } from "../signal";

/** @internal */
export interface HookRecord {
  slots: any[];
  cursor: number;
  usedHooks: boolean;
  rendering: boolean;
  disposed: boolean;
  requestRender: () => void;
  commitEffects: Array<() => void>;
  contextIds: Set<symbol>;
  onFirstHook?: () => void;
  parent: HookRecord | null;
}

let activeRecord: HookRecord | null = null;
let idCounter = 0;

/** @internal */
export function createHookRecord(requestRender: () => void, parent: HookRecord | null): HookRecord {
  return {
    slots: [],
    cursor: 0,
    usedHooks: false,
    rendering: true,
    disposed: false,
    requestRender,
    commitEffects: [],
    contextIds: new Set(),
    parent,
  };
}

/** @internal */
export function getActiveHookRecord(): HookRecord | null {
  return activeRecord;
}

/** @internal */
export function setActiveHookRecord(record: HookRecord | null): HookRecord | null {
  const previous = activeRecord;
  activeRecord = record;
  return previous;
}

/** @internal */
export function beginHooks(record: HookRecord): void {
  record.cursor = 0;
  record.rendering = true;
}

/** @internal */
export function finishHooks(record: HookRecord): void {
  record.rendering = false;
}

function currentHook(): HookRecord {
  const record = activeRecord;
  if (record === null || record.disposed) {
    throw new Error("Hooks can only be called inside a component function.");
  }
  if (!record.usedHooks) {
    record.usedHooks = true;
    record.onFirstHook?.();
  }
  return record;
}

function nextSlot<T>(record: HookRecord, factory: () => T): T {
  const index = record.cursor++;
  if (index >= record.slots.length) {
    record.slots.push(factory());
  }
  return record.slots[index] as T;
}

function depsChanged(previous: any[] | undefined, next: any[] | undefined): boolean {
  if (previous === undefined || next === undefined) {
    return true;
  }
  if (previous.length !== next.length) {
    return true;
  }
  for (let index = 0; index < previous.length; index++) {
    if (!Object.is(previous[index], next[index])) {
      return true;
    }
  }
  return false;
}

/** @internal */
export function cleanupHookRecord(record: HookRecord): void {
  if (record.disposed) {
    return;
  }
  record.disposed = true;
  for (let index = record.slots.length - 1; index >= 0; index--) {
    const slot = record.slots[index];
    if (!slot) {
      continue;
    }
    if (typeof slot.cleanup === "function") {
      const cleanup = slot.cleanup;
      slot.cleanup = undefined;
      cleanup();
    }
    if (typeof slot.unsubscribe === "function") {
      const unsubscribe = slot.unsubscribe;
      slot.unsubscribe = undefined;
      unsubscribe();
    }
  }
}

/** @internal */
export function flushCommitEffects(record: HookRecord): void {
  if (record.commitEffects.length === 0) {
    return;
  }
  const callbacks = record.commitEffects;
  record.commitEffects = [];
  for (const callback of callbacks) {
    callback();
  }
}

export function useState<T>(
  initial: T | (() => T),
): [T, (value: T | ((previous: T) => T)) => void] {
  const record = currentHook();
  const slot = nextSlot(record, () => {
    const value = typeof initial === "function" ? (initial as () => T)() : initial;
    return {
      value,
      set: (action: T | ((previous: T) => T)) => {
        if (record.disposed) {
          return;
        }
        const next = typeof action === "function" ? (action as (p: T) => T)(slot.value) : action;
        if (Object.is(next, slot.value)) {
          return;
        }
        slot.value = next;
        record.requestRender();
      },
    };
  });
  return [slot.value, slot.set];
}

export function useReducer<S, A>(
  reducer: (state: S, action: A) => S,
  initialArg: S,
  init?: (arg: S) => S,
): [S, (action: A) => void] {
  const record = currentHook();
  const slot = nextSlot(record, () => {
    const value = init ? init(initialArg) : initialArg;
    return {
      value,
      reducer,
      dispatch: (action: A) => {
        if (record.disposed) {
          return;
        }
        const next = slot.reducer(slot.value, action);
        if (Object.is(next, slot.value)) {
          return;
        }
        slot.value = next;
        record.requestRender();
      },
    };
  });
  slot.reducer = reducer;
  return [slot.value, slot.dispatch];
}

export function useRef<T>(initial: T): { current: T } {
  const record = currentHook();
  return nextSlot(record, () => ({ current: initial }));
}

export function useMemo<T>(factory: () => T, deps?: any[]): T {
  const record = currentHook();
  const slot = nextSlot(record, () => ({
    value: undefined as T,
    deps: undefined as any[] | undefined,
    initialized: false,
  }));
  if (!slot.initialized || deps === undefined || depsChanged(slot.deps, deps)) {
    slot.value = factory();
    slot.deps = deps === undefined ? undefined : [...deps];
    slot.initialized = true;
  }
  return slot.value;
}

export function useCallback<T extends (...args: any[]) => any>(callback: T, deps?: any[]): T {
  return useMemo(() => callback, deps);
}

type EffectCallback = () => unknown;

function useEffectImpl(effect: EffectCallback, deps?: any[]): void {
  const record = currentHook();
  const slot = nextSlot(record, () => ({
    deps: undefined as any[] | undefined,
    initialized: false,
    cleanup: undefined as (() => void) | undefined,
  }));
  if (slot.initialized && deps !== undefined && !depsChanged(slot.deps, deps)) {
    return;
  }
  slot.initialized = true;
  slot.deps = deps === undefined ? undefined : [...deps];
  record.commitEffects.push(() => {
    if (slot.cleanup) {
      const cleanup = slot.cleanup;
      slot.cleanup = undefined;
      cleanup();
    }
    if (record.disposed) {
      return;
    }
    const result = effect();
    slot.cleanup = typeof result === "function" ? (result as () => void) : undefined;
  });
}

export function useEffect(effect: EffectCallback, deps?: any[]): void {
  useEffectImpl(effect, deps);
}

export function useLayoutEffect(effect: EffectCallback, deps?: any[]): void {
  useEffectImpl(effect, deps);
}

export function useInsertionEffect(effect: EffectCallback, deps?: any[]): void {
  useEffectImpl(effect, deps);
}

export function useImperativeHandle<T>(
  ref: { current: T } | ((value: T | null) => void) | null | undefined,
  create: () => T,
  deps?: any[],
): void {
  useEffectImpl(() => {
    const value = create();
    if (typeof ref === "function") {
      ref(value);
      return () => ref(null);
    }
    if (ref) {
      ref.current = value;
      return () => {
        ref.current = null as T;
      };
    }
    return undefined;
  }, deps);
}

export function useId(): string {
  const record = currentHook();
  const slot = nextSlot(record, () => ({ value: `:r${idCounter++}:` }));
  return slot.value;
}

export function useDebugValue(_value: unknown, _format?: (value: unknown) => unknown): void {
  // Debug only.
}

export function useContext<T>(context: any): T {
  const record = currentHook();
  record.contextIds.add(context._id);
  let owner = getOwner();
  while (owner) {
    if (owner._context && context._id in owner._context) {
      return val(owner._context[context._id]) as T;
    }
    owner = owner._owner;
  }
  return context._defaultValue as T;
}

export function useSyncExternalStore<T>(
  subscribe: (onStoreChange: () => void) => () => void,
  getSnapshot: () => T,
  _getServerSnapshot?: () => T,
): T {
  const record = currentHook();
  const snapshot = getSnapshot();
  const slot = nextSlot(record, () => ({
    subscribed: false,
    getSnapshot,
    value: snapshot,
    unsubscribe: undefined as (() => void) | undefined,
  }));
  slot.getSnapshot = getSnapshot;
  slot.value = snapshot;
  if (!slot.subscribed) {
    slot.subscribed = true;
    record.commitEffects.push(() => {
      if (record.disposed || slot.unsubscribe) {
        return;
      }
      slot.unsubscribe = subscribe(() => {
        const next = slot.getSnapshot();
        if (Object.is(next, slot.value)) {
          return;
        }
        slot.value = next;
        record.requestRender();
      });
    });
  }
  return snapshot;
}

export function startTransition(callback: () => void): void {
  callback();
}

export function useTransition(): [boolean, (callback: () => void) => void] {
  return [false, startTransition];
}

export function useDeferredValue<T>(value: T): T {
  return value;
}

export function useEffectEvent<T extends (...args: any[]) => any>(callback: T): T {
  const ref = useRef(callback);
  ref.current = callback;
  return useCallback(((...args: any[]) => ref.current(...args)) as T, []);
}

const promiseState = new WeakMap<
  PromiseLike<any>,
  { status: "pending" | "fulfilled" | "rejected"; value?: any; reason?: any }
>();

export function use<T>(input: any): T {
  if (input && typeof input === "object" && "_id" in input && "_defaultValue" in input) {
    if (activeRecord && !activeRecord.disposed) {
      activeRecord.contextIds.add(input._id);
    }
    let owner = getOwner();
    while (owner) {
      if (owner._context && input._id in owner._context) {
        return val(owner._context[input._id]) as T;
      }
      owner = owner._owner;
    }
    if (input._defaultValue !== undefined) {
      return input._defaultValue as T;
    }
    if ("$$typeof" in input) {
      return undefined as T;
    }
    throw new Error(`Context not found: ${String(input._id)}`);
  }
  if (input && typeof input.then === "function") {
    const record = currentHook();
    let state = promiseState.get(input);
    if (!state) {
      state = { status: "pending" };
      promiseState.set(input, state);
      input.then(
        (value: any) => {
          state!.status = "fulfilled";
          state!.value = value;
          if (!record.disposed) {
            record.requestRender();
          }
        },
        (reason: any) => {
          state!.status = "rejected";
          state!.reason = reason;
          if (!record.disposed) {
            record.requestRender();
          }
        },
      );
    }
    if (state.status === "fulfilled") {
      return state.value as T;
    }
    if (state.status === "rejected") {
      throw state.reason;
    }
    return undefined as T;
  }
  return input as T;
}
