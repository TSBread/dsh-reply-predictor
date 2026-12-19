import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { createIdleSnapshot, type PredictionSnapshot } from '../types.js';
import type { SnapshotStore } from '@deepseek-ai/dsh-client-store';

interface InputStateLike {
  readonly draft: string;
  readonly attachmentIds: readonly unknown[];
  readonly phase: string;
}

interface InputActionsLike {
  setDraft(text: string): void;
}

interface SessionStateLike {
  readonly running?: boolean;
  readonly removed?: boolean;
}

export interface ReplyPredictionOverlayProps {
  readonly sessionId: string;
  readonly useInput: <R>(selector: (state: InputStateLike) => R) => R;
  readonly inputActions: InputActionsLike;
  readonly useSession: <R>(selector: (state: SessionStateLike) => R) => R;
  readonly acquirePrediction: () => {
    readonly store: SnapshotStore<PredictionSnapshot>;
    readonly release: () => void;
  };
  readonly dismiss: (sessionId: string, turn: number) => void;
  readonly t: (key: string, params?: Record<string, string>) => string;
}

/** 将 Lexical contenteditable 的光标折叠至末尾 */
function moveCaretToEnd(inputEl: HTMLElement): void {
  try {
    inputEl.focus({ preventScroll: true });
    const selection = window.getSelection();
    if (selection === null) return;
    const range = document.createRange();
    range.selectNodeContents(inputEl);
    range.collapse(false);
    selection.removeAllRanges();
    selection.addRange(range);
  } catch {
    // 编辑器选区不可用时忽略
  }
}

/**
 * 挂载于 `conversation.input.overlay` 的纯 Codex 风格 Ghost Text 浮层：
 * - 通过锚点定位所属 `[data-composer-card]` 与 `[data-input-scroll] > div`
 * - 空输入且无活跃菜单/组字时，用 Portal 将灰字预测与 [Tab] 键帽精确叠加到原生占位符位置
 * - 在 capture 阶段监听 Tab（填入不发送）与 Esc（忽略预测）
 */
export function ReplyPredictionOverlay({
  sessionId,
  useInput,
  inputActions,
  useSession,
  acquirePrediction,
  dismiss,
  t,
}: ReplyPredictionOverlayProps) {
  const anchorRef = useRef<HTMLSpanElement>(null);
  const [targets, setTargets] = useState<{
    card: HTMLElement;
    inputEl: HTMLElement;
    growEl: HTMLElement;
  } | null>(null);
  const [composing, setComposing] = useState(false);
  const [dismissedTurn, setDismissedTurn] = useState<number | null>(null);
  const [store, setStore] = useState<SnapshotStore<PredictionSnapshot> | null>(null);

  // 按组件挂载与 sessionId 精确管理预测流引用计数（用 ref 避免 inject 引用变化触发反复重连）
  const acquireRef = useRef(acquirePrediction);
  acquireRef.current = acquirePrediction;
  useEffect(() => {
    const lease = acquireRef.current();
    setStore(lease.store);
    return () => {
      lease.release();
    };
  }, [sessionId]);

  const fallbackSnapshot = useRef<PredictionSnapshot>(createIdleSnapshot(sessionId));
  useEffect(() => {
    fallbackSnapshot.current = createIdleSnapshot(sessionId);
  }, [sessionId]);

  const prediction = useSyncExternalStore(
    (listener) => (store === null ? () => {} : store.subscribe(listener)),
    () => (store === null ? fallbackSnapshot.current : store.getSnapshot()),
    () => fallbackSnapshot.current,
  );
  const draft = useInput((s) => s.draft);
  const attachmentCount = useInput((s) => s.attachmentIds.length);
  const phase = useInput((s) => s.phase);
  const running = useSession((s) => s.running ?? false);
  const removed = useSession((s) => s.removed ?? false);

  // 同步当前会话快照至诊断句柄，便于开发者工具快速检查
  useEffect(() => {
    const g = globalThis as { __DSH_REPLY_PREDICTOR__?: { sessions?: Record<string, unknown> } };
    if (g.__DSH_REPLY_PREDICTOR__?.sessions) {
      g.__DSH_REPLY_PREDICTOR__.sessions[sessionId] = prediction;
    }
  }, [sessionId, prediction]);

  // 切换会话时重置局部忽略记录
  useEffect(() => {
    setDismissedTurn(null);
    setComposing(false);
  }, [sessionId]);

  // 定位所属 Composer 卡片及 Lexical 编辑区 DOM（若首帧尚未就绪则补一帧重试）
  useLayoutEffect(() => {
    let rafId: number | null = null;
    const locate = () => {
      const anchor = anchorRef.current;
      if (anchor === null) return false;
      const card = anchor.closest<HTMLElement>('[data-composer-card]');
      const inputEl = card?.querySelector<HTMLElement>('[data-composer-input]') ?? null;
      const growEl = card?.querySelector<HTMLElement>('[data-input-scroll] > div') ?? null;

      if (card !== null && inputEl !== null && growEl !== null) {
        setTargets((prev) =>
          prev && prev.card === card && prev.inputEl === inputEl && prev.growEl === growEl
            ? prev
            : { card, inputEl, growEl },
        );
        return true;
      }
      setTargets(null);
      return false;
    };

    if (!locate() && typeof requestAnimationFrame === 'function') {
      rafId = requestAnimationFrame(() => {
        locate();
      });
    }

    return () => {
      if (rafId !== null && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(rafId);
      }
    };
  }, [sessionId, prediction.status, draft]);

  // 跟踪中文输入法组字状态
  useEffect(() => {
    const inputEl = targets?.inputEl;
    if (inputEl === undefined) return;
    const onStart = () => setComposing(true);
    const onEnd = () => setComposing(false);
    inputEl.addEventListener('compositionstart', onStart);
    inputEl.addEventListener('compositionend', onEnd);
    return () => {
      inputEl.removeEventListener('compositionstart', onStart);
      inputEl.removeEventListener('compositionend', onEnd);
    };
  }, [targets?.inputEl]);

  const predictedText = prediction.status === 'ready' ? prediction.text : null;
  const predictedTurn = prediction.turn;
  const visible =
    targets !== null &&
    predictedText !== null &&
    predictedText.length > 0 &&
    predictedTurn !== null &&
    draft === '' &&
    attachmentCount === 0 &&
    phase === 'plain' &&
    !running &&
    !removed &&
    !composing &&
    dismissedTurn !== predictedTurn;

  // 显示幽灵文本时隐藏原生 placeholder，避免重叠
  useLayoutEffect(() => {
    const card = targets?.card;
    if (card === undefined) return;
    if (visible) {
      card.setAttribute('data-reply-prediction-active', 'true');
      return () => {
        card.removeAttribute('data-reply-prediction-active');
      };
    }
    card.removeAttribute('data-reply-prediction-active');
    return undefined;
  }, [targets?.card, visible]);

  // 使用 ref 保存最新值避免频繁重绑 keydown 监听
  const liveRef = useRef({
    visible,
    predictedText,
    predictedTurn,
    sessionId,
    inputActions,
    dismiss,
  });
  liveRef.current = {
    visible,
    predictedText,
    predictedTurn,
    sessionId,
    inputActions,
    dismiss,
  };

  useEffect(() => {
    const inputEl = targets?.inputEl;
    const card = targets?.card;
    if (inputEl === undefined || card === undefined) return;

    const onKeyDown = (event: KeyboardEvent) => {
      const current = liveRef.current;
      if (!current.visible || current.predictedText === null || current.predictedTurn === null) {
        return;
      }
      // 避让 IME 组字、修饰键（如 Shift+Tab）与打开的 `/` / `@` 补全菜单
      if (event.isComposing || event.keyCode === 229) return;
      if (event.shiftKey || event.ctrlKey || event.altKey || event.metaKey) return;
      if (card.querySelector('[role="listbox"]') !== null) return;

      if (event.key === 'Tab') {
        event.preventDefault();
        event.stopPropagation();
        const textToInsert = current.predictedText;
        const turnToDismiss = current.predictedTurn;
        setDismissedTurn(turnToDismiss);
        current.inputActions.setDraft(textToInsert);
        current.dismiss(current.sessionId, turnToDismiss);
        requestAnimationFrame(() => {
          moveCaretToEnd(inputEl);
        });
        return;
      }

      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        const turnToDismiss = current.predictedTurn;
        setDismissedTurn(turnToDismiss);
        current.dismiss(current.sessionId, turnToDismiss);
      }
    };

    inputEl.addEventListener('keydown', onKeyDown, true);
    return () => {
      inputEl.removeEventListener('keydown', onKeyDown, true);
    };
  }, [targets?.inputEl, targets?.card]);

  const pendingIndicator =
    targets !== null &&
    prediction.status === 'pending' &&
    draft === '' &&
    attachmentCount === 0 &&
    phase === 'plain' &&
    !running &&
    !removed &&
    !composing;

  return (
    <>
      <span ref={anchorRef} hidden />
      {pendingIndicator &&
        targets !== null &&
        createPortal(
          <span
            className="dsh-rp-pending-dot"
            data-reply-prediction-pending="true"
            title={t('ghost.pending')}
            aria-hidden="true"
          />,
          targets.card,
        )}
      {visible &&
        targets !== null &&
        predictedText !== null &&
        createPortal(
          <div
            className="dsh-rp-ghost"
            data-reply-prediction-ghost="true"
            aria-hidden="true"
            title={t('ghost.ariaLabel', { text: predictedText })}
          >
            <span className="dsh-rp-ghost-text">{predictedText}</span>
            <kbd className="dsh-rp-tab-badge">{t('ghost.tabHint')}</kbd>
          </div>,
          targets.growEl,
        )}
    </>
  );
}
