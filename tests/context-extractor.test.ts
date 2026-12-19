import { describe, expect, it } from 'vitest';
import { extractConversationContext, findLatestCompletedTurn, findLatestRequestRoute } from '../src/context-extractor.js';

describe('extractConversationContext', () => {
  it('提取真实用户消息与未中断助手回复，忽略非人类注入与中断回复', () => {
    const events = [
      { type: 'user/message', data: { source: { kind: 'system-inject' }, content: [{ type: 'text', text: '系统注入' }] } },
      { type: 'user/message', data: { source: { kind: 'user' }, content: [{ type: 'text', text: '帮我写一个排序函数' }] } },
      { type: 'assistant/message', data: { interrupted: true, message: { content: [{ type: 'text', text: '被打断的回复' }] } } },
      { type: 'assistant/message', data: { message: { content: [{ type: 'text', text: '已经写好了，需要我顺便加单元测试吗？' }] } } },
    ];

    const result = extractConversationContext(events, { maxContextMessages: 6, maxInputChars: 1000 });
    expect(result).toEqual([
      { role: 'user', text: '帮我写一个排序函数' },
      { role: 'assistant', text: '已经写好了，需要我顺便加单元测试吗？' },
    ]);
  });

  it('当最后一条有效消息是用户消息时返回 null', () => {
    const events = [
      { type: 'user/message', data: { source: { kind: 'user' }, content: [{ type: 'text', text: '你好' }] } },
    ];
    expect(extractConversationContext(events, { maxContextMessages: 6, maxInputChars: 1000 })).toBeNull();
  });

  it('纯工具调用回合保留占位说明', () => {
    const events = [
      { type: 'user/message', data: { source: { kind: 'user' }, content: [{ type: 'text', text: '检查文件' }] } },
      { type: 'assistant/message', data: { message: { content: [{ type: 'tool-call', name: 'read_file' }] } } },
    ];
    expect(extractConversationContext(events, { maxContextMessages: 6, maxInputChars: 1000 })).toEqual([
      { role: 'user', text: '检查文件' },
      { role: 'assistant', text: '[已执行工具操作]' },
    ]);
  });

  it('超过字符预算时优先保留最后一条助手回复的尾部内容', () => {
    const longTail = '你希望我采用方案 A 还是方案 B？';
    const longAssistant = 'A'.repeat(200) + longTail;
    const events = [
      { type: 'user/message', data: { source: { kind: 'user' }, content: [{ type: 'text', text: '比较两种方案' }] } },
      { type: 'assistant/message', data: { message: { content: [{ type: 'text', text: longAssistant }] } } },
    ];
    const result = extractConversationContext(events, { maxContextMessages: 6, maxInputChars: 120 });
    expect(result).not.toBeNull();
    expect(result!).toHaveLength(1);
    expect(result![0].role).toBe('assistant');
    expect(result![0].text.endsWith(longTail)).toBe(true);
    expect(result![0].text.length).toBeLessThanOrEqual(120);
  });

  it('findLatestCompletedTurn 仅在最后 turn 正常完成时返回 turn 号', () => {
    expect(findLatestCompletedTurn([{ type: 'turn/end', data: { turn: 3, reason: { kind: 'completed' } } }])).toBe(3);
    expect(findLatestCompletedTurn([{ type: 'turn/end', data: { turn: 4, reason: { kind: 'aborted' } } }])).toBeNull();
    expect(findLatestCompletedTurn([{ type: 'turn/end', data: { turn: 2, reason: { kind: 'completed' } } }, { type: 'turn/end', data: { turn: 3, reason: { kind: 'error' } } }])).toBeNull();
  });

  it('findLatestRequestRoute 倒序提取最新 request/header 中的 provider 与 model', () => {
    const events = [
      {
        type: 'request/header',
        data: { header: { config: { provider: 'deepseek-official', model: 'deepseek-v4-pro' } } },
      },
      {
        type: 'user/message',
        data: { source: { kind: 'user' }, content: [{ type: 'text', text: '继续' }] },
      },
      {
        type: 'request/header',
        data: { header: { config: { provider: 'deepseek-official', model: 'deepseek-flash' } } },
      },
      {
        type: 'request/header',
        data: { header: { config: { provider: '', model: 'invalid' } } },
      },
    ];
    expect(findLatestRequestRoute(events)).toEqual({
      provider: 'deepseek-official',
      model: 'deepseek-flash',
    });
    expect(findLatestRequestRoute([])).toBeNull();
  });
});
