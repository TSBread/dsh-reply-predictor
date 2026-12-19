import type { Context } from '@deepseek-ai/cordis';
import { type DismissRequest, type PredictionSnapshot, type ReplyPredictorRuntimeConfig, type SessionRequest } from './types.js';
/**
 * 仿 Codex 对话框下一句回复预测服务。
 * 监听主会话的 turn/end (completed) 事件，调用 LLM 生成用户视角短句预测并通过 Typert 流式推送至前端。
 * 采用纯函数式 Cordis 插件注册方式，不直接继承外部 cordis/typert 类，彻底避免多实例冲突。
 */
export declare const name = "reply-predictor";
export declare const inject: readonly ["sessions", "llm", "typert"];
export declare const Config: import("@deepseek-ai/schemastery").SchemaNode<any>;
export declare class ReplyPredictorService {
    readonly name = "replyPredictor";
    readonly typertRemote: Readonly<{
        service: ReplyPredictorService;
        serviceKey: string;
        namespace: string;
    }>;
    private readonly ctx;
    private readonly config;
    private readonly states;
    private readonly lifetime;
    private disposed;
    constructor(ctx: Context, config: ReplyPredictorRuntimeConfig);
    /** 统一读取并解包运行时配置（兼容 Schemastery Volatile 对象与普通对象） */
    private readRuntimeConfig;
    /** 查询某会话当前的预测快照 */
    snapshot(request: SessionRequest): PredictionSnapshot;
    /** 流式订阅某会话的预测快照更新 */
    follow(request: SessionRequest, signal: AbortSignal): AsyncIterable<PredictionSnapshot>;
    /** 读取活跃会话或通过可选的 sessionQuery 冷读取历史会话日志 */
    private loadSessionEventsForPrediction;
    /** 对已存在且最新轮次已完成的会话补触发一次预测（兼容未激活的历史会话） */
    private maybePredictLatestTurn;
    /** 标记指定轮次的预测已被用户采纳或忽略 */
    dismiss(request: DismissRequest): void;
    /** 手动触发对当前会话最新已完成轮次的重新预测 */
    refresh(request: SessionRequest): void;
    private refreshAsync;
    private ensureState;
    private publish;
    private cancelAndClear;
    private disposeSession;
    private onSessionEvent;
    private resolveRouteFromHeader;
    private resolveBaseRoute;
    /** 在未手动覆盖模型且启用省钱模式时，将 Pro 模型自动降级为同提供商的 Flash 模型 */
    private resolveEffectiveRoute;
    private schedulePrediction;
    private schedulePredictionFromEvents;
    private runPrediction;
}
/** Cordis 插件入口：通过宿主自身的 ctx.reflect.provide 注册服务 */
export declare function apply(ctx: Context, config: ReplyPredictorRuntimeConfig): void;
