/**
 * Prompt Interpreter Agent
 * Converts raw natural language user prompt into structured TestIntent.
 */
import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { askClaudeStructured } from '../utils/claude-client.js';
import { createLogger } from '../utils/logger.js';
import type { TestIntent } from '../types/test-plan.types.js';

const log = createLogger('prompt-interpreter');

const __dirname = dirname(fileURLToPath(import.meta.url));

/** Load prompt template from ai/prompts/ directory */
function loadPromptTemplate(name: string): string {
  const templatePath = join(__dirname, '../../ai/prompts', `${name}.md`);
  try {
    return readFileSync(templatePath, 'utf-8');
  } catch {
    return 'You are a test automation expert. Extract structured test intent from the user prompt.';
  }
}

/** JSON schema for the extract_test_intent tool */
const INTENT_SCHEMA: Record<string, unknown> = {
  type: 'object',
  properties: {
    action: { type: 'string', enum: ['generate', 'heal', 'validate', 'explore'] },
    targetUrl: { type: 'string', description: 'Full URL including protocol' },
    description: { type: 'string' },
    userFlows: { type: 'array', items: { type: 'string' } },
    constraints: { type: 'array', items: { type: 'string' } },
    environment: { type: 'object', additionalProperties: { type: 'string' } },
  },
  required: ['action', 'targetUrl', 'description', 'userFlows'],
};

export class PromptInterpreter {
  /**
   * Parse a natural language prompt into structured TestIntent.
   * Validates targetUrl and action type after parsing.
   */
  async interpret(userPrompt: string): Promise<TestIntent> {
    log.info('Interpreting user prompt...');
    const systemPrompt = loadPromptTemplate('prompt-interpreter');

    const intent = await askClaudeStructured<TestIntent>(
      systemPrompt,
      `Parse this test automation request:\n\n${userPrompt}`,
      'extract_test_intent',
      'Extract structured test intent from user prompt',
      INTENT_SCHEMA
    );

    // Validate URL
    try {
      new URL(intent.targetUrl);
    } catch {
      throw new Error(`Invalid URL in extracted intent: "${intent.targetUrl}"`);
    }

    // Ensure defaults for optional fields
    intent.constraints = intent.constraints ?? [];
    intent.environment = intent.environment ?? {};

    log.info(`Intent extracted: action=${intent.action}, url=${intent.targetUrl}`);
    return intent;
  }
}
