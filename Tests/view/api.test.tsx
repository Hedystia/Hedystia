/** @vitest-environment happy-dom */
/** @jsxImportSource @hedystia/view */

import {
  createElement as rootCreateElement,
  useEffect as rootUseEffect,
  useState as rootUseState,
} from "@hedystia/view";
import {
  Component,
  createContext,
  createElement,
  createRef,
  forwardRef,
  hydrateRoot,
  lazy,
  memo,
  mount,
  render as renderInto,
  renderToPipeableStream,
  renderToReadableStream,
  Suspense,
  unmountComponentAtNode,
  use,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from "@hedystia/view/api";
import { describe, expect, it } from "vitest";

function createTarget(): HTMLElement {
  const target = document.createElement("div");
  document.body.appendChild(target);
  return target;
}

describe("View API", () => {
  it("renders and updates state with useState", () => {
    const target = createTarget();
    function Counter() {
      const [count, setCount] = useState(0);
      return (
        <button type="button" onClick={() => setCount((value) => value + 1)}>
          {`Count: ${count}`}
        </button>
      );
    }
    mount(Counter, target);
    expect(target.textContent).toBe("Count: 0");
    (target.querySelector("button") as HTMLButtonElement).click();
    expect(target.textContent).toBe("Count: 1");
    (target.querySelector("button") as HTMLButtonElement).click();
    expect(target.textContent).toBe("Count: 2");
  });

  it("supports useState and useEffect from the root View export", () => {
    const target = createTarget();
    let effectRuns = 0;
    function App() {
      const [count] = rootUseState(1);
      rootUseEffect(() => {
        effectRuns++;
      }, [count]);
      return <p>{`${count}`}</p>;
    }
    mount(App, target);
    expect(target.textContent).toBe("1");
    expect(effectRuns).toBe(1);
  });

  it("runs effects after render and cleans them up", () => {
    const target = createTarget();
    const log: string[] = [];
    function App() {
      const [count, setCount] = useState(0);
      useEffect(() => {
        log.push(`effect:${count}`);
        return () => log.push(`cleanup:${count}`);
      }, [count]);
      useLayoutEffect(() => {
        log.push(`layout:${count}`);
      }, [count]);
      return <button type="button" onClick={() => setCount(count + 1)}>{`${count}`}</button>;
    }
    const app = mount(App, target);
    expect(log).toEqual(["effect:0", "layout:0"]);
    (target.querySelector("button") as HTMLButtonElement).click();
    expect(log).toEqual(["effect:0", "layout:0", "cleanup:0", "effect:1", "layout:1"]);
    app.dispose();
    expect(log).toEqual(["effect:0", "layout:0", "cleanup:0", "effect:1", "layout:1", "cleanup:1"]);
  });

  it("supports useReducer, useRef, useMemo, useCallback and useId", () => {
    const target = createTarget();
    let latest: any;
    function App() {
      const [count, dispatch] = useReducer(
        (state: number, action: "inc" | "dec") => (action === "inc" ? state + 1 : state - 1),
        0,
      );
      const renders = useRef(0);
      renders.current++;
      const doubled = useMemo(() => count * 2, [count]);
      const inc = useCallback(() => dispatch("inc"), []);
      const id = useId();
      latest = { renders, doubled, id };
      return (
        <button type="button" id={id} onClick={inc}>
          {`${count}:${doubled}`}
        </button>
      );
    }
    mount(App, target);
    expect(target.textContent).toBe("0:0");
    (target.querySelector("button") as HTMLButtonElement).click();
    expect(target.textContent).toBe("1:2");
    expect(latest.renders.current).toBe(2);
    expect(latest.doubled).toBe(2);
    expect(latest.id).toBe(":r0:");
  });

  it("supports memo and forwardRef components", () => {
    const target = createTarget();
    const ref = createRef<HTMLInputElement>();
    const Label = memo(function Label(props: { text: string }) {
      return <span class="label">{props.text}</span>;
    });
    const Input = forwardRef(function Input(
      props: { onReady?: (node: HTMLInputElement) => void },
      forwarded: any,
    ) {
      useEffect(() => {
        if (forwarded && props.onReady) {
          forwarded.current = props.onReady as any;
        }
      }, []);
      return <input id="field" />;
    });
    function App() {
      return (
        <div>
          <Label text="Hello" />
          <Input ref={ref} />
        </div>
      );
    }
    mount(App, target);
    expect(target.querySelector(".label")?.textContent).toBe("Hello");
    expect(target.querySelector("#field")).not.toBeNull();
  });

  it("supports class components with setState", () => {
    const target = createTarget();
    class Greeting extends Component<{}, { count: number }> {
      state = { count: 0 };
      render() {
        return (
          <button type="button" onClick={() => this.setState({ count: this.state.count + 1 })}>
            {`${this.state.count}`}
          </button>
        );
      }
    }
    mount(() => createElement(Greeting, {}), target);
    expect(target.textContent).toBe("0");
    (target.querySelector("button") as HTMLButtonElement).click();
    expect(target.textContent).toBe("1");
  });

  it("renders, hydrates and unmounts through the view API", () => {
    const target = createTarget();
    let cleanups = 0;
    function App() {
      const [count, setCount] = useState(0);
      useEffect(
        () => () => {
          cleanups++;
        },
        [],
      );
      return (
        <button type="button" onClick={() => setCount(count + 1)}>
          {`${count}`}
        </button>
      );
    }
    renderInto(createElement(App, {}), target);
    expect(target.textContent).toBe("0");
    (target.querySelector("button") as HTMLButtonElement).click();
    expect(target.textContent).toBe("1");
    expect(unmountComponentAtNode(target)).toBe(true);
    expect(cleanups).toBe(1);
    expect(target.childNodes.length).toBe(0);

    const hydrated = createTarget();
    hydrated.innerHTML = "<p>server</p>";
    function Hydrated() {
      return <p>server</p>;
    }
    hydrateRoot(hydrated, createElement(Hydrated, {}));
    expect(hydrated.querySelector("p")?.textContent).toBe("server");
  });

  it("works with createElement from the root View export", () => {
    const target = createTarget();
    function App() {
      const [text] = useState("ok");
      return rootCreateElement("span", null, text);
    }
    renderInto(rootCreateElement(App, null), target);
    expect(target.textContent).toBe("ok");
  });

  it("provides context values through createContext and useContext", () => {
    const target = createTarget();
    const Theme = createContext("light");
    function Child() {
      return <span id="theme">{`${useContext(Theme)}`}</span>;
    }
    function App() {
      return (
        <Theme.Provider value="dark">
          <Child />
        </Theme.Provider>
      );
    }
    mount(App, target);
    expect(target.querySelector("#theme")?.textContent).toBe("dark");
  });

  it("streams server HTML through readable and pipeable streams", async () => {
    const page = createElement("main", null, createElement("p", null, "streamed"));
    const stream = renderToReadableStream(page);
    await stream.allReady;
    const reader = stream.getReader();
    const decoder = new TextDecoder();
    let html = "";
    while (true) {
      const { done, value } = await reader.read();
      if (done) {
        break;
      }
      html += decoder.decode(value, { stream: true });
    }
    expect(html).toContain("<main><p>streamed</p></main>");

    let output = "";
    let shellReady = 0;
    let allReady = 0;
    renderToPipeableStream(page, {
      onShellReady: () => {
        shellReady++;
      },
      onAllReady: () => {
        allReady++;
      },
    }).pipe({
      write(chunk: string) {
        output += chunk;
      },
      end() {},
    });
    expect(output).toContain("<main><p>streamed</p></main>");
    expect(shellReady).toBe(1);
    expect(allReady).toBe(1);
  });

  it("shows a Suspense fallback while a lazy component loads", async () => {
    let resolveLoader!: (value: any) => void;
    const loader = new Promise((resolve) => {
      resolveLoader = resolve;
    });
    const LazyContent = lazy(() => loader);
    const target = createTarget();
    mount(
      () =>
        createElement(
          "div",
          null,
          createElement(Suspense, {
            fallback: createElement("p", null, "loading"),
            children: createElement(LazyContent, {}),
          }),
        ),
      target,
    );
    expect(target.textContent).toBe("loading");
    resolveLoader({
      default: () => createElement("span", null, "loaded"),
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(target.textContent).toBe("loaded");
  });

  it("resolves use with a promise and rerenders when it settles", async () => {
    let resolvePromise!: (value: string) => void;
    const promise = new Promise<string>((resolve) => {
      resolvePromise = resolve;
    });
    const target = createTarget();
    function App() {
      const value = use(promise);
      return createElement("p", null, value ?? "waiting");
    }
    renderInto(createElement(App, {}), target);
    expect(target.textContent).toBe("waiting");
    resolvePromise("done");
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(target.textContent).toBe("done");
  });
});
