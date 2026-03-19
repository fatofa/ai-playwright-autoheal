import Anthropic from '@anthropic-ai/sdk';
import { createLogger } from './logger.js';

const log = createLogger('claude-client');

/** Default model — can be overridden via CLAUDE_MODEL env var */
const DEFAULT_MODEL = 'claude-sonnet-4-6';

let _client: Anthropic | null = null;

function getClient(): Anthropic {
  if (_client) return _client;

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    throw new Error('ANTHROPIC_API_KEY environment variable is not set');
  }

  _client = new Anthropic({ apiKey });
  return _client;
}

export interface AskClaudeOptions {
  maxTokens?: number;
  temperature?: number;
}

/**
 * Call Claude with tool_use to force structured JSON output.
 * Guarantees the response matches the provided schema via forced tool calling.
 */
export async function askClaudeStructured<T>(
  systemPrompt: string,
  userMessage: string,
  toolName: string,
  toolDescription: string,
  inputSchema: Record<string, unknown>,
  options: AskClaudeOptions = {}
): Promise<T> {
  const model = process.env.CLAUDE_MODEL || DEFAULT_MODEL;
  const maxTokens = options.maxTokens ?? 4096;

  log.debug(`Sending structured request to ${model} (tool=${toolName})`);

  try {
    const response = await getClient().messages.create({
      model,
      max_tokens: maxTokens,
      system: systemPrompt,
      messages: [{ role: 'user', content: userMessage }],
      tools: [
        {
          name: toolName,
          description: toolDescription,
          input_schema: inputSchema as Anthropic.Tool['input_schema'],
        },
      ],
      tool_choice: { type: 'tool', name: toolName },
    });

    const toolUseBlock = response.content.find((block) => block.type === 'tool_use');
    if (!toolUseBlock || toolUseBlock.type !== 'tool_use') {
      throw new Error(`No tool_use block found in response for tool "${toolName}"`);
    }

    log.debug(`Structured response received (tool=${toolName})`);
    return toolUseBlock.input as T;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    log.error(`Claude structured API request failed: ${message}`);
    throw new Error(`Claude structured API error: ${message}`);
  }
}

/**
 * Send a prompt to Claude and return the text response.
 * @param systemPrompt  System-level instructions for Claude
 * @param userMessage   The user turn message
 * @param options       Optional overrides for maxTokens and temperature
 */
export async function askClaude(
  systemPrompt: string,
  userMessage: string,
  options: AskClaudeOptions = {}
): Promise<string> {
  const model = process.env.CLAUDE_MODEL || DEFAULT_MODEL;
  const maxTokens = options.maxTokens ?? 4096;

  log.debug(`Sending request to ${model} (maxTokens=${maxTokens})`);

  try {
    const response = await getClient().messages.create({
      model,
      max_tokens: maxTokens,
      system: systemPrompt,
      messages: [{ role: 'user', content: userMessage }],
    });

    const block = response.content[0];
    if (block.type !== 'text') {
      throw new Error(`Unexpected response block type: ${block.type}`);
    }

    log.debug(`Response received (stop_reason=${response.stop_reason})`);
    return block.text;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    log.error(`Claude API request failed: ${message}`);
    throw new Error(`Claude API error: ${message}`);
  }
}
