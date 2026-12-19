import z from '@deepseek-ai/schemastery';
import { extractConversationContext, findLatestCompletedTurn, findLatestRequestRoute, } from './context-extractor.js';
import { buildPredictorSystemPrompt, buildPredictorUserInput, normalizePrediction } from './prompt.js';
import { createIdleSnapshot, PLUGIN_ENTRY_ID, PLUGIN_SERVICE_NAME, } from './types.js';
/** 安全解包 Schemastery `.volatile()` 返回的 `{ get(): T }` 引用对象 */
function unwrapVolatile(field) {
    if (field !== null && typeof field === 'object' && typeof field.get === 'function') {
        return field.get();
    }
    return field;
}
function readBool(field, fallback) {
    const value = unwrapVolatile(field);
    return typeof value === 'boolean' ? value : fallback;
}
function readString(field, fallback) {
    const value = unwrapVolatile(field);
    return typeof value === 'string' ? value : fallback;
}
function readFiniteNumber(field, fallback) {
    const value = unwrapVolatile(field);
    return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}
/** 与 `@deepseek-ai/dsh-typert-protocol` 完全一致的元数据键 */
const REMOTE_METHOD_DESCRIPTOR = '@deepseek-ai/dsh-typert-protocol/remote-methods';
/** 轻量深度冻结，满足 DSH llm.stream 对不可变请求对象的安全期望（跳过 AbortSignal 等内建状态对象） */
function deepFreeze(value) {
    if (value === null || typeof value !== 'object')
        return value;
    if (value instanceof AbortSignal || value instanceof Date || value instanceof RegExp)
        return value;
    if (Object.isFrozen(value))
        return value;
    const proto = Object.getPrototypeOf(value);
    if (proto !== Object.prototype && proto !== Array.prototype && proto !== null)
        return value;
    Object.freeze(value);
    for (const key of Object.keys(value)) {
        deepFreeze(value[key]);
    }
    return value;
}
/** 兼容不同适配器的 StreamChunk，提取 text 增量或完整 text 块 */
function createStreamTextCollector() {
    const blocks = new Map();
    let fallbackText = '';
    let finishKind = 'stop';
    let failureMessage = null;
    return {
        push(chunk) {
            const type = chunk.type;
            if (type === 'text-delta' && typeof chunk.text === 'string') {
                const index = typeof chunk.index === 'number' ? chunk.index : 0;
                blocks.set(index, (blocks.get(index) ?? '') + chunk.text);
                return;
            }
            if (type === 'delta' && chunk.delta !== null && typeof chunk.delta === 'object') {
                const delta = chunk.delta;
                if (delta.type === 'text' && typeof delta.text === 'string') {
                    const index = typeof chunk.index === 'number' ? chunk.index : 0;
                    blocks.set(index, (blocks.get(index) ?? '') + delta.text);
                }
                return;
            }
            if (type === 'block-start' && chunk.block !== null && typeof chunk.block === 'object') {
                const block = chunk.block;
                if (block.type === 'text' && typeof block.text === 'string') {
                    const index = typeof chunk.index === 'number' ? chunk.index : 0;
                    blocks.set(index, block.text);
                }
                return;
            }
            if (type === 'block-end' && chunk.block !== null && typeof chunk.block === 'object') {
                const block = chunk.block;
                if (block.type === 'text' && typeof block.text === 'string') {
                    const index = typeof chunk.index === 'number' ? chunk.index : 0;
                    blocks.set(index, block.text);
                }
                return;
            }
            if (type === 'text' && typeof chunk.text === 'string') {
                fallbackText += chunk.text;
                return;
            }
            if (type === 'finish' && chunk.reason !== null && typeof chunk.reason === 'object') {
                const reason = chunk.reason;
                if (typeof reason.kind === 'string') {
                    finishKind = reason.kind;
                    if (reason.kind === 'error' || reason.kind === 'aborted') {
                        const failure = reason.failure;
                        if (typeof failure?.message === 'string') {
                            failureMessage = failure.message;
                        }
                    }
                }
            }
        },
        result() {
            const assembled = blocks.size > 0
                ? [...blocks.entries()]
                    .sort((a, b) => a[0] - b[0])
                    .map((entry) => entry[1])
                    .join('')
                : fallbackText;
            return {
                text: assembled,
                finishKind,
                failureMessage,
            };
        },
    };
}
/** 构造带超时与父信号联动的 AbortController */
function createDeadline(parent, timeoutMs) {
    const controller = new AbortController();
    const onParentAbort = () => {
        controller.abort(parent.reason ?? new Error('prediction cancelled'));
    };
    if (parent.aborted) {
        controller.abort(parent.reason ?? new Error('prediction cancelled'));
    }
    else {
        parent.addEventListener('abort', onParentAbort, { once: true });
    }
    const timer = setTimeout(() => {
        controller.abort(new Error('REPLY_PREDICTION_TIMEOUT'));
    }, Math.max(500, timeoutMs));
    return {
        signal: controller.signal,
        dispose() {
            clearTimeout(timer);
            parent.removeEventListener('abort', onParentAbort);
        },
    };
}
/**
 * 仿 Codex 对话框下一句回复预测服务。
 * 监听主会话的 turn/end (completed) 事件，调用 LLM 生成用户视角短句预测并通过 Typert 流式推送至前端。
 * 采用纯函数式 Cordis 插件注册方式，不直接继承外部 cordis/typert 类，彻底避免多实例冲突。
 */
export const name = PLUGIN_ENTRY_ID;
export const inject = ['sessions', 'llm', 'typert'];
export const Config = z.object({
    enabled: z.boolean().default(true).volatile().description('是否启用回复预测'),
    preferFastModel: z.boolean().default(true).volatile().description('当前会话为 Pro 模型时自动降级为同提供商 Flash 模型'),
    predictOnOpen: z.boolean().default(true).volatile().description('打开已有已完成回复的会话时自动补生成一次预测'),
    provider: z.string().default('').volatile().description('覆盖模型提供商（留空自动复用当前会话）'),
    model: z.string().default('').volatile().description('覆盖模型名称（留空自动复用当前会话）'),
    maxContextMessages: z
        .number()
        .step(1)
        .min(2)
        .max(20)
        .default(4)
        .volatile()
        .description('用于预测的最近对话消息条数'),
    maxInputChars: z
        .number()
        .step(100)
        .min(500)
        .max(24000)
        .default(2500)
        .volatile()
        .description('上下文最大字符数'),
    maxOutputTokens: z
        .number()
        .step(1)
        .min(16)
        .max(512)
        .default(128)
        .volatile()
        .description('预测输出最大 Token 数'),
    timeoutMs: z
        .number()
        .step(500)
        .min(2000)
        .max(60000)
        .default(12000)
        .volatile()
        .description('预测请求超时时间（毫秒）'),
    styleHint: z.string().default('').volatile().description('额外的回复风格偏好提示（可选）'),
});
export class ReplyPredictorService {
    name = PLUGIN_SERVICE_NAME;
    typertRemote;
    ctx;
    config;
    states = new Map();
    lifetime = new AbortController();
    disposed = false;
    constructor(ctx, config) {
        this.ctx = ctx;
        this.config = config;
        this.typertRemote = Object.freeze({
            service: this,
            serviceKey: PLUGIN_SERVICE_NAME,
            namespace: PLUGIN_SERVICE_NAME,
        });
        // 禁用自动生成的原始配置表单，改由前端 plugins.bundle.config 渲染定制设置页
        ctx.inject(['settings'], (child) => {
            if (child.settings !== undefined) {
                child.effect(() => child.settings.configure({ auto: false }, ctx.fiber));
            }
        });
        ctx.on('session/event', (session, event) => {
            this.onSessionEvent(session, event);
        });
        ctx.on('session/disposed', (session) => {
            this.disposeSession(session.id);
        });
        ctx.effect(() => () => {
            this.disposed = true;
            this.lifetime.abort(new Error('reply-predictor service disposed'));
            for (const state of this.states.values()) {
                state.activeController?.abort(new Error('reply-predictor service disposed'));
                state.activeController = null;
                state.listeners.clear();
            }
            this.states.clear();
        }, 'replyPredictor lifecycle');
    }
    /** 统一读取并解包运行时配置（兼容 Schemastery Volatile 对象与普通对象） */
    readRuntimeConfig() {
        const raw = this.config ?? {};
        return {
            enabled: readBool(raw.enabled, true),
            preferFastModel: readBool(raw.preferFastModel, true),
            predictOnOpen: readBool(raw.predictOnOpen, true),
            provider: readString(raw.provider, ''),
            model: readString(raw.model, ''),
            maxContextMessages: readFiniteNumber(raw.maxContextMessages, 4),
            maxInputChars: readFiniteNumber(raw.maxInputChars, 2500),
            maxOutputTokens: readFiniteNumber(raw.maxOutputTokens, 128),
            timeoutMs: readFiniteNumber(raw.timeoutMs, 12000),
            styleHint: readString(raw.styleHint, ''),
        };
    }
    /** 查询某会话当前的预测快照 */
    snapshot(request) {
        const existing = this.states.get(request.sessionId);
        return existing ? existing.snapshot : createIdleSnapshot(request.sessionId);
    }
    /** 流式订阅某会话的预测快照更新 */
    async *follow(request, signal) {
        const state = this.ensureState(request.sessionId);
        const queue = [state.snapshot];
        let notify = null;
        const wake = () => {
            const fn = notify;
            notify = null;
            fn?.();
        };
        const listener = (snapshot) => {
            queue.push(snapshot);
            wake();
        };
        const onAbort = () => {
            wake();
        };
        state.listeners.add(listener);
        signal.addEventListener('abort', onAbort, { once: true });
        this.lifetime.signal.addEventListener('abort', onAbort, { once: true });
        // 打开或切换至已有已完成回复的会话时，自动补生成一次预测
        const cfg = this.readRuntimeConfig();
        if (cfg.enabled &&
            cfg.predictOnOpen &&
            !this.disposed &&
            state.snapshot.status === 'idle' &&
            state.snapshot.turn === null &&
            state.activeController === null) {
            void this.maybePredictLatestTurn(request.sessionId);
        }
        try {
            while (!signal.aborted && !this.lifetime.signal.aborted && !this.disposed) {
                if (queue.length > 0) {
                    yield queue.shift();
                    continue;
                }
                await new Promise((resolve) => {
                    notify = resolve;
                });
            }
        }
        finally {
            state.listeners.delete(listener);
            signal.removeEventListener('abort', onAbort);
            this.lifetime.signal.removeEventListener('abort', onAbort);
        }
    }
    /** 读取活跃会话或通过可选的 sessionQuery 冷读取历史会话日志 */
    async loadSessionEventsForPrediction(sessionId) {
        const live = this.ctx.sessions.get(sessionId);
        if (live !== undefined) {
            if (live.header?.parentSession !== undefined)
                return null;
            const events = live.snapshotEvents();
            const route = this.resolveRouteFromHeader(live.requestHeader()?.config) ?? findLatestRequestRoute(events);
            return { events, route };
        }
        const sessionQuery = this.ctx.get('sessionQuery');
        if (typeof sessionQuery?.readSession !== 'function') {
            this.ctx.logger.debug(`[reply-predictor] session "${sessionId}": 不在活跃会话表中，且 sessionQuery 不可用`);
            return null;
        }
        try {
            const log = await sessionQuery.readSession(sessionId);
            if (log === undefined || !Array.isArray(log.events))
                return null;
            if (log.session?.parentSession !== undefined)
                return null;
            return {
                events: log.events,
                route: findLatestRequestRoute(log.events),
            };
        }
        catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            this.ctx.logger.warn(`[reply-predictor] session "${sessionId}": 冷读取历史会话失败: ${message}`);
            return null;
        }
    }
    /** 对已存在且最新轮次已完成的会话补触发一次预测（兼容未激活的历史会话） */
    async maybePredictLatestTurn(sessionId) {
        try {
            const initialState = this.ensureState(sessionId);
            const startRevision = initialState.revision;
            const loaded = await this.loadSessionEventsForPrediction(sessionId);
            if (loaded === null || this.disposed)
                return;
            const state = this.states.get(sessionId);
            if (state === undefined || state.revision !== startRevision)
                return;
            if (state.activeController !== null || state.snapshot.status !== 'idle' || state.snapshot.turn !== null) {
                return;
            }
            const turn = findLatestCompletedTurn(loaded.events);
            if (turn === null)
                return;
            if (state.dismissedTurn !== null && turn <= state.dismissedTurn)
                return;
            this.schedulePredictionFromEvents(sessionId, loaded.events, turn, loaded.route);
        }
        catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            this.ctx.logger.warn(`[reply-predictor] session "${sessionId}": 自动补预测异常: ${message}`);
        }
    }
    /** 标记指定轮次的预测已被用户采纳或忽略 */
    dismiss(request) {
        const state = this.ensureState(request.sessionId);
        if (state.dismissedTurn === null || request.turn >= state.dismissedTurn) {
            state.dismissedTurn = request.turn;
        }
        if (state.snapshot.turn === request.turn && state.snapshot.status === 'ready') {
            this.publish(state, {
                sessionId: request.sessionId,
                status: 'dismissed',
                turn: request.turn,
                text: null,
                updatedAt: Date.now(),
            });
        }
    }
    /** 手动触发对当前会话最新已完成轮次的重新预测 */
    refresh(request) {
        if (!this.readRuntimeConfig().enabled || this.disposed)
            return;
        void this.refreshAsync(request.sessionId);
    }
    async refreshAsync(sessionId) {
        try {
            const loaded = await this.loadSessionEventsForPrediction(sessionId);
            if (loaded === null || this.disposed)
                return;
            const turn = findLatestCompletedTurn(loaded.events);
            if (turn === null)
                return;
            const state = this.ensureState(sessionId);
            state.dismissedTurn = null;
            this.schedulePredictionFromEvents(sessionId, loaded.events, turn, loaded.route);
        }
        catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            this.ctx.logger.warn(`[reply-predictor] session "${sessionId}": 手动刷新预测异常: ${message}`);
        }
    }
    ensureState(sessionId) {
        let state = this.states.get(sessionId);
        if (state === undefined) {
            state = {
                snapshot: createIdleSnapshot(sessionId),
                revision: 0,
                dismissedTurn: null,
                activeController: null,
                listeners: new Set(),
            };
            this.states.set(sessionId, state);
        }
        return state;
    }
    publish(state, snapshot) {
        state.snapshot = snapshot;
        for (const listener of state.listeners) {
            try {
                listener(snapshot);
            }
            catch {
                // 单个订阅者异常不影响其他监听者
            }
        }
    }
    cancelAndClear(sessionId) {
        const state = this.states.get(sessionId);
        if (state === undefined)
            return;
        state.revision += 1;
        state.activeController?.abort(new Error('superseded by new conversation activity'));
        state.activeController = null;
        if (state.snapshot.status !== 'idle' || state.snapshot.text !== null) {
            this.publish(state, createIdleSnapshot(sessionId, 'idle', null));
        }
    }
    disposeSession(sessionId) {
        const state = this.states.get(sessionId);
        if (state === undefined)
            return;
        state.revision += 1;
        state.activeController?.abort(new Error('session disposed'));
        state.activeController = null;
        state.listeners.clear();
        this.states.delete(sessionId);
    }
    onSessionEvent(session, event) {
        try {
            if (this.disposed)
                return;
            // 子代理会话不生成输入框预测
            if (session.header?.parentSession !== undefined)
                return;
            if (event.type === 'turn/start') {
                this.cancelAndClear(session.id);
                return;
            }
            if (event.type === 'user/message') {
                const source = event.data?.source;
                if (source?.kind === 'user') {
                    this.cancelAndClear(session.id);
                }
                return;
            }
            if (event.type === 'turn/end') {
                if (!this.readRuntimeConfig().enabled)
                    return;
                const reason = event.data?.reason;
                const turn = event.data?.turn;
                if (reason?.kind !== 'completed' || typeof turn !== 'number' || !Number.isInteger(turn)) {
                    return;
                }
                this.schedulePrediction(session, turn);
            }
        }
        catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            this.ctx.logger.warn(`[reply-predictor] session "${session?.id ?? 'unknown'}": 处理会话事件异常: ${message}`);
        }
    }
    resolveRouteFromHeader(headerConfig) {
        if (headerConfig !== undefined &&
            typeof headerConfig.provider === 'string' &&
            headerConfig.provider.length > 0 &&
            typeof headerConfig.model === 'string' &&
            headerConfig.model.length > 0) {
            return { provider: headerConfig.provider, model: headerConfig.model };
        }
        return null;
    }
    resolveBaseRoute(fallbackRoute, cfg) {
        const overrideProvider = cfg.provider.trim();
        const overrideModel = cfg.model.trim();
        if (overrideProvider.length > 0 && overrideModel.length > 0) {
            return { provider: overrideProvider, model: overrideModel };
        }
        return fallbackRoute;
    }
    /** 在未手动覆盖模型且启用省钱模式时，将 Pro 模型自动降级为同提供商的 Flash 模型 */
    async resolveEffectiveRoute(baseRoute, cfg) {
        const overrideProvider = cfg.provider.trim();
        const overrideModel = cfg.model.trim();
        if (overrideProvider.length > 0 && overrideModel.length > 0) {
            return { provider: overrideProvider, model: overrideModel };
        }
        if (!cfg.preferFastModel || !/pro/i.test(baseRoute.model)) {
            return baseRoute;
        }
        if (typeof this.ctx.llm.listModels !== 'function') {
            return baseRoute;
        }
        try {
            const models = await this.ctx.llm.listModels(baseRoute.provider);
            const preferred = models.find((m) => m.id === 'deepseek-flash') ??
                models.find((m) => /flash/i.test(m.id));
            if (preferred !== undefined && preferred.id !== baseRoute.model) {
                this.ctx.logger.info(`[reply-predictor] 检测到高消耗模型 ${baseRoute.provider}/${baseRoute.model}，自动降级为 ${baseRoute.provider}/${preferred.id}`);
                return { provider: baseRoute.provider, model: preferred.id };
            }
        }
        catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            this.ctx.logger.warn(`[reply-predictor] 查询可用快速模型失败，继续使用 ${baseRoute.model}: ${message}`);
        }
        return baseRoute;
    }
    schedulePrediction(session, turn) {
        const events = session.snapshotEvents();
        const route = this.resolveRouteFromHeader(session.requestHeader()?.config) ?? findLatestRequestRoute(events);
        this.schedulePredictionFromEvents(session.id, events, turn, route);
    }
    schedulePredictionFromEvents(sessionId, events, turn, fallbackRoute) {
        const cfg = this.readRuntimeConfig();
        const route = this.resolveBaseRoute(fallbackRoute, cfg);
        if (route === null) {
            this.ctx.logger.warn(`[reply-predictor] session "${sessionId}": 无可用模型路由，跳过预测`);
            return;
        }
        const messages = extractConversationContext(events, {
            maxContextMessages: cfg.maxContextMessages,
            maxInputChars: cfg.maxInputChars,
        });
        if (messages === null) {
            this.ctx.logger.info(`[reply-predictor] session "${sessionId}": 未提取到可预测的助手回复上下文，跳过`);
            return;
        }
        const state = this.ensureState(sessionId);
        state.activeController?.abort(new Error('superseded by newer turn'));
        const controller = new AbortController();
        state.activeController = controller;
        const revision = ++state.revision;
        this.ctx.logger.info(`[reply-predictor] 开始预测 session="${sessionId}" turn=${turn} route=${route.provider}/${route.model} msgs=${messages.length}`);
        this.publish(state, {
            sessionId,
            status: 'pending',
            turn,
            text: null,
            updatedAt: Date.now(),
            route,
        });
        void this.runPrediction(sessionId, turn, revision, route, messages, controller, cfg);
    }
    async runPrediction(sessionId, turn, revision, initialRoute, messages, controller, cfg) {
        const deadline = createDeadline(controller.signal, cfg.timeoutMs);
        let route = initialRoute;
        try {
            route = await this.resolveEffectiveRoute(initialRoute, cfg);
            if (deadline.signal.aborted || this.disposed)
                return;
            const system = buildPredictorSystemPrompt(cfg.styleHint);
            const userText = buildPredictorUserInput(messages);
            const maxTokens = Math.max(16, Math.min(512, Math.floor(cfg.maxOutputTokens)));
            const call = await this.ctx.llm.prepareCall({
                provider: route.provider,
                model: route.model,
                maxTokens,
            }, deadline.signal, (controls, modelInfo) => {
                const minEffort = modelInfo.reasoning?.efforts?.[0]?.id;
                return {
                    ...controls,
                    ...(minEffort === undefined ? {} : { reasoningEffort: minEffort }),
                };
            });
            // 严格遵循 DSH RequestUserInput 与 GenerateOptions 契约（不附带 source 或自定义 purpose）
            const options = deepFreeze({
                ...call.config,
                system,
                messages: [
                    {
                        role: 'user',
                        content: [{ type: 'text', text: userText }],
                    },
                ],
                sessionId,
                signal: deadline.signal,
            });
            const collector = createStreamTextCollector();
            for await (const chunk of call.stream(options)) {
                if (deadline.signal.aborted)
                    break;
                collector.push(chunk);
            }
            if (deadline.signal.aborted || this.disposed)
                return;
            const state = this.states.get(sessionId);
            if (state === undefined || state.revision !== revision)
                return;
            if (state.dismissedTurn !== null && turn <= state.dismissedTurn)
                return;
            const result = collector.result();
            if (result.finishKind === 'error' || result.finishKind === 'aborted') {
                const message = result.failureMessage ?? result.finishKind;
                this.ctx.logger.warn(`[reply-predictor] session "${sessionId}" 预测未完成 (${result.finishKind}): ${message}`);
                this.publish(state, {
                    ...createIdleSnapshot(sessionId, 'error', turn),
                    route,
                    error: message,
                });
                return;
            }
            const predicted = normalizePrediction(result.text);
            if (predicted === null) {
                this.ctx.logger.info(`[reply-predictor] session "${sessionId}" turn=${turn} 模型返回空内容或已过滤 (finish=${result.finishKind}, rawLen=${result.text.length})`);
                this.publish(state, createIdleSnapshot(sessionId, 'idle', turn));
                return;
            }
            this.ctx.logger.info(`[reply-predictor] session "${sessionId}" turn=${turn} 预测完成 (len=${predicted.length}, route=${route.provider}/${route.model})`);
            this.publish(state, {
                sessionId,
                status: 'ready',
                turn,
                text: predicted,
                updatedAt: Date.now(),
                route,
            });
        }
        catch (error) {
            if (controller.signal.aborted || this.disposed)
                return;
            const state = this.states.get(sessionId);
            if (state === undefined || state.revision !== revision)
                return;
            const message = error instanceof Error ? error.message : String(error);
            this.ctx.logger.warn(`[reply-predictor] session "${sessionId}" 预测失败: ${message}`);
            this.publish(state, {
                ...createIdleSnapshot(sessionId, 'error', turn),
                route,
                error: message,
            });
        }
        finally {
            deadline.dispose();
            const state = this.states.get(sessionId);
            if (state?.activeController === controller) {
                state.activeController = null;
            }
        }
    }
}
// 直接写入 Typert Gateway 约定的字符串元数据键，避免跨实例依赖
Object.defineProperty(ReplyPredictorService.prototype, REMOTE_METHOD_DESCRIPTOR, {
    configurable: true,
    value: Object.freeze({
        version: 1,
        methods: Object.freeze([
            Object.freeze({ method: 'snapshot', invocation: Object.freeze({ kind: 'direct' }) }),
            Object.freeze({ method: 'follow', mode: 'stream', invocation: Object.freeze({ kind: 'direct' }) }),
            Object.freeze({ method: 'dismiss', invocation: Object.freeze({ kind: 'direct' }) }),
            Object.freeze({ method: 'refresh', invocation: Object.freeze({ kind: 'direct' }) }),
        ]),
    }),
});
/** Cordis 插件入口：通过宿主自身的 ctx.reflect.provide 注册服务 */
export function apply(ctx, config) {
    const service = new ReplyPredictorService(ctx, config);
    ctx.reflect.provide(PLUGIN_SERVICE_NAME, service);
    ctx.logger.info('[reply-predictor] 插件已激活');
}
