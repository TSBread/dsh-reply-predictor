import { describe, expect, it, vi } from 'vitest';
import type { PredictionSnapshot } from '../src/types.js';
import { ReplyPredictorService, apply, Config, inject, name } from '../src/index.js';

function createMockCtx(options: {
  prepareCallImpl?: (...args: unknown[]) => Promise<unknown>;
  listModelsImpl?: (provider: string) => Promise<ReadonlyArray<{ readonly id: string }>>;
  sessionsMap?: Map<string, unknown>;
  servicesMap?: Map<string, unknown>;
}) {
  const handlers = new Map<string, Array<(...args: unknown[]) => unknown>>();
  const effects: Array<() => void | Promise<void>> = [];

  const ctx = {
    fiber: { uid: 1 },
    reflect: {
      provide: vi.fn(),
    },
    logger: {
      debug: vi.fn(),
      info: vi.fn(),
      warn: vi.fn(),
      error: vi.fn(),
    },
    sessions: {
      get: (id: string) => options.sessionsMap?.get(id),
    },
    llm: {
      listModels: options.listModelsImpl,
      prepareCall: options.prepareCallImpl ?? vi.fn(),
    },
    get: (serviceName: string) => options.servicesMap?.get(serviceName),
    on(event: string, listener: (...args: unknown[]) => unknown) {
      const list = handlers.get(event) ?? [];
      list.push(listener);
      handlers.set(event, list);
      return () => {
        const idx = list.indexOf(listener);
        if (idx >= 0) list.splice(idx, 1);
      };
    },
    emit(event: string, ...args: unknown[]) {
      for (const listener of handlers.get(event) ?? []) {
        listener(...args);
      }
    },
    effect(fn: () => void | (() => void | Promise<void>)) {
      const cleanup = fn();
      if (typeof cleanup === 'function') effects.push(cleanup);
      return () => {};
    },
    inject() {
      return Object.assign(Promise.resolve(), { dispose: async () => {} });
    },
    async dispose() {
      for (const fn of effects) await fn();
    },
  };

  return ctx;
}

function createMockSession(id: string, parentSession?: string) {
  return {
    id,
    header: parentSession ? { parentSession } : {},
    requestHeader: () => ({ config: { provider: 'deepseek-official', model: 'deepseek-chat' } }),
    snapshotEvents: () => [
      { type: 'user/message', data: { source: { kind: 'user' }, content: [{ type: 'text', text: '帮我加个登录按钮' }] } },
      { type: 'assistant/message', data: { message: { content: [{ type: 'text', text: '已添加按钮，要我顺便接上点击事件吗？' }] } } },
      { type: 'turn/end', data: { turn: 1, reason: { kind: 'completed' } } },
    ],
  };
}

const defaultConfig = {
  enabled: true,
  preferFastModel: true,
  predictOnOpen: true,
  provider: '',
  model: '',
  maxContextMessages: 4,
  maxInputChars: 2500,
  maxOutputTokens: 96,
  timeoutMs: 12000,
  styleHint: '',
};

describe('ReplyPredictorService', () => {
  it('导出标准函数式 Cordis 插件元数据并通过 ctx.reflect.provide 注册服务', () => {
    expect(name).toBe('reply-predictor');
    expect(inject).toEqual(['sessions', 'llm', 'typert']);
    expect(Config).toBeDefined();
    const ctx = createMockCtx({});
    apply(ctx as never, { ...defaultConfig });
    expect(ctx.reflect.provide).toHaveBeenCalledTimes(1);
    const [serviceName, serviceInstance] = ctx.reflect.provide.mock.calls[0];
    expect(serviceName).toBe('replyPredictor');
    expect(serviceInstance.typertRemote.namespace).toBe('replyPredictor');
  });

  it('收到 turn/end (completed) 后选用最小推理档位、遵守 RequestUserInput 契约并流式推送预测文本', async () => {
    let capturedControls: Record<string, unknown> | undefined;
    let capturedOptions: Record<string, unknown> | undefined;
    const session = createMockSession('s-1');
    const prepareCall = vi.fn(async (cfg: Record<string, unknown>, _sig: AbortSignal, configure?: (c: Record<string, unknown>, m: { reasoning?: { efforts?: Array<{ id: string }> } }) => Record<string, unknown>) => {
      capturedControls = configure?.({ ...cfg }, { reasoning: { efforts: [{ id: 'none' }, { id: 'high' }] } });
      return {
        config: capturedControls ?? cfg,
        async *stream(options: Record<string, unknown>) {
          capturedOptions = options;
          yield { type: 'text-delta', index: 0, text: '"好的，' };
          yield { type: 'text-delta', index: 0, text: '帮我接上吧"' };
          yield { type: 'finish', reason: { kind: 'stop' } };
        },
      };
    });

    const ctx = createMockCtx({
      prepareCallImpl: prepareCall,
      sessionsMap: new Map([['s-1', session]]),
    });
    const service = new ReplyPredictorService(ctx as never, { ...defaultConfig });

    const ac = new AbortController();
    const collected: PredictionSnapshot[] = [];
    const reader = (async () => {
      for await (const item of service.follow({ sessionId: 's-1' }, ac.signal)) {
        collected.push(item);
        if (item.status === 'ready') break;
      }
    })();

    // 等待 follow 启动自动补预测并推送完毕
    await reader;
    ac.abort();

    expect(capturedControls?.reasoningEffort).toBe('none');
    expect(capturedOptions?.purpose).toBeUndefined();
    const firstMsg = (capturedOptions?.messages as Array<Record<string, unknown>>)?.[0];
    expect(firstMsg?.source).toBeUndefined();
    expect(firstMsg?.id).toBeUndefined();
    expect(collected.map((s) => s.status)).toEqual(['idle', 'pending', 'ready']);
    expect(collected[2].text).toBe('好的，帮我接上吧');
    expect(service.snapshot({ sessionId: 's-1' }).status).toBe('ready');

    service.dismiss({ sessionId: 's-1', turn: 1 });
    expect(service.snapshot({ sessionId: 's-1' }).status).toBe('dismissed');

    await ctx.dispose();
  });

  it('打开已有已完成回复的会话订阅 follow 时会自动补触发一次预测', async () => {
    const session = createMockSession('s-existing');
    const prepareCall = vi.fn(async (cfg: Record<string, unknown>) => ({
      config: cfg,
      async *stream() {
        yield { type: 'text-delta', index: 0, text: '好的，顺便接上点击事件' };
        yield { type: 'finish', reason: { kind: 'stop' } };
      },
    }));

    const ctx = createMockCtx({
      prepareCallImpl: prepareCall,
      sessionsMap: new Map([['s-existing', session]]),
    });
    const service = new ReplyPredictorService(ctx as never, { ...defaultConfig });

    const ac = new AbortController();
    const statuses: string[] = [];
    for await (const item of service.follow({ sessionId: 's-existing' }, ac.signal)) {
      statuses.push(item.status);
      if (item.status === 'ready') {
        expect(item.text).toBe('好的，顺便接上点击事件');
        break;
      }
    }
    ac.abort();
    expect(prepareCall).toHaveBeenCalledTimes(1);
    expect(statuses).toEqual(['idle', 'pending', 'ready']);
    await ctx.dispose();
  });

  it('忽略 aborted/error 回合与子代理会话', async () => {
    const prepareCall = vi.fn();
    const ctx = createMockCtx({ prepareCallImpl: prepareCall });
    new ReplyPredictorService(ctx as never, { ...defaultConfig });

    ctx.emit('session/event', createMockSession('s-2'), { type: 'turn/end', data: { turn: 1, reason: { kind: 'aborted' } } });
    ctx.emit('session/event', createMockSession('s-3'), { type: 'turn/end', data: { turn: 1, reason: { kind: 'error' } } });
    ctx.emit('session/event', createMockSession('sub-1', 'parent-1'), { type: 'turn/end', data: { turn: 1, reason: { kind: 'completed' } } });

    await new Promise((r) => setTimeout(r, 20));
    expect(prepareCall).not.toHaveBeenCalled();
    await ctx.dispose();
  });

  it('新一轮 turn/start 会立即中止在途预测并重置为 idle', async () => {
    let aborted = false;
    const session = createMockSession('s-4');
    const prepareCall = vi.fn(async (cfg: Record<string, unknown>, sig: AbortSignal) => {
      sig.addEventListener('abort', () => {
        aborted = true;
      });
      return {
        config: cfg,
        async *stream() {
          await new Promise<void>((resolve) => {
            sig.addEventListener('abort', () => resolve(), { once: true });
          });
          yield { type: 'text-delta', index: 0, text: '不应该被发布' };
        },
      };
    });

    const ctx = createMockCtx({ prepareCallImpl: prepareCall });
    const service = new ReplyPredictorService(ctx as never, { ...defaultConfig });

    ctx.emit('session/event', session, { type: 'turn/end', data: { turn: 1, reason: { kind: 'completed' } } });
    await new Promise((r) => setTimeout(r, 15));
    expect(service.snapshot({ sessionId: 's-4' }).status).toBe('pending');

    ctx.emit('session/event', session, { type: 'turn/start', data: { turn: 2 } });
    await new Promise((r) => setTimeout(r, 15));

    expect(aborted).toBe(true);
    expect(service.snapshot({ sessionId: 's-4' }).status).toBe('idle');
    expect(service.snapshot({ sessionId: 's-4' }).text).toBeNull();
    await ctx.dispose();
  });

  it('冷历史会话不在 ctx.sessions 中时，通过 sessionQuery.readSession 补预测并推送 pending -> ready', async () => {
    const prepareCall = vi.fn(async (cfg: Record<string, unknown>) => ({
      config: cfg,
      async *stream() {
        yield { type: 'text-delta', index: 0, text: '可以，帮我整理成精简版吧' };
        yield { type: 'finish', reason: { kind: 'stop' } };
      },
    }));

    const readSession = vi.fn(async (sessionId: string) => ({
      session: { id: sessionId },
      inheritedEventCount: 0,
      events: [
        {
          type: 'request/header',
          data: { header: { config: { provider: 'deepseek-official', model: 'deepseek-flash' } } },
        },
        {
          type: 'user/message',
          data: { source: { kind: 'user' }, content: [{ type: 'text', text: '看看这个驱动代码' }] },
        },
        {
          type: 'assistant/message',
          data: { message: { content: [{ type: 'text', text: '需要我整理精简版吗？' }] } },
        },
        { type: 'turn/end', data: { turn: 2, reason: { kind: 'completed' } } },
      ],
    }));

    const ctx = createMockCtx({
      prepareCallImpl: prepareCall,
      sessionsMap: new Map(),
      servicesMap: new Map([['sessionQuery', { readSession }]]),
    });
    const service = new ReplyPredictorService(ctx as never, { ...defaultConfig });

    const ac = new AbortController();
    const statuses: string[] = [];
    let finalText: string | null = null;
    for await (const item of service.follow({ sessionId: 's-cold' }, ac.signal)) {
      statuses.push(item.status);
      if (item.status === 'ready') {
        finalText = item.text;
        break;
      }
    }
    ac.abort();

    expect(readSession).toHaveBeenCalledWith('s-cold');
    expect(statuses).toEqual(['idle', 'pending', 'ready']);
    expect(finalText).toBe('可以，帮我整理成精简版吧');
    await ctx.dispose();
  });

  it('会话使用 Pro 模型且启用 preferFastModel 时自动降级为 deepseek-flash', async () => {
    let usedConfig: Record<string, unknown> | undefined;
    const prepareCall = vi.fn(async (cfg: Record<string, unknown>) => {
      usedConfig = cfg;
      return {
        config: cfg,
        async *stream() {
          yield { type: 'text-delta', index: 0, text: '好，继续下一步' };
          yield { type: 'finish', reason: { kind: 'stop' } };
        },
      };
    });

    const listModels = vi.fn(async () => [
      { id: 'deepseek-v4-pro' },
      { id: 'deepseek-flash' },
    ]);

    const proSession = {
      id: 's-pro',
      header: {},
      requestHeader: () => ({ config: { provider: 'deepseek-official', model: 'deepseek-v4-pro' } }),
      snapshotEvents: () => [
        { type: 'user/message', data: { source: { kind: 'user' }, content: [{ type: 'text', text: '继续' }] } },
        { type: 'assistant/message', data: { message: { content: [{ type: 'text', text: '准备好了，要开始吗？' }] } } },
        { type: 'turn/end', data: { turn: 1, reason: { kind: 'completed' } } },
      ],
    };

    const ctx = createMockCtx({
      prepareCallImpl: prepareCall,
      listModelsImpl: listModels,
      sessionsMap: new Map([['s-pro', proSession]]),
    });
    const service = new ReplyPredictorService(ctx as never, { ...defaultConfig });

    const ac = new AbortController();
    let finalRoute: { provider: string; model: string } | undefined;
    for await (const item of service.follow({ sessionId: 's-pro' }, ac.signal)) {
      if (item.status === 'ready') {
        finalRoute = item.route;
        break;
      }
    }
    ac.abort();

    expect(listModels).toHaveBeenCalledWith('deepseek-official');
    expect(usedConfig?.provider).toBe('deepseek-official');
    expect(usedConfig?.model).toBe('deepseek-flash');
    expect(finalRoute).toEqual({ provider: 'deepseek-official', model: 'deepseek-flash' });
    await ctx.dispose();
  });

  it('兼容真实 Schemastery Volatile 包装对象：冷历史会话正常预测且不抛异常', async () => {
    let capturedPrepare: Record<string, unknown> | undefined;
    let capturedSystem: unknown;
    const prepareCall = vi.fn(async (cfg: Record<string, unknown>) => {
      capturedPrepare = cfg;
      return {
        config: cfg,
        async *stream(options: Record<string, unknown>) {
          capturedSystem = options.system;
          yield { type: 'text-delta', index: 0, text: '好的，请帮我执行' };
          yield { type: 'finish', reason: { kind: 'stop' } };
        },
      };
    });

    const readSession = vi.fn(async (sessionId: string) => ({
      session: { id: sessionId },
      inheritedEventCount: 0,
      events: [
        {
          type: 'request/header',
          data: { header: { config: { provider: 'deepseek-official', model: 'deepseek-flash' } } },
        },
        {
          type: 'user/message',
          data: { source: { kind: 'user' }, content: [{ type: 'text', text: '看看这个配置' }] },
        },
        {
          type: 'assistant/message',
          data: { message: { content: [{ type: 'text', text: '需要我帮你直接应用修改吗？' }] } },
        },
        { type: 'turn/end', data: { turn: 1, reason: { kind: 'completed' } } },
      ],
    }));

    const parsedConfig = (Config as unknown as (input: Record<string, unknown>) => Record<string, unknown>)({
      enabled: true,
      preferFastModel: true,
      predictOnOpen: true,
      provider: '',
      model: '',
      maxContextMessages: 4,
      maxInputChars: 2500,
      maxOutputTokens: 96,
      timeoutMs: 12000,
      styleHint: '简洁',
    });

    // 确认真实 Schemastery 的 .volatile() 确实产出 { get() } 引用对象
    expect(typeof (parsedConfig.provider as { get?: unknown }).get).toBe('function');
    expect(typeof (parsedConfig.enabled as { get?: unknown }).get).toBe('function');

    const ctx = createMockCtx({
      prepareCallImpl: prepareCall,
      sessionsMap: new Map(),
      servicesMap: new Map([['sessionQuery', { readSession }]]),
    });
    const service = new ReplyPredictorService(ctx as never, parsedConfig);

    const ac = new AbortController();
    const statuses: string[] = [];
    for await (const item of service.follow({ sessionId: 's-volatile' }, ac.signal)) {
      statuses.push(item.status);
      if (item.status === 'ready') {
        expect(item.text).toBe('好的，请帮我执行');
        break;
      }
    }
    ac.abort();

    expect(statuses).toEqual(['idle', 'pending', 'ready']);
    expect(capturedPrepare?.maxTokens).toBe(96);
    expect(typeof capturedSystem).toBe('string');
    expect(String(capturedSystem)).toContain('简洁');
    await ctx.dispose();
  });

  it('Volatile 配置 enabled=false 时不误判对象为真值，覆盖路由可正确解包', async () => {
    const disabledConfig = (Config as unknown as (input: Record<string, unknown>) => Record<string, unknown>)({
      enabled: false,
    });
    const prepareCallDisabled = vi.fn();
    const ctxDisabled = createMockCtx({
      prepareCallImpl: prepareCallDisabled,
      sessionsMap: new Map([['s-off', createMockSession('s-off')]]),
    });
    const svcDisabled = new ReplyPredictorService(ctxDisabled as never, disabledConfig);
    ctxDisabled.emit('session/event', createMockSession('s-off'), {
      type: 'turn/end',
      data: { turn: 1, reason: { kind: 'completed' } },
    });
    await new Promise((r) => setTimeout(r, 20));
    expect(prepareCallDisabled).not.toHaveBeenCalled();
    expect(svcDisabled.snapshot({ sessionId: 's-off' }).status).toBe('idle');
    await ctxDisabled.dispose();

    let usedRoute: Record<string, unknown> | undefined;
    const overrideConfig = (Config as unknown as (input: Record<string, unknown>) => Record<string, unknown>)({
      enabled: true,
      provider: 'deepseek-official',
      model: 'deepseek-flash',
      maxOutputTokens: 64,
    });
    const prepareCallOverride = vi.fn(async (cfg: Record<string, unknown>) => {
      usedRoute = cfg;
      return {
        config: cfg,
        async *stream() {
          yield { type: 'text-delta', index: 0, text: '收到' };
          yield { type: 'finish', reason: { kind: 'stop' } };
        },
      };
    });
    const ctxOverride = createMockCtx({
      prepareCallImpl: prepareCallOverride,
      sessionsMap: new Map([['s-override', createMockSession('s-override')]]),
    });
    const svcOverride = new ReplyPredictorService(ctxOverride as never, overrideConfig);
    const ac = new AbortController();
    for await (const item of svcOverride.follow({ sessionId: 's-override' }, ac.signal)) {
      if (item.status === 'ready') break;
    }
    ac.abort();
    expect(usedRoute).toMatchObject({
      provider: 'deepseek-official',
      model: 'deepseek-flash',
      maxTokens: 64,
    });
    await ctxOverride.dispose();
  });
});
