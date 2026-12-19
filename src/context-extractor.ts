import type { ContextMessage } from './types.js';

export interface RawSessionEvent {
  readonly seq?: number;
  readonly type: string;
  readonly data?: Record<string, unknown>;
}

export interface ExtractContextOptions {
  readonly maxContextMessages: number;
  readonly maxInputChars: number;
}

/** 从 content 数组中提取并拼接纯文本块 */
function extractTextBlocks(content: unknown): string {
  if (!Array.isArray(content)) return '';
  const parts: string[] = [];
  for (const block of content) {
    if (
      block !== null &&
      typeof block === 'object' &&
      (block as { type?: unknown }).type === 'text' &&
      typeof (block as { text?: unknown }).text === 'string'
    ) {
      const text = (block as { text: string }).text.trim();
      if (text.length > 0) parts.push(text);
    }
  }
  return parts.join('\n').trim();
}

/** 判断 assistant/message 是否包含工具调用块 */
function hasToolCallBlocks(content: unknown): boolean {
  if (!Array.isArray(content)) return false;
  return content.some(
    (block) =>
      block !== null &&
      typeof block === 'object' &&
      (block as { type?: unknown }).type === 'tool-call',
  );
}

/** 在字符预算内保留尾部内容（优先保留助手最后的提问/结论） */
function truncateKeepTail(text: string, maxChars: number): string {
  if (maxChars <= 0) return '';
  if (text.length <= maxChars) return text;
  if (maxChars <= 3) return text.slice(text.length - maxChars);
  return '…' + text.slice(text.length - (maxChars - 1));
}

/**
 * 从会话事件日志中提取用于预测用户下一句回复的对话上下文。
 * 若最后一则有效消息不是未中断的助手回复，则返回 `null`。
 */
export function extractConversationContext(
  events: ReadonlyArray<RawSessionEvent>,
  options: ExtractContextOptions,
): ContextMessage[] | null {
  const maxMessages = Math.max(1, Math.floor(options.maxContextMessages));
  const maxChars = Math.max(100, Math.floor(options.maxInputChars));

  const collected: ContextMessage[] = [];

  for (const event of events) {
    if (event.type === 'user/message') {
      const data = event.data;
      const source = data?.source as { kind?: unknown } | undefined;
      if (source?.kind !== 'user') continue;
      const text = extractTextBlocks(data?.content);
      if (text.length === 0) continue;
      collected.push({ role: 'user', text });
      continue;
    }

    if (event.type === 'assistant/message') {
      const data = event.data;
      if (data?.interrupted === true) continue;
      const message = data?.message as { content?: unknown } | undefined;
      const content = message?.content ?? data?.content;
      const text = extractTextBlocks(content);
      if (text.length > 0) {
        collected.push({ role: 'assistant', text });
      } else if (hasToolCallBlocks(content)) {
        // 避免纯工具调用回合丢失上下文顺序
        collected.push({ role: 'assistant', text: '[已执行工具操作]' });
      }
    }
  }

  if (collected.length === 0) return null;
  if (collected[collected.length - 1].role !== 'assistant') return null;

  const recent = collected.slice(-maxMessages);

  // 从最新一条往前填充预算，确保最后一条助手回复尽可能完整
  const fitted: ContextMessage[] = [];
  let remaining = maxChars;

  for (let i = recent.length - 1; i >= 0; i--) {
    const item = recent[i];
    if (remaining <= 0) break;

    if (item.text.length <= remaining) {
      fitted.push(item);
      remaining -= item.text.length;
    } else if (fitted.length === 0) {
      // 最新一条助手回复超长时，优先保留其尾部（问题/选项/总结通常在末尾）
      fitted.push({
        role: item.role,
        text: truncateKeepTail(item.text, remaining),
      });
      remaining = 0;
    } else if (remaining >= 40) {
      fitted.push({
        role: item.role,
        text: truncateKeepTail(item.text, remaining),
      });
      remaining = 0;
    } else {
      break;
    }
  }

  fitted.reverse();
  return fitted.length > 0 ? fitted : null;
}

/**
 * 找到会话日志中最后一个正常完成（reason.kind === 'completed'）的 turn 编号。
 */
export function findLatestCompletedTurn(events: ReadonlyArray<RawSessionEvent>): number | null {
  for (let i = events.length - 1; i >= 0; i--) {
    const event = events[i];
    if (event.type === 'turn/end') {
      const reason = event.data?.reason as { kind?: unknown } | undefined;
      const turn = event.data?.turn;
      if (reason?.kind === 'completed' && typeof turn === 'number' && Number.isInteger(turn)) {
        return turn;
      }
      return null;
    }
  }
  return null;
}

/**
 * 从会话原始事件日志中倒序提取最近一次 `request/header` 的模型路由（provider + model）。
 */
export function findLatestRequestRoute(
  events: ReadonlyArray<RawSessionEvent>,
): { provider: string; model: string } | null {
  for (let i = events.length - 1; i >= 0; i--) {
    const event = events[i];
    if (event.type !== 'request/header') continue;
    const header = event.data?.header as { config?: { provider?: unknown; model?: unknown } } | undefined;
    const config = header?.config;
    const provider = typeof config?.provider === 'string' ? config.provider.trim() : '';
    const model = typeof config?.model === 'string' ? config.model.trim() : '';
    if (provider.length > 0 && model.length > 0) {
      return { provider, model };
    }
  }
  return null;
}
