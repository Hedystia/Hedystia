import { Emitter } from "../core/events";

export type CommandHandler = (...args: any[]) => any;

interface CommandEntry {
  id: string;
  handler: CommandHandler;
  thisArg?: unknown;
}

const commandMap = new Map<string, CommandEntry>();
const commandEmitter = new Emitter<string>();
export const onDidRegisterCommand = commandEmitter.event;

export function registerCommand(id: string, handler: CommandHandler, thisArg?: unknown) {
  commandMap.set(id, { id, handler, thisArg });
  commandEmitter.fire(id);
  return {
    dispose() {
      if (commandMap.get(id)?.handler === handler) {
        commandMap.delete(id);
      }
    },
  };
}

export function getCommand(id: string): CommandEntry | undefined {
  return commandMap.get(id);
}

export function executeCommand<T = unknown>(id: string, ...args: unknown[]): T | undefined {
  const entry = commandMap.get(id);
  if (!entry) {
    return undefined;
  }
  return entry.handler.apply(entry.thisArg, args) as T;
}
