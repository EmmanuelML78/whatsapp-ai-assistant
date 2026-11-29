import Anthropic from '@anthropic-ai/sdk';
import type { AssistantPort } from '../application/ports/assistant.port.js';
import { ClaudeAssistant, type ClaudeAssistantOptions } from './claude-assistant.js';
import { RuleBasedAssistant } from './rule-based-assistant.js';

type Env = Record<string, string | undefined>;

const EFFORTS = ['low', 'medium', 'high', 'xhigh', 'max'] as const;

/**
 * Picks the assistant adapter from configuration.
 * ASSISTANT_PROVIDER=rules (default) runs offline; ASSISTANT_PROVIDER=claude uses the Claude API,
 * with credentials resolved by the Anthropic SDK (ANTHROPIC_API_KEY or an `ant auth login` profile).
 */
export function createAssistant(env: Env, makeClient: () => ClaudeAssistant['client'] = () => new Anthropic()): AssistantPort {
  const provider = env.ASSISTANT_PROVIDER ?? 'rules';
  if (provider === 'rules') return new RuleBasedAssistant();
  if (provider !== 'claude') throw new Error(`Unknown ASSISTANT_PROVIDER "${provider}". Use "rules" or "claude".`);

  const effort = env.CLAUDE_EFFORT ?? 'low';
  if (!EFFORTS.includes(effort as (typeof EFFORTS)[number])) {
    throw new Error(`Unknown CLAUDE_EFFORT "${effort}". Use one of: ${EFFORTS.join(', ')}.`);
  }
  const options: ClaudeAssistantOptions = {
    model: env.CLAUDE_MODEL ?? 'claude-opus-5-5',
    effort: effort as ClaudeAssistantOptions['effort'],
  };
  return new ClaudeAssistant(makeClient(), options);
}
