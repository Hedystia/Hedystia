import { Emitter } from "../core/events";
import type { Position } from "../core/position";
import { Range } from "../core/range";
import { isFeatureEnabled } from "../editor/config";
import type { CodeEditor } from "../editor/editor";
import type { TextModel } from "../model/textModel";
import { MarkerSeverity } from "../model/types";

export interface LspPosition {
  line: number;
  character: number;
}

export interface LspRange {
  start: LspPosition;
  end: LspPosition;
}

export interface LspDiagnostic {
  range: LspRange;
  severity?: number;
  code?: string | number;
  source?: string;
  message: string;
}

export interface LspTransport {
  send(data: string): void;
  onMessage(listener: (data: string) => void): { dispose(): void };
  close(): void;
  onClose?(listener: () => void): { dispose(): void };
}

export interface LspClientOptions {
  url?: string;
  transport?: LspTransport;
  worker?: Worker;
  reconnect?: boolean;
  reconnectDelayMs?: number;
  requestTimeoutMs?: number;
  clientName?: string;
  clientVersion?: string;
}

interface PendingRequest {
  resolve: (value: unknown) => void;
  reject: (error: Error) => void;
  timer: ReturnType<typeof setTimeout> | null;
}

function toLspPosition(position: { lineNumber: number; column: number }): LspPosition {
  return { line: position.lineNumber - 1, character: position.column - 1 };
}

function fromLspRange(range: LspRange): Range {
  return new Range(
    range.start.line + 1,
    range.start.character + 1,
    range.end.line + 1,
    range.end.character + 1,
  );
}

class WebSocketLspTransport implements LspTransport {
  private socket: WebSocket | null = null;
  private readonly url: string;
  private readonly listeners = new Set<(data: string) => void>();
  private readonly closeListeners = new Set<() => void>();
  private readonly reconnectDelay: number;
  private reconnect: boolean;
  private closed = false;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(url: string, reconnect: boolean, reconnectDelayMs: number) {
    this.url = url;
    this.reconnect = reconnect;
    this.reconnectDelay = reconnectDelayMs;
    this.connect();
  }

  private connect(): void {
    if (typeof WebSocket === "undefined" || this.closed) {
      return;
    }
    try {
      this.socket = new WebSocket(this.url);
    } catch {
      this.scheduleReconnect();
      return;
    }
    this.socket.addEventListener("message", (event) => {
      const data = String(event.data);
      for (const listener of this.listeners) {
        listener(data);
      }
    });
    this.socket.addEventListener("close", () => {
      for (const listener of this.closeListeners) {
        listener();
      }
      this.scheduleReconnect();
    });
    this.socket.addEventListener("error", () => {
      this.socket?.close();
    });
  }

  private scheduleReconnect(): void {
    if (this.closed || !this.reconnect) {
      return;
    }
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
    }
    this.reconnectTimer = setTimeout(() => this.connect(), this.reconnectDelay);
  }

  send(data: string): void {
    if (this.socket?.readyState === 1) {
      this.socket.send(data);
    }
  }

  onMessage(listener: (data: string) => void): { dispose(): void } {
    this.listeners.add(listener);
    return {
      dispose: () => {
        this.listeners.delete(listener);
      },
    };
  }

  onClose(listener: () => void): { dispose(): void } {
    this.closeListeners.add(listener);
    return {
      dispose: () => {
        this.closeListeners.delete(listener);
      },
    };
  }

  close(): void {
    this.closed = true;
    this.reconnect = false;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.socket?.close();
    this.socket = null;
  }
}

class WorkerLspTransport implements LspTransport {
  private readonly worker: Worker;
  private readonly listeners = new Set<(data: string) => void>();
  private readonly closeListeners = new Set<() => void>();
  private readonly messageListener = (event: MessageEvent) => {
    const data = typeof event.data === "string" ? event.data : String(event.data);
    for (const listener of this.listeners) {
      listener(data);
    }
  };

  constructor(worker: Worker) {
    this.worker = worker;
    worker.addEventListener("message", this.messageListener as EventListener);
  }

  send(data: string): void {
    this.worker.postMessage(data);
  }

  onMessage(listener: (data: string) => void): { dispose(): void } {
    this.listeners.add(listener);
    return {
      dispose: () => {
        this.listeners.delete(listener);
      },
    };
  }

  onClose(listener: () => void): { dispose(): void } {
    this.closeListeners.add(listener);
    return {
      dispose: () => {
        this.closeListeners.delete(listener);
      },
    };
  }

  close(): void {
    this.worker.removeEventListener("message", this.messageListener as EventListener);
    this.worker.terminate();
    for (const listener of this.closeListeners) {
      listener();
    }
  }
}

/** Small JSON-RPC language server client for WebSocket or Worker transports. */
export class LspClient {
  private readonly options: LspClientOptions;
  private transport: LspTransport | null = null;
  private nextId = 1;
  private readonly pending = new Map<number, PendingRequest>();
  private readonly notificationListeners = new Map<string, Set<(params: unknown) => void>>();
  private readonly requestHandlers = new Map<string, (params: unknown) => unknown>();
  private readonly stateEmitter = new Emitter<"stopped" | "connected" | "disconnected">();
  private readonly disposeEmitter = new Emitter<void>();
  private state: "stopped" | "connected" | "disconnected" = "stopped";
  private buffer = "";
  private readonly subscriptions: Array<{ dispose(): void }> = [];

  readonly onDidChangeState = this.stateEmitter.event;
  readonly onDidDispose = this.disposeEmitter.event;

  constructor(options: LspClientOptions) {
    this.options = options;
  }

  getState(): "stopped" | "connected" | "disconnected" {
    return this.state;
  }

  connect(): void {
    if (!isFeatureEnabled("lsp")) {
      return;
    }
    if (this.transport) {
      return;
    }
    if (this.options.transport) {
      this.transport = this.options.transport;
    } else if (this.options.worker) {
      this.transport = new WorkerLspTransport(this.options.worker);
    } else if (this.options.url) {
      this.transport = new WebSocketLspTransport(
        this.options.url,
        this.options.reconnect ?? true,
        this.options.reconnectDelayMs ?? 1500,
      );
    } else {
      throw new Error("LspClient needs a URL, a Worker, or a transport.");
    }
    this.subscriptions.push(this.transport.onMessage((data) => this.handleData(data)));
    if (this.transport.onClose) {
      this.subscriptions.push(
        this.transport.onClose(() => {
          this.state = "disconnected";
          this.stateEmitter.fire("disconnected");
          for (const pending of this.pending.values()) {
            if (pending.timer) {
              clearTimeout(pending.timer);
            }
            pending.reject(new Error("LSP connection closed."));
          }
          this.pending.clear();
        }),
      );
    }
    this.state = "connected";
    this.stateEmitter.fire("connected");
  }

  private handleData(data: string): void {
    this.buffer += data;
    let headerEnd = this.buffer.indexOf("\r\n\r\n");
    while (headerEnd !== -1) {
      const header = this.buffer.slice(0, headerEnd);
      const match = /content-length:\s*(\d+)/i.exec(header);
      if (!match) {
        this.buffer = this.buffer.slice(headerEnd + 4);
        headerEnd = this.buffer.indexOf("\r\n\r\n");
        continue;
      }
      const length = Number(match[1]);
      const start = headerEnd + 4;
      if (this.buffer.length < start + length) {
        return;
      }
      const body = this.buffer.slice(start, start + length);
      this.buffer = this.buffer.slice(start + length);
      try {
        this.handleMessage(JSON.parse(body) as Record<string, unknown>);
      } catch {
        // Ignore malformed JSON-RPC messages.
      }
      headerEnd = this.buffer.indexOf("\r\n\r\n");
    }
  }

  private handleMessage(message: Record<string, unknown>): void {
    const id = message.id as number | undefined;
    if (id !== undefined && (message.result !== undefined || message.error !== undefined)) {
      const pending = this.pending.get(id);
      if (!pending) {
        return;
      }
      this.pending.delete(id);
      if (pending.timer) {
        clearTimeout(pending.timer);
      }
      if (message.error) {
        pending.reject(
          new Error(String((message.error as { message?: string }).message ?? "LSP error")),
        );
      } else {
        pending.resolve(message.result);
      }
      return;
    }
    const method = message.method;
    if (typeof method !== "string") {
      return;
    }
    const params = message.params;
    if (id !== undefined) {
      const handler = this.requestHandlers.get(method);
      if (handler) {
        Promise.resolve(handler(params))
          .then((result) => this.send({ jsonrpc: "2.0", id, result }))
          .catch((error: unknown) =>
            this.send({
              jsonrpc: "2.0",
              id,
              error: {
                code: -32603,
                message: error instanceof Error ? error.message : String(error),
              },
            }),
          );
      } else {
        this.send({
          jsonrpc: "2.0",
          id,
          error: { code: -32601, message: `Unknown method ${method}` },
        });
      }
      return;
    }
    for (const listener of this.notificationListeners.get(method) ?? []) {
      listener(params);
    }
  }

  private send(payload: Record<string, unknown>): void {
    if (!this.transport) {
      return;
    }
    const body = JSON.stringify(payload);
    this.transport.send(`Content-Length: ${body.length}\r\n\r\n${body}`);
  }

  request<T = unknown>(method: string, params?: unknown): Promise<T> {
    if (!isFeatureEnabled("lsp")) {
      return Promise.reject(new Error("LSP client is disabled in editor configuration."));
    }
    if (!this.transport) {
      this.connect();
    }
    const id = this.nextId++;
    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        this.notify("$/cancelRequest", { id });
        reject(new Error(`LSP request timed out: ${method}`));
      }, this.options.requestTimeoutMs ?? 30000);
      this.pending.set(id, {
        resolve: (value) => resolve(value as T),
        reject,
        timer,
      });
      this.send({ jsonrpc: "2.0", id, method, params });
    });
  }

  notify(method: string, params?: unknown): void {
    if (!this.transport) {
      this.connect();
    }
    this.send({ jsonrpc: "2.0", method, params });
  }

  onNotification(method: string, listener: (params: unknown) => void): { dispose(): void } {
    const set = this.notificationListeners.get(method) ?? new Set();
    set.add(listener);
    this.notificationListeners.set(method, set);
    return {
      dispose: () => {
        set.delete(listener);
      },
    };
  }

  handleRequest(method: string, handler: (params: unknown) => unknown): { dispose(): void } {
    this.requestHandlers.set(method, handler);
    return {
      dispose: () => {
        this.requestHandlers.delete(method);
      },
    };
  }

  async initialize(rootUri = "file:///"): Promise<unknown> {
    this.connect();
    const result = await this.request("initialize", {
      processId: null,
      rootUri,
      clientInfo: {
        name: this.options.clientName ?? "@hedystia/editor",
        version: this.options.clientVersion ?? "2.5.3",
      },
      capabilities: {
        textDocument: {
          synchronization: { dynamicRegistration: false, didSave: true },
          completion: { completionItem: { snippetSupport: true } },
          hover: { contentFormat: ["markdown", "plaintext"] },
          publishDiagnostics: { relatedInformation: true },
        },
      },
    });
    this.notify("initialized", {});
    return result;
  }

  /** Sync editor content and diagnostics with the language server. */
  bindEditor(editor: CodeEditor, languageId?: string): { dispose(): void } {
    const model = editor.getModel();
    const targetLanguage = languageId ?? model.getLanguageId();
    const uri = model.uri.toString();
    const cleanup: Array<{ dispose(): void }> = [];
    let documentVersion = 0;
    this.notify("textDocument/didOpen", {
      textDocument: {
        uri,
        languageId: targetLanguage,
        version: documentVersion,
        text: model.getValue(),
      },
    });
    cleanup.push(
      model.onDidChangeContent(() => {
        documentVersion++;
        this.notify("textDocument/didChange", {
          textDocument: { uri, version: documentVersion },
          contentChanges: [{ text: model.getValue() }],
        });
      }),
    );
    cleanup.push(
      this.onNotification("textDocument/publishDiagnostics", (params) => {
        const message = params as { uri?: string; diagnostics?: LspDiagnostic[] };
        if (message.uri !== uri) {
          return;
        }
        const markers = (message.diagnostics ?? []).map((diagnostic) => {
          const range = fromLspRange(diagnostic.range);
          const severity =
            diagnostic.severity === 1
              ? MarkerSeverity.Error
              : diagnostic.severity === 2
                ? MarkerSeverity.Warning
                : diagnostic.severity === 3
                  ? MarkerSeverity.Info
                  : MarkerSeverity.Hint;
          return {
            severity,
            message: diagnostic.message,
            source: diagnostic.source,
            code: diagnostic.code === undefined ? undefined : String(diagnostic.code),
            startLineNumber: range.startLineNumber,
            startColumn: range.startColumn,
            endLineNumber: range.endLineNumber,
            endColumn: range.endColumn,
          };
        });
        editor.setModelMarkers("lsp", markers);
      }),
    );
    cleanup.push({
      dispose: () => {
        this.notify("textDocument/didClose", { textDocument: { uri } });
      },
    });
    const disposable = {
      dispose: () => {
        for (const item of cleanup.splice(0)) {
          item.dispose();
        }
      },
    };
    editor.onDidDispose(() => disposable.dispose());
    return disposable;
  }

  /** Provide completion requests through the language server for an editor. */
  async complete(model: TextModel, position: Position): Promise<string[]> {
    const result = await this.request<{
      items?: Array<{
        label: string | { label: string };
        insertText?: string;
        textEdit?: { newText: string };
      }>;
    }>("textDocument/completion", {
      textDocument: { uri: model.uri.toString() },
      position: toLspPosition(position),
    });
    return (result?.items ?? []).map(
      (item) =>
        item.textEdit?.newText ??
        item.insertText ??
        (typeof item.label === "string" ? item.label : item.label.label),
    );
  }

  hover(model: TextModel, position: Position): Promise<unknown> {
    return this.request("textDocument/hover", {
      textDocument: { uri: model.uri.toString() },
      position: toLspPosition(position),
    });
  }

  definition(model: TextModel, position: Position): Promise<Range[]> {
    return this.request<Array<{ range: LspRange }> | { range: LspRange } | null>(
      "textDocument/definition",
      {
        textDocument: { uri: model.uri.toString() },
        position: toLspPosition(position),
      },
    ).then((result) => {
      const list = Array.isArray(result) ? result : result ? [result] : [];
      return list.map((item) => fromLspRange(item.range));
    });
  }

  disconnect(): void {
    for (const subscription of this.subscriptions.splice(0)) {
      subscription.dispose();
    }
    this.transport?.close();
    this.transport = null;
    this.state = "stopped";
    this.stateEmitter.fire("stopped");
  }

  dispose(): void {
    this.disconnect();
    for (const pending of this.pending.values()) {
      if (pending.timer) {
        clearTimeout(pending.timer);
      }
      pending.reject(new Error("LSP client disposed."));
    }
    this.pending.clear();
    this.stateEmitter.dispose();
    this.disposeEmitter.fire();
    this.disposeEmitter.dispose();
  }
}
