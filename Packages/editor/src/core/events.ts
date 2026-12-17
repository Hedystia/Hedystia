import type { IDisposable } from "./disposable";

export type Event<T> = (listener: (event: T) => void) => IDisposable;

export class Emitter<T> {
  private listeners: Array<(event: T) => void> = [];
  private eventFn: Event<T>;

  constructor() {
    this.eventFn = (listener) => {
      this.listeners.push(listener);
      return {
        dispose: () => {
          const index = this.listeners.indexOf(listener);
          if (index >= 0) {
            this.listeners.splice(index, 1);
          }
        },
      };
    };
  }

  get event(): Event<T> {
    return this.eventFn;
  }

  get hasListeners(): boolean {
    return this.listeners.length > 0;
  }

  fire(event: T): void {
    const listeners = this.listeners.slice();
    for (const listener of listeners) {
      listener(event);
    }
  }

  dispose(): void {
    this.listeners = [];
  }
}
