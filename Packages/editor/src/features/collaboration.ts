import { DisposableStore } from "../core/disposable";
import { Emitter } from "../core/events";
import { Position } from "../core/position";
import { Range } from "../core/range";
import { isFeatureEnabled } from "../editor/config";
import { createElement } from "../editor/dom";
import type { CodeEditor } from "../editor/editor";
import type { TextModel } from "../model/textModel";

export interface CollaborationPresence {
  clientId: string;
  name: string;
  color: string;
  cursorLine: number;
  cursorColumn: number;
  selectionStartLine?: number;
  selectionStartColumn?: number;
  selectionEndLine?: number;
  selectionEndColumn?: number;
  updatedAt: number;
}

export type CollaborationMessage =
  | { type: "join"; clientId: string; presence: CollaborationPresence }
  | { type: "leave"; clientId: string }
  | { type: "presence"; presence: CollaborationPresence }
  | {
      type: "content";
      clientId: string;
      version: number;
      value: string;
      timestamp: number;
    }
  | { type: "sync-request"; clientId: string }
  | { type: "sync-state"; clientId: string; version: number; value: string; timestamp: number };

export interface CollaborationTransport {
  send(message: CollaborationMessage): void;
  onMessage(listener: (message: CollaborationMessage) => void): { dispose(): void };
  close?(): void;
}

/** In-memory transport for local tests or single-page collaboration. */
export function createMemoryTransportPair(): [CollaborationTransport, CollaborationTransport] {
  const listenersA = new Set<(message: CollaborationMessage) => void>();
  const listenersB = new Set<(message: CollaborationMessage) => void>();
  const make = (
    own: Set<(message: CollaborationMessage) => void>,
    other: Set<(message: CollaborationMessage) => void>,
  ): CollaborationTransport => ({
    send(message) {
      for (const listener of other) {
        listener(message);
      }
    },
    onMessage(listener) {
      own.add(listener);
      return {
        dispose: () => {
          own.delete(listener);
        },
      };
    },
  });
  const a = make(listenersA, listenersB);
  const b = make(listenersB, listenersA);
  a.close = () => {
    listenersA.clear();
    listenersB.clear();
  };
  b.close = a.close;
  return [a, b];
}

export interface WebSocketCollaborationOptions {
  url: string;
  reconnect?: boolean;
  reconnectDelayMs?: number;
}

/** JSON WebSocket transport with optional reconnect. */
export class WebSocketCollaborationTransport implements CollaborationTransport {
  private socket: WebSocket | null = null;
  private readonly options: WebSocketCollaborationOptions;
  private readonly listeners = new Set<(message: CollaborationMessage) => void>();
  private disposable: { dispose(): void } | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private closed = false;
  private readonly openEmitter = new Emitter<void>();

  constructor(options: WebSocketCollaborationOptions) {
    this.options = options;
  }

  connect(): void {
    if (typeof WebSocket === "undefined") {
      return;
    }
    this.closed = false;
    try {
      this.socket = new WebSocket(this.options.url);
    } catch {
      this.scheduleReconnect();
      return;
    }
    this.socket.addEventListener("open", () => this.openEmitter.fire());
    this.socket.addEventListener("message", (event) => {
      try {
        const parsed = JSON.parse(String(event.data)) as CollaborationMessage;
        for (const listener of this.listeners) {
          listener(parsed);
        }
      } catch {
        // Ignore malformed remote messages.
      }
    });
    this.socket.addEventListener("close", () => this.scheduleReconnect());
    this.socket.addEventListener("error", () => this.scheduleReconnect());
  }

  private scheduleReconnect(): void {
    if (this.closed || this.options.reconnect === false) {
      return;
    }
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
    }
    this.reconnectTimer = setTimeout(() => this.connect(), this.options.reconnectDelayMs ?? 1500);
  }

  send(message: CollaborationMessage): void {
    if (this.socket?.readyState === 1) {
      this.socket.send(JSON.stringify(message));
    }
  }

  onMessage(listener: (message: CollaborationMessage) => void): { dispose(): void } {
    this.listeners.add(listener);
    return {
      dispose: () => {
        this.listeners.delete(listener);
      },
    };
  }

  onDidOpen(listener: () => void): { dispose(): void } {
    return this.openEmitter.event(listener);
  }

  close(): void {
    this.closed = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.socket?.close();
    this.socket = null;
    this.openEmitter.dispose();
    this.disposable?.dispose();
  }
}

export interface CollaborationOptions {
  clientId?: string;
  name?: string;
  color?: string;
  transport: CollaborationTransport;
  syncOnConnect?: boolean;
}

/** Shared sessions with presence, remote cursors, and lightweight text sync. */
export class CollaborationSession {
  private readonly editor: CodeEditor;
  private readonly model: TextModel;
  private readonly clientId: string;
  private readonly name: string;
  private readonly color: string;
  private readonly transport: CollaborationTransport;
  private readonly store = new DisposableStore();
  private readonly presence = new Map<string, CollaborationPresence>();
  private readonly presenceEmitter = new Emitter<CollaborationPresence[]>();
  private readonly contentEmitter = new Emitter<{ value: string; clientId: string }>();
  private readonly disposeEmitter = new Emitter<void>();
  private version = 0;
  private applyingRemote = false;
  private decorations: ReturnType<TextModel["createDecorationsCollection"]> | null = null;
  private readonly cursorNodes = new Map<string, HTMLDivElement>();

  readonly onDidChangePresence = this.presenceEmitter.event;
  readonly onDidReceiveContent = this.contentEmitter.event;

  constructor(editor: CodeEditor, options: CollaborationOptions) {
    this.editor = editor;
    this.model = editor.getModel();
    this.clientId = options.clientId ?? `client-${Math.random().toString(36).slice(2, 10)}`;
    this.name = options.name ?? "Anonymous";
    this.color = options.color ?? "#3b82f6";
    this.transport = options.transport;
    if (!isFeatureEnabled("collaboration")) {
      return;
    }
    this.store.add(
      this.model.onDidChangeContent(() => {
        if (this.applyingRemote) {
          return;
        }
        this.version++;
        this.transport.send({
          type: "content",
          clientId: this.clientId,
          version: this.version,
          value: this.model.getValue(),
          timestamp: Date.now(),
        });
      }),
    );
    this.store.add(
      this.editor.onDidChangeCursorPosition((event) => {
        const selection = this.editor.getSelection();
        const presence: CollaborationPresence = {
          clientId: this.clientId,
          name: this.name,
          color: this.color,
          cursorLine: event.position.lineNumber,
          cursorColumn: event.position.column,
          selectionStartLine: selection.startLineNumber,
          selectionStartColumn: selection.startColumn,
          selectionEndLine: selection.endLineNumber,
          selectionEndColumn: selection.endColumn,
          updatedAt: Date.now(),
        };
        this.presence.set(this.clientId, presence);
        this.transport.send({ type: "presence", presence });
        this.renderRemoteCursors();
      }),
    );
    this.store.add(this.transport.onMessage((message) => this.handleMessage(message)));
    this.decorations = this.model.createDecorationsCollection([]);
    this.transport.send({
      type: "join",
      clientId: this.clientId,
      presence: {
        clientId: this.clientId,
        name: this.name,
        color: this.color,
        cursorLine: 1,
        cursorColumn: 1,
        updatedAt: Date.now(),
      },
    });
    if (options.syncOnConnect !== false) {
      this.transport.send({ type: "sync-request", clientId: this.clientId });
    }
  }

  getId(): string {
    return this.clientId;
  }

  private handleMessage(message: CollaborationMessage): void {
    if (!isFeatureEnabled("collaboration")) {
      return;
    }
    if (message.type === "join") {
      if (message.clientId !== this.clientId) {
        this.presence.set(message.clientId, message.presence);
        this.transport.send({
          type: "presence",
          presence: {
            clientId: this.clientId,
            name: this.name,
            color: this.color,
            cursorLine: this.editor.getPosition().lineNumber,
            cursorColumn: this.editor.getPosition().column,
            updatedAt: Date.now(),
          },
        });
        this.emitPresence();
      }
      return;
    }
    if (message.type === "leave") {
      this.presence.delete(message.clientId);
      this.emitPresence();
      this.renderRemoteCursors();
      return;
    }
    if (message.type === "presence") {
      if (message.presence.clientId !== this.clientId) {
        this.presence.set(message.presence.clientId, message.presence);
        this.emitPresence();
        this.renderRemoteCursors();
      }
      return;
    }
    if (message.type === "sync-request") {
      this.transport.send({
        type: "sync-state",
        clientId: this.clientId,
        version: this.version,
        value: this.model.getValue(),
        timestamp: Date.now(),
      });
      return;
    }
    if (message.type === "sync-state" || message.type === "content") {
      if (message.clientId === this.clientId) {
        return;
      }
      if (message.version < this.version) {
        return;
      }
      if (message.version === this.version && this.model.getValue() === message.value) {
        return;
      }
      this.applyingRemote = true;
      try {
        this.model.setValue(message.value);
        this.version = message.version;
        this.contentEmitter.fire({ value: message.value, clientId: message.clientId });
      } finally {
        this.applyingRemote = false;
      }
      this.renderRemoteCursors();
    }
  }

  private emitPresence(): void {
    this.presenceEmitter.fire(this.getPresence());
  }

  getPresence(): CollaborationPresence[] {
    return Array.from(this.presence.values())
      .filter((item) => item.clientId !== this.clientId)
      .sort((a, b) => a.clientId.localeCompare(b.clientId));
  }

  private renderRemoteCursors(): void {
    const active = new Set<string>();
    for (const remote of this.presence.values()) {
      if (remote.clientId === this.clientId) {
        continue;
      }
      active.add(remote.clientId);
      let node = this.cursorNodes.get(remote.clientId);
      if (!node) {
        node = createElement("div", "he-remote-cursor");
        node.dataset.client = remote.clientId;
        node.style.position = "absolute";
        node.style.pointerEvents = "none";
        node.style.zIndex = "9";
        node.style.width = "2px";
        node.style.background = remote.color;
        const label = createElement("span", "he-remote-cursor-label");
        label.textContent = remote.name;
        label.style.position = "absolute";
        label.style.top = "-16px";
        label.style.left = "0";
        label.style.fontSize = "10px";
        label.style.padding = "1px 4px";
        label.style.borderRadius = "3px";
        label.style.color = "#fff";
        label.style.background = remote.color;
        label.style.whiteSpace = "nowrap";
        node.appendChild(label);
        this.cursorNodes.set(remote.clientId, node);
      }
      const visible = this.editor.getScrolledVisiblePosition(
        new Position(remote.cursorLine, remote.cursorColumn),
      );
      node.style.left = `${visible.left}px`;
      node.style.top = `${visible.top}px`;
      node.style.height = `${visible.height}px`;
      this.editor.getDomNode().appendChild(node);
    }
    for (const [clientId, node] of this.cursorNodes) {
      if (!active.has(clientId)) {
        node.remove();
        this.cursorNodes.delete(clientId);
      }
    }
    const selectionEdits = this.getPresence()
      .filter((remote) => remote.selectionStartLine !== undefined)
      .map((remote) => ({
        range: new Range(
          remote.selectionStartLine ?? remote.cursorLine,
          remote.selectionStartColumn ?? remote.cursorColumn,
          remote.selectionEndLine ?? remote.cursorLine,
          remote.selectionEndColumn ?? remote.cursorColumn,
        ),
        options: { inlineClassName: "he-remote-selection" },
      }));
    this.decorations?.set(selectionEdits);
  }

  requestState(): void {
    this.transport.send({ type: "sync-request", clientId: this.clientId });
  }

  dispose(): void {
    this.transport.send({ type: "leave", clientId: this.clientId });
    for (const node of this.cursorNodes.values()) {
      node.remove();
    }
    this.cursorNodes.clear();
    this.decorations?.clear();
    this.store.dispose();
    this.transport.close?.();
    this.disposeEmitter.fire();
    this.presenceEmitter.dispose();
    this.contentEmitter.dispose();
    this.disposeEmitter.dispose();
  }
}

export interface GhostTextProviderContext {
  model: TextModel;
  position: Position;
  prefix: string;
  suffix: string;
}

export type GhostTextProvider = (
  context: GhostTextProviderContext,
) => string | null | Promise<string | null>;

export interface GhostTextOptions {
  provider: GhostTextProvider;
  debounceMs?: number;
  autoTrigger?: boolean;
}

/** Inline AI suggestion controller with accept and reject actions. */
export class GhostTextController {
  private readonly editor: CodeEditor;
  private readonly provider: GhostTextProvider;
  private readonly debounceMs: number;
  private readonly store = new DisposableStore();
  private readonly element: HTMLDivElement;
  private suggestion = "";
  private visible = false;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private requestId = 0;
  private readonly acceptListener: (event: KeyboardEvent) => void;
  private readonly dismissListener: (event: KeyboardEvent) => void;
  private readonly changeEmitter = new Emitter<string | null>();

  readonly onDidChangeSuggestion = this.changeEmitter.event;

  constructor(editor: CodeEditor, options: GhostTextOptions) {
    this.editor = editor;
    this.provider = options.provider;
    this.debounceMs = options.debounceMs ?? 250;
    this.element = createElement("div", "he-ghost-text");
    this.element.style.position = "absolute";
    this.element.style.pointerEvents = "none";
    this.element.style.opacity = "0.45";
    this.element.style.whiteSpace = "pre";
    this.element.style.zIndex = "10";
    this.element.style.display = "none";
    this.editor.getDomNode().appendChild(this.element);

    this.store.add(
      this.editor.getModel().onDidChangeContent(() => {
        if (options.autoTrigger !== false) {
          this.schedule();
        }
      }),
    );
    this.store.add(
      this.editor.onDidChangeCursorPosition(() => {
        if (options.autoTrigger !== false) {
          this.schedule();
        }
      }),
    );
    this.acceptListener = (event) => {
      if (this.visible && event.key === "Tab") {
        event.preventDefault();
        event.stopPropagation();
        this.accept();
      }
    };
    this.dismissListener = (event) => {
      if (this.visible && event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        this.dismiss();
      }
    };
    const input = this.editor.getDomNode().querySelector(".he-input") as HTMLElement | null;
    input?.addEventListener("keydown", this.acceptListener as EventListener, true);
    input?.addEventListener("keydown", this.dismissListener as EventListener, true);
    this.store.add({
      dispose: () => {
        input?.removeEventListener("keydown", this.acceptListener as EventListener, true);
        input?.removeEventListener("keydown", this.dismissListener as EventListener, true);
      },
    });
  }

  private schedule(): void {
    if (!isFeatureEnabled("ghostText")) {
      return;
    }
    if (this.timer) {
      clearTimeout(this.timer);
    }
    this.timer = setTimeout(() => {
      this.trigger().catch(() => {});
    }, this.debounceMs);
  }

  async trigger(): Promise<string | null> {
    if (!isFeatureEnabled("ghostText")) {
      return null;
    }
    const requestId = ++this.requestId;
    const model = this.editor.getModel();
    const position = this.editor.getPosition();
    const offset = model.getOffsetAt(position);
    const value = model.getValue();
    try {
      const result = await this.provider({
        model,
        position,
        prefix: value.slice(0, offset),
        suffix: value.slice(offset),
      });
      if (requestId !== this.requestId) {
        return null;
      }
      this.show(typeof result === "string" ? result : null);
      return this.suggestion || null;
    } catch {
      this.dismiss();
      return null;
    }
  }

  private show(suggestion: string | null): void {
    if (!suggestion) {
      this.dismiss();
      return;
    }
    this.suggestion = suggestion;
    this.visible = true;
    this.element.textContent = suggestion;
    const visible = this.editor.getScrolledVisiblePosition(this.editor.getPosition());
    this.element.style.left = `${visible.left}px`;
    this.element.style.top = `${visible.top}px`;
    this.element.style.height = `${visible.height}px`;
    this.element.style.lineHeight = `${visible.height}px`;
    this.element.style.display = "block";
    this.changeEmitter.fire(this.suggestion);
  }

  accept(): boolean {
    if (!this.visible || !this.suggestion) {
      return false;
    }
    const text = this.suggestion;
    this.dismiss();
    const value = this.editor.getValue();
    const offset = this.editor.getOffset();
    this.editor.setValue(`${value.slice(0, offset)}${text}${value.slice(offset)}`);
    const next = this.editor.getModel().getPositionAt(offset + text.length);
    this.editor.setPosition(next);
    return true;
  }

  dismiss(): void {
    this.visible = false;
    this.suggestion = "";
    this.element.textContent = "";
    this.element.style.display = "none";
    this.changeEmitter.fire(null);
  }

  isVisible(): boolean {
    return this.visible;
  }

  getSuggestion(): string {
    return this.suggestion;
  }

  dispose(): void {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    this.element.remove();
    this.store.dispose();
    this.changeEmitter.dispose();
  }
}
