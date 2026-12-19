/** 插件设置命名空间与包名常量 */
export const PLUGIN_PACKAGE_NAME = 'dsh-reply-predictor';
export const PLUGIN_SERVICE_NAME = 'replyPredictor';
export const PLUGIN_ENTRY_ID = 'reply-predictor';
export const LOCALE_NAMESPACE = 'replyPredictor';
/** 构造空状态快照 */
export function createIdleSnapshot(sessionId, status = 'idle', turn = null) {
    return {
        sessionId,
        status,
        turn,
        text: null,
        updatedAt: Date.now(),
    };
}
