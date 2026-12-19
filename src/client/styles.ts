import { PLUGIN_PACKAGE_NAME } from '../types.js';

const STYLE_ID = `${PLUGIN_PACKAGE_NAME}/styles.css`;

const CSS = `
[data-composer-card][data-reply-prediction-active="true"] [data-composer-placeholder] {
  visibility: hidden !important;
}

.dsh-rp-ghost {
  position: absolute;
  inset: 4px 8px auto 14px;
  pointer-events: none;
  user-select: none;
  color: var(--dsw-alias-label-caption, #9ca3af);
  font: inherit;
  line-height: inherit;
  display: flex;
  align-items: center;
  gap: 8px;
  overflow: hidden;
  max-width: calc(100% - 22px);
}

.dsh-rp-ghost-text {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  min-width: 0;
  flex: 0 1 auto;
}

.dsh-rp-tab-badge {
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 11px;
  line-height: 16px;
  font-weight: 500;
  padding: 0 5px;
  border-radius: var(--dsw-radius-sm, 4px);
  border: 1px solid var(--dsw-alias-border-l2, rgba(148, 163, 184, 0.35));
  background: var(--dsw-alias-interactive-bg-hover, rgba(148, 163, 184, 0.12));
  color: var(--dsw-alias-label-tertiary, #9ca3af);
  letter-spacing: 0.01em;
}

.dsh-rp-pending-dot {
  position: absolute;
  top: 10px;
  right: 12px;
  width: 6px;
  height: 6px;
  border-radius: 999px;
  background: var(--dsw-alias-label-caption, #9ca3af);
  opacity: 0.45;
  pointer-events: none;
  animation: dsh-rp-pulse 1.2s ease-in-out infinite;
}

@keyframes dsh-rp-pulse {
  0%, 100% { opacity: 0.25; transform: scale(0.9); }
  50% { opacity: 0.7; transform: scale(1.1); }
}

.dsh-rp-settings-notice {
  font-size: 12px;
  line-height: 18px;
  color: var(--dsw-alias-label-secondary, #6b7280);
  margin: 0 0 12px;
}

.dsh-rp-switch-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 8px 0 12px;
  border-bottom: 1px solid var(--dsw-alias-border-l1, rgba(148, 163, 184, 0.18));
  margin-bottom: 12px;
}

.dsh-rp-switch-copy {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.dsh-rp-switch-label-row {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  font-weight: 500;
  color: var(--dsw-alias-label-primary, inherit);
}

.dsh-rp-switch-hint {
  font-size: 12px;
  line-height: 17px;
  color: var(--dsw-alias-label-tertiary, #6b7280);
}
`;

export function ensureStyles(): void {
  if (typeof document === 'undefined') return;
  const selector = `style[data-plugin-css=${JSON.stringify(STYLE_ID)}]`;
  if (document.querySelector(selector) !== null) return;
  const tag = document.createElement('style');
  tag.dataset.plugin = PLUGIN_PACKAGE_NAME;
  tag.dataset.pluginCss = STYLE_ID;
  tag.textContent = CSS;
  document.head.appendChild(tag);
}
