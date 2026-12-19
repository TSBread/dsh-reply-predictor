import type { ContextMessage } from './types.js';
/**
 * 构建用户视角下一句回复预测的 System Prompt。
 */
export declare function buildPredictorSystemPrompt(styleHint?: string): string;
/**
 * 使用 JSON 帧化对话历史，避免原文中的标点或标签破坏提示词结构。
 */
export declare function buildPredictorUserInput(messages: ReadonlyArray<ContextMessage>): string;
/**
 * 清洗模型返回的预测文本，异常、空内容或过长内容返回 `null`。
 */
export declare function normalizePrediction(raw: string): string | null;
