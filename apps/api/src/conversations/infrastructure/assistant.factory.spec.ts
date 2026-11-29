import { describe, expect, it, vi } from 'vitest';
import { createAssistant } from './assistant.factory.js';
import { ClaudeAssistant } from './claude-assistant.js';
import { RuleBasedAssistant } from './rule-based-assistant.js';

const fakeClient = () => ({ beta: { messages: { create: vi.fn() } } });

describe('createAssistant', () => {
  it('uses the offline rule-based assistant by default', () => {
    expect(createAssistant({}, fakeClient)).toBeInstanceOf(RuleBasedAssistant);
  });

  it('uses Claude when ASSISTANT_PROVIDER=claude', () => {
    expect(createAssistant({ ASSISTANT_PROVIDER: 'claude' }, fakeClient)).toBeInstanceOf(ClaudeAssistant);
  });

  it('rejects an unknown provider', () => {
    expect(() => createAssistant({ ASSISTANT_PROVIDER: 'gpt' }, fakeClient)).toThrow('Unknown ASSISTANT_PROVIDER "gpt"');
  });

  it('rejects an unknown effort level', () => {
    expect(() => createAssistant({ ASSISTANT_PROVIDER: 'claude', CLAUDE_EFFORT: 'extreme' }, fakeClient)).toThrow(
      'Unknown CLAUDE_EFFORT "extreme"',
    );
  });
});
