/** 过滤终端转义与不可见控制字符 */
const OSC_SEQUENCE = /(?:\u001B\]|\u009D)(?:(?!\u0007|\u001B\\)[\s\S])*(?:\u0007|\u001B\\|$)/gu;
const CSI_SEQUENCE = /(?:\u001B\[|\u009B)[0-?]*[ -/]*[@-~]/gu;
const ESC_SEQUENCE = /\u001B[@-_]/gu;
const CONTROL_CHAR = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/gu;
const INVISIBLE_CHAR = /[\u200B\u200E\u200F\u202A-\u202E\u2060-\u2064\u2066-\u206F\uFEFF]/gu;
/** 常见角色前缀 */
const ROLE_PREFIX_PATTERN = /^(?:>\s*)?(?:User|Human|用户|我|回复|建议回复|Next\s*reply|Predicted\s*reply)\s*[:：]\s*/iu;
/** 常见无意义/AI 口吻免责声明过滤 */
const REFUSAL_PATTERN = /^(?:作为(?:一个)?\s*AI|As an AI|无法预测|我无法预测|没有可预测|N\/A$|none$|null$)/iu;
const QUOTE_PAIRS = [
    ['"', '"'],
    ["'", "'"],
    ['“', '”'],
    ['‘', '’'],
    ['「', '」'],
    ['『', '』'],
    ['`', '`'],
];
const MAX_PREDICTION_CHARS = 160;
/**
 * 构建用户视角下一句回复预测的 System Prompt。
 */
export function buildPredictorSystemPrompt(styleHint) {
    const lines = [
        '你是一个输入框智能预测助手（类似 Codex 的幽灵文本补全）。',
        '根据对话历史，站在【人类用户（user）】的视角，预测用户紧接着最可能发送给 AI 助手（assistant）的下一句话。',
        '核心要求：',
        '1. 绝对不要扮演 AI 继续回答，必须以“用户”的口吻写出用户将要输入的那一句话。',
        '2. 若 AI 刚刚提出了具体问题、确认请求或方案选项，请预测用户最自然直接的答复（例如同意继续执行、选定推荐方案或给出简短确认）。',
        '3. 若 AI 刚完成某项任务，请预测用户最合理的下一步指令或验证要求（例如运行测试、检查细节、继续下一步）。',
        '4. 若对话已明显彻底结束且无后续动作，请直接输出空字符串。',
        '5. 与对话保持相同语言（中文对话输出中文，英文对话输出英文）。',
        '6. 仅输出单行纯文本，控制在 1 句话内（简洁自然，贴近真实用户打字习惯）。',
        '7. 严禁输出任何引号、角色前缀（如“用户：”/“User:”）、Markdown 格式、编号、解释或多余空行。',
    ];
    const hint = styleHint?.trim();
    if (hint && hint.length > 0) {
        lines.push(`用户额外偏好：${hint}`);
    }
    return lines.join('\n');
}
/**
 * 使用 JSON 帧化对话历史，避免原文中的标点或标签破坏提示词结构。
 */
export function buildPredictorUserInput(messages) {
    return [
        '以下是按时间顺序排列的最近对话记录（JSON 数组），请预测 user 接下来最可能发送的一句话：',
        JSON.stringify(messages),
    ].join('\n');
}
/** 反复剥离包裹整行的成对引号与 Markdown 加粗 */
function stripOuterWrappers(input) {
    let text = input.trim();
    let changed = true;
    while (changed && text.length >= 2) {
        changed = false;
        const boldMatch = /^\*{1,3}([\s\S]+?)\*{1,3}$/u.exec(text);
        if (boldMatch && boldMatch[1].trim().length > 0 && !boldMatch[1].includes('*')) {
            text = boldMatch[1].trim();
            changed = true;
            continue;
        }
        for (const [open, close] of QUOTE_PAIRS) {
            if (text.startsWith(open) && text.endsWith(close) && text.length > open.length + close.length) {
                const inner = text.slice(open.length, text.length - close.length).trim();
                if (inner.length > 0) {
                    text = inner;
                    changed = true;
                    break;
                }
            }
        }
    }
    return text;
}
/**
 * 清洗模型返回的预测文本，异常、空内容或过长内容返回 `null`。
 */
export function normalizePrediction(raw) {
    const sanitized = raw
        .replace(OSC_SEQUENCE, '')
        .replace(CSI_SEQUENCE, '')
        .replace(ESC_SEQUENCE, '')
        .replace(CONTROL_CHAR, '')
        .replace(INVISIBLE_CHAR, '');
    const firstLine = sanitized
        .split(/\r?\n/u)
        .map((line) => line.trim())
        .find((line) => line.length > 0);
    if (!firstLine)
        return null;
    let text = firstLine;
    text = text.replace(ROLE_PREFIX_PATTERN, '').trim();
    text = stripOuterWrappers(text);
    // 若剥离引号后又暴露出前缀，再剥一次
    text = text.replace(ROLE_PREFIX_PATTERN, '').trim();
    text = text.replace(/\s+/gu, ' ').trim();
    if (text.length === 0)
        return null;
    if (REFUSAL_PATTERN.test(text))
        return null;
    if (text.length > MAX_PREDICTION_CHARS) {
        const sliced = text.slice(0, MAX_PREDICTION_CHARS);
        const punctIdx = Math.max(sliced.lastIndexOf('。'), sliced.lastIndexOf('？'), sliced.lastIndexOf('！'), sliced.lastIndexOf('.'), sliced.lastIndexOf('?'), sliced.lastIndexOf('!'), sliced.lastIndexOf('，'), sliced.lastIndexOf(','));
        text = punctIdx >= 20 ? sliced.slice(0, punctIdx + 1).trim() : sliced.trim();
    }
    return text.length > 0 ? text : null;
}
