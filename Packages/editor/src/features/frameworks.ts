import { isFeatureEnabled } from "../editor/config";
import type { CodeEditor } from "../editor/editor";
import { editor } from "../editor/editorApi";
import type { IStandaloneEditorConstructionOptions } from "../types/options";

export interface EditorBindingOptions extends IStandaloneEditorConstructionOptions {
  onChange?: (value: string, instance: CodeEditor) => void;
  onReady?: (instance: CodeEditor) => void;
}

export interface EditorHandle {
  getInstance(): CodeEditor | null;
  update(value?: string, options?: IStandaloneEditorConstructionOptions): void;
  dispose(): void;
}

/** Shared mount/update helper used by the framework adapters. */
export function bindEditorToElement(
  container: HTMLElement,
  options: EditorBindingOptions,
): EditorHandle {
  const { onChange, onReady, ...editorOptions } = options;
  if (!isFeatureEnabled("frameworks")) {
    return {
      getInstance: () => null,
      update: () => {},
      dispose: () => {},
    };
  }
  const instance = editor.create(container, editorOptions);
  const subscription = instance.onDidChangeModelContent(() => {
    onChange?.(instance.getValue(), instance);
  });
  onReady?.(instance);
  let lastValue = editorOptions.value ?? instance.getValue();
  return {
    getInstance: () => instance,
    update: (value, nextOptions = {}) => {
      if (value !== undefined && value !== lastValue) {
        lastValue = value;
        instance.setValue(value);
      }
      if (Object.keys(nextOptions).length > 0) {
        const { value: _ignoredValue, ...rest } = nextOptions;
        instance.updateOptions(rest);
      }
    },
    dispose: () => {
      subscription.dispose();
      instance.dispose();
    },
  };
}

/** Create a React component factory. Pass the React namespace, so this package keeps zero dependencies. */
export function createReactEditor(React: {
  createElement: (
    type: unknown,
    props: Record<string, unknown> | null,
    ...children: unknown[]
  ) => unknown;
  useRef: <T>(value: T) => { current: T };
  useEffect: (effect: () => unknown, deps?: unknown[]) => void;
}) {
  return function HedystiaCodeEditor(props: EditorBindingOptions) {
    const containerRef = React.useRef<HTMLDivElement | null>(null);
    const handleRef = React.useRef<EditorHandle | null>(null);
    const propsRef = React.useRef(props);
    propsRef.current = props;
    React.useEffect(() => {
      if (!containerRef.current) {
        return;
      }
      const { value, language, theme, readOnly, onChange, onReady, ...rest } = propsRef.current;
      handleRef.current = bindEditorToElement(containerRef.current, {
        value,
        language,
        theme,
        readOnly,
        ...rest,
        onChange,
        onReady,
      });
      return () => {
        handleRef.current?.dispose();
        handleRef.current = null;
      };
    }, []);
    React.useEffect(() => {
      handleRef.current?.update(props.value ?? undefined, {
        language: props.language,
        theme: props.theme,
        readOnly: props.readOnly,
      });
    }, [props.value, props.language, props.theme, props.readOnly]);
    return React.createElement("div", {
      ref: containerRef,
      className: props.ariaLabel ? "hedystia-editor" : "hedystia-editor",
    });
  };
}

/** Create a Vue component object. Pass the Vue namespace. */
export function createVueEditor(Vue: {
  h: (type: unknown, props?: Record<string, unknown> | null) => unknown;
  ref: <T>(value: T) => { value: T };
  onMounted: (callback: () => void) => void;
  onBeforeUnmount: (callback: () => void) => void;
  watch: (source: () => unknown, callback: (value: unknown, oldValue: unknown) => void) => void;
}) {
  return {
    name: "HedystiaCodeEditor",
    props: {
      value: { type: String, default: "" },
      language: { type: String, default: "plaintext" },
      theme: { type: String, default: "vs-dark" },
      readOnly: { type: Boolean, default: false },
      onChange: { type: Function, default: undefined },
      onReady: { type: Function, default: undefined },
      options: { type: Object, default: () => ({}) },
    },
    setup(props: Record<string, unknown>) {
      const container = Vue.ref<HTMLElement | null>(null);
      const handle = Vue.ref<EditorHandle | null>(null);
      Vue.onMounted(() => {
        if (!container.value) {
          return;
        }
        handle.value = bindEditorToElement(container.value, {
          ...(props.options as IStandaloneEditorConstructionOptions),
          value: props.value as string,
          language: props.language as string,
          theme: props.theme as string,
          readOnly: props.readOnly as boolean,
          onChange: props.onChange as EditorBindingOptions["onChange"],
          onReady: props.onReady as EditorBindingOptions["onReady"],
        });
      });
      Vue.onBeforeUnmount(() => {
        handle.value?.dispose();
        handle.value = null;
      });
      Vue.watch(
        () => [props.value, props.language, props.theme, props.readOnly],
        () => {
          handle.value?.update((props.value as string | null | undefined) ?? undefined, {
            language: props.language as string,
            theme: props.theme as string,
            readOnly: props.readOnly as boolean,
          });
        },
      );
      return () =>
        Vue.h("div", {
          ref: container,
          class: "hedystia-editor",
          "data-language": props.language,
        });
    },
  };
}

export interface SvelteEditorActionOptions extends EditorBindingOptions {
  onDestroy?: () => void;
}

/** Svelte action: use with `use:svelteEditor={{ value, language, onChange }}`. */
export function svelteEditor(node: HTMLElement, options: SvelteEditorActionOptions = {}) {
  let handle = bindEditorToElement(node, options);
  return {
    update(next: SvelteEditorActionOptions) {
      const { onChange, onReady, ...editorOptions } = next;
      handle.update(next.value ?? undefined, editorOptions);
      if (onChange || onReady) {
        handle.dispose();
        handle = bindEditorToElement(node, next);
      }
    },
    destroy() {
      handle.dispose();
      options.onDestroy?.();
    },
  };
}

export function createSvelteEditor() {
  return svelteEditor;
}
