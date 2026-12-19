import { describe, expect, it } from 'vitest';
import {
  buildPredictorSystemPrompt,
  buildPredictorUserInput,
  normalizePrediction,
} from '../src/prompt.js';

describe('prompt helpers', () => {
  it('System Prompt 包含用户视角约束与可选风格提示', () => {
    const prompt = buildPredictorSystemPrompt('更简短口语化');
    expect(prompt).toContain('人类用户');
    expect(prompt).toContain('更简短口语化');
  });

  it('User Input 使用 JSON 帧化对话数组', () => {
    const input = buildPredictorUserInput([
      { role: 'user', text: 'hi' },
      { role: 'assistant', text: 'hello' },
    ]);
    expect(input).toContain('[{"role":"user","text":"hi"},{"role":"assistant","text":"hello"}]');
  });

  it('normalizePrediction 清洗引号、前缀、加粗和多行解释', () => {
    expect(normalizePrediction('  "好的，帮我继续执行吧"  \n补充说明')).toBe('好的，帮我继续执行吧');
    expect(normalizePrediction('用户：「那就用方案 A」')).toBe('那就用方案 A');
    expect(normalizePrediction('User: **Run the tests now**')).toBe('Run the tests now');
    expect(normalizePrediction('> 回复：可以，直接改代码')).toBe('可以，直接改代码');
    expect(normalizePrediction('\x1b[31m好的，继续\x1b[0m')).toBe('好的，继续');
  });

  it('normalizePrediction 过滤空字符串与 AI 免责声明', () => {
    expect(normalizePrediction('   \n  ')).toBeNull();
    expect(normalizePrediction('作为一个AI，我无法预测')).toBeNull();
    expect(normalizePrediction('无法预测')).toBeNull();
    expect(normalizePrediction('N/A')).toBeNull();
  });

  it('normalizePrediction 截断超长文本并尽量在标点处结束', () => {
    const longText = '这是一个非常长的测试句子用来验证超过长度上限后的优雅截断行为。' + '补充内容'.repeat(60);
    const normalized = normalizePrediction(longText);
    expect(normalized).not.toBeNull();
    expect(normalized!.length).toBeLessThanOrEqual(160);
    expect(normalized!.endsWith('。')).toBe(true);
  });
});
