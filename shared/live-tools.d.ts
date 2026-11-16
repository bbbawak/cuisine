export const LIVE_TOOL_NAMES: string[];
export type ToolCall = { callId: string; name: string; args: Record<string, unknown> | null; error?: string };
export type ToolOutcome = { ok: boolean; result?: Record<string, unknown>; error?: string; [key: string]: unknown };
export type LiveToolHandlers = {
  read: (name: string, args: Record<string, unknown>) => Promise<ToolOutcome>;
  kitchen?: () => Promise<ToolOutcome>;
  cooking?: {
    advance: (direction: 'next' | 'back') => Promise<{ ok: boolean; error?: string; [key: string]: unknown }> | { ok: boolean; error?: string; [key: string]: unknown };
    timer: (seconds: number, label: string) => Promise<{ ok: boolean; error?: string; [key: string]: unknown }> | { ok: boolean; error?: string; [key: string]: unknown };
  };
  confirm: (name: string, args: Record<string, unknown>) => Promise<boolean> | boolean;
};
export type ToolResult = { callId: string; name: string; output: Record<string, unknown> };
export function parseToolCall(event: unknown): ToolCall | null;
export function runLiveTool(call: ToolCall | null, handlers: LiveToolHandlers, seen?: Set<string>): Promise<ToolResult | null>;
export function toolReplyEvents(result: ToolResult): Record<string, unknown>[];
