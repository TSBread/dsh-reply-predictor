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
/**
 * 从会话事件日志中提取用于预测用户下一句回复的对话上下文。
 * 若最后一则有效消息不是未中断的助手回复，则返回 `null`。
 */
export declare function extractConversationContext(events: ReadonlyArray<RawSessionEvent>, options: ExtractContextOptions): ContextMessage[] | null;
/**
 * 找到会话日志中最后一个正常完成（reason.kind === 'completed'）的 turn 编号。
 */
export declare function findLatestCompletedTurn(events: ReadonlyArray<RawSessionEvent>): number | null;
/**
 * 从会话原始事件日志中倒序提取最近一次 `request/header` 的模型路由（provider + model）。
 */
export declare function findLatestRequestRoute(events: ReadonlyArray<RawSessionEvent>): {
    provider: string;
    model: string;
} | null;
