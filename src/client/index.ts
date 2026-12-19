import { TYPERT_REMOTE } from '../typert.remote-client.js';
import { PLUGIN_ENTRY_ID, PLUGIN_PACKAGE_NAME } from '../types.js';
import { en, NS, zh } from './locales.js';
import { PredictionObserverPool, type ReplyPredictorRemoteClient } from './observer.js';
import { ReplyPredictionOverlay } from './ReplyPredictionOverlay.js';
import { PredictorSettingsForm, ReplyPredictionSettings } from './ReplyPredictionSettings.js';
import { ensureStyles } from './styles.js';

interface ClientContextLike {
  readonly remote: ReplyPredictorRemoteClient & {
    $mount(contribution: unknown): Promise<() => Promise<void>>;
  };
  readonly slots: {
    inject(slotName: string, factory: () => () => void): () => void;
    register(options: Record<string, unknown>, component: unknown): () => void;
  };
  readonly locale: {
    register(namespace: string, dictionaries: Record<string, Record<string, string>>): () => void;
  };
  readonly configForms: {
    get(id: string): {
      subscribe(listener: () => void): () => void;
    };
  };
  effect(callback: () => void | (() => void | Promise<void>), label?: string): () => void;
  inject(
    deps: readonly string[],
    callback: (child: ClientContextLike) => void,
  ): Promise<void> & { dispose(): Promise<void> };
}

interface DiagHandle {
  mounted: boolean;
  mountedAt: number;
  settingsMounted: boolean;
  sessions: Record<string, unknown>;
  snapshot: (sessionId: string) => Promise<unknown>;
  refresh: (sessionId: string) => Promise<unknown>;
  lastError?: string;
}

function getDiagHandle(pool?: PredictionObserverPool, remote?: ReplyPredictorRemoteClient): DiagHandle {
  const g = globalThis as Record<string, unknown>;
  const existing = g.__DSH_REPLY_PREDICTOR__ as DiagHandle | undefined;
  const handle: DiagHandle = existing ?? {
    mounted: false,
    mountedAt: Date.now(),
    settingsMounted: false,
    sessions: {},
    snapshot: async () => undefined,
    refresh: async () => undefined,
  };
  if (remote !== undefined) {
    handle.snapshot = async (sessionId: string) => {
      try {
        return await remote.replyPredictor.snapshot({ sessionId });
      } catch (err) {
        handle.lastError = err instanceof Error ? err.message : String(err);
        return { ok: false, error: handle.lastError };
      }
    };
    handle.refresh = async (sessionId: string) => {
      try {
        return await remote.replyPredictor.refresh({ sessionId });
      } catch (err) {
        handle.lastError = err instanceof Error ? err.message : String(err);
        return { ok: false, error: handle.lastError };
      }
    };
  }
  void pool;
  g.__DSH_REPLY_PREDICTOR__ = handle;
  return handle;
}

export const inject = ['remote', 'slots', 'locale'] as const;

function registerUi(ctx: ClientContextLike): void {
  ensureStyles();

  ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'reply-predictor: locale');

  const diag = getDiagHandle(undefined, ctx.remote);
  const pool = new PredictionObserverPool(ctx.remote, (sessionId, message) => {
    diag.lastError = `[${sessionId}] ${message}`;
  });
  diag.mounted = true;
  diag.mountedAt = Date.now();

  ctx.effect(() => async () => {
    diag.mounted = false;
    await pool.dispose();
  }, 'reply-predictor: streams');

  ctx.slots.inject('conversation.input.overlay', () =>
    ctx.slots.register(
      {
        name: 'conversation.input.overlay',
        id: PLUGIN_ENTRY_ID,
        order: 10,
        locale: NS,
        inject: (sessionId: string) => ({
          acquirePrediction: () => pool.acquire(sessionId),
          dismiss: (id: string, turn: number) => {
            void pool.dismiss(id, turn);
          },
        }),
      },
      ReplyPredictionOverlay,
    ),
  );

  // 设置面板作为独立可选子注入，即使 configForms 不可用也不影响预测浮层
  try {
    const settingsFiber = ctx.inject(['configForms', 'slots', 'locale'], (child) => {
      const scope = child.configForms.get(PLUGIN_ENTRY_ID);
      const form = new PredictorSettingsForm(scope);
      child.effect(() => () => {
        form.dispose();
      }, 'reply-predictor: settings form');

      child.slots.inject('plugins.bundle.config', () =>
        child.slots.register(
          {
            name: 'plugins.bundle.config',
            key: PLUGIN_PACKAGE_NAME,
            locale: NS,
            inject: () => form.inject(),
          },
          ReplyPredictionSettings,
        ),
      );
      diag.settingsMounted = true;
    });
    ctx.effect(() => async () => {
      diag.settingsMounted = false;
      await settingsFiber.dispose();
    }, 'reply-predictor: settings fiber');
  } catch (err) {
    diag.lastError = err instanceof Error ? err.message : String(err);
  }
}

/**
 * 挂载前端插件：先注册 Typert Remote 描述符，再挂载输入框 Ghost Text 与可选设置面板。
 */
export async function apply(ctx: ClientContextLike): Promise<() => Promise<void>> {
  const disposeRemote = await ctx.remote.$mount(TYPERT_REMOTE);
  const ui = ctx.inject(['remote.replyPredictor', 'slots', 'locale'], registerUi);
  try {
    await ui;
  } catch (error) {
    const diag = getDiagHandle();
    diag.lastError = error instanceof Error ? error.message : String(error);
    await ui.dispose();
    await disposeRemote();
    throw error;
  }
  return async () => {
    await ui.dispose();
    await disposeRemote();
  };
}
