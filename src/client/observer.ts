import { createSnapshotStore, type SnapshotStore } from '@deepseek-ai/dsh-client-store';
import { RemoteStreamCarrierError } from '@deepseek-ai/dsh-api-gateway/client';
import { createIdleSnapshot, type PredictionSnapshot } from '../types.js';

interface RemoteStreamLike<T> extends AsyncIterable<{
  readonly value: T;
  accept(): void;
}> {
  dispose(): Promise<void>;
}

export interface ReplyPredictorRemoteClient {
  readonly $stream: <T>(options: {
    readonly name: string;
    readonly open: (signal: AbortSignal) => AsyncIterable<T>;
    readonly ended: (accepted: boolean) => Error;
    readonly carrierFailed?: (error: unknown) => void;
  }) => RemoteStreamLike<T>;
  readonly replyPredictor: {
    snapshot(request: { readonly sessionId: string }): Promise<{ ok: true; value: PredictionSnapshot } | { ok: false; error: unknown }>;
    follow(request: { readonly sessionId: string }, signal: AbortSignal): AsyncIterable<PredictionSnapshot>;
    dismiss(request: { readonly sessionId: string; readonly turn: number }): Promise<{ ok: true } | { ok: false; error: unknown }>;
    refresh(request: { readonly sessionId: string }): Promise<{ ok: true } | { ok: false; error: unknown }>;
  };
}

interface SessionObserverEntry {
  readonly store: SnapshotStore<PredictionSnapshot>;
  refs: number;
  disposed: boolean;
  stop: () => Promise<void>;
}

/**
 * 按 sessionId 复用预测结果流式订阅，支持自动重连与引用计数回收。
 */
export class PredictionObserverPool {
  private readonly remote: ReplyPredictorRemoteClient;
  private readonly onError?: (sessionId: string, message: string) => void;
  private readonly entries = new Map<string, SessionObserverEntry>();
  private disposed = false;

  constructor(remote: ReplyPredictorRemoteClient, onError?: (sessionId: string, message: string) => void) {
    this.remote = remote;
    this.onError = onError;
  }

  acquire(sessionId: string): {
    readonly store: SnapshotStore<PredictionSnapshot>;
    readonly release: () => void;
  } {
    let entry = this.entries.get(sessionId);
    if (entry === undefined) {
      entry = this.createEntry(sessionId);
      this.entries.set(sessionId, entry);
    }
    entry.refs += 1;

    let released = false;
    return {
      store: entry.store,
      release: () => {
        if (released) return;
        released = true;
        const current = this.entries.get(sessionId);
        if (current !== entry) return;
        current.refs -= 1;
        if (current.refs <= 0) {
          this.entries.delete(sessionId);
          void current.stop();
        }
      },
    };
  }

  dismissLocal(sessionId: string, turn: number): void {
    const entry = this.entries.get(sessionId);
    if (entry === undefined) return;
    const snap = entry.store.getSnapshot();
    if (snap.turn === turn && snap.status === 'ready') {
      entry.store.set({
        sessionId,
        status: 'dismissed',
        turn,
        text: null,
        updatedAt: Date.now(),
      });
    }
  }

  async dismiss(sessionId: string, turn: number): Promise<void> {
    this.dismissLocal(sessionId, turn);
    try {
      await this.remote.replyPredictor.dismiss({ sessionId, turn });
    } catch {
      // 网络瞬断时保持本地已隐藏状态
    }
  }

  async dispose(): Promise<void> {
    this.disposed = true;
    const pending = [...this.entries.values()].map((entry) => entry.stop());
    this.entries.clear();
    await Promise.allSettled(pending);
  }

  private createEntry(sessionId: string): SessionObserverEntry {
    const store = createSnapshotStore<PredictionSnapshot>(createIdleSnapshot(sessionId));
    let stopped = false;

    const reportError = (error: unknown) => {
      const message = error instanceof Error ? error.message : String(error);
      this.onError?.(sessionId, message);
      console.warn('[reply-predictor]', sessionId, message);
    };

    const stream = this.remote.$stream<PredictionSnapshot>({
      name: `reply-predictor:${sessionId}`,
      open: (signal) => this.remote.replyPredictor.follow({ sessionId }, signal),
      ended: () => new RemoteStreamCarrierError('Reply prediction stream ended'),
      carrierFailed: (error) => {
        // 断线期间不主动清空已展示预测，但记录并透出错误便于排查
        reportError(error);
      },
    });

    const loop = (async () => {
      try {
        for await (const item of stream) {
          if (stopped || this.disposed) break;
          store.set(item.value);
          item.accept();
        }
      } catch (err) {
        if (!stopped && !this.disposed) {
          reportError(err);
        }
      }
    })();

    const entry: SessionObserverEntry = {
      store,
      refs: 0,
      disposed: false,
      stop: async () => {
        if (entry.disposed) return;
        entry.disposed = true;
        stopped = true;
        await stream.dispose();
        await loop;
      },
    };
    return entry;
  }
}
