/**
 * Server render entry for @hedystia/view.
 */

import { renderToString } from "../server/render";

export { renderToString };

export const renderToStaticMarkup = renderToString;

export interface PipeableStreamOptions {
  onShellReady?: () => void;
  onAllReady?: () => void;
  onError?: (error: unknown) => void;
}

/** Render an element tree to a Web ReadableStream of HTML bytes. */
export function renderToReadableStream(
  element: any,
): ReadableStream<Uint8Array> & { allReady: Promise<void> } {
  const html = renderToString(element);
  const encoder = new TextEncoder();
  const stream: ReadableStream<Uint8Array> & { allReady?: Promise<void> } =
    new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(encoder.encode(html));
        controller.close();
      },
    });
  stream.allReady = Promise.resolve();
  return stream as ReadableStream<Uint8Array> & { allReady: Promise<void> };
}

/** Render an element tree to a pipeable Node-style response. */
export function renderToPipeableStream(
  element: any,
  options: PipeableStreamOptions = {},
): { pipe: (destination: any) => any; abort: (reason?: unknown) => void } {
  let aborted = false;
  return {
    pipe(destination: any) {
      if (aborted) {
        destination.end?.();
        return destination;
      }
      let html: string;
      try {
        html = renderToString(element);
      } catch (error) {
        options.onError?.(error);
        destination.destroy?.(error);
        return destination;
      }
      try {
        options.onShellReady?.();
        destination.write(html);
        destination.end?.();
        options.onAllReady?.();
      } catch (error) {
        options.onError?.(error);
        destination.destroy?.(error);
      }
      return destination;
    },
    abort(reason?: unknown) {
      aborted = true;
      options.onError?.(reason ?? new Error("Render aborted."));
    },
  };
}
