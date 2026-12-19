/** 预测状态枚举 */
export type PredictionStatus = 'idle' | 'pending' | 'ready' | 'dismissed' | 'error';

/** 调用模型所使用的路由信息 */
export interface PredictionRoute {
  readonly provider: string;
  readonly model: string;
}

/** 推送至前端的预测结果快照 */
export interface PredictionSnapshot {
  readonly sessionId: string;
  readonly status: PredictionStatus;
  readonly turn: number | null;
  readonly text: string | null;
  readonly updatedAt: number;
  readonly route?: PredictionRoute;
  readonly error?: string;
}

/** 插件运行时配置 */
export interface ReplyPredictorConfig {
  enabled: boolean;
  preferFastModel: boolean;
  predictOnOpen: boolean;
  provider: string;
  model: string;
  maxContextMessages: number;
  maxInputChars: number;
  maxOutputTokens: number;
  timeoutMs: number;
  styleHint: string;
}

/** Schemastery `.volatile()` 在运行时会包装为 `{ get(): T }` 引用对象 */
export type MaybeVolatile<T> = T | { readonly get: () => T | undefined };

/** 插件接收的原始运行时配置（兼容 Volatile 包装对象与普通对象） */
export type ReplyPredictorRuntimeConfig = {
  readonly [K in keyof ReplyPredictorConfig]?: MaybeVolatile<ReplyPredictorConfig[K]>;
};

/** 提取后的简化对话消息 */
export interface ContextMessage {
  readonly role: 'user' | 'assistant';
  readonly text: string;
}

/** 会话预测请求参数 */
export interface SessionRequest {
  readonly sessionId: string;
}

/** 忽略某轮预测请求参数 */
export interface DismissRequest {
  readonly sessionId: string;
  readonly turn: number;
}

/** 插件设置命名空间与包名常量 */
export const PLUGIN_PACKAGE_NAME = 'dsh-reply-predictor';
export const PLUGIN_SERVICE_NAME = 'replyPredictor';
export const PLUGIN_ENTRY_ID = 'reply-predictor';
export const LOCALE_NAMESPACE = 'replyPredictor';

/** 构造空状态快照 */
export function createIdleSnapshot(
  sessionId: string,
  status: PredictionStatus = 'idle',
  turn: number | null = null,
): PredictionSnapshot {
  return {
    sessionId,
    status,
    turn,
    text: null,
    updatedAt: Date.now(),
  };
}
