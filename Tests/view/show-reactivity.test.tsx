/** @vitest-environment happy-dom */
import {
  effect,
  For,
  Index,
  jsx,
  Match,
  mount,
  onCleanup,
  Show,
  Switch,
  set,
  sig,
  val,
} from "@hedystia/view";
import { afterEach, describe, expect, it } from "vitest";

const targets: HTMLElement[] = [];

afterEach(() => {
  for (const target of targets.splice(0)) {
    target.remove();
  }
});

function render(component: () => any): HTMLElement {
  const target = document.createElement("div");
  document.body.appendChild(target);
  targets.push(target);
  mount(component, target);
  return target;
}

describe("Fine-grained flow reactivity", () => {
  it("typing in a form input inside Show keeps DOM identity and focus", () => {
    const visible = sig(true);
    const draft = sig("");
    let builds = 0;

    const target = render(() =>
      Show({
        when: () => val(visible),
        children: () => {
          builds++;
          const value = val(draft);
          return jsx("input", {
            id: "name",
            value,
            onInput: (event: Event) => {
              set(draft, (event.currentTarget as HTMLInputElement).value);
            },
          });
        },
      }),
    );

    const input = target.querySelector("#name") as HTMLInputElement;
    expect(builds).toBe(1);

    input.focus();
    expect(document.activeElement).toBe(input);

    input.value = "Ada";
    input.dispatchEvent(new Event("input"));

    expect(draft()).toBe("Ada");
    expect(builds).toBe(1);
    expect(target.querySelector("#name")).toBe(input);
    expect(document.activeElement).toBe(input);
    expect(input.value).toBe("Ada");
  });

  it("keeps the Show branch when a truthy condition value changes", () => {
    const state = sig({ creating: true, step: 0 });
    let builds = 0;

    const target = render(() =>
      Show({
        when: () => val(state),
        children: () => {
          builds++;
          return jsx("input", { id: "stable" });
        },
      }),
    );

    const input = target.querySelector("#stable") as HTMLInputElement;
    input.focus();
    input.value = "kept";

    expect(builds).toBe(1);
    set(state, { creating: true, step: 1 });

    expect(builds).toBe(1);
    expect(target.querySelector("#stable")).toBe(input);
    expect(document.activeElement).toBe(input);
    expect(input.value).toBe("kept");
  });

  it("switches Show branches and disposes the removed branch", () => {
    const visible = sig(true);
    const count = sig(0);
    let runs = 0;
    let cleanups = 0;

    const target = render(() =>
      Show({
        when: () => val(visible),
        fallback: () => {
          const span = document.createElement("span");
          span.id = "fallback";
          return span;
        },
        children: () => {
          effect(() => {
            val(count);
            runs++;
          });
          onCleanup(() => {
            cleanups++;
          });
          const input = document.createElement("input");
          input.id = "branch";
          return input;
        },
      }),
    );

    const first = target.querySelector("#branch");
    expect(first).not.toBeNull();
    expect(runs).toBe(1);

    set(count, 1);
    expect(runs).toBe(2);

    set(visible, false);
    expect(target.querySelector("#branch")).toBeNull();
    expect(target.querySelector("#fallback")).not.toBeNull();
    expect(cleanups).toBe(1);

    set(count, 2);
    expect(runs).toBe(2);

    set(visible, true);
    expect(target.querySelector("#fallback")).toBeNull();
    const second = target.querySelector("#branch");
    expect(second).not.toBeNull();
    expect(second).not.toBe(first);
    expect(runs).toBe(3);
  });

  it("For reuses keyed item DOM nodes and disposes removed items", () => {
    const items = sig(["a", "b", "c"]);
    let builds = 0;
    let cleanups = 0;

    const target = render(() =>
      For({
        each: () => val(items),
        key: (item: string) => item,
        children: (item: string) => {
          builds++;
          onCleanup(() => {
            cleanups++;
          });
          const li = document.createElement("li");
          li.textContent = item;
          return li;
        },
      }),
    );

    const nodes = new Map<string, HTMLElement>();
    for (const node of Array.from(target.querySelectorAll("li"))) {
      nodes.set(node.textContent!, node);
    }
    expect(builds).toBe(3);

    set(items, ["a", "b", "c", "d"]);
    expect(builds).toBe(4);
    expect(Array.from(target.querySelectorAll("li")).map((n) => n.textContent)).toEqual([
      "a",
      "b",
      "c",
      "d",
    ]);
    expect(target.querySelectorAll("li")[0]).toBe(nodes.get("a"));
    expect(target.querySelectorAll("li")[1]).toBe(nodes.get("b"));
    expect(target.querySelectorAll("li")[2]).toBe(nodes.get("c"));

    set(items, ["a", "b", "c"]);
    expect(builds).toBe(4);
    expect(cleanups).toBe(1);
    expect(Array.from(target.querySelectorAll("li")).map((n) => n.textContent)).toEqual([
      "a",
      "b",
      "c",
    ]);
    expect(target.querySelectorAll("li")[0]).toBe(nodes.get("a"));
    expect(target.querySelectorAll("li")[1]).toBe(nodes.get("b"));
    expect(target.querySelectorAll("li")[2]).toBe(nodes.get("c"));
  });

  it("Index preserves unchanged index nodes and replaces only changed ones", () => {
    const items = sig(["a", "b", "c"]);
    let builds = 0;

    const target = render(() =>
      Index({
        each: () => val(items),
        children: (item: string) => {
          builds++;
          const span = document.createElement("span");
          span.textContent = item;
          return span;
        },
      }),
    );

    const first = target.querySelectorAll("span")[0];
    const second = target.querySelectorAll("span")[1];
    const third = target.querySelectorAll("span")[2];
    expect(builds).toBe(3);

    set(items, ["a", "b2", "c", "d"]);
    expect(builds).toBe(5);
    const spans = target.querySelectorAll("span");
    expect(Array.from(spans).map((n) => n.textContent)).toEqual(["a", "b2", "c", "d"]);
    expect(spans[0]).toBe(first);
    expect(spans[1]).not.toBe(second);
    expect(spans[2]).toBe(third);
  });

  it("Switch keeps the matched branch when only its truthy condition value changes", () => {
    const step = sig(0);
    let builds = 0;

    const target = render(() =>
      Switch({
        fallback: () => {
          const p = document.createElement("p");
          p.id = "fallback";
          return p;
        },
        children: [
          Match({
            when: () => val(step) > 0,
            children: () => {
              builds++;
              const input = document.createElement("input");
              input.id = "matched";
              return input;
            },
          }),
          Match({
            when: () => val(step) < 0,
            children: () => {
              const p = document.createElement("p");
              p.id = "negative";
              return p;
            },
          }),
        ],
      }),
    );

    expect(target.querySelector("#fallback")).not.toBeNull();
    expect(builds).toBe(0);

    set(step, 1);
    const input = target.querySelector("#matched");
    expect(input).not.toBeNull();
    expect(builds).toBe(1);

    set(step, 2);
    expect(target.querySelector("#matched")).toBe(input);
    expect(builds).toBe(1);
  });
});
