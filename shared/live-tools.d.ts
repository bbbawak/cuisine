export const LIVE_TOOL_NAMES: string[];
export const COOK_TOOLS: string[];
export type ToolCall = { callId: string; name: string; args: Record<string, unknown> | null; error?: string };
export type ToolOutcome = { ok: boolean; result?: Record<string, unknown>; error?: string; [key: string]: unknown };
type Done = { ok: boolean; error?: string; [key: string]: unknown };
export type LiveToolHandlers = {
  read: (name: string, args: Record<string, unknown>) => Promise<ToolOutcome>;
  draftMessage?: (recipient: string, body: string) => Promise<ToolOutcome>;
  expiries?: () => Promise<ToolOutcome>;
  week?: (name: string, args: Record<string, unknown>) => Promise<ToolOutcome>;
  dinner?: (name: string, args: Record<string, unknown>) => Promise<ToolOutcome> | ToolOutcome;
  requestPhoto?: (subject: string) => ToolOutcome | Promise<ToolOutcome>;
  kitchen?: () => Promise<ToolOutcome>;
  cooking?: {
    advance: (direction: 'next' | 'back', fromStep?: number) => Promise<Done> | Done;
    timer: (seconds: number, label: string) => Promise<Done> | Done;
    run?: (name: string, args: Record<string, unknown>) => Promise<Done> | Done;
  };
  confirm: (name: string, args: Record<string, unknown>) => Promise<boolean> | boolean;
};
export type ToolResult = { callId: string; name: string; output: Record<string, unknown> };
export function parseToolCall(event: unknown): ToolCall | null;
export function runLiveTool(call: ToolCall | null, handlers: LiveToolHandlers, seen?: Set<string>): Promise<ToolResult | null>;
export function toolReplyEvents(result: ToolResult): Record<string, unknown>[];
export function checkAdvance(input: { direction: 'next' | 'back'; fromStep?: number; step: number; total: number }): { ok: true; target: number } | { ok: false; stale?: boolean; step: number; total: number; error: string };
export function completedVoiceCalls(event: unknown): ToolCall[];
