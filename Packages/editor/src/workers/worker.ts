import { Emitter } from "../core/events";

export interface IWebWorkerOptions {
  moduleId: string;
  label?: string;
  createWorker?: () => Worker;
  workerUrl?: string | URL;
  keepIdleModels?: boolean;
}

export interface IWebWorker {
  getId(): string;
  postMessage(message: unknown, transfer?: Transferable[]): void;
  onMessage(listener: (message: unknown) => void): { dispose(): void };
  dispose(): void;
}

let workerId = 0;

/**
 * Create a browser worker proxy compatible with Monaco's createWebWorker shape.
 * When a real Worker is available it is used; otherwise an inert local proxy is returned
 * so editor APIs keep working in SSR, tests or restricted environments.
 */
export function createWebWorker(options: IWebWorkerOptions): IWebWorker {
  const id = `worker-${++workerId}`;
  let worker: Worker | null = null;
  if (options.createWorker) {
    try {
      worker = options.createWorker();
    } catch {
      worker = null;
    }
  } else if (options.workerUrl && typeof Worker !== "undefined") {
    try {
      worker = new Worker(
        options.workerUrl instanceof URL ? options.workerUrl : String(options.workerUrl),
        {
          type: "module",
          name: options.label ?? options.moduleId,
        },
      );
    } catch {
      worker = null;
    }
  }
  const emitter = new Emitter<unknown>();
  const pending: unknown[] = [];
  let disposed = false;

  const messageListener = (event: MessageEvent) => {
    emitter.fire(event.data);
  };
  if (worker) {
    worker.addEventListener("message", messageListener);
  }

  return {
    getId: () => id,
    postMessage(message: unknown, transfer?: Transferable[]) {
      if (disposed) {
        return;
      }
      if (worker) {
        worker.postMessage(message, transfer ?? []);
        return;
      }
      const payload =
        typeof message === "object" && message !== null
          ? {
              ...(message as Record<string, unknown>),
              __workerId: id,
              __moduleId: options.moduleId,
            }
          : message;
      pending.push(payload);
      queueMicrotask(() => {
        if (!disposed) {
          emitter.fire({
            id: (message as { id?: number } | null)?.id,
            result: null,
            __queued: true,
          });
        }
      });
    },
    onMessage(listener: (message: unknown) => void) {
      const disposable = emitter.event((message) => {
        if (!disposed) {
          listener(message);
        }
      });
      if (pending.length > 0 && worker) {
        for (const message of pending.splice(0)) {
          worker.postMessage(message);
        }
      }
      return disposable;
    },
    dispose() {
      if (disposed) {
        return;
      }
      disposed = true;
      if (worker) {
        worker.removeEventListener("message", messageListener);
        worker.terminate();
      }
      emitter.dispose();
    },
  };
}
